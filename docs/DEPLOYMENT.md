# DEPLOYMENT — Gateway

**Purpose:** the AWS reference deployment, environment separation, the CI/CD pipeline with its blocking gates, and the deploy/rollback discipline.

**Sources (authoritative):** `docs/design/00-design-charter.md` §2.14 (deployment baseline pin); `docs/design/01-hld.md` §8 (deployment view; inlined at DESIGN I.7); `docs/design/05-lld-security-dashboard-ops.md` §2.4 (CI/CD security gates); `docs/design/DESIGN.md` II.4.9 (migrations), II.6.3 (spec gates); `docs/design/bootstrap/02-project-bootstrap.md` §35.

**Supersession:** This doc summarizes; docs/design/ governs until an explicit supersession note appears here.

## Reference topology (charter §2.14; diagram DESIGN I.7 / 01-hld §8 — do not redraw)

ECS Fargate for all 13 services; RDS Postgres 16 multi-AZ (sync standby); ElastiCache Redis 7; CloudFront + WAF in front of `checkout`/`dashboard`/`api`; **`signer` in a private subnet with no NAT egress except the KMS VPC endpoint** (policy-as-code with CODEOWNERS second review — gate 6); Secrets Manager for runtime credentials (nothing baked into images or bundles); Terraform owns all infra; `admin` on its own origin behind SSO + hardware keys (exposure model = GD-48).

## Environments

`dev` → `staging/sandbox` → `prod` separation (charter §2.14). **Sandbox-on-testnets IS the permanent staging surface** (NFR-12; M14): same API, same webhook machinery, `pk_test_` keys, hard data partition, 7 testnets — plus a production-shaped stage for the DoD 21 load/perf run. Prod and sandbox use **separate master seeds** (02-lld §5.1).

## Pipeline (02-bootstrap §35)

GitHub Actions → **OIDC** (no long-lived cloud keys) → ECR → ECS rolling deploy. CI runs at minimum: install, lint, format, typecheck, unit + integration tests, then the **six blocking security gates** (05-lld §2.4 — live and un-skippable from Phase 0/1, wired to fail from day one):

1. Secret scanning (diffs + history; pre-commit locally).
2. Dependency/supply-chain audit (lockfile-only installs — `docs/DEPENDENCY_POLICY.md`; Renovate cadence).
3. SAST (semgrep-class: no dynamic SQL, no client-tree `process.env`, crypto-misuse).
4. **Post-build bundle scan** of every `checkout`/`dashboard` client artifact (non-allowlisted env vars, secret formats, entropy anomalies — the Cryptrum E13 lesson; a deliverable we write).
5. Headers/CSP integration test (nonce CSP, no `unsafe-inline`, HSTS, `frame-ancestors 'none'`, cookie attributes).
6. IaC scan + CODEOWNERS second review on signer-subnet rules.

Plus Spectral lint, OpenAPI breaking-change detection (additive-only in `/v1`), and changelog enforcement (DESIGN II.6.3); E2E on testnets nightly + pre-release. Agents may never weaken these gates (A.3-R4).

## Deploys, migrations, rollback

- Production deploys include health checks; rolling deploy with rollback = redeploy previous task definition; Terraform changes are plan-reviewed (IaC is the rollback record).
- **Migrations are expand/contract** (04-lld §7.4): expand (nullable/new + dual-write) → batch backfill → contract in a later release; **forward-only in shared environments** — rollback in prod means rolling code back onto the still-compatible expanded schema, never down-migrating. State-CHECK changes expand-first (`NOT VALID` → `VALIDATE`). Every migration gets CODEOWNERS human review (02 §34).
- Partition pre-creation is a scheduled job (3-months-ahead buffer + alarm), not a migration.
- Release gate: `docs/TEST_STRATEGY.md` (L1 + L2 green + last L3 drill passed); monitoring/alerting per `docs/OBSERVABILITY.md`; runbooks RB-01…RB-10 cover the operational failure modes.
- Never deploy: migrations on prod without review; anything touching signer policy or destination lifecycle without human review (02 §15/§20); smart-contract steps are n/a at MVP (02 §32).

## Branch/commit discipline (02 §34 — summary)

`main` protected; `feat/… fix/… chore/…`; never commit env files, keys/seeds (testnet seeds included), certs, cloud creds, mnemonics, DB passwords, merchant secrets; `.env.example` placeholders only. Pre-PR: tests, security review, diff + lockfile + migration + authz + financial-logic inspection — the last three under CODEOWNERS (signer, migrations, ledger paths at minimum).

## Repo-operational notes

- Phase-1 builds the Terraform env skeletons + module stubs and the OIDC pipeline lanes (P1.T3), and makes the six gates demonstrably fail on a deliberately-bad PR (P1 acceptance).
- **Landed (P1.T3.S1, 2026-10-13):** the skeleton is `infrastructure/terraform/` (modules + `envs/{dev,sandbox,prod}`; never applied by an agent; see its README for what is deliberately absent), gate 6 is `infrastructure/ci/iac-policy/gate6.sh`, and local Postgres 16 + Redis 7 is `infrastructure/docker/compose.yaml`. Open: account, region and state backend (GD-63); sandbox as its own environment vs the test half of prod (GD-62).
- The signer no-egress subnet is policy-as-code from day one (P1.T3.S1; NFR-11).
- Open items: GD-48 (admin exposure), GD-50 (pager vendor), GD-52 (observability stack), GD-53 (multi-region posture — see `docs/DISASTER_RECOVERY.md`). Live register: `docs/DECISION_LOG.md`.
