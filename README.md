# crypto-payment-gateway

Production-grade crypto payment gateway — disclosed short-dwell custody, per-payer deposit addresses, direct one-hop sweep to the merchant's own wallet. 6 EVM chains + TRON.

**Status: Phase 1 (Foundations) — monorepo scaffolded, no domain logic yet.** Phase 0 was approved 2026-10-08; P1.T1 landed the 20-workspace monorepo as health-endpoint-only skeletons. See [PHASES.md](PHASES.md) for the plan of record and `docs/design/` for the binding design package (charter → FIX-PLAN → DESIGN.md → LLDs). The six CI security gates still fail closed by design until P1.T4 implements them.

## Where to start reading

1. [CLAUDE.md](CLAUDE.md) — the AI/engineer operating document (hierarchy, restrictions, workflow).
2. [RULES.md](RULES.md) — the binding MUST/MUST NOT engineering policy (12 sections).
3. `docs/PRD.md` → `docs/ARCHITECTURE.md` — product and architecture orientation.
4. `docs/design/00-design-charter.md` — the pinned decisions everything else obeys.

## Repository map (today; target tree: docs/design/bootstrap/03-graph-os-core.md §72)

| Path | What it is |
|---|---|
| `apps/` | `api` (NestJS) + `checkout`, `dashboard`, `admin` (Next.js 15) — health endpoints only so far |
| `services/` | The 9 workers: `watcher-evm`, `watcher-tron`, `confirmator`, `sweeper`, `payout`, `webhook-dispatcher`, `billing`, `pricing`, `signer` — health endpoints only so far |
| `packages/` | Shared libs, still shells: `chain-adapter`, `ledger`, `shared`, `api-contract`, `auth`, `observability`, `config` |
| `CLAUDE.md`, `RULES.md` | Governance: operating doc + engineering policy |
| `.claude/rules/`, `.claude/settings.json` | Scoped rule condensations (pointers into RULES.md) + project-local permissions |
| `.github/workflows/ci.yml` | Six-gate CI; baseline lanes live, 4 security gates failing closed, gates 5-6 not yet implemented (05-lld §2.4) |
| `.github/CODEOWNERS` | Intended human reviewers for signer / ledger / migration / gate paths (RULES.md §11.5). **Not yet enforcing** — the handle is a placeholder and there is no remote; GitHub evaluates CODEOWNERS only on pull requests |
| `.env.example` | Placeholder-only env template, grouped per service |
| `PHASES.md` | Consolidated build plan / living tracker |
| `docs/` | Repo docs tree — summarize-and-point (02-bootstrap §19) |
| `docs/flow/` | Flow-diagram index: points at the 40-diagram atlas for flows that already exist, and holds the two authored in Mermaid (payment lifecycle, truth model). Carries the sync triggers |
| `docs/design/` | Vendored, authoritative design package + `teardown/` (verified teardown final + its verification report) |
| `docs/adr/` | Architecture decision records (decided + GD-bound stubs) |
| `docs/DECISION_LOG.md` | Live GD register — check here before assuming anything |

The original `gateway-design/` and `cryptrum/` source trees were removed in the post-approval curation of 2026-10-07 (R-1; operator-approved) — `docs/design/` is the copy of record, and everything removed is recoverable from git history (see `docs/INITIAL_AUDIT.md` §8).

## Commands

Node 22 LTS + pnpm via Corepack (pinned in `.nvmrc` / `package.json`; an out-of-range Node fails the install).

```bash
pnpm install --frozen-lockfile   # lockfile drift fails the build
pnpm run build                   # turbo, all 20 workspaces
pnpm run test                    # vitest, all workspaces
pnpm run lint                    # eslint
pnpm run typecheck               # tsc --noEmit
pnpm run format:check            # prettier
```

Every service serves `GET /v1/health`. Work on one workspace with `pnpm --filter @gateway/<name> run <script>`.

**CI is red on purpose.** The two baseline lanes (lint/typecheck, tests) are live. Of the six security gates, **four fail closed** (secret scan, dependency audit, SAST, bundle scan) and **two are not implemented at all** — gates 5 (headers/CSP) and 6 (IaC scan) have no job yet and are absent from `ci-gates-complete`'s `needs`. So the aggregator stays red until P1.T4 (and P1.T3 for the Terraform tree gate 6 needs). Never soften a gate to go green.

Phase 0 ended with `docs/BOOTSTRAP_REPORT.md` and its hard STOP; the operator approved it on **2026-10-08**, and implementation started at the DESIGN III.1 Foundations spine — nothing ahead of it.
