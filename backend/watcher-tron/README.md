# backend/watcher-tron

TRON deposit detection: a head loop (provisional) and a solidified loop (final basis).

- **Canonical name:** `watcher-tron` (charter §2.5)
- **Package:** `@gateway/watcher-tron`
- **Status:** health-endpoint-only skeleton; no domain logic yet.
- **Uses packages:** none yet.

## Owning design docs

- [`02-lld-chain.md`](../../docs/design/02-lld-chain.md) §3
- [`DESIGN.md`](../../docs/design/DESIGN.md) II.1.2
- [`.claude/rules/blockchain.md`](../../.claude/rules/blockchain.md)

## Run, build, test

```bash
pnpm --filter @gateway/watcher-tron run build
pnpm --filter @gateway/watcher-tron run start      # node dist/main.js on port 3011 (or $PORT)
pnpm --filter @gateway/watcher-tron run test
pnpm --filter @gateway/watcher-tron run typecheck
pnpm --filter @gateway/watcher-tron run lint
```

Health: `GET http://localhost:3011/v1/health` (the signer's frozen route, 02-lld §9.1).

## Must never

- Use a payer-submitted tx hash as a detection input (RULES.md §3.5).
- Reach a chain except through `packages/chain-adapter` and the two managed RPC vendors (RULES.md §3.9).
- Order events by arrival time instead of `(block.number, log_index)` (RULES.md §3.18).
- Move a `finalized` cursor backwards (RULES.md §3.15).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
