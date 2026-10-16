# backend/watcher-evm

EVM deposit detection by server-side ranged scanning. One codebase, deployed once per EVM chain by config.

- **Canonical name:** `watcher-evm` (charter §2.5)
- **Package:** `@gateway/watcher-evm`
- **Status:** token-detection core (P2.T4.S1, first slice, 2026-10-16), built and tested against the fake chain of `@gateway/chain-adapter/testing` and a throwaway Postgres. **Not wired into `main.ts` and never run against a real chain**: that needs the viem adapter, which needs the RPC vendors (GD-05). Native-coin detection, catch-up mode, the balance backstop, the BullMQ relay and the Redis watch-set channel are later slices.
- **Uses packages:** `@gateway/chain-adapter` (the frozen interface and the RPC pool), `@gateway/shared` (the §2.6 event schema, dedupe keys, ids); `pg` 8.23.1.

## What a step does (`src/watcher.ts`)

1. Poll both vendors' heads and re-evaluate failover (02-lld §1.3).
2. Reload the watch set from `deposit_addresses` at most every 60 s (§2.7; the EVM plane's `active` and `grace` addresses, lower-cased) and the chain's tracked tokens from `assets`. An assignment not seen before, on this chain's payment, with `watch_from_block ≤ last_scanned`, is queued for late activation up to that cursor.
3. **Scan** the next range `[last_scanned + 1, min(head, last_scanned + range)]` on one pinned vendor (`ProviderPool.scanRange`): every header must chain to its parent, every log must sit on its header, the vendor's safe/finalized tags inside the range must match what was scanned, contract and membership are re-checked locally, zero amounts and transfers before the address's assignment are ignored.
4. **Commit** in one transaction (`src/db/store.ts`): cursor compare-and-swap first; a freshness check that refuses the commit if an address that could have a transfer in the range was activated after the watch set was loaded (so several replicas are safe); ring rows, ring trim, `transfer_detected` rows (the §2.5 key is unique: replays are absorbed), one `cursor_advanced`. Finalized and safe advance only to a verified tag inside the range.
5. **Reorg** (§4.4): a parent mismatch, a head that differs at the same height, or a new vendor that disagrees at `last_scanned` walks the 512-block ring to the fork point; one `reorg_detected` names the transfers above it, which are marked orphaned (so a re-inclusion is recorded again), and the cursor and ring rewind. A divergence at or below finalized **halts** the watcher (every later step refuses) until the durable freeze of P2.T6.S2 exists.
6. **Late activation** (§2.7.3), after the main scan and never blocking it: one window of the pending backfill, at most one range long; each address's progress is kept, a failed window is recorded (`lastBackfillError`) and retried. Addresses it cannot cover (no `watch_from_block`, no payment) are surfaced (`skippedBackfills`).

Cursor invariants (finalized never decreases; `finalized ≤ safe ≤ last_scanned`) are enforced in code before every cursor write (`src/cursor.ts`; operator ruling on GD-77 (ii)). Behaviour the design leaves unstated is pinned in GD-91. Configuration: `WATCHER_CHAIN` (an EVM ChainKey) and `TRANSFER_TOPIC0` (until the viem adapter derives it).

## Owning design docs

- [`02-lld-chain.md`](../../docs/design/02-lld-chain.md) §2
- [`DESIGN.md`](../../docs/design/DESIGN.md) II.1.2
- [`.claude/rules/blockchain.md`](../../.claude/rules/blockchain.md)

## Run, build, test

```bash
pnpm --filter @gateway/watcher-evm run build
pnpm --filter @gateway/watcher-evm run start      # node dist/main.js on port 3010 (or $PORT)
pnpm --filter @gateway/watcher-evm run test         # unit specs, no database
pnpm --filter @gateway/watcher-evm run test:db      # DB suite: run through infrastructure/ci/migrations/db-gate.sh (step 7)
pnpm --filter @gateway/watcher-evm run typecheck
pnpm --filter @gateway/watcher-evm run lint
```

Health: `GET http://localhost:3010/v1/health` (the signer's frozen route, 02-lld §9.1).

## Must never

- Use a payer-submitted tx hash as a detection input (RULES.md §3.5).
- Reach a chain except through `packages/chain-adapter` and the two managed RPC vendors (RULES.md §3.9).
- Order events by arrival time instead of `(block.number, log_index)` (RULES.md §3.18).
- Move a `finalized` cursor backwards (RULES.md §3.15).
- Commit any part of a range that a failover, a reorg or an inconsistent vendor answer overtook (02-lld §1.3).
- Write a transfer without its frozen §2.5 dedupe key, or a cursor advance outside the transaction that writes its events (02-lld §2.3).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
