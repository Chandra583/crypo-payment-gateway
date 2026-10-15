# infrastructure/ci/migrations — the migrations DB gate

**Sources:** `RULES.md` §6 (database), §8.1, §8.2 (layer 1), §8.11; `docs/design/04-lld-data-billing.md` §2, §3.4, §7.4. Summarize-and-point; the design package wins on divergence.

`db-gate.sh` applies the migrations in `backend/migrations` to a real Postgres and runs the DB suite. It starts its own throwaway container from the compose image (`postgres:16.15`, the same digest; `backend/migrations/src/check/drift.spec.ts` keeps them equal) on a random `127.0.0.1` port, with a fresh random password passed through a 0600 env file, and removes it on exit. It never touches the compose database or any shared environment.

| # | Step | Fails when |
|---|---|---|
| 0 | Start Postgres; wait for TCP readiness (the image's init phase is socket-only); mark the database `gateway-disposable` (the owner-set comment down runs and the DB suite require) | not ready in 60 s, or the marker cannot be set |
| 1 | `migrate up` through the CLI | not every file in `backend/migrations/sql` applied |
| 2 | `migrate up` again | anything applied (the bookkeeping must hold) |
| 3 | `migrate down all`, then `migrate up` | either is not every file; a Down section is incomplete or out of order |
| 4 | `pnpm --filter @gateway/migrations run test:db` | any DB test fails |
| 5 | `pnpm --filter @gateway/ledger run test:db` (P1.T6.S2) | any posting-rule property test fails |

The DB suite (`backend/migrations/src/db/*.dbtest.ts`, 95 tests) covers: the catalog fingerprint identical after down and up (partition months normalised, so a run across a UTC month boundary compares equal); down refused on an unmarked loopback database, by the runner and by each Down section's own SQL guard, including when a temp table called `pg_database` tries to fake the marker; the `app_rw` privilege matrix table by table, including column-level grants, plus no column ACLs, no CREATE on the schema or database, no `pgmigrations`, no trigger disabling, no `session_replication_role`, every trigger enabled and every function's `search_path` pinned; the ledger append-only for `app_rw` and for the owner (UPDATE, DELETE, TRUNCATE); balanced groups per unit at COMMIT, including a crypto-only group and a later transaction trying to unbalance a committed group; NaN legs rejected, also as the end-to-end attack; post-once replays; the temp-table shadow attack on the balance check, blocked, and shown to succeed when the GD-68 `search_path` pin is removed; CHECKs, FK actions read from the catalog, partitions with their window and exact bounds under any session DateStyle, the outbox claim, idempotency rows, and that the hot partial indexes serve their queries; and chain_policy (006): one chain-wide row and one row per asset per chain, the asset on the row's own chain, every limit in range with NaN refused, deletes restricted, updated_at, the dust-floor meaning on the column, and a characterisation that `NUMERIC(78,0)` rounds `'1.5'` to 2 before any CHECK (so the P1.T8 loader takes integer strings only); and the catalog (007): every chain, asset and policy row equal to `@gateway/config`'s catalog field by field, one native per chain, a policy row per token and a tier per chain. One test characterises a known gap (GD-69 dedupe) and must be flipped when it lands; the GD-75 double-reversal one was flipped by migration 005.

The ledger DB suite (`packages/ledger/src/db/*.dbtest.ts`, 34 tests, P1.T6.S2) runs as `app_rw`: every posting rule R1–R9 posts exactly its 04-lld §3.3 legs as one balanced group (seeded property tests; the gate logs the seed for every run and `LEDGER_PROPERTY_SEED=<seed>` replays it), an unbalanced group dies at COMMIT, replays no-op and different or partial replays are refused and leave nothing, postings roll back with the caller, a refusal leaves the caller's transaction usable, autocommit, REPEATABLE READ and a second posting on one database session (also through two wrapper objects around one client) are refused, R3 is bound to the recorded `sweeps` row, R2/R2b to the payment's merchant, a chart-contradicting account row is refused, and derived balances match a model. One test characterises a known gap (GD-80: a reversed event cannot be re-posted under its own source) and must be flipped when it is ruled. The four races (two sessions replaying one event, two credit consumptions, a write-off against a payment, and the settle order R3-then-R2 against an R6b on the same merchant) are forced: the test waits until `pg_stat_activity` shows the second session blocked on a lock before the first commits. Negative controls: with the advisory lock replaced by a no-op, the R6b and R7 race tests fail (2026-10-14); with per-code instead of per-merchant locks the settle-order test deadlocks (40P01), and without the session claim both same-connection tests fail (2026-10-15).

CI (`.github/workflows/ci.yml`, job `migrations`) runs the script after a frozen install; the job is in `ci-gates-complete`'s needs. The DB-free convention and design-fidelity specs run in the `tests` lane with every other workspace's tests.

Run locally (Docker, Node 22, pnpm):

```bash
infrastructure/ci/migrations/db-gate.sh
```
