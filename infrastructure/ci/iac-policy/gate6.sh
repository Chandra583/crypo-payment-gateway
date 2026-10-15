#!/usr/bin/env bash
# Gate 6: IaC scan (05-lld §2.4 gate 6). The same script runs in CI
# (.github/workflows/ci.yml, job iac-scan) and on a laptop with Docker.
#
#   0. source scan (check.mjs --source): override files, provisioners,
#      removed/action blocks, data "external": what a plan never shows
#   1. terraform fmt -check over infrastructure/terraform
#   2. for dev, sandbox and prod: init (lockfile read-only), validate, plan,
#      show -json. Credential-free: a local-backend + skip-credentials provider
#      override is written into a scratch copy at run time and never committed,
#      and the AWS variables below are dummies, not keys (RULES.md §12.1).
#   3. Trivy misconfiguration scan of the Terraform (HIGH and CRITICAL fail)
#   4. iac-policy/check.mjs over the three plans: signer zone, open ingress,
#      public S3
#
# Any failure fails the gate, a missing tool included. Never loosen a step to
# get green (RULES.md §4.4, §8.1).
#
# Usage: infrastructure/ci/iac-policy/gate6.sh [output-dir-for-plans]
set -euo pipefail

# Pinned by tag and digest; a bump is a deliberate PR (docs/DEPENDENCY_POLICY.md).
TERRAFORM_IMAGE='hashicorp/terraform:1.16.5@sha256:c7926feace05d0f7e73542842bf3945924e955a1f782cf000ccbb8d18fa42d77'
TRIVY_IMAGE='aquasec/trivy:0.75.0@sha256:af6acf9a6b85dfe389a1941505c0ce9efef52a4719635e1a962f022a3d855daa'
ENVS=(dev sandbox prod)

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
TF_SRC="$ROOT/infrastructure/terraform"
OUT="${1:-$(mktemp -d)}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

fail() {
  echo "::error::gate 6: $*" >&2
  exit 1
}
command -v docker >/dev/null || fail 'docker is required'
command -v node >/dev/null || fail 'node is required'
docker info >/dev/null 2>&1 || fail 'the docker daemon is not running'
mkdir -p "$OUT"

echo '── gate 6 · 0/4 source scan (what a plan cannot show)'
node "$ROOT/infrastructure/ci/iac-policy/check.mjs" --source "$TF_SRC" ||
  fail 'the Terraform source holds something a plan cannot show'

echo '── gate 6 · 1/4 terraform fmt -check'
docker run --rm -v "$TF_SRC:/src:ro" -w /src "$TERRAFORM_IMAGE" fmt -check -recursive -diff ||
  fail 'terraform fmt -check found unformatted files'

# Scratch copy: never touch the checkout, never pick up a local variables file
# (real values), override file, state or provider cache. Terraform auto-loads
# terraform.tfvars(.json), *.auto.tfvars(.json) and merges override.tf /
# *_override.tf(.json), so a local one would make the plan differ from what is
# committed.
cp -R "$TF_SRC" "$WORK/terraform"
find "$WORK/terraform" \( -name '.terraform' -o -name '*.tfstate*' \
  -o -name 'terraform.tfvars' -o -name 'terraform.tfvars.json' \
  -o -name '*.auto.tfvars' -o -name '*.auto.tfvars.json' \
  -o -name 'override.tf' -o -name 'override.tf.json' \
  -o -name '*_override.tf' -o -name '*_override.tf.json' \) \
  -prune -exec rm -rf {} +
mkdir -p "$WORK/plugin-cache" "$WORK/home" "$WORK/trivy-cache"

tf() {
  local env="$1"
  shift
  docker run --rm \
    -u "$(id -u):$(id -g)" \
    -v "$WORK:/work" \
    -w "/work/terraform/envs/$env" \
    -e HOME=/work/home \
    -e TF_IN_AUTOMATION=1 \
    -e TF_INPUT=0 \
    -e CHECKPOINT_DISABLE=1 \
    -e TF_PLUGIN_CACHE_DIR=/work/plugin-cache \
    -e AWS_ACCESS_KEY_ID=plan \
    -e AWS_SECRET_ACCESS_KEY=only \
    "$TERRAFORM_IMAGE" "$@"
}

for env in "${ENVS[@]}"; do
  echo "── gate 6 · 2/4 terraform plan ($env, credential-free)"
  cat >"$WORK/terraform/envs/$env/gate6_override.tf" <<'HCL'
# Written by gate6.sh at run time; never committed. Plans without AWS access.
terraform {
  backend "local" {}
}

provider "aws" {
  skip_credentials_validation = true
  skip_requesting_account_id  = true
  skip_metadata_api_check     = true
  skip_region_validation      = true
}

provider "aws" {
  alias                       = "us_east_1"
  skip_credentials_validation = true
  skip_requesting_account_id  = true
  skip_metadata_api_check     = true
  skip_region_validation      = true
}
HCL
  tf "$env" init -lockfile=readonly -no-color >/dev/null || fail "terraform init failed ($env)"
  tf "$env" validate -no-color || fail "terraform validate failed ($env)"
  tf "$env" plan -refresh=false -lock=false -no-color -var-file=terraform.tfvars.example -out=gate6.tfplan >/dev/null ||
    fail "terraform plan failed ($env)"
  tf "$env" show -json gate6.tfplan >"$OUT/$env.plan.json" || fail "terraform show -json failed ($env)"
done

echo '── gate 6 · 3/4 trivy config (HIGH, CRITICAL)'
for env in "${ENVS[@]}"; do
  rm -f "$WORK/terraform/envs/$env/gate6_override.tf"
  # No network: the scan uses the checks built into the pinned image, and
  # sends nothing to Aqua (the A.0-2 record: "Network: none at scan time").
  docker run --rm \
    --network none \
    -u "$(id -u):$(id -g)" \
    -e HOME=/cache \
    -v "$WORK/terraform:/src:ro" \
    -v "$WORK/trivy-cache:/cache" \
    "$TRIVY_IMAGE" config \
    --cache-dir /cache \
    --skip-check-update \
    --disable-telemetry \
    --skip-version-check \
    --severity HIGH,CRITICAL \
    --exit-code 1 \
    --tf-vars "/src/envs/$env/terraform.tfvars.example" \
    "/src/envs/$env" || fail "trivy found HIGH/CRITICAL misconfigurations ($env)"
done

echo '── gate 6 · 4/4 iac-policy (signer zone, open ingress, public S3)'
plans=()
for env in "${ENVS[@]}"; do plans+=("$OUT/$env.plan.json"); done
node "$ROOT/infrastructure/ci/iac-policy/check.mjs" "${plans[@]}" || fail 'iac-policy violations'

echo "gate 6 PASS — plans in $OUT"
