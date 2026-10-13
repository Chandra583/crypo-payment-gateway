# infrastructure/

How code is checked, built and deployed. Nothing here is product code, and nothing here is a pnpm workspace — CI runs these tools directly with `node`.

| Folder | What it is | Status |
|---|---|---|
| [`ci/bundle-scan/`](ci/bundle-scan/README.md) | Gate 4 — post-build client-bundle secret/env scanner | Live |
| [`ci/headers-check/`](ci/headers-check/README.md) | Gate 5 — security-header assertions on live responses | Live |
| [`ci/layout-check/`](ci/layout-check/README.md) | Repo-layout check ([ADR-0015](../docs/adr/0015-repo-layout-frontend-backend.md)) | Live (lint lane) |
| [`ci/iac-policy/`](ci/iac-policy/README.md) | Gate 6 — Terraform plan scan: Trivy + signer-zone policy-as-code | Live |
| [`terraform/`](terraform/README.md) | AWS baseline skeleton (dev/sandbox/prod); never applied by an agent | Skeleton (P1.T3.S1) |
| [`docker/`](docker/README.md) | Local compose with Postgres 16 + Redis 7; service images later | Live (local only) |

The workflow that runs these lives in `.github/workflows/ci.yml` (GitHub requires that location). Gate configs live at the repo root: `.semgrep.yml` (gate 3), `.gitleaks.toml` (gate 1), `renovate.json` (gate 2).

## What belongs here

Anything that provisions, builds, checks or deploys. Product code goes in `frontend/`, `backend/` or `packages/` ([ADR-0015](../docs/adr/0015-repo-layout-frontend-backend.md)).

## Run and test

```bash
node --test infrastructure/ci/bundle-scan/scan.test.mjs
node --test infrastructure/ci/headers-check/check.test.mjs
node --test infrastructure/ci/iac-policy/check.test.mjs
infrastructure/ci/iac-policy/gate6.sh                       # needs Docker
pnpm run build && node infrastructure/ci/bundle-scan/scan.mjs frontend/checkout frontend/dashboard frontend/admin
pnpm run build && node infrastructure/ci/headers-check/check.mjs
```

Never disable, skip or loosen a gate here to get green (RULES.md §4.4, §8.1).

## Owning design docs

- The six CI gates: `docs/design/05-lld-security-dashboard-ops.md` §2.4
- Deployment baseline: `docs/design/00-design-charter.md` §2.14
- Tool choices: `docs/CLAUDE_CODE_STACK.md`
