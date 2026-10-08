# backend/pricing

Fiat quotes for payments: cached feed reads with a staleness ceiling. The feed vendor is still open (GD-59).

- **Canonical name:** `pricing` (charter §2.5)
- **Package:** `@gateway/pricing`
- **Status:** health-endpoint-only skeleton; no domain logic yet.
- **Uses packages:** none yet.

## Owning design docs

- [`DESIGN.md`](../../docs/design/DESIGN.md) II.2.3 (quote block), II.2.6 (quote mechanics)
- [`docs/EXCHANGE_RATES.md`](../../docs/EXCHANGE_RATES.md)
- [`.claude/rules/payments.md`](../../.claude/rules/payments.md)

## Run, build, test

```bash
pnpm --filter @gateway/pricing run build
pnpm --filter @gateway/pricing run start      # node dist/main.js on port 3017 (or $PORT)
pnpm --filter @gateway/pricing run test
pnpm --filter @gateway/pricing run typecheck
pnpm --filter @gateway/pricing run lint
```

Health: `GET http://localhost:3017/v1/health` (the signer's frozen route, 02-lld §9.1).

## Must never

- Act as a calculator: rates are records, the quote is locked server-side, and clients never supply or choose a rate (RULES.md §2.3).
- Use floats on a money path — integer base units only (RULES.md §2.1).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
