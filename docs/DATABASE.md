# DATABASE — Gateway

**Purpose:** data-layer orientation — the frozen table registry, SQL conventions, constraint regime, partitioning, and migration policy. The DDL itself is in the design package; this doc tells you where and what rules bind it.

**Sources (authoritative):** `docs/design/04-lld-data-billing.md` §0 (registry), §1 (ERDs), §2 (DDL sketches §2.1–§2.12), §7 (lifecycle/backups/migrations); `docs/design/DESIGN.md` II.4.1–II.4.3 (registry + core ERD + conventions), IV.3 (ID-prefix registry); `docs/design/00-design-charter.md` §2.4/§2.11; `docs/design/bootstrap/02-project-bootstrap.md` §26.

**Supersession:** This doc summarizes; docs/design/ governs until an explicit supersession note appears here.

## Single source of truth

PostgreSQL 16 is the only durable truth; Redis is always a rebuildable projection (DESIGN I.4 #3, II.4.8). "Postgres is truth, chain is events": chain facts are ingested via watchers, never live-read in business logic.

## The frozen table registry (53 tables — names verbatim, never re-normalized)

04-lld §0 is the registry of record (P-14 recount lives there): 40 original + 10 addendum + 3 patch-wave tables. Domain map (DESIGN II.4.1):

| Domain | Tables |
|---|---|
| Identity & access | `merchants`, `users`, `merchant_members`, `sessions`, `totp_credentials`, `recovery_codes`, `audit_log` |
| Integration | `apps`, `api_keys`, `webhook_endpoints`, `webhook_outbox`, `webhook_deliveries`, `events` |
| Catalog | `chains`, `assets`, `payment_methods` |
| Money-in | `payments`, `payment_links`, `invoices`, `invoice_line_items`, `deposit_addresses`, `chain_txs`, `sweeps`, `payout_destinations` (moved here from money-out 2026-10-05: every sweep FKs it, 04-lld §0) |
| Money-out (phase-2) | `payouts`, `payout_batches`, `payout_batch_items` |
| Treasury | `gas_wallets`, `gas_topups`, `energy_operations` |
| Billing | `plans`, `subscriptions`, `usage_rollups`, `fee_invoices`, `fee_invoice_items`, `credits`, `ledger_accounts`, `ledger_entries` |
| Compliance | `kyb_records`, `screening_results` (phase-2 hook) |

Addendum (full DDL in 04 §2.8–§2.12): `chain_cursors`, `chain_recent_blocks`, `chain_nonces`, `signer_keys`, `signing_audit`, `idempotency_keys`, `payout_approvals`, `dual_control_requests`, `support_grants`, `tos_acceptances`; 2026-10-05 additions: `chain_policy` (P-07), `staff_users`, `staff_sessions` (P-08). Resolved renames (never resurrect): `payout_destinations` is canonical (CR-07); `watch_addresses` folded into `deposit_addresses` watch columns (CR-19).

## Conventions (design, not suggestion — 04-lld §2.1; DESIGN II.4.3)

- **PKs:** ULID-as-TEXT with typed prefix + regex CHECK on every PK (prefix registry = DESIGN IV.3, binding — 40 prefixes; `request_id` deliberately bare).
- **Money:** `NUMERIC(78,0)` base units + `asset_id` FK for crypto; `BIGINT` minor units + ISO-4217 for fiat; **no floats anywhere**; decimals only in `assets`.
- **States:** TEXT + CHECK against charter §2.7 vocabulary verbatim (numeric codes live at the API layer); `events` CHECKs the charter §2.9 event catalog.
- **FKs:** `ON DELETE RESTRICT` — money history never cascades away. Timestamps: `timestamptz` UTC.
- **Quote fields are records, never calculators** (`payments.quote_rate NUMERIC(38,18)` is evidence, not arithmetic input).

## Constraint regime (the load-bearing ones)

- `payments`: state CHECK (12 charter states), `payments_app_idem_uq` partial unique on `(app_id, idempotency_key)`, hot-states + rollup partial indexes, `settled_at` set exactly once (metering point), `usd_value_minor` frozen at settlement (04-lld §2.3; DESIGN II.4.3 excerpt).
- `chain_txs`: monthly-partitioned, append-only observations; dedupe unique `(chain_id, txid, log_index, observed_at)`; `status ∈ (seen, confirming, final, orphaned, replaced)` — deliberately distinct from business state; reorgs insert `orphaned` rows, never UPDATE.
- `ledger_entries`: **append-only via role REVOKE + trigger**; DEFERRABLE COMMIT-time balanced-group trigger (Σdebits = Σcredits per `txn_group_id` per unit); partial unique `(event_type, source_id, account_id, direction) WHERE reversal_of IS NULL` makes postings idempotent; **no `balance` column exists anywhere** (04-lld §2.7/§3.4; details in `docs/LEDGER.md`).
- `webhook_outbox`: frozen contract (04-lld §2.5; reproduced at DESIGN II.3.2) — `UNIQUE (event_id, endpoint_id)`, schedule column, partial due-index.
- `audit_log`: append-only, partitioned, hash-chained (05-lld §7; storage owned by D).
- `api_keys`: `secret_enc` + `dek_id` envelope encryption — **not a hash** (CR-03; HMAC verification needs the raw secret).
- Concurrency: advisory locks / `FOR UPDATE SKIP LOCKED` exactly where 02/04 specify (outbox claims, terminal row locks).

Partitioned tables: `chain_txs`, `webhook_deliveries`, `audit_log` (monthly). Partition pre-creation is a scheduled job with a missing-future-partition alarm — **not** a migration (04-lld §7.4). The migrations create only the initial window (current UTC month + 3, since a partitioned table with no partitions accepts no rows) and the owner-only `ensure_monthly_partitions()` that job will call; there is no DEFAULT partition, so a row past the window fails loudly. The job and its role are GD-67.

## PII, retention, backups (pointers)

Application-layer envelope encryption (AES-256-GCM, per-tenant DEKs under KMS; crypto-erase; blind-index lookups GD-34) — 04-lld §7.2. Retention schedule per data class (financial ≥7 y ⚠ GD-02; webhook bodies 90 d; events 13 months — CR-15; full table 04-lld §7.1). Backups/PITR/drills: 04-lld §7.3 and `docs/DISASTER_RECOVERY.md`.

## Migrations

node-pg-migrate, raw SQL (partitions, constraint triggers, REVOKEs are beyond ORM DSLs); forward-only in shared environments; **expand → migrate → contract** for zero downtime; state-CHECK changes always expand-first (`NOT VALID` → `VALIDATE`) (04-lld §7.4; DESIGN II.4.9). Repo rule: every migration gets CODEOWNERS human review (02-bootstrap §34); Phase-1 migration order (001 catalog/identity → 002 money-in → 003 ledger → 004 events/outbox) per `PHASES.md` P1.T5.

**As built (P1.T5, 2026-10-14; P1.T5.S3 and P1.T8.S1, 2026-10-15):** migration 007 loads the GD-10 catalog (14 chains, 32 assets, 32 `chain_policy` rows), generated from `packages/config`; `backend/migrations/` creates 28 tables (001–004) plus `chain_policy` (006, created empty, GD-81: a chain-wide dust floor covers the native coin only, app_rw read-only, range CHECKs and an asset-on-chain FK); the 28 are the full FK closure of the money-in core, with the 04-lld DDL verbatim except four listed deviations (explicit `ON DELETE RESTRICT`; the shared ULID CHECK pattern; the `payments`↔`deposit_addresses` FK added after both exist; `ledger_entries.amount_base` also rejects `'NaN'`, which the design's `> 0` lets through). One NOLOGIN `app_rw` role with per-table grant classes (the catalog read-only, the ledger and its accounts insert-only); every function pins `search_path` (GD-68, ruled). The specs that hold this, the DB gate and the grant table: `backend/migrations/README.md`, `infrastructure/ci/migrations/README.md`. Design gaps the schema exposes: GD-67…GD-77 in `docs/DECISION_LOG.md` (GD-76: the partition job and the migration owner's powers, before the first shared apply; GD-77: integrity rules the design states only in prose, before P2.T1). Down runs and the DB suite refuse any database without the owner-set `gateway-disposable` comment. **Migration 005 (P1.T6, 2026-10-14)** hardens the ledger: a leg is reversed at most once, `event_type` is one of the 13 04-lld §3.3 names, and each leg's amount form, asset and chain match its account (GD-75, ruled). The posting library that writes the ledger is `packages/ledger` (`docs/LEDGER.md`). **Migration 008 (P2.T4.S1, 2026-10-16)** adds 04-lld's `chain_recent_blocks` (the 512-block reorg ring) and `chain_events`, the watcher outbox that carries the frozen 02-lld §2.5 dedupe key under a unique index (GD-69 ruled (a)): a **registry addition** outside the 53, pending D's registry row; a reorg marks orphaned rows so a re-inclusion is recorded again (GD-91). The cursor invariants are enforced by the watcher, not the database (GD-77 (ii) ruled).

## Repo-operational notes

- `backend/migrations/` landed in Phase 1 (P1.T5; location per ADR-0015); the DDL is transcribed from 04-lld §2 and a spec re-reads 04-lld to keep it so — do not re-derive columns from this summary.
- The one vocabulary source for enums/prefixes in code is `packages/shared` (P1.T2), generated from charter §2.7 + DESIGN IV.3 — DB CHECKs and TS enums must agree byte-for-byte.
- Open data items: GD-02 (retention minima), GD-31/32/33/34/35/36 (billing/data knobs), GD-53 (cross-region DR). Live register: `docs/DECISION_LOG.md`.
