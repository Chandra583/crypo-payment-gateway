# backend/sweeper

Gas top-up and direct one-hop sweep from the deposit address to the merchant's registered payout address; emits `sweeps.finality`.

- **Canonical name:** `sweeper` (charter §2.5)
- **Package:** `@gateway/sweeper`
- **Status:** health-endpoint-only skeleton; no domain logic yet.
- **Uses packages:** none yet.

## Owning design docs

- [`02-lld-chain.md`](../../docs/design/02-lld-chain.md) §6–§8
- [`DESIGN.md`](../../docs/design/DESIGN.md) II.1.5–II.1.6
- [`.claude/rules/blockchain.md`](../../.claude/rules/blockchain.md)

## Run, build, test

```bash
pnpm --filter @gateway/sweeper run build
pnpm --filter @gateway/sweeper run start      # node dist/main.js on port 3013 (or $PORT)
pnpm --filter @gateway/sweeper run test
pnpm --filter @gateway/sweeper run typecheck
pnpm --filter @gateway/sweeper run lint
```

Health: `GET http://localhost:3013/v1/health` (the signer's frozen route, 02-lld §9.1).

## Must never

- Sweep to anything but the payment's live registered payout binding (RULES.md §3.1).
- Auto-terminate a sweep job while funds are still on the deposit address (RULES.md §3.14).
- Write `settled` — only `confirmator` does (RULES.md §2.5).
- Read billing state — suspension never blocks sweeps (RULES.md §2.11).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
