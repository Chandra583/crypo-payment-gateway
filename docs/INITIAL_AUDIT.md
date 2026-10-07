# INITIAL_AUDIT.md — Design-package intake report (Phase 0, P0.T1.S2)

**Sources:** `docs/design/00-design-charter.md`; `docs/design/DESIGN.md` (Parts 0, IV.1, IV.3, Appendices A/B); `docs/design/FIX-PLAN.md`; `docs/design/bootstrap/02-project-bootstrap.md` §0, §19, §42 P1; `docs/design/bootstrap/03-graph-os-core.md` §72–§73; `docs/design/bootstrap/senior-review.md` (F1, G-F1, G-F10); `PHASES.md` §2.

Date: 2026-10-07. Author: BA1 (Governance & Security-Baseline Author); finalized 2026-10-07 by W2 (Docs Tree author, P0.T1.S2 close-out — formal grep record added in §6, F18 acceptance in §7; no substantive drift from the draft). This is the intake report mandated by 02-bootstrap §42 P1: the repository is greenfield, so the audit is an inventory of the vendored design package, its binding order, its frozen interfaces, its blockers, and the design→repo plan — plus the retired-literal grep transcript.

## 1. Asset inventory (`docs/design/`)

| File | One-line description |
|---|---|
| `00-design-charter.md` | Binding charter: pinned decisions §2.1–§2.15, role assignments, consistency rules (supreme within the package) |
| `01-hld.md` | HLD (Agent A): context/container/deployment views, trust zones, NFRs, tech rationale, risks R-1…R-10 |
| `02-lld-chain.md` | LLD-B: watchers, confirmator, sweeper, signer, derivation, reorg, nonce contract, invariants I-1…I-12 (§11) |
| `03-lld-api-integrations.md` | LLD-C: public API, idempotency, error catalog, checkout, webhook delivery, sandbox, WooCommerce plugin |
| `04-lld-data-billing.md` | LLD-D: 53-table registry + DDL, double-entry ledger + posting rules R1–R9, metering/billing, queues, caching, retention |
| `05-lld-security-dashboard-ops.md` | LLD-E: threat model, key zones, CI gates (§2.4), auth/RBAC/step-up, dashboard/admin IA, observability, runbooks RB-01…RB-10 |
| `DESIGN.md` | Master synthesis (Agent F): Parts 0–IV, GD register IV.1 (59 open + 6 closed), ID registry IV.3, Appendix A conflict records, Appendix B patch log |
| `DIAGRAMS.md` | Consolidated diagram set (index in DESIGN IV.4: 21 diagrams) |
| `FIX-PLAN.md` | Binding 2026-10-05 patch wave: pinned artifacts P-01…P-14 + per-file change lists FX1–FX4 |
| `bootstrap/01-stack-and-workflow.md` | Claude Code stack authority: tool audit procedure (A.0–A.2), AI-safety rules A.3 R1–R8, delivery workflow, org chart |
| `bootstrap/02-project-bootstrap.md` | Bootstrap manual (44 sections, binding): governance files, §19 docs tree, §42 phases P1–P8, deviations appendix |
| `bootstrap/03-graph-os-core.md` | Graph Engineering OS core: principles, node contract, result states, human gates §53, §72 target tree, §73 unified 18-step order |
| `bootstrap/04-graph-catalog-roles.md` | Graph catalog (workflow shapes) + agent-role registry §4 |
| `bootstrap/senior-review.md` | Senior-review record 2026-10-05: findings F1/G-F1…G-F10, drift fixes, APPROVED-WITH-EDITS verdict |
| `bootstrap/inputs/bootstrap-original.md` | Operator's original bootstrap draft, preserved verbatim for audit (historical; pruned 2026-10-07 — §8) |
| `bootstrap/inputs/graph-os-original.md` | Operator's original Graph OS paste, preserved verbatim (historical; pruned 2026-10-07 — §8) |
| `bootstrap/inputs/stack-tree.txt` | Operator's proposed tool-stack tree, verbatim input (historical; pruned 2026-10-07 — §8) |
| `bootstrap/inputs/workflow.txt` | Operator's proposed workflow paste, verbatim input (historical; pruned 2026-10-07 — §8) |
| `teardown/synthesis-final.md` | Cryptrum competitor teardown ("T §n" citations resolve here): build-equivalent spec §12, Adopt/Adapt/Avoid §13 |

## 2. Binding / authority order

Per 02-bootstrap §41 and 03-graph-os-core §3 (identical chains; confirmed by 01-stack A.3 R7):

`CLAUDE.md → RULES.md → docs/design/ (charter supreme → FIX-PLAN → DESIGN.md → 01–05 LLDs) → docs/PRD.md → docs/ARCHITECTURE.md → domain docs → ADRs → graph workflows → implementation → test/evidence.`

Repo docs **summarize and point**; they never fork the design package. The package stays authoritative until a repo doc's header explicitly declares supersession of a named section (02-bootstrap §19 rule). Conflict rules: security > convenience; financial safety > generic preference; decided architecture > assumption; record disagreement via GD register/ADR, never silent divergence (charter §0).

## 3. Frozen-interface list and owners (DESIGN.md Part 0 §0.4)

Interface ownership per charter §5.4; the frozen surfaces as DESIGN 0.4 maps them:

| Owner | Frozen interfaces | Deep-detail location |
|---|---|---|
| Orchestrator (charter) | All §2 pins: services, states, webhook contract, API conventions, ID prefixes, billing model, security + deployment baselines | `00-design-charter.md` §2 |
| B (chain) | `signer` API + policy guards + refusal enum (P-06), chain-event schema, `ChainAdapter` TS interface, nonce contract, `sweeps.finality` payload (P-01), `gas_cost` DTO (CR-09) | `02-lld-chain.md` §1.2, §2.6, §6.7a, §7.3, §9 (end-of-file freeze note) |
| C (API) | Public API `/v1` + HMAC canonical string, webhook contract & payloads, checkout session, closed 20-slug error catalog (P-02), plugin contract | `03-lld-api-integrations.md` §2–§6; DESIGN II.2–II.3 |
| D (data) | Table registry (53 tables), DDL, ledger accounts + posting rules R1–R9, queue names, counter keys | `04-lld-data-billing.md` §0–§5 |
| E (security/ops) | Session/auth contract, step-up + destination lifecycle, RBAC matrix, audit taxonomy, SLO/alert definitions | `05-lld-security-dashboard-ops.md` §2–§8 |

Changes to any frozen interface go through the DESIGN 0.4 owner mapping and update DESIGN Appendix A (02-bootstrap §41 addition).

## 4. Current blockers

| Item | What it is | Blocks |
|---|---|---|
| **GD-56** | Seed-DR & KMS regional-outage posture (KMS-durability-only vs multi-region replication vs sharded offline backup); leadership + B sign-off; = human gate G3 | **First mainnet alpha** (DESIGN IV.1; 03-graph-os-core §53; ADR-0010 stub) |
| **GD-01** | Operating jurisdiction + licensing posture for disclosed short-dwell custody (counsel; teardown §10.6 question set) | **Mainnet GA**; counsel's written OK (GD-01 partial) additionally gates the Q2-exit alpha (P-13c) |
| **GD-05** | RPC vendor pair per chain (pricing, SLA, archive); procurement shortlist, owner B + A | **Q1 exit** (testnet chain spine needs real vendors); ADR-0009 stub |
| **GD-10** | Canonical USDT/USDC contract addresses + decimals per chain incl. testnet equivalents; owner B + D | **Testnet E2E / Q1 exit** (asset catalog seed) |

All four are surfaced in every phase report until closed (02-bootstrap §12; PHASES.md Phase 1 entry criteria chase GD-05/GD-10 as O1/O2).

## 5. Design→repo plan

The repository is built by transcription, not invention: the target tree is 03-graph-os-core §72 (4 `apps/` + 9 `services/` incl. the isolated `signer`, shared `packages/` incl. `chain-adapter`/`ledger`/`api-contract`, `migrations/`, `tests/` lanes, `infrastructure/`, `integrations/woocommerce/`, and `docs/` carrying the 30-row 02-bootstrap §19 tree with the vendored `docs/design/` package). Execution order is `PHASES.md`: Phase 0 (this bootstrap — governance, docs tree, ADRs, graph OS; **no product code**; ends in a hard STOP for operator approval) then Phases 1–7 following the DESIGN III.1 dependency spine (`F→S→W→CFM→SW→TR`), with the six 05-lld §2.4 CI gates blocking from day one and Phase 1 (Foundations) delivering monorepo + schema + ledger core + posting library before any payment feature.

## 6. Retired-literal grep transcript

Run 2026-10-07 over the whole of `docs/design/` (recursive, incl. `bootstrap/`, `bootstrap/inputs/`, `teardown/`). Precedent: senior-review F1 (the `'timeout'` expiry literal) and G-F1 (the `§3.7` citation drift), both fixed 2026-10-05 before vendoring. Classification legend — **expected-historical**: FIX-PLAN quotes-by-design, `inputs/` verbatim pastes, DESIGN Appendix A conflict records, senior-review/amendment-log records; **unexpected**: a live use of a retired literal (would be a finding).

| Pattern | Hits | Classification |
|---|---|---|
| `wh_evt_` | FIX-PLAN.md:47 (FX3 retire instruction); senior-review.md:182 (G-F10 zero-hit sweep record) | All expected-historical |
| `billing.gas` | FIX-PLAN.md:43 (CR-09 removal instruction); senior-review.md:182 (sweep record) | All expected-historical |
| `merchant_payout_addresses` | FIX-PLAN.md:43 (CR-07); senior-review.md:182; DESIGN.md:1030 + 1730 (Appendix A / addendum rename records: "`payout_destinations` is canonical") | All expected-historical |
| `watch_addresses` | FIX-PLAN.md:43 (CR-18/19); DESIGN.md:1030 + 1776–1778 (CR-19 conflict record: folded into `deposit_addresses`) | All expected-historical |
| `secret_hash` | FIX-PLAN.md:47 (CR-03); DESIGN.md:1714 (Appendix A record: `secret_enc`+`dek_id` win) | All expected-historical |
| `pay:{payment_id}:sweep` | FIX-PLAN.md:15 (P-03 removal instruction); senior-review.md:182 (sweep record) | All expected-historical |
| `'timeout'` expiry literal | 04-lld §2.2 amendment log (line 9) + DDL comment (line 210, notes the retirement — live CHECK is `('window_elapsed','canceled')`); 02-bootstrap §4 resolution note; senior-review F1 records (lines 15/34/97); DESIGN.md:1825 (Appendix B V-wave bullet). Note: 04-lld line 755 `'timeout'` is the **unrelated** webhook-delivery `outcome` enum, explicitly cleared by senior-review F1 | All expected-historical; no live `expiry_reason` use of `'timeout'` |
| stale `§3.7` reconciliation citations | senior-review.md (G-F1/G-F9 fix records ×5); amendment logs in 02-bootstrap:11, 03-graph-os-core:7, 04-catalog:6 + :461 (all record the fix to §3.5); teardown:66 ("Agent 2 §3.7" — a teardown-internal citation, different document, not the drift class) | All expected-historical; zero live stale citations |

**Unexpected hits: none.** No design file was modified by this audit.

**Verdict: CLEAN.**

**Formal record (P0.T1.S2):** T1.S2 retired-literal grep run 2026-10-07 by orchestrator — clean (hits only in instruction-text/historical-record classes); known F18 miscitation (03-graph-os-core §43 INV16 cites 04-lld §4.6, actual §4.7) accepted as recorded.

## 7. Residual notes

- The one real design bug of this class (`expiry_reason` `'timeout'`) was found and fixed by the 2026-10-05 senior review before vendoring; the vendored package is consistent (`window_elapsed | canceled` everywhere live).
- **Known miscitation F18, accepted (not a literal-class finding):** `03-graph-os-core.md` §43 INV16 ("suspension never blocks sweeps") cites `04-lld §4.6`; the dunning/suspension rule actually lives at **04-lld §4.7** (§4.6 is the timezone policy). The invariant's substance is correct and matches DESIGN II.4.6 (Rule 4); the design package is not modified by this audit — carried here as the correction of record.
- Register size: 59 open + 6 closed = 65 GD entries (GD-01…GD-59; DESIGN IV.1). The live copy lands in `docs/DECISION_LOG.md` (P0.T7.S2, authored by a sibling agent).
- Procurement list carried forward per 02-bootstrap §11: GD-03 (IDV), GD-05 (RPC pair), GD-59 (price-feed vendor).

## 8. Post-bootstrap curation (2026-10-07)

Executed after the Phase-0 report was issued, on explicit operator authorization ("arrange the folder structure in correct order and delete what we don't need — we push important only to GitHub"). No design file was edited; `docs/design/` remains the frozen copy of record. **Everything removed is recoverable from git history** (pre-curation tip `6bdf1b7`; last-present revision for every removed path is the parent of its removal commit).

**Removed:**

- `gateway-design/` (18 files) — finding R-1 executed in commit `c9c2a3b`. Verified first by full recursive diff: all 18 files byte-identical to `docs/design/`; the only delta was `docs/design/teardown/`, which exists only in the copy of record.
- `cryptrum/` (9 of 10 files) — commit `abcfe0b`. Intermediate teardown research: `00-brief.md`, per-agent working files `01`–`06`, and the superseded draft `synthesis.md`. The verified final (`synthesis-final.md`) was already vendored byte-identical at `docs/design/teardown/synthesis-final.md` (P0.T1.S1), so every live "T §n" citation still resolves.
- `docs/design/bootstrap/inputs/` (4 files) — commit `abcfe0b`. The operator's verbatim pasted drafts (`bootstrap-original.md`, `graph-os-original.md`, `stack-tree.txt`, `workflow.txt`), superseded by the adapted bootstrap files `01`–`04` whose deviations appendices record every change made to them.

**Preserved (moved):** `cryptrum/verification-report.md` → `docs/design/teardown/verification-report.md` (commit `abcfe0b`) — the verification record backing the teardown final; `docs/design/teardown/` now holds the verified final plus its verification report.

**Recorded deviation (no design edit):** 03-graph-os-core §72's vendoring comment describes `docs/design/` as including the `inputs/` set, and §1 above inventoried it at intake. This pruning is an operator-directed deviation from that comment, recorded here rather than by editing the frozen package; frozen-file references to `bootstrap/inputs/…` and `gateway-design/…` (provenance lines, senior-review/amendment records, §72 comment) are retained untouched as historical provenance and no longer resolve to checked-out paths — resolve them against git history at `6bdf1b7`.

**Reference sweep:** living docs (`README.md`, `PHASES.md`, `docs/BOOTSTRAP_REPORT.md`, this file) updated to point at surviving paths in the commit that introduces this section; `CLAUDE.md`, `RULES.md`, `.claude/rules/*`, `.github/`, `docs/adr/`, `docs/workflows/` and the remaining `docs/*.md` had no references to removed paths. The §6 grep-transcript wording ("incl. `bootstrap/inputs/`") and the checked P0.T1.S1 task text in PHASES.md describe completed runs/operations and are deliberately left verbatim as execution records.

**Push-readiness finding (pre-existing, outside curation scope — requires human review):** `docs/adr/0010-seed-dr-kms-outage.md` exists on disk, is referenced by DISASTER_RECOVERY.md, WALLET_SECURITY.md, DECISION_LOG.md, BOOTSTRAP_REPORT.md §17/§19 and ADR-0007, but has **never been committed**: the `.gitignore` blanket guard `*seed*` (line 26) silently excludes it, so it is absent from history and would be absent from any push (the committed ADR set is 13 files, not the reported 14). The file is a secret-free governance stub — exactly the class the `.gitignore` NOTE anticipates. Per that NOTE, the fix is an explicit, human-reviewed re-include rule (`!docs/adr/0010-seed-dr-kms-outage.md`) followed by `git add`; not applied here because `.gitignore` is the P0.T4 security baseline and its own policy requires human review for any `!` rule.
