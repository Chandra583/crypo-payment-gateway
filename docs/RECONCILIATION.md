# RECONCILIATION — Gateway

**Purpose:** the deterministic daily reconciliation system — queries (a)–(d), the independence principle that makes them trustworthy, the investigation path, and the failure-case map.

**Sources (authoritative):** `docs/design/04-lld-data-billing.md` §3.5 (queries, verbatim SQL there), §3.6 (settlement flow), §4.4 (rollups); `docs/design/DESIGN.md` II.4.5 (d-list), II.4.6 (metering truth), II.4.7 (requeue sweep); `docs/design/02-lld-chain.md` §11 (failure modes); `docs/design/bootstrap/04-graph-catalog-roles.md` §2.9 (graph 09), §2.19 (graph 26), §5.3 (independence principle); `docs/design/bootstrap/02-project-bootstrap.md` §10.

**Supersession:** This doc summarizes; docs/design/ governs until an explicit supersession note appears here.

## The four daily queries (04-lld §3.5 — run by `billing.rollup`; alert on any non-zero drift)

- **(a)** Merchant outstanding: AR balances (`ar.%` accounts) vs the dashboard "fees due" figures.
- **(b)** Ledger vs chain: `gas_wallet:{chain}` ledger balance vs **live on-chain balance** ± in-flight — a direct RPC read, not the event pipeline.
- **(c)** Accrual completeness: every settled payment beyond plan N has **exactly one** R2 `overage_fee_accrued` entry.
- **(d)** Rollup vs truth: `usage_rollups.settled_count` vs a `payments` recount per merchant/day (drift → repair per 04-lld §4.4).

Hourly `billing.rollup` recomputes whole days idempotently; Redis counters are rebuildable projections — **Postgres always wins** (DESIGN II.4.6). The exact SQL lives at 04-lld §3.5 — transcribe at implementation, do not re-derive.

## The independence principle (04-catalog §5.3 — binding design rule)

*Reconciliation must not depend solely on the pipeline that created the state, or the system agrees with its own corrupted data.* Made concrete on three axes: **(1) different data path** — chain-side checks read the RPC pool directly (balance reads, per-tx receipt/log re-fetch with the **second vendor mandatory**; explorers as cross-check only, 02-bootstrap §31), never the `chain.events` pipeline; **(2) different computation path** — (a)/(c)/(d) recompute from Postgres ground truth against derived surfaces; the metering Lua and the rollup recount are two independent implementations whose continuous differential test is (d); **(3) different vendor** — the two-vendor pool + consistency guard mean even detection never rests on a single external truth source. Merchant-side closure: `GET /v1/events` returns the exact delivered envelope bytes, so integrators can independently audit us. **The reconciliation subsystem has no write path into payment state at all** — it can only open investigations.

## Chain-side backstops

Watcher cursors + targeted backfill close detection gaps (02-lld §2.3–§2.4); the balance-check backstop catches contract-mediated transfers (II.1.2); orphaned/stray transfers land in the **manual-match queue** — a human attaches credit with full audit; heuristics never move money (II.1.3). `UNKNOWN` failures route to reconciliation or investigation, never to guesses (02-bootstrap §39).

## Investigation path (graphs 09 → 26)

Graph 09 classifies each run: MATCH ⇒ zero-drift day recorded (**14 consecutive zero-drift days gate GA — DoD 8**); MISMATCH/UNKNOWN ⇒ graph 26 investigation with mismatch classes `MISSING_INTERNAL / MISSING_ONCHAIN / AMOUNT / ASSET / CHAIN / RECIPIENT / STATE / DUPLICATE` (RECIPIENT additionally pages — it implies a signer-guard breach, I-2). Graph 26: internal evidence → direct RPC evidence (second vendor mandatory) → trace/logs → webhook evidence → timeline → root cause → financial-impact statement → independent verification → **human approval** → corrective action strictly as **R8/R9 postings under dual control** or audited manual-match attach → re-run graph 09. **Never automatically rewrite historical records** — enforcement is structural (append-only + REVOKE).

## Failure-case map (02-bootstrap §10 draft list → design mechanisms)

| Failure case | Mechanism (authority) |
|---|---|
| Missing tx / detection gap | Cursor + backfill re-scan (02-lld §2.3–2.4); query (b) surfaces the unexplained balance |
| Duplicate tx/event | Dedupe keys + job-ids (II.1.2/P-03); ledger partial-unique index |
| Orphaned tx (reorg) | Tombstone + re-credit; `chain_txs.status='orphaned'`; ledger compensation only (02-lld §4.4) |
| Wrong amount | Tolerance policy → `underpaid`/`overpaid` branch states (CR-16) |
| Wrong recipient/token/chain | Not credited (membership re-check; stray assets never auto-credited); wrong-chain sends observable via the all-EVM watch plane → manual match (II.1.2) |
| Partial/multi-tx payments | Accumulation to `expires_at + 15 min`, each tx independently final (II.1.3) |
| Webhook failure | Outbox + ladder + DLQ + redelivery; `GET /v1/events` backstop (II.3) |
| Worker crash | Resume-from-cursor / CAS replays / signer audit-vs-txid reconcile (02-lld §11.2) |
| Redis loss | Requeue sweep ≤10 min; counters rebuilt from rollups (II.4.7) |
| DB failover | RDS multi-AZ; idempotent reconnects; no-double-sweep drill (RB-09) |
| Settlement ambiguity | `sw_failed_operator` parks funds for ops — never auto-abandons (II.1.5 note 3) |

## Drills and gates

Redis-loss requeue sweep ≤10 min; RDS failover drill (RB-09) quarterly; **DoD 8**: reconciliations (a)–(d) zero-drift 14 consecutive days under alpha load gate GA. Billing enforcement (402s) only turns on after two weeks of clean (a)–(d) (DESIGN III.1 constraint 6).

## Repo-operational notes

- Reconciliation lands with billing rollups (Phase 4 per PHASES.md; queries transcribed from 04-lld §3.5).
- Graph 09/26 run per `docs/GRAPH_ENGINEERING.md` + `docs/workflows/` (sibling-owned docs).
- Open items: GD-32 (rollup granularity), GD-36 (read replica). Live register: `docs/DECISION_LOG.md`.
