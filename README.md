# crypto-payment-gateway

Production-grade crypto payment gateway — disclosed short-dwell custody, per-payer deposit addresses, direct one-hop sweep to the merchant's own wallet. 6 EVM chains + TRON.

**Status: Phase 0 (repo bootstrap) — no product code yet.** See [PHASES.md](PHASES.md) for the plan of record and `docs/design/` for the binding design package (charter → FIX-PLAN → DESIGN.md → LLDs). The CI gates (`.github/workflows/ci.yml`) fail closed by design until Phase 1 implements them.

## Where to start reading

1. [CLAUDE.md](CLAUDE.md) — the AI/engineer operating document (hierarchy, restrictions, workflow).
2. [RULES.md](RULES.md) — the binding MUST/MUST NOT engineering policy (12 sections).
3. `docs/PRD.md` → `docs/ARCHITECTURE.md` — product and architecture orientation.
4. `docs/design/00-design-charter.md` — the pinned decisions everything else obeys.

## Repository map (today; target tree: docs/design/bootstrap/03-graph-os-core.md §72)

| Path | What it is |
|---|---|
| `CLAUDE.md`, `RULES.md` | Governance: operating doc + engineering policy |
| `.claude/rules/` | Scoped rule condensations (pointers into RULES.md) |
| `.github/workflows/ci.yml` | Six-gate CI skeleton, failing closed (05-lld §2.4) |
| `.env.example` | Placeholder-only env template, grouped per service |
| `PHASES.md` | Consolidated build plan / living tracker |
| `docs/` | Repo docs tree — summarize-and-point (02-bootstrap §19) |
| `docs/design/` | Vendored, authoritative design package + `teardown/` (verified teardown final + its verification report) |
| `docs/adr/` | Architecture decision records (decided + GD-bound stubs) |
| `docs/DECISION_LOG.md` | Live GD register — check here before assuming anything |

The original `gateway-design/` and `cryptrum/` source trees were removed in the post-approval curation of 2026-10-07 (R-1; operator-approved) — `docs/design/` is the copy of record, and everything removed is recoverable from git history (see `docs/INITIAL_AUDIT.md` §8).

Commands: none yet — the pnpm/Turborepo monorepo lands in Phase 1 (P1.T1.S1); this README gains real build/test commands in that PR.

Phase 0 ends with `docs/BOOTSTRAP_REPORT.md` and a hard STOP for operator approval; implementation then starts at the DESIGN III.1 Foundations spine — nothing ahead of it.
