# backend/migrations — `@gateway/migrations`

The database schema: node-pg-migrate over raw SQL (04-lld §7.4), forward-only in shared environments. Not a service and never deployed as one; the migrations run as a release step that a human reviews and runs (RULES.md §6.9–§6.10, §12.6).

**Sources:** `docs/design/04-lld-data-billing.md` §0 (registry), §2 (DDL), §3.4 (ledger invariants), §7.4 (migration policy); `RULES.md` §6; `docs/DATABASE.md`. Summarize-and-point; the design package wins on divergence.

## What is here

| Migration | Tables (04-lld section) |
|---|---|
| `sql/001_catalog_identity.sql` | role `app_rw`, `citext`, the shared functions; chains, assets (§2.2); merchants, users, sessions, totp_credentials, recovery_codes (§2.8); tos_acceptances (§2.12); apps, api_keys (§2.4) |
| `sql/002_money_in_core.sql` | payment_links, invoices, payout_destinations (§2.9); gas_wallets, gas_topups, energy_operations (§2.10); payments, deposit_addresses, sweeps, chain_txs (§2.3); chain_cursors (§2.11) |
| `sql/003_ledger.sql` | ledger_accounts, ledger_entries (§2.7) with the §3.4 balanced-group trigger |
| `sql/004_events_outbox.sql` | events (§2.4); webhook_endpoints, webhook_deliveries (§2.10); webhook_outbox (§2.5, frozen); idempotency_keys (§2.11) |
| `sql/005_ledger_hardening.sql` | P1.T6, expand-only (operator ruling 2026-10-14, GD-75 iii and v): a reversal-once unique index, an `event_type` CHECK against `LEDGER_EVENT_TYPES` (added `NOT VALID`, then validated), and the `ledger_entries_leg_matches_account` trigger tying a leg's amount form, asset and chain to its account. It may act only on `ledger_entries` (`ALTERS` in `src/check/manifest.ts`). One transaction is fine here only because `ledger_entries` is empty wherever 005 first applies; a later change to a populated money table splits `NOT VALID` and `VALIDATE` across two migrations and builds indexes `CONCURRENTLY` (RULES.md §6.9) |
| `sql/006_chain_policy.sql` | P1.T5.S3: chain_policy (§2.11, P-07), created empty (values come with P1.T8, GD-10). Operator rulings 2026-10-15 (GD-81): a chain-wide row's dust floor is in the native coin's base units and covers that coin only; app_rw reads only (class R); range CHECKs on every limit (NaN refused) and a composite FK tying `asset_id` to the row's chain, through `assets_id_chain_uq` (the one statement 006 makes on `assets`, `ALTERS`). The table is keyed by the design's expression index `chain_policy_scope_uq`, not a primary key (`key: 'scope'`) |

| `sql/007_chain_catalog.sql` | P1.T8.S1: the operator-confirmed catalog (GD-10) as data: 14 chains, 32 assets, 32 `chain_policy` rows. **Generated** from `packages/config/src/catalog.ts` (`pnpm run gen:catalog`), then **frozen**: its hash is pinned (`FROZEN_FILES`), so a later catalog change ships as a new forward migration, never a rewrite of 007. Data rows are allowed only in `DATA_FILES` (007), only as literal `INSERT … VALUES` (no quoted numbers) into `chains`, `assets`, `chain_policy`, with a matching `DELETE` in Down. The DB gate's step 4 (`test:db:pristine`) proves the three tables equal the catalog, whole |
| `sql/008_watcher_outbox.sql` | P2.T4.S1: `chain_recent_blocks` (§2.11 verbatim, the 512-block reorg ring; class D, the watcher trims and rewinds it) and `chain_events`, the watcher outbox. `chain_events` is a **registry addition** (operator ruling 2026-10-16 on GD-69 (a); `REGISTRY_ADDITIONS`): no design DDL exists, so its reviewed text (table, indexes, comment) is pinned by hash in the fidelity spec. The frozen §2.5 key is unique among transfer rows no reorg has orphaned (`orphaned_by`); the payload must agree with its row's id, kind, chain and key; ids share the §2.6 `evt_` space (`idSpace: 'events'`); class O. The payload must be a JSON object agreeing with its row (id, kind, chain, key, block), and the pinned `chain_events_guard` update trigger lets app_rw change only `orphaned_by` (once, to a `reorg_detected` on the same chain) and `relayed_at` (verifier V5) |

001–004's 28 tables close every foreign key of the money-in core (operator decision 2026-10-14); 006 adds chain_policy (29); 007 loads the catalog; 008 adds chain_recent_blocks and the registry addition chain_events (31). The other 24 registry tables arrive with the phases that need them (PHASES P1.T5.S3).

The DDL is the design's text. The only differences, all listed in `src/check/manifest.ts` (`DEVIATIONS`) and checked by `src/check/design-fidelity.spec.ts`:

- `ON DELETE RESTRICT` is written on every foreign key (04-lld §2.1 makes it the default; Postgres's default is NO ACTION). CASCADE stays only where 04-lld writes it: `totp_credentials`, `recovery_codes`.
- ID CHECKs use the shared ULID pattern (`idCheckSql` in `@gateway/shared`), `[0-7][0-9A-HJKMNP-TV-Z]{25}`, instead of the design's `{26}`, which admits ULIDs whose time field overflows.
- `payments.deposit_address_id` gets its FK after `deposit_addresses` exists (the two tables reference each other).
- `ledger_entries.amount_base` also CHECKs `<> 'NaN'`. `NUMERIC` accepts `'NaN'`, which sorts above every number (so it passes the design's `> 0`) and is equal to itself in Postgres comparisons, so NaN legs would make any group balance under §3.4. The guard keeps the design's own invariant.

Added, because the design requires them elsewhere or Postgres needs them: the NOLOGIN `app_rw` role and its grants, `set_updated_at` triggers (§2.1; statement time, so a long transaction does not age the cursor heartbeat), `raise_append_only` (named in §2.7), a TRUNCATE guard on the ledger, partitions for the current UTC month + 3 (`ensure_monthly_partitions`, no DEFAULT partition, existing partitions' bounds verified), `search_path` pinned on every function (GD-68), and a guard opening every Down section that refuses unless the database is marked disposable.

Gaps in the design that this schema does not paper over are in `docs/DECISION_LOG.md` GD-67…GD-77 (GD-75 i–v ruled and applied by 005).

## `app_rw` grant classes

| Class | Privileges | Tables |
|---|---|---|
| R | SELECT | chains, assets (catalog rows change through reviewed migrations or the owner; `assets.decimals` is the only place decimals exist) |
| O | SELECT, INSERT, UPDATE | most tables |
| D | O + DELETE | sessions, totp_credentials, recovery_codes, idempotency_keys |
| I | SELECT, INSERT | events, webhook_deliveries, tos_acceptances, ledger_accounts (an account never changes once created) |
| A | SELECT, INSERT, plus UPDATE/DELETE/TRUNCATE triggers that stop the owner too | ledger_entries |

`app_rw` cannot log in. Services log in as their own roles that are granted it (provisioned outside migrations; finer roles are GD-67). It has no column-level grants, no CREATE on the schema or database, no access to `pgmigrations`, and cannot run partition maintenance. It can create temporary objects, because PUBLIC holds TEMP on the database; the GD-68 pin keeps them away from the ledger check, and revoking TEMP is an environment step recorded in GD-67.

## Run

```bash
pnpm --filter @gateway/migrations run build
MIGRATIONS_DATABASE_URL=postgres://gateway:<password>@127.0.0.1:5432/gateway \
  pnpm --filter @gateway/migrations run migrate up            # all pending; `up 1` for one
MIGRATIONS_ALLOW_DOWN=1 MIGRATIONS_DATABASE_URL=… \
  pnpm --filter @gateway/migrations run migrate down 1         # local only
```

Down runs need `MIGRATIONS_ALLOW_DOWN=1`, a loopback host (both checked before connecting) **and** a database marked disposable by its owner: `COMMENT ON DATABASE gateway IS 'gateway-disposable'`. Loopback alone is not proof, since an SSH/SSM tunnel to a shared database also listens on 127.0.0.1. The DB suite refuses an unmarked database too. The URL is never printed. Each migration commits on its own (`singleTransaction: false`), so a failure rolls back that one file; earlier files stay applied and recorded. A second runner fails fast on the advisory lock.

## Tests

- `pnpm --filter @gateway/migrations run test` — no database. `src/check/rules.spec.ts` applies the conventions, **deny by default**: every Up and Down statement, as split by a scanner that follows Postgres's own quoting rules (a `$` inside an identifier is not a quote; dollar tags may use non-ASCII letters), must match one of a closed set of anchored shapes and act only on tables its own file creates. Outside the pinned bodies and string literals, any `$` or non-ASCII character is rejected, which is how SQL would otherwise hide from a scanner that reads quoting differently. So `DISABLE TRIGGER`, `ALTER COLUMN … TYPE`, role or column grants, extra triggers, lower-case or schema-qualified spellings are all rejected. The role block, the Down guard and the six function bodies must match their reviewed text (`PINNED_STATEMENTS`, a SHA-256 prefix each), each exists exactly once across the files, and the GD-68 `ALTER FUNCTION` must follow the function it pins. Within those shapes: registry names, ID CHECK = `idCheckSql`, state/event/family CHECKs = `@gateway/shared`, canonical FKs with explicit ON DELETE and no ON UPDATE, an allow-list of column types, no `balance` column, money and time types, `updated_at` triggers, grant classes, append-only ledger with the NaN guard, `search_path` pinned exactly once on every function, no `SECURITY DEFINER`, Up/Down symmetry, one marker of each kind. Each `ALTER TABLE` carries exactly one action (a comma-joined list could hide a `DISABLE TRIGGER` behind a shape that matches its first action), and a Down `DROP INDEX` / `DROP TRIGGER … ON` / `DROP CONSTRAINT` / `DROP FUNCTION` / `REVOKE USAGE ON SCHEMA` / `DROP EXTENSION` must undo something its own Up created. `rules.mutations.spec.ts` plants 103 defects (including the 17 bypasses from the first P1.T5 review, the 10 from the second, 14 for migration 005, 7 for 006, 8 for 007 and 8 for 008) and requires each rule to catch its own; where two checks share a rule id, the expected message proves which one fired. `design-fidelity.spec.ts` re-reads 04-lld and plants 20 drifts. `drift.spec.ts` ties the gate's Postgres image to compose and the CI job to `ci-gates-complete`.
- `pnpm --filter @gateway/migrations run test:db` — needs `MIGRATIONS_TEST_DATABASE_URL` on a loopback host whose database carries the disposable marker, and never skips. Use `infrastructure/ci/migrations/db-gate.sh`, which starts a throwaway Postgres and runs everything.

Changing a pinned statement means updating its value in `src/check/manifest.ts` in the same reviewed change; the failure message prints the new value.

Comment lines in the SQL must never start with "up migration" or "down migration" after the dashes: node-pg-migrate splits files on that pattern (`rules.ts` counts the markers).
