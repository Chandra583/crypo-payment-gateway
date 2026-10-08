# Truth model — what is authoritative, what is derived

**Sources (authoritative):** `docs/design/00-design-charter.md` §2.4 (PostgreSQL 16 as single source of truth; Redis 7 + BullMQ); `docs/design/DESIGN.md` **§1.4** principle 3 (the pinned statement, quoted in note 1 — the heading reads "1.4", though Part I is often cited as "I"); `DESIGN.md` **II.4.3** (the append-only + COMMIT-time balance trigger sentence) and II.4.4 (money rules, chart of accounts); `DESIGN.md` II.4.5 (posting rules R1–R9 and the ledger invariants); `DESIGN.md` II.4.7 (queue topology — **frozen** names, incl. the per-chain `chain.events.{chain_id}` split that CR-08 makes load-bearing); `DESIGN.md` II.4.8 (caching rules, the never-cached list, the binding rule of thumb); `docs/design/04-lld-data-billing.md` §3.4 (the five invariants, incl. the COMMIT-time balance trigger); `RULES.md` §2.6–§2.8, §6.1–§6.4.

**Companion docs — read them first for facts.** `docs/DATABASE.md` and `docs/LEDGER.md` are the prose owners of this material under the §19 docs tree: `DATABASE.md` already states *"PostgreSQL 16 is the only durable truth; Redis is always a rebuildable projection"*, and `LEDGER.md` already carries the money rules, R1–R9, the COMMIT-time balanced trigger and derived-balances-only. **This file is their diagram, not a replacement.**

**Why this file exists.** No diagram in the package *is* a truth model. The nearest is atlas **#39** (reconciliation), which already labels authority across all three stores — `SRC1 "Internal truth: Postgres"`, `SRC2 "Chain truth: RPC pool DIRECT reads"`, `SRC3 "Projections: Redis meters (rebuildable, never authoritative)"` — but it does so *in service of the reconciliation run*, not as a standing model. Atlas #27 (`04-lld` §3.6) is a settlement **sequence**. So this is authored rather than pointed at, and copies neither (RULES §1.8).

> **Note on #39's `SRC2`.** It calls direct RPC reads "Chain truth", which reads against note 1's "chains are never the source of truth". They reconcile: principle 3 is scoped *"never live-read **in business logic**"*, and reconciliation is not business logic — it is the out-of-band check that compares Postgres against the chain. The distinction is worth keeping in view because it is the one place a direct chain read is legitimate.

> **Styling disclosure (charter §3).** §3 reserves dashed boxes for *phase-2 / optional / external-partner* components. Nothing here is phase-2, so the dashed treatment below is **repurposed** to mean "rebuildable projection, not authoritative" — stated here so it cannot be mistaken for the §3 meaning. The atlas header broadens the convention to "phase-2 / gated / dormant / unknown", which this does not fit either; treat the legend as local to this file.

```mermaid
flowchart TB
    subgraph CHAINS["Chains - the source of EVENTS, never of truth"]
        BLK["Blocks, logs and receipts - 6 EVM + TRON"]
    end

    subgraph INGEST["Ingestion - the only chain readers"]
        WEV["watcher-evm (one deployment per chain)"]
        WTR["watcher-tron"]
    end

    subgraph PG["postgres 16 - THE single source of truth"]
        STATE["payment / sweep / payout state"]
        CHAINTX["chain_txs - observed credits, frozen dedupe keys"]
        CURSOR["chain_cursors - monotonic finalized cursors"]
        LEDGER["ledger_entries - APPEND-ONLY, R1-R9 only"]
        ACCTS["ledger_accounts - chart of accounts"]
        OUTBOX["events + webhook_outbox"]
        SESS["sessions - never in redis"]
    end

    subgraph RD["redis 7 - rebuildable projections ONLY"]
        QUEUES["BullMQ queues - chain.events.{chain_id} per chain, sweeps, sweeps.finality, webhooks.deliver"]
        COUNTERS["meter counters - daily, rebuildable from rollups"]
        SNAPS["cacheable snapshots - plan/subscription, catalog, quotes, key auth, meter counters, idempotency"]
    end

    NEVER["NEVER CACHED: ledger balances, any AR or credit position gating an action, money-decision state reads, payout_destinations, webhook secrets, KYB and suspension gates, anything feeding R1-R9"]

    DERIVED["Balances = SUM() over ledger_entries - no balance column exists anywhere"]

    BLK --> WEV
    BLK --> WTR
    WEV -->|"ingest and persist"| CHAINTX
    WTR -->|"ingest and persist"| CHAINTX
    WEV --> CURSOR
    WTR --> CURSOR
    CHAINTX --> STATE
    STATE -->|"same transaction as the state change"| OUTBOX
    STATE -->|"R1-R9, same transaction as the trigger"| LEDGER
    LEDGER --- ACCTS
    LEDGER ==> DERIVED

    WEV -.->|"enqueue - an accelerator, not a record"| QUEUES
    WTR -.->|"enqueue"| QUEUES
    STATE -.-> SNAPS
    LEDGER -.-> COUNTERS

    RD -.->|"on loss: reconciler re-enqueues open work, counters rebuilt from rollups"| PG
    NEVER -.-> RD

    classDef truth fill:#e8f5e9,stroke:#2e7d32,stroke-width:3px
    classDef projection fill:#f3f3f3,stroke:#888,stroke-dasharray:4 4
    classDef events fill:#e3f2fd,stroke:#1565c0
    classDef prohibition fill:#ffebee,stroke:#c62828,stroke-width:2px
    class STATE,CHAINTX,CURSOR,LEDGER,ACCTS,OUTBOX,SESS truth
    class QUEUES,COUNTERS,SNAPS projection
    class BLK events
    class NEVER,DERIVED prohibition
```

## Notes (keyed to node IDs)

1. **The pinned statement**, `DESIGN.md` §1.4 principle 3 (`DESIGN.md:117`), verbatim: *"**Postgres is the source of truth; the chain is the source of events** — chain facts are ingested, never live-read in business logic; queues/caches are rebuildable projections."* Everything else on this page is a consequence of that sentence.

2. **`BLK` — chains are events, not truth.** Business logic never live-reads a chain. Facts arrive only through `WEV`/`WTR`, are persisted to `CHAINTX`, and are read from Postgres thereafter. Block explorers and MCP servers are dev-only cross-checks and never a production dependency or a recorded verification path (`RULES` §3.9).

3. **`WEV` is one codebase, six deployments** — per-chain by config, not six codebases (NFR-10). Each credit is recorded under exactly one frozen dedupe key with at-most-once ledger effect (`RULES` §3.7).

4. **`CURSOR` — monotonic.** Finalized cursors never move backwards (`RULES` §3.15, invariant I-10). Consumers order chain events by `(block.number, log_index)` within a chain, never by arrival time (`RULES` §3.18) — which is precisely why the queue is an accelerator and not a record.

5. **`LEDGER` — append-only, and the only ways money appears.** R1–R9 (II.4.5) are exhaustive; there is no tenth way. No UPDATE, no DELETE — enforced by role `REVOKE` plus a trigger. Corrections post as **R9 reversals** under a new `txn_group_id` with `reversal_of` set, which makes the audit trail self-describing (04-lld §3.4 invariant 2; `RULES` §2.6).

6. **Balanced at COMMIT, per group *per unit*.** A `DEFERRABLE INITIALLY DEFERRED` constraint trigger re-checks every `txn_group_id` at commit time: Σ debits = Σ credits for USD and for each `asset_id` independently. Cross-unit postings never convert implicitly — a crypto↔USD linkage is two balanced sub-groups under one `txn_group_id` plus a recorded quote id (the trigger sentence is **II.4.3**, `DESIGN.md:1103`, not II.4.4; the cross-unit rule is II.4.4; 04-lld §3.4 invariant 1).

7. **`DERIVED` — no `balance` column exists anywhere.** Balances are `SUM()` over `ledger_entries` (04-lld §3.4 invariant 5; `RULES` §2.8). This is the structural inversion of the teardown's scalar `total_unpaid_fees` (T §7): a stored balance can disagree with its entries, a derived one cannot.

8. **`OUTBOX` — written in the same transaction as the state change.** `events` + one `webhook_outbox` row per matching enabled endpoint, committed atomically with the transition. No event is ever emitted outside a committed transaction (II.3.2; `RULES` §7.2). The dispatcher is a **relay, not a source**.

9. **`SESS` — sessions live in Postgres, never Redis** (II.4.8, explicit). Redis loss logs nobody out and elevates nobody.

10. **`RD` — projections only, and the binding rule.** II.4.8, verbatim: *"Redis may make a request faster or a limit approximate; **it may never make a money decision different**."* Everything in `RD` is reconstructible from `PG`: on loss the reconciler re-enqueues open work, SSE degrades to polling, and counters rebuild from the durable `usage_rollups` — minutes of latency, no data loss (`DESIGN` §1.8).

11. **`NEVER` — the never-cached list**, quoted from II.4.8 and binding as `RULES` §6.3. Note two entries that are load-bearing rather than cautious: `payout_destinations` is excluded because **the signer re-verifies the destination from Postgres at sign time** (invariant I-2 — this is the control that makes a direct sweep un-redirectable even by a compromised `sweeper`); and "anything feeding R1–R9" excludes the whole posting path by construction rather than by enumeration.

12. **Metering.** The unit is **one settled inbound payment** and nothing else ever counts (charter §2.12; `RULES` §2.9). `COUNTERS` holds the fast daily counter; the durable position is the Postgres rollup, and the **daily** reconciliation `(d)` recounts rollups against `payments` and alerts on any non-zero drift (II.4.5).

### Deliberately not drawn

- **The `ledger_balances` materialized view.** `04-lld` §3.4 invariant 5 calls it *optional* ("optionally accelerated by a materialized `ledger_balances` view") and forbids reading it for enforcement **from cache** (the qualifier matters — the view itself is permitted, caching its result for a gating decision is not). Whether it exists at all is a Phase-1+ implementation choice, so drawing it would assert a component the design does not pin.
- **S3 / WORM storage.** `DESIGN` II.4.9 mandates WORM archiving and a nightly logical `COPY` of `ledger_entries`/`payments`, and `05-lld` §2.1 puts `S3` in data-zone 4 — but neither charter §2.4 nor principle 3 admits a third store, and whether it is archive-only or a readable projection is never stated. Omitted rather than guessed.
- **A "posting library" box.** CR-09 resolved the *shape* (shared library, in-transaction) but `04-lld` §3.3 still carries *"⚠ finalize module boundary at implementation"*, and it is live on the `docs/DECISION_LOG.md` verify list. Drawn as an edge label (`R1-R9, same transaction as the trigger`) rather than a component.
- **The outbox relay as a named service.** `02-lld` §2.8 draws *"outbox relay publishes"* with no owning service, and the LISTEN/NOTIFY-vs-poll choice is an open ⚠ item. The edge is shown; the component is not.
