# packages/shared

The one vocabulary source: ID-prefix registry + ULID codec, ChainKeys, the closed webhook event catalog, payment/payout states and the legal payment transitions, the closed 20-slug problem catalog and the API-key scopes.

- **Package:** `@gateway/shared` — a shared library, never deployed alone
- **Status:** Filled at P1.T2.S1; `problems.ts` (P-02 catalog) and `api-scopes.ts` (CR-10) added at P1.T7.S1.
- **Uses packages:** none yet.

## Owning design docs

- [`DESIGN.md`](../../docs/design/DESIGN.md) IV.3 (ID prefixes), II.2.3 (status codes)
- [`00-design-charter.md`](../../docs/design/00-design-charter.md) §2.5, §2.7, §2.9
- [`docs/flow/payment-lifecycle.md`](../../docs/flow/payment-lifecycle.md)

## Run, build, test

```bash
pnpm --filter @gateway/shared run build      # tsc -> dist/
pnpm --filter @gateway/shared run test
pnpm --filter @gateway/shared run typecheck
pnpm --filter @gateway/shared run lint
```

## Must never

- Let a consumer re-declare a name defined here — consumers import (RULES.md §1.2).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
