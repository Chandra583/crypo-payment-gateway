# infrastructure/docker — local Postgres 16 + Redis 7

Local development only (P1.T3.S1). Production runs RDS and ElastiCache from `infrastructure/terraform`; this compose file is never deployed. Service images arrive here later (03-graph §72 `docker/`).

## Run it

```bash
cp infrastructure/docker/env.example infrastructure/docker/.env   # then set your own password
docker compose -f infrastructure/docker/compose.yaml up -d --wait
docker compose -f infrastructure/docker/compose.yaml down          # keep data
docker compose -f infrastructure/docker/compose.yaml down -v       # wipe data
```

Connection strings (both bind to `127.0.0.1` only):

- Postgres: `postgres://gateway:<your password>@127.0.0.1:5432/gateway`
- Redis: `redis://127.0.0.1:6379`

## Rules it keeps

- **No committed password.** `POSTGRES_PASSWORD` comes from your gitignored `.env`; compose refuses to start without it (RULES.md §4.3, §11.1). `env.example` holds a placeholder only.
- **Pinned images.** `postgres:16.15` and `redis:7.4.11`, each by tag and digest. A bump is a deliberate PR.
- **Redis is disposable.** No snapshots, no AOF: it holds rebuildable projections and queues only (RULES.md §6.1). `noeviction` is set because BullMQ must never have queue keys evicted; that is BullMQ's requirement, not a design-package pin.
- **No schema here.** Tables and extensions such as `citext` come from the migrations (P1.T5), so local and RDS start from the same scripts:

  ```bash
  pnpm --filter @gateway/migrations run build
  MIGRATIONS_DATABASE_URL=postgres://gateway:<your password>@127.0.0.1:5432/gateway \
    pnpm --filter @gateway/migrations run migrate up
  ```

  To run down migrations or the DB suite against this local database, first mark it disposable (as the owner): `COMMENT ON DATABASE gateway IS 'gateway-disposable';`. Never set that comment on a shared database. CI never uses this database: `infrastructure/ci/migrations/db-gate.sh` starts its own container from the same image digest.
