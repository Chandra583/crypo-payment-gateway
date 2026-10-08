# backend/watcher-evm

EVM deposit detection by server-side ranged scanning. One codebase, deployed once per EVM chain by config.

- **Canonical name:** `watcher-evm` (charter §2.5)
- **Package:** `@gateway/watcher-evm`
- **Status:** health-endpoint-only skeleton; no domain logic yet.
- **Uses packages:** none yet.

## Owning design docs

- [`02-lld-chain.md`](../../docs/design/02-lld-chain.md) §2
- [`DESIGN.md`](../../docs/design/DESIGN.md) II.1.2
- [`.claude/rules/blockchain.md`](../../.claude/rules/blockchain.md)

## Run, build, test

```bash
pnpm --filter @gateway/watcher-evm run build
pnpm --filter @gateway/watcher-evm run start      # node dist/main.js on port 3010 (or $PORT)
pnpm --filter @gateway/watcher-evm run test
pnpm --filter @gateway/watcher-evm run typecheck
pnpm --filter @gateway/watcher-evm run lint
```

Health: `GET http://localhost:3010/v1/health` (the signer's frozen route, 02-lld §9.1).

## Must never

- Use a payer-submitted tx hash as a detection input (RULES.md §3.5).
- Reach a chain except through `packages/chain-adapter` and the two managed RPC vendors (RULES.md §3.9).
- Order events by arrival time instead of `(block.number, log_index)` (RULES.md §3.18).
- Move a `finalized` cursor backwards (RULES.md §3.15).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
