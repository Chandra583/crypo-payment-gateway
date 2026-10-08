# packages/ledger

The posting library: R1–R9 as the only ways money appears, chart-of-accounts resolution, and the frozen `gas_cost` DTO.

- **Package:** `@gateway/ledger` — a shared library, never deployed alone
- **Status:** Buildable shell; filled at P1.T6. Named human reviewer in `.github/CODEOWNERS`.
- **Uses packages:** none yet.

## Owning design docs

- [`04-lld-data-billing.md`](../../docs/design/04-lld-data-billing.md) §3
- [`DESIGN.md`](../../docs/design/DESIGN.md) II.4.4–II.4.5
- [`docs/LEDGER.md`](../../docs/LEDGER.md)
- [`.claude/rules/payments.md`](../../.claude/rules/payments.md)

## Run, build, test

```bash
pnpm --filter @gateway/ledger run build      # tsc -> dist/
pnpm --filter @gateway/ledger run test
pnpm --filter @gateway/ledger run typecheck
pnpm --filter @gateway/ledger run lint
```

## Must never

- Update or delete a ledger entry — corrections are R9 reversals (RULES.md §2.6).
- Post money outside R1–R9, or post an unbalanced group (RULES.md §2.7).
- Store a balance — balances are derived by query (RULES.md §2.8).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
