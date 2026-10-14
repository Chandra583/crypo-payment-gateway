# packages/ledger

The posting library: R1–R9 as the only ways money appears, chart-of-accounts resolution, and the frozen `gas_cost` DTO.

- **Package:** `@gateway/ledger` — a shared library, never deployed alone
- **Status:** Built at P1.T6 (2026-10-14), AWAITING_HUMAN (named review). Named human reviewer in `.github/CODEOWNERS`.
- **Uses packages:** `@gateway/shared` (ids, ChainKeys, `LEDGER_EVENT_TYPES`). No runtime dependency on a database driver: callers pass any `Queryable` (a `pg.Client` or `PoolClient`).

## Owning design docs

- [`04-lld-data-billing.md`](../../docs/design/04-lld-data-billing.md) §3
- [`DESIGN.md`](../../docs/design/DESIGN.md) II.4.4–II.4.5
- [`docs/LEDGER.md`](../../docs/LEDGER.md)
- [`.claude/rules/payments.md`](../../.claude/rules/payments.md)

## Using it

```ts
await client.query('BEGIN');
// … the business state change (e.g. payment → settled) …
await postGasCost(client, gasCostDto);                 // R3a + R3b, one group
await postOverageFee(client, { merchantId, paymentId, usdValueMinor, dailyPosition, includedDailyCount, overageBp });
await client.query('COMMIT');                          // the §3.4 trigger checks balance here
```

- **One function per rule** (`src/rules.ts`), R1–R9 and nothing else. Each returns `posted`, `already_posted` (a replay: the original group) or `nothing_to_post` (the amount came to zero).
- **Inside the caller's transaction.** Each posting opens a savepoint, so a call outside a transaction is refused, and a replay that would add legs is rolled back and refused (`partial_replay`), never half-written.
- **Amounts are bigint**, in base units (crypto) or minor units (USD). Computed amounts round down (`src/money.ts`, GD-78).
- **Accounts come from the chart** (`src/chart.ts`, 04-lld §3.2), minted on first use and checked against it after; a row that contradicts the chart is refused. `adj.clearing` is split by unit.
- **Balances are derived** (`src/balances.ts`): `debitBalance`, `creditBalance`, `merchantOutstandingMinor`.
- **Refusals** are `LedgerError` with a code: `unbalanced`, `unit_mismatch`, `replay_mismatch`, `partial_replay`, `insufficient_balance`, `account_mismatch`, `invalid_input`, `unknown_asset`, `not_found`.

Caller contracts the design leaves open (R3b's USD source, R6b's split, R7/R8 semantics) are GD-79 in `docs/DECISION_LOG.md`.

## Run, build, test

```bash
pnpm --filter @gateway/ledger run build      # tsc -> dist/
pnpm --filter @gateway/ledger run test      # DB-free: money, chart, DTO, refusals
infrastructure/ci/migrations/db-gate.sh       # runs test:db: R1–R9 property tests on Postgres, as app_rw
pnpm --filter @gateway/ledger run typecheck
pnpm --filter @gateway/ledger run lint
```

## Must never

- Update or delete a ledger entry — corrections are R9 reversals (RULES.md §2.6).
- Post money outside R1–R9, or post an unbalanced group (RULES.md §2.7).
- Store a balance — balances are derived by query (RULES.md §2.8).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
