# backend/billing

Plans, metering, the fee ledger, and Stripe + stablecoin invoices.

- **Canonical name:** `billing` (charter §2.5)
- **Package:** `@gateway/billing`
- **Status:** health-endpoint-only skeleton; no domain logic yet.
- **Uses packages:** none yet.

## Owning design docs

- [`04-lld-data-billing.md`](../../docs/design/04-lld-data-billing.md) §4
- [`DESIGN.md`](../../docs/design/DESIGN.md) II.4.6
- [`.claude/rules/payments.md`](../../.claude/rules/payments.md)

## Run, build, test

```bash
pnpm --filter @gateway/billing run build
pnpm --filter @gateway/billing run start      # node dist/main.js on port 3016 (or $PORT)
pnpm --filter @gateway/billing run test
pnpm --filter @gateway/billing run typecheck
pnpm --filter @gateway/billing run lint
```

Health: `GET http://localhost:3016/v1/health` (the signer's frozen route, 02-lld §9.1).

## Must never

- Meter anything but one settled inbound payment (RULES.md §2.9).
- Deduct fees from the payment flow or hold a pooled custodial fee balance — fees are billed (RULES.md §2.10).
- Let suspension block sweeps, confirmations or payout of received funds (RULES.md §2.11).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
