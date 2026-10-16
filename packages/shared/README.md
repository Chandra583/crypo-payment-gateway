# packages/shared

The one vocabulary source: ID-prefix registry + ULID codec, ChainKeys, the closed webhook event catalog, payment/payout states and the legal payment transitions, the closed 20-slug problem catalog, the API-key scopes, the posting-rule vocabulary, and the chain-event schema v1 with its dedupe keys and job ids.

- **Package:** `@gateway/shared` — a shared library, never deployed alone
- **Status:** Filled at P1.T2.S1; `problems.ts` (P-02 catalog) and `api-scopes.ts` (CR-10) added at P1.T7.S1; `ledger.ts` at P1.T6; `chain-events.ts` (02-lld §2.5–§2.6, FROZEN: the four event kinds, the event shapes, the §2.5 dedupe keys and the P-03 job ids) at P2.T4.S1.
- **Uses packages:** none yet.

## Owning design docs

- [`DESIGN.md`](../../docs/design/DESIGN.md) IV.3 (ID prefixes), II.2.3 (status codes)
- [`00-design-charter.md`](../../docs/design/00-design-charter.md) §2.5, §2.7, §2.9
- [`02-lld-chain.md`](../../docs/design/02-lld-chain.md) §2.5–§2.6 (chain events)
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
