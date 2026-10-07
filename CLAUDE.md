# CLAUDE.md — AI operating document (P0.T5.S1; 02-bootstrap §20)

Concise by design. Every session MUST read `RULES.md` and the relevant `docs/` + `docs/design/` sections before touching critical code. This file points; it does not duplicate.

## What this system is — and why it is critical

Gateway is the operator's own crypto payment gateway: server-to-server REST `/v1`, hosted checkout, payment links, invoices, and a WooCommerce plugin; payers pay native coin/USDT/USDC on 6 EVM chains + TRON; our own watchers detect deposits, a per-chain confirmation policy confirms them, and funds are **swept directly to the merchant's registered payout address in one hop**, gas re-billed at cost (DESIGN 0.1). The one architectural idea: **disclosed short-dwell custody — honesty as architecture** — published dwell SLO, no key export ever, no pooled fee balance, no secrets in bundles (DESIGN 0.2; charter §2.1). This is production financial infrastructure, not a CRUD app: a subtle bug can cause financial loss, security compromise, or incorrect settlement (02-bootstrap §13, §44). Act accordingly.

## Architecture summary

- **Postgres is truth, chain is events.** PostgreSQL 16 single source of truth with a double-entry append-only ledger; Redis 7 + BullMQ holds rebuildable projections and queues only (charter §2.4; DESIGN II.4.8).
- **Services (canonical names, verbatim — charter §2.5):** `api`, `checkout`, `dashboard`, `admin`, `watcher-evm` (×6), `watcher-tron`, `confirmator`, `sweeper`, `payout`, `signer`, `webhook-dispatcher`, `billing`, `pricing` + shared `postgres`, `redis`.
- **Stack (pinned, charter §2.4):** TypeScript monorepo (pnpm + Turborepo, Node 22), NestJS, Next.js 15, viem + TronWeb 6 behind `packages/chain-adapter`, OpenAPI 3.1 spec-first.
- **Payment states (verbatim, charter §2.7):** `created → pending → detected → confirming → confirmed → sweeping → settled`; branches `underpaid|overpaid|expired|failed`; TRON inserts `energy_provisioning`.
- `signer` is the sole key custodian, isolated in a no-egress subnet — never agent-reachable (charter §2.6; RULES.md §10.2).

## Repository structure

The definitive target tree is `docs/design/bootstrap/03-graph-os-core.md` §72. Today (Phase 0): governance files at root, `docs/` content tree, `.claude/rules/`, `.github/workflows/ci.yml`. `apps/`, `services/`, `packages/`, `migrations/`, `infrastructure/` land in Phase 1 (PHASES.md) — **no product code exists yet, and none may be written in Phase 0.**

## Commands

Placeholders until P1.T1.S1 lands the monorepo — there is nothing to build or test yet; the six CI gates fail closed by design (`.github/workflows/ci.yml`). From Phase 1: `pnpm install --frozen-lockfile`, `turbo run build | test | lint | typecheck`. Update this section in the same PR that lands the real tooling.

## Documentation hierarchy (02-bootstrap §41)

`CLAUDE.md → RULES.md → docs/design/ (charter supreme → FIX-PLAN → DESIGN.md → 01–05 LLDs) → docs/PRD.md → docs/ARCHITECTURE.md → domain docs → ADRs → implementation.`

The **vendored design package (`docs/design/`) sits between RULES.md and the domain docs** and stays authoritative until a repo doc explicitly supersedes a named section in its header (02-bootstrap §19). Repo docs summarize and point; they never fork design content. Conflict rules: security > convenience; financial safety > generic preference; decided architecture > assumption.

## Before modifying critical code (mandatory)

1. Read `RULES.md` (all of it once; the touched sections every time) + the matching `.claude/rules/*` file.
2. Read the owning design sections — the source-mapping table in 02-bootstrap §19 says which (e.g. payments → charter §2.7 + DESIGN II.1/II.2; ledger → 04-lld §3; signer → 02-lld §9).
3. Follow the 19-step workflow (02-bootstrap §33), incl. step 17's risk review against invariants I-1…I-12 (02-lld §11), posting rules R1–R9, and the RULES.md MUST list.

## Hard restrictions (by reference)

- **Financial rules:** RULES.md §2 — integer base units only, decimals only from `assets`, rates are records, `settled` written only by `confirmator`, append-only ledger, derived balances only. Plus the five Gateway additions (02-bootstrap §3): metering unit = one settled inbound payment; no pooled custodial fee balance ever; published dwell SLO; **no private-key export endpoint, ever**; suspension never blocks sweeps.
- **Blockchain rules:** RULES.md §3 — server-side detection only, frozen dedupe keys, CR-02a ChainKeys, `confirmed` never reverts, chain access only via `chain-adapter`.
- **Production restrictions:** RULES.md §12 + `.claude/rules/production.md` — agents never approve/deploy/broadcast; human gates per 03-graph-os-core §53.

**Never do automatically (02-bootstrap §15, §20; 01-stack A.3):** access production secrets, wallets, or `signer`/KMS; broadcast mainnet transactions; run migrations against production; change signer policy or payout destinations; disable/weaken tests, auth, validation, or CI gates; adopt a third-party tool without the A.0-2 gate + registry row; commit secrets (`.env.example` placeholders only). Agent-reachable credentials are **testnet-only** (RULES.md §10.1–§10.3).

## Graphs, agents, workflows

Graph usage policy, node contract, result states, and output standard: `docs/GRAPH_ENGINEERING.md` (+ `.claude/rules/graph.md`). Cost rule: multi-agent graphs only for the 03-graph §57 list — never for renames/typos. Role agents and hats: `docs/AGENT_ROLES.md`. Execution tracker: `PHASES.md` → `docs/IMPLEMENTATION_PLAN.md`.

## Uncertainty — never assume silently (02-bootstrap §40)

Hit an un-pinned question? Search `docs/DECISION_LOG.md` (the live GD register, GD-01…GD-59) first — it is almost certainly there with an owner, default, and needed-by date. Follow a pinned default; otherwise stop and escalate to the owner. New ambiguity = new GD row (+ ADR if architectural). `UNVERIFIABLE` is never recorded as done (PHASES.md §0). Blockers to keep surfacing: GD-56 (blocks mainnet alpha), GD-01 (blocks GA), GD-05/GD-10 (block Q1 exit).
