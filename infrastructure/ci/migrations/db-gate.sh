#!/usr/bin/env bash
# Migrations DB gate — P1.T5; RULES.md §6 (database), §8.2 layer 1.
# The same script runs in CI (.github/workflows/ci.yml, job migrations) and on a
# laptop with Docker + Node 22 + pnpm. It never touches the compose database or
# any shared environment: it starts its own throwaway Postgres on a random
# loopback port and removes it on exit.
#
#   1. migrate up through the CLI (every file in backend/migrations/sql applies)
#   2. migrate up again (nothing to apply: the ledger of applied files holds)
#   3. migrate down all, then up (the Down sections are complete and in order)
#   4. on the fresh schema, before any test writes a row: the lifecycle test
#      (up → down all → up, identical catalog) and the catalog tables equal
#      to the reviewed catalog, whole (P1.T8.S1)
#   5. the DB suite (backend/migrations/src/**/*.dbtest.ts): catalog fingerprint
#      across down/up, CHECKs, the app_rw privilege matrix, append-only ledger,
#      balanced-group trigger incl. the temp-table shadow attack, partitions,
#      outbox, idempotency storage
#   6. the ledger DB suite (packages/ledger, P1.T6.S2), as app_rw: every rule's
#      exact §3.3 legs (seeded property tests; LEDGER_PROPERTY_SEED replays a
#      run), replay no-op, refusals leave nothing, unbalanced dies at COMMIT,
#      R3 bound to the recorded sweep, forced-interleaving races, derived
#      balances against a model
#   7. the watcher-evm DB suite (backend/watcher-evm, P2.T4.S1), as app_rw on
#      a fake chain: exactly-once recording, atomic range commits, reorg
#      rewinds and the halt path, one vendor per range, late activation, and
#      the cursor compare-and-swap between replicas
#   8. the confirmator DB suite (backend/confirmator, P2.T6.S1), as app_rw:
#      the state walk on legal edges, credit counting and reorg rewinds, the
#      in-transaction webhook fan-out and the fail-closed paths
#
# Any failure fails the gate, a missing tool included. Never loosen a step to
# get green (RULES.md §4.4, §8.1). The image below must equal the compose pin
# (backend/migrations/src/check/drift.spec.ts enforces it).
#
# Usage: infrastructure/ci/migrations/db-gate.sh
set -euo pipefail

PG_IMAGE='postgres:16.15@sha256:ca0bd484cb98bf4b24eb1010e73fb3fcbd6714d240fbc1a10eea5b7dbecb641d'

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
PKG="$ROOT/backend/migrations"
WORK="$(mktemp -d)"
CONTAINER="gateway-migrations-gate-$$-$RANDOM"

cleanup() {
  docker rm -f "$CONTAINER" >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

fail() {
  echo "::error::migrations gate: $*" >&2
  exit 1
}
command -v docker >/dev/null || fail 'docker is required'
command -v node >/dev/null || fail 'node is required'
command -v pnpm >/dev/null || fail 'pnpm is required'
docker info >/dev/null 2>&1 || fail 'the docker daemon is not running'

# A fresh random password per run, passed through a 0600 env file rather than
# the command line. It never leaves this process tree and is not printed.
umask 077
PASSWORD="$(node -e "process.stdout.write(require('node:crypto').randomBytes(24).toString('hex'))")"
printf 'POSTGRES_USER=gateway\nPOSTGRES_DB=gateway\nPOSTGRES_PASSWORD=%s\n' "$PASSWORD" >"$WORK/pg.env"

echo '── migrations · 0/8 throwaway postgres (loopback, random port)'
docker run -d --name "$CONTAINER" --env-file "$WORK/pg.env" -p 127.0.0.1::5432 "$PG_IMAGE" >/dev/null ||
  fail 'could not start postgres'
# The image's init phase runs a socket-only server, so readiness is probed over
# TCP: that answers only once the real server is up.
ready=0
for _ in $(seq 1 60); do
  if docker exec "$CONTAINER" pg_isready -h 127.0.0.1 -U gateway -d gateway >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 1
done
[ "$ready" = 1 ] || {
  docker logs "$CONTAINER" >&2 || true
  fail 'postgres did not become ready in 60 s'
}
# The positive marker down runs and the DB suite require (runner.ts
# DISPOSABLE_DATABASE_MARKER): loopback alone could be a tunnel to a shared
# database. Set over the container's local socket, as the owner.
docker exec "$CONTAINER" psql -U gateway -d gateway -v ON_ERROR_STOP=1 -qc \
  "COMMENT ON DATABASE gateway IS 'gateway-disposable'" >/dev/null ||
  fail 'could not mark the throwaway database disposable'
PORT="$(docker port "$CONTAINER" 5432/tcp | sed -n 's/^127\.0\.0\.1:\([0-9][0-9]*\)$/\1/p' | head -n 1)"
[ -n "$PORT" ] || fail 'could not read the mapped loopback port'
export MIGRATIONS_DATABASE_URL="postgres://gateway:$PASSWORD@127.0.0.1:$PORT/gateway"
export MIGRATIONS_TEST_DATABASE_URL="$MIGRATIONS_DATABASE_URL"

pnpm --dir "$ROOT" exec turbo run build --filter=@gateway/migrations... --filter=@gateway/ledger... --filter=@gateway/watcher-evm... --filter=@gateway/confirmator... >"$WORK/build.log" 2>&1 || {
  cat "$WORK/build.log" >&2
  fail 'build failed'
}
migrate() { node "$PKG/dist/cli.js" "$@"; }
# Every file in sql/ is a migration; the runner must apply exactly that many.
MIGRATIONS="$(find "$PKG/sql" -maxdepth 1 -name '[0-9][0-9][0-9]_*.sql' | wc -l | tr -d ' ')"
[ "$MIGRATIONS" -gt 0 ] || fail 'no migrations found in backend/migrations/sql'

expect_count() { # <label> <expected> <cli output>
  local got
  got="$(printf '%s\n' "$3" | sed -n 's/^[a-z]*: \([0-9][0-9]*\) migration(s)$/\1/p')"
  [ "$got" = "$2" ] || fail "$1: expected $2 migration(s), got '${got:-none}'"
}

echo '── migrations · 1/8 up'
out="$(migrate up)" || fail 'migrate up failed'
printf '%s\n' "$out"
expect_count 'first up' "$MIGRATIONS" "$out"

echo '── migrations · 2/8 up again is a no-op'
out="$(migrate up)" || fail 'second migrate up failed'
expect_count 'second up' 0 "$out"

echo '── migrations · 3/8 down all, then up'
out="$(MIGRATIONS_ALLOW_DOWN=1 migrate down all)" || fail 'migrate down all failed'
printf '%s\n' "$out"
expect_count 'down all' "$MIGRATIONS" "$out"
out="$(migrate up)" || fail 'migrate up after down failed'
expect_count 'up after down' "$MIGRATIONS" "$out"

echo '── migrations · 4/8 lifecycle and catalog tables, before any test writes'
# chains, assets and chain_policy equal @gateway/config's catalog, no row extra
# (P1.T8: a later catalog change must ship as a new migration; 007 is frozen).
pnpm --dir "$ROOT" --filter @gateway/migrations run test:db:pristine || fail 'lifecycle or catalog tables failed on the fresh schema'

echo '── migrations · 5/8 DB suite'
pnpm --dir "$ROOT" --filter @gateway/migrations run test:db || fail 'DB suite failed'

echo '── migrations · 6/8 ledger DB suite (posting rules R1–R9)'
# The property seed is chosen here and logged, so any run (green or red) can be
# replayed exactly with LEDGER_PROPERTY_SEED=<seed>.
LEDGER_PROPERTY_SEED="${LEDGER_PROPERTY_SEED:-$(od -An -N4 -tu4 /dev/urandom | tr -d ' \n')}"
export LEDGER_PROPERTY_SEED
echo "ledger property seed: $LEDGER_PROPERTY_SEED"
pnpm --dir "$ROOT" --filter @gateway/ledger run test:db || fail "ledger DB suite failed (seed $LEDGER_PROPERTY_SEED)"

echo '── migrations · 7/8 watcher-evm DB suite (detection, reorgs, cursor)'
pnpm --dir "$ROOT" --filter @gateway/watcher-evm run test:db || fail 'watcher-evm DB suite failed'

echo '── migrations · 8/8 confirmator DB suite (state walk, reorgs, fan-out)'
pnpm --dir "$ROOT" --filter @gateway/confirmator run test:db || fail 'confirmator DB suite failed'

echo 'migrations gate: PASS'
