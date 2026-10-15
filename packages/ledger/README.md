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

- **One function per rule** (`src/rules.ts`), R1–R9 and nothing else; the generic group writer (`postGroup`) and account minting (`resolveAccount`) are internal and not exported. Each rule returns `posted`, `already_posted` (a replay: the original group) or `nothing_to_post` (the amount came to zero).
- **Inside the caller's transaction, one posting at a time per database session.** Each posting claims the session with a one-statement check-and-set of a transaction-local setting, then opens a savepoint: a call outside a transaction is refused; a second posting started on the same session while one is in flight is refused, whichever JS object (client, pool client, wrapper) it arrives through; READ COMMITTED or SERIALIZABLE only (REPEATABLE READ is refused: the balance-bounded rules read a derived balance after taking a lock). Any refusal rolls back to the savepoint, so the caller's transaction stays usable and nothing is half-written; a replay that would add legs is refused (`partial_replay`).
- **One ledger lock per merchant.** Every rule that touches a merchant's `ar.*` or `liab.credits` account first takes that merchant's transaction advisory lock, before minting or reading anything, so all postings for one merchant serialise in one order (within a rule, and across several rules in one transaction such as the settle transaction's R3 then R2). R6b cannot overdraw credits, R7 writes off only what is still owed, R9 cannot reverse credits already consumed. A transaction posting for **several** merchants must post them in merchant-id order. Callers treat `40001` (SERIALIZABLE) and `40P01` (a deadlock, e.g. two first-ever mints of the same platform accounts in opposite order) as retryable: Postgres aborts the transaction and no money moves.
- **Amounts are bigint**, in base units (crypto) or minor units (USD), checked at run time. Computed amounts round down (`src/money.ts`, GD-78). Fee rates are basis points in 0..10 000.
- **Bound to Postgres truth.** R2/R2b refuse a payment that is not the merchant's; R3 refuses a `gas_cost` DTO whose sweep, payment, merchant, chain, native total or USD re-bill differs from the recorded `sweeps` row; R5b/R6a/R8 put only stablecoins into `cash.stablecoin` and R8 only the native coin into `gas_wallet`/`exp.gas`; R7 refuses an audit row already used to write off another account.
- **Accounts come from the chart** (`src/chart.ts`, 04-lld §3.2), minted on first use and checked against it after; a code outside the chart, or a row that contradicts it, is refused (`account_mismatch`). R8 names its target as a `ChartRef`, never a free code. `adj.clearing` is split by unit.
- **Balances are derived** (`src/balances.ts`): `debitBalance`, `creditBalance`, `merchantOutstandingMinor`.
- **Refusals** the library detects are `LedgerError` with a code: `unbalanced`, `unit_mismatch`, `replay_mismatch`, `partial_replay`, `insufficient_balance`, `account_mismatch`, `invalid_input`, `unknown_asset`, `not_found`. Two other kinds of error can reach a caller: the money helpers (`mulDivFloor`, `basisPointsFloor`, `parseUnsigned`, `scaleOf`) throw `RangeError` on bad arguments when called directly, and database errors (the §3.4 balance trigger at COMMIT, migration 005's leg trigger, connection failures) pass through as the driver's errors.

Caller contracts the design leaves open (R3b's USD source and sweep binding, R6b's split, R7/R8 sources and semantics) are GD-79 in `docs/DECISION_LOG.md`; re-posting an event after its reversal is GD-80.

## Run, build, test

```bash
pnpm --filter @gateway/ledger run build      # tsc -> dist/
pnpm --filter @gateway/ledger run test      # DB-free: money, chart, DTO, refusals
infrastructure/ci/migrations/db-gate.sh       # runs test:db on Postgres, as app_rw: R1–R9 exact legs, refusals, forced races
LEDGER_PROPERTY_SEED=1 infrastructure/ci/migrations/db-gate.sh   # replay a property run (a failing run names its seed in the test title)
pnpm --filter @gateway/ledger run typecheck
pnpm --filter @gateway/ledger run lint
```

## Must never

- Update or delete a ledger entry — corrections are R9 reversals (RULES.md §2.6).
- Post money outside R1–R9, or post an unbalanced group (RULES.md §2.7).
- Store a balance — balances are derived by query (RULES.md §2.8).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
