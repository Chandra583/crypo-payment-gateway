# crypto-payment-gateway

Production-grade crypto payment gateway — disclosed short-dwell custody, per-payer deposit addresses, direct one-hop sweep to the merchant's own wallet. 6 EVM chains + TRON.

**Status: Phase 1 (Foundations) — monorepo scaffolded, no domain logic yet.** Phase 0 was approved 2026-10-08; P1.T1 landed the 20-workspace monorepo as health-endpoint-only skeletons, and P1.T2 filled `packages/shared` with the canonical vocabulary. See [PHASES.md](PHASES.md) for the plan of record and `docs/design/` for the binding design package (charter → FIX-PLAN → DESIGN.md → LLDs).

## Where to start reading

1. [CLAUDE.md](CLAUDE.md) — the AI/engineer operating document (hierarchy, restrictions, workflow).
2. [RULES.md](RULES.md) — the binding MUST/MUST NOT engineering policy (12 sections).
3. `docs/PRD.md` → `docs/ARCHITECTURE.md` — product and architecture orientation.
4. `docs/design/00-design-charter.md` — the pinned decisions everything else obeys.

## Repository layout

Definitive tree: [docs/adr/0015-repo-layout-frontend-backend.md](docs/adr/0015-repo-layout-frontend-backend.md). It supersedes the directory layout of `docs/design/bootstrap/03-graph-os-core.md` §72, and its mapping table translates the old directory paths you will meet in the frozen design docs.

```text
frontend/         Browser-facing Next.js apps: checkout, dashboard, admin
backend/          Server-side NestJS deployables: api + the 9 workers (watchers, confirmator, sweeper, payout, signer, …)
packages/         Shared libraries, never deployed alone: chain-adapter, ledger, shared, api-contract, auth, observability, config
infrastructure/   How code is checked, built and deployed: ci/ today; terraform/ and docker/ arrive with P1.T3
docs/             Repo docs (summarize-and-point), the frozen design package in docs/design/, ADRs, flow diagrams
.github/          CI workflow (the six security gates + baseline lanes) and CODEOWNERS
.claude/          Scoped agent rules (pointers into RULES.md) and project-local permissions
```

Each zone has its own README, and so does every workspace in it.

Root files: `CLAUDE.md` + `RULES.md` (governance), `PHASES.md` (build plan / tracker), `.env.example` (placeholders only, grouped per service), `pnpm-workspace.yaml` / `turbo.json` / `package.json` (monorepo), `.semgrep.yml` / `.gitleaks.toml` / `renovate.json` (gate configs).

Folders that arrive with later tasks (documented, not created yet): `backend/migrations/` (P1.T5), `tests/` (cross-cutting E2E, drills, load), `integrations/woocommerce/` (P6.T6).

## Where does new code go?

| If the code… | Put it in | Example |
|---|---|---|
| runs in, or serves, a browser UI | `frontend/<canonical-name>/` | checkout page states, dashboard screens |
| runs as a server process or owns server data | `backend/<canonical-name>/` | a confirmator policy, a webhook delivery worker, migrations |
| is imported by more than one workspace | `packages/<name>/` | the state enums in `packages/shared` |
| provisions, builds, checks or deploys | `infrastructure/` | a CI checker, Terraform modules, Dockerfiles |

Folder names are the canonical service names from charter §2.5, verbatim. `frontend/*` and `backend/*` never depend on each other; code both need goes in `packages/`. CI enforces the layout (`infrastructure/ci/layout-check`).

## Quick start

Node 22 LTS + pnpm via Corepack (pinned in `.nvmrc` / `package.json`; an out-of-range Node fails the install).

```bash
nvm use                          # Node 22 from .nvmrc
corepack enable pnpm             # pnpm version from package.json
pnpm install --frozen-lockfile   # lockfile drift fails the build
pnpm run build                   # turbo, all 20 workspaces
pnpm run test                    # vitest, all workspaces
pnpm run lint                    # eslint
pnpm run typecheck               # tsc --noEmit
pnpm run format:check            # prettier
```

Work on one workspace with `pnpm --filter @gateway/<name> run <script>`, for example `pnpm --filter @gateway/checkout run dev`. Every service serves `GET /v1/health`.

**CI is red on purpose.** The two baseline lanes (lint/typecheck, tests) are live, and five of the six security gates are implemented and fail closed on real findings (secret scan, dependency audit, SAST, bundle scan, headers/CSP). Gate 6 (IaC scan) is a fail-closed placeholder until P1.T3 lands `infrastructure/terraform/`, and the Spectral / OpenAPI / changelog job is one until P1.T7 lands `openapi.yaml`. So `ci-gates-complete` stays red until then. Never soften a gate to go green.

The original `gateway-design/` and `cryptrum/` source trees were removed in the post-approval curation of 2026-10-07 (R-1; operator-approved) — `docs/design/` is the copy of record, and everything removed is recoverable from git history (see `docs/INITIAL_AUDIT.md` §8).
