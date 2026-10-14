# infrastructure/ci/migrations — the migrations DB gate

**Sources:** `RULES.md` §6 (database), §8.1, §8.2 (layer 1), §8.11; `docs/design/04-lld-data-billing.md` §2, §3.4, §7.4. Summarize-and-point; the design package wins on divergence.

`db-gate.sh` applies the migrations in `backend/migrations` to a real Postgres and runs the DB suite. It starts its own throwaway container from the compose image (`postgres:16.15`, the same digest; `backend/migrations/src/check/drift.spec.ts` keeps them equal) on a random `127.0.0.1` port, with a fresh random password passed through a 0600 env file, and removes it on exit. It never touches the compose database or any shared environment.

| # | Step | Fails when |
|---|---|---|
| 0 | Start Postgres; wait for TCP readiness (the image's init phase is socket-only) | not ready in 60 s |
| 1 | `migrate up` through the CLI | anything but 4 migrations applied |
| 2 | `migrate up` again | anything applied (the bookkeeping must hold) |
| 3 | `migrate down all`, then `migrate up` | either is not exactly 4; a Down section is incomplete or out of order |
| 4 | `pnpm --filter @gateway/migrations run test:db` | any DB test fails |

The DB suite (`backend/migrations/src/db/*.dbtest.ts`, 73 tests) covers: the catalog fingerprint identical after down and up; the `app_rw` privilege matrix table by table, plus no CREATE on the schema, no `pgmigrations`, no trigger disabling, no `session_replication_role`; the ledger append-only for `app_rw` and for the owner (UPDATE, DELETE, TRUNCATE); balanced groups per unit at COMMIT, including a later transaction trying to unbalance a committed group; post-once replays; the temp-table shadow attack on the balance check, blocked, and shown to succeed when the GD-68 `search_path` pin is removed; CHECKs, FK actions read from the catalog, partitions and their window, the outbox claim, idempotency rows, and that the hot partial indexes serve their queries. Two tests characterise known gaps (GD-69 dedupe, GD-75 double reversal) and must be flipped when those land.

CI (`.github/workflows/ci.yml`, job `migrations`) runs the script after a frozen install; the job is in `ci-gates-complete`'s needs. The DB-free convention and design-fidelity specs run in the `tests` lane with every other workspace's tests.

Run locally (Docker, Node 22, pnpm):

```bash
infrastructure/ci/migrations/db-gate.sh
```
