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

These 28 tables close every foreign key of the money-in core (operator decision 2026-10-14). The other 25 registry tables arrive with the phases that need them (PHASES P1.T5.S3).

The DDL is the design's text. The only differences, all listed in `src/check/manifest.ts` (`DEVIATIONS`) and checked by `src/check/design-fidelity.spec.ts`:

- `ON DELETE RESTRICT` is written on every foreign key (04-lld §2.1 makes it the default; Postgres's default is NO ACTION). CASCADE stays only where 04-lld writes it: `totp_credentials`, `recovery_codes`.
- ID CHECKs use the shared ULID pattern (`idCheckSql` in `@gateway/shared`), `[0-7][0-9A-HJKMNP-TV-Z]{25}`, instead of the design's `{26}`, which admits ULIDs whose time field overflows.
- `payments.deposit_address_id` gets its FK after `deposit_addresses` exists (the two tables reference each other).

Added, because the design requires them elsewhere or Postgres needs them: the NOLOGIN `app_rw` role and its grants, `set_updated_at` triggers (§2.1), `raise_append_only` (named in §2.7), a TRUNCATE guard on the ledger, partitions for the current UTC month + 3 (`ensure_monthly_partitions`, no DEFAULT partition), and `search_path` pinned on every function (GD-68).

Gaps in the design that this schema does not paper over are in `docs/DECISION_LOG.md` GD-67…GD-75.

## `app_rw` grant classes

| Class | Privileges | Tables |
|---|---|---|
| O | SELECT, INSERT, UPDATE | most tables |
| D | O + DELETE | sessions, totp_credentials, recovery_codes, idempotency_keys |
| I | SELECT, INSERT | events, webhook_deliveries, tos_acceptances |
| A | SELECT, INSERT, plus UPDATE/DELETE/TRUNCATE triggers that stop the owner too | ledger_entries |

`app_rw` cannot log in. Services log in as their own roles that are granted it (provisioned outside migrations; finer roles are GD-67). It has no CREATE on the schema, no access to `pgmigrations`, and cannot run partition maintenance.

## Run

```bash
pnpm --filter @gateway/migrations run build
MIGRATIONS_DATABASE_URL=postgres://gateway:<password>@127.0.0.1:5432/gateway \
  pnpm --filter @gateway/migrations run migrate up            # all pending; `up 1` for one
MIGRATIONS_ALLOW_DOWN=1 MIGRATIONS_DATABASE_URL=… \
  pnpm --filter @gateway/migrations run migrate down 1         # local only
```

Down runs need `MIGRATIONS_ALLOW_DOWN=1` **and** a loopback host; the runner refuses anything else before connecting. The URL is never printed. Each migration commits on its own (`singleTransaction: false`), so a failure rolls back that one file; earlier files stay applied and recorded. A second runner fails fast on the advisory lock.

## Tests

- `pnpm --filter @gateway/migrations run test` — no database. `src/check/rules.spec.ts` applies the conventions (registry names, ID CHECK = `idCheckSql`, state/event/family CHECKs = `@gateway/shared`, explicit ON DELETE, no `balance` column, money and time types, `updated_at` triggers, grant classes, append-only ledger, pinned `search_path`, no `SECURITY DEFINER`, Up/Down symmetry, one marker of each kind). `rules.mutations.spec.ts` plants 34 defects and requires each rule to catch its own. `design-fidelity.spec.ts` re-reads 04-lld and plants 7 drifts. `drift.spec.ts` ties the gate's Postgres image to compose and the CI job to `ci-gates-complete`.
- `pnpm --filter @gateway/migrations run test:db` — needs `MIGRATIONS_TEST_DATABASE_URL` on a loopback host and never skips. Use `infrastructure/ci/migrations/db-gate.sh`, which starts a throwaway Postgres and runs everything.

Comment lines in the SQL must never start with "up migration" or "down migration" after the dashes: node-pg-migrate splits files on that pattern (`rules.ts` counts the markers).
