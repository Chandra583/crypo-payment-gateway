# backend/confirmator

The confirmation policy engine: drives `detected → confirming → confirmed`, amount classification and reorg compensation, and is the **sole writer of `settled`**.

- **Canonical name:** `confirmator` (charter §2.5)
- **Package:** `@gateway/confirmator`
- **Status:** health-endpoint-only skeleton; no domain logic yet.
- **Uses packages:** none yet.

## Owning design docs

- [`02-lld-chain.md`](../../docs/design/02-lld-chain.md) §4
- [`DESIGN.md`](../../docs/design/DESIGN.md) II.1.3
- [`docs/PAYMENT_STATE_MACHINE.md`](../../docs/PAYMENT_STATE_MACHINE.md)
- [`.claude/rules/payments.md`](../../.claude/rules/payments.md)

## Run, build, test

```bash
pnpm --filter @gateway/confirmator run build
pnpm --filter @gateway/confirmator run start      # node dist/main.js on port 3012 (or $PORT)
pnpm --filter @gateway/confirmator run test
pnpm --filter @gateway/confirmator run typecheck
pnpm --filter @gateway/confirmator run lint
```

Health: `GET http://localhost:3012/v1/health` (the signer's frozen route, 02-lld §9.1).

## Must never

- Write `settled` anywhere but the single settlement transaction triggered by `sweeps.finality` (RULES.md §2.5).
- Revert a payment that reached `confirmed` or later; only `detected → pending` and `confirming → detected|pending` may revert (RULES.md §3.2, §3.3).
- Read billing state — suspension never blocks confirmations (RULES.md §2.11).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
