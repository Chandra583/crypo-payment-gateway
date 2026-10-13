# iac-policy — gate 6 policy-as-code

05-lld §2.4 gate 6: "Terraform plan checked for public-S3 / open-SG regressions; `signer` subnet rules are policy-as-code with a required second review (CODEOWNERS)." This directory is that gate: `gate6.sh` runs it end to end, and `check.mjs` is the policy.

## What fails

`check.mjs` reads `terraform show -json` plans (one per environment):

| Rule | Fails when |
|---|---|
| S1 | no subnet tagged `Zone = signer` exists, so the zone itself is missing |
| S2 | an `aws_route` targets a signer route table, a signer route table declares inline routes, or a signer subnet has no explicit route-table association |
| S3 | a signer subnet maps public IPs, or anything except the signer service and interface endpoints is placed in a signer subnet (hard-coded subnet IDs fail too) |
| S4 | the signer group gets a CIDR rule, an inline rule or a legacy `aws_security_group_rule`; inbound from anything but the `api`, `sweeper`, `payout` groups; outbound to anything but the endpoints group (443), Postgres (5432) or the S3 gateway endpoint (443); or any other group gets an egress path to it |
| S5 | there is no KMS interface endpoint with private DNS inside the signer subnets |
| S6 | the signer ECS service is missing or duplicated, leaves the signer subnets or group, or gets a public IP; or anything else uses the signer group |
| G1 | any ingress rule is open to `0.0.0.0/0` or `::/0` |
| G2 | an S3 bucket lacks a public-access block with all four flags true, or has a public ACL |

At plan time resource IDs are "known after apply", so links are traced through the plan's `configuration` references: `var.x` to the parent module's argument, `module.m.out` to the child's output, down to the resource. **A link it cannot trace is a violation** wherever a rule depends on it. That covers locals, data sources, root inputs and hard-coded IDs. It never passes what it could not see.

## Run it

```bash
infrastructure/ci/iac-policy/gate6.sh [plan-output-dir]   # the whole gate (Docker + Node 22)
node infrastructure/ci/iac-policy/check.mjs <plan.json>...  # the policy alone
node infrastructure/ci/iac-policy/check.mjs --json <plan.json>...
node --test infrastructure/ci/iac-policy/check.test.mjs     # its own tests, no Docker
```

`check.mjs` exits 0 on a pass, 1 on violations (blocks the merge) and 2 when it could not run. It never exits 0 when it could not look. `gate6.sh` exits non-zero on any failed step, a missing tool included.

`gate6.sh` runs four steps:
1. `terraform fmt -check`.
2. For dev, sandbox and prod: `init -lockfile=readonly`, `validate`, `plan`, `show -json`. These run on a scratch copy, with a run-time override (local backend, provider skip flags) and dummy AWS variables, so no cloud credential exists anywhere (RULES.md §12.1).
3. Trivy `config` at HIGH and CRITICAL.
4. `check.mjs` on the three plans.

Terraform and Trivy run from images pinned by tag and digest.

## Proven blocking (RULES.md §8.11)

`check.test.mjs` builds a minimal plan in the real `terraform show -json` shape. For each rule it applies one bad change, then asserts that rule (and only it) fails. Examples: a route on the signer table, a CIDR on the signer group, a fourth caller, a KMS endpoint in the app tier, a public IP on the signer service, open ingress, an unguarded bucket. It also runs the CLI on good, bad, malformed and missing input. CI runs these tests inside gate 6 itself, before the real plans.

## Changing a rule

Changing a rule changes gate 6, so it is a reviewed gate change (CODEOWNERS `/infrastructure/ci/`). The caller list `api`, `sweeper`, `payout` comes from 02-lld §9.1. Never widen a rule to get a plan green; fix the Terraform (RULES.md §4.4, §8.1).
