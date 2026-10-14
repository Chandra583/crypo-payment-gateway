# infrastructure/terraform — the AWS baseline (P1.T3.S1)

Skeleton only: **nothing here has been applied**, and nothing is applied by an agent, ever (RULES.md §12.7). Every ECS service has `desired_count = 0` and a placeholder image. What this tree does today is give gate 6 something real to check: the signer's no-egress zone, written as Terraform and enforced on every PR.

## Layout

| Path | What it is |
|---|---|
| `modules/network/` | VPC, two AZs × four tiers (public · app · data · signer), NAT, route tables, VPC endpoints, one security group per service |
| `modules/ecs/` | Fargate cluster; 17 app-zone service stubs (`watcher-evm` once per EVM chain) plus the **signer as its own resource** |
| `modules/rds/` | Postgres 16, multi-AZ, encrypted, private, 35-day PITR window, IAM auth, master password held by RDS in Secrets Manager |
| `modules/elasticache/` | Redis 7, multi-AZ, encrypted at rest and in transit, `noeviction`, no snapshots (rebuildable) |
| `modules/edge/` | Internal ALB reached only through a CloudFront VPC origin; CloudFront + WAF for checkout, dashboard and api |
| `modules/stack/` | Wires the five modules together, so the environments differ only in inputs |
| `envs/{dev,sandbox,prod}/` | Root modules: providers, exact version pins, partial S3 backend, `terraform.tfvars.example`, committed `.terraform.lock.hcl` |

## The signer zone (charter §2.14; 01-hld.md §9; 02-lld §9)

- Signer subnets have a route table with **no routes**: no NAT, no IGW. AWS APIs are reached only through VPC endpoints: KMS (the one the charter names), plus ECR, Logs and the S3 gateway for task boot. The exact endpoint set is on the DECISION_LOG verify list.
- The signer group accepts its mTLS port only from the `api`, `sweeper` and `payout` groups (02-lld §9.1). Each rule is written out literally so the plan names every caller.
- It may send only to the endpoints group (443), Postgres (5432, restricted role, 02-lld §9.2) and the S3 gateway endpoint (443).
- The signer ECS service runs only in the signer subnets, on the signer group, with no public IP. Nothing else may use either.

`infrastructure/ci/iac-policy` enforces every one of these on the plan (gate 6, rules S1–S6). CODEOWNERS covers this directory and the checker.

## Deliberately not here yet

| Missing | Why |
|---|---|
| KMS seed key | Whether it is multi-Region is fixed at creation, and that is GD-56's choice |
| Account, region, state bucket | Open decision (docs/DECISION_LOG.md); `backend "s3" {}` takes values at init |
| Domain and certificates | GD-04; hostnames and certificate ARNs are placeholders |
| admin exposure | GD-48 (VPN-only vs IdP proxy + IP allowlist); admin has no public distribution |
| App-zone egress allow-list | 01-hld.md §9 note 5 and GD-37; app groups may send HTTPS anywhere via NAT for now |
| Endpoint policies, DNS Firewall | GD-65. Every VPC endpoint in the signer's reach has the default full-access policy, and the VPC resolver is open, so a compromised signer could write to another account's S3 bucket or tunnel data through DNS. Restricting them changes the signer zone, so it waits for an operator ruling. **Must land before the first apply** |
| Task roles, log groups, images, target groups, Redis AUTH | Arrive with each service's phase |
| OIDC deploy pipeline | P1.T3.S2 |

## Checks

```bash
infrastructure/ci/iac-policy/gate6.sh            # what CI runs: fmt, validate, plan ×3, Trivy, iac-policy
node --test infrastructure/ci/iac-policy/        # the policy checker's own tests (no Docker needed)
```

`gate6.sh` needs Docker and Node 22 and nothing else: Terraform and Trivy run from pinned images, and the plans use no AWS credentials.

Trivy exceptions are written inline, next to the resource, with the reason on the same line (`#trivy:ignore:<id> <reason>`). Today there is one: app-zone HTTPS egress via NAT (`AVD-AWS-0104`). Public-S3 and open-ingress findings are never excepted.

## Updating the provider lockfiles

A Terraform or provider bump is a standalone PR (docs/DEPENDENCY_POLICY.md §1, §5). After changing `versions.tf` in all three environments, regenerate each lockfile for the platforms CI and laptops use:

```bash
for env in dev sandbox prod; do
  docker run --rm -v "$PWD/infrastructure/terraform:/tf" -w "/tf/envs/$env" \
    hashicorp/terraform:1.16.5 providers lock \
    -platform=linux_amd64 -platform=linux_arm64 -platform=darwin_amd64 -platform=darwin_arm64
done
```

Review the lockfile diff like any other (RULES.md §11.6).
