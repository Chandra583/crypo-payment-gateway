#!/usr/bin/env bash
# API contract gate — DESIGN II.6.3 / 03-lld §1.1 (a)–(b), §10.2; RULES.md §5.1.
# The same script runs in CI (.github/workflows/ci.yml, job api-contract) and on
# a laptop with Docker + Node 22.
#
#   1. Spectral lint of packages/api-contract/openapi.yaml with .spectral.yaml
#      (naming, operationIds, every error response is the Problem document).
#   2. Codegen drift: src/generated/schema.ts must equal a fresh generation.
#   3. Breaking-change detection with oasdiff against the base ref's spec:
#      /v1 is additive-only, so any BREAKING finding fails. A spec that did not
#      exist at the base is its first introduction and has nothing to break.
#   4. Changelog enforcement: a spec diff without a CHANGELOG.md diff fails.
#
# Any failure fails the gate, a missing tool included. Never loosen a step to
# get green (RULES.md §4.4, §8.1). Tools run from images pinned by tag AND
# digest (docs/DEPENDENCY_POLICY.md; the P1.T3.S1 "pinned images for local
# checks" ruling) — Spectral is deliberately NOT an npm devDependency: its CLI
# pulls a telemetry package and a dependency with an open high advisory, which
# gate 2 would reject (recorded in docs/DECISION_LOG.md).
#
# Usage: infrastructure/ci/api-contract/gate.sh <base-ref> [head-ref]
set -euo pipefail

SPECTRAL_IMAGE='stoplight/spectral:6.17.0@sha256:c8ffae6ee561b70e80402f1ea669e8b37c74fee48a3dbe2147b71359ed987239'
OASDIFF_IMAGE='tufin/oasdiff:v1.33.0@sha256:6263a96dd2ef0726c54e21fea9b8e1607eac4841add0079324b424c1f52b819c'

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
PKG="$ROOT/packages/api-contract"
BASE_REF="${1:?usage: gate.sh <base-ref> [head-ref]}"
HEAD_REF="${2:-HEAD}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

fail() {
  echo "::error::api-contract gate: $*" >&2
  exit 1
}
command -v docker >/dev/null || fail 'docker is required'
command -v node >/dev/null || fail 'node is required'
docker info >/dev/null 2>&1 || fail 'the docker daemon is not running'
[ -f "$PKG/openapi.yaml" ] || fail 'packages/api-contract/openapi.yaml is missing'

echo '── api-contract · 1/4 spectral lint'
# --network none: Spectral lints a local file with a local ruleset; nothing to
# fetch, and no path out (A.0-2 point 4, 2026-10-15; verified offline both ways).
docker run --rm --network none --platform linux/amd64 -v "$PKG:/work:ro" -w /work "$SPECTRAL_IMAGE" \
  lint --ruleset .spectral.yaml --fail-severity warn --format text openapi.yaml ||
  fail 'spectral found problems in openapi.yaml'

echo '── api-contract · 2/4 generated types match the spec'
(cd "$PKG" && node scripts/generate.mjs --check) || fail 'src/generated/schema.ts is out of date'

echo "── api-contract · 3/4 breaking-change detection vs $BASE_REF"
# An unknown base ref must fail, not read as "first introduction" and skip oasdiff.
git -C "$ROOT" rev-parse --verify --quiet "$BASE_REF^{commit}" >/dev/null ||
  fail "base ref $BASE_REF is not a commit in this checkout (fetch-depth too shallow?)"
if git -C "$ROOT" cat-file -e "$BASE_REF:packages/api-contract/openapi.yaml" 2>/dev/null; then
  git -C "$ROOT" show "$BASE_REF:packages/api-contract/openapi.yaml" >"$WORK/base.yaml"
  cp "$PKG/openapi.yaml" "$WORK/head.yaml"
  cp "$ROOT/infrastructure/ci/api-contract/oasdiff-severity.txt" "$WORK/severity.txt"
  # /v1 is additive-only. oasdiff rates some removals INFO (an optional response
  # property, an optional response header, an operationId); severity.txt raises
  # them to ERR so they fail too. Additive changes still pass.
  # --network none: oasdiff compares two local files (A.0-2 point 4, 2026-10-15).
  docker run --rm --network none --platform linux/amd64 -v "$WORK:/specs:ro" "$OASDIFF_IMAGE" \
    breaking /specs/base.yaml /specs/head.yaml --fail-on ERR --severity-levels /specs/severity.txt ||
    fail "breaking change in /v1 against $BASE_REF (additive-only, RULES.md §5.1)"
else
  echo "no openapi.yaml at $BASE_REF — first introduction, nothing to break"
fi

echo '── api-contract · 4/4 changelog enforcement'
node "$ROOT/infrastructure/ci/api-contract/check.mjs" "$BASE_REF" "$HEAD_REF" "$ROOT" || fail 'changelog rule'

echo 'api-contract gate PASS'
