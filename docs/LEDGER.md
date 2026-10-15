# LEDGER — Gateway

**Purpose:** the double-entry ledger in one page — money rules, chart-of-accounts shape, posting rules R1–R9, invariants — and where every number comes from.

**Sources (authoritative):** `docs/design/04-lld-data-billing.md` §3 (money rules §3.1, accounts §3.2, posting rules §3.3, invariants §3.4, reconciliation queries §3.5, settlement flow §3.6) and §2.7 (ledger DDL); `docs/design/DESIGN.md` II.4.4–II.4.5; custody stance per `docs/design/00-design-charter.md` §2.1 — recorded in `docs/adr/0002-custody-model.md`.

**Supersession:** This doc summarizes; docs/design/ governs until an explicit supersession note appears here.

## What it is

Not a "transaction table": a real double-entry ledger — `ledger_accounts` + append-only `ledger_entries` (`led_`, `acct_`), debit/credit legs grouped by `txn_group_id`, with per-group per-unit Σdebits = Σcredits enforced by a `DEFERRABLE INITIALLY DEFERRED` COMMIT-time trigger (04-lld §3.4 inv. 1). It replaces the teardown subject's scalar `total_unpaid_fees` (T §7) with derived balances. Billing lives entirely here; **fees are billed, not deducted** — the sweep always moves the payer's full amount (charter §2.12; T §13.1).

## Money rules (04-lld §3.1 — apply everywhere)

Never float (BigInt + NUMERIC only); base units at rest and in transit, decimals at presentation edges only; rates are **records, never calculators**; cross-unit postings never convert implicitly — crypto↔USD linkage is two balanced sub-groups under one `txn_group_id` + a recorded quote id; balance is per unit.

## Chart of accounts (04-lld §3.2; patterns, full table there)

Account codes are patterned, per-merchant or per-chain where noted: receivables `ar.fees:{mer}` / `ar.gas:{mer}`; revenue `rev.subscription` / `rev.fees` / `rev.gas_recovery` (pairs with gas expense, net ≈ 0 by design); cash `cash.stripe` (⚠ gross/fee split mapping) / `cash.stablecoin:{chain}`; treasury mirrors `gas_wallet:{chain}`; expenses `exp.gas:{chain}` / `exp.writeoff`; liability `liab.credits:{mer}`; contra `adj.clearing` (always paired, always referencing an audit row). Types: `asset|liability|revenue|expense|contra`; `currency_mode ∈ fiat_usd|crypto`.

## Posting rules R1–R9 — the only ways money appears

One `txn_group_id` each, idempotent, same transaction as their trigger (full table with amounts: 04-lld §3.3 / DESIGN II.4.5):

- **R1** `subscription_charge` — period start/proration (`billing.invoice` job).
- **R2 / R2b** `overage_fee_accrued` / `value_cap_fee_accrued` — at `settled`, when rollup position > plan N / `usd_value_minor` > value cap.
- **R3a / R3b** `gas_spent` / `gas_rebill_accrued` — collect leg final; posted **inside `confirmator`'s single settlement transaction** from the `sweeps.finality` `gas_cost` DTO via billing's shared posting library (CR-09/P-01); one `txn_group_id`, crypto and USD legs balancing independently.
- **R4** `gas_wallet_funded` — treasury top-up (dual control).
- **R5a / R5b** `fee_invoice_settled_stripe` / `_stablecoin` — Stripe `invoice.paid` webhook / `payment.settled` on the invoice's `purpose='fee_invoice'` deposit address (over/short carry = GD-31).
- **R6a / R6b** `credit_topup` / `credit_consumed` — prepaid credit lots (dormant at MVP, GD-33).
- **R7** `receivable_written_off` — admin dunning terminal action (step-up + audit).
- **R8** `adjustment` — manual correction, maker-checker, must reference an `audit_log` row.
- **R9** `entry_reversed` — the only correction mechanism: mirror legs, sides swapped, `reversal_of` set, new `txn_group_id`.

TRON delegation legs bill 0 at MVP (GD-19); operator-overhead spends emit **no** re-bill — platform ops are never billable to a merchant (DESIGN II.1.5).

## Invariants (04-lld §3.4 — carry into code and tests)

1. **Balanced per group per unit** — COMMIT-time trigger; an unbalanced group dies at COMMIT (tested in P1.T6.S2).
2. **Append-only** — role REVOKE + trigger; corrections are R9 reversals, never UPDATE/DELETE.
3. **Attributed** — every entry carries `(event_type, source_type, source_id)`; no "misc" postings.
4. **Idempotent** — partial unique `(event_type, source_id, account_id, direction) WHERE reversal_of IS NULL`; re-delivered jobs no-op.
5. **Derived balances only** — no `balance` column exists anywhere; balances are `SUM()` over entries (optional materialized view for display, never for enforcement).

Pending vs available is a query over entry states, not a stored number (DESIGN II.4.4). Rule 4 adjunct: `sweeper`/`confirmator` have no billing reads at all — suspension never blocks money already in flight (04-lld §4.7; DESIGN II.4.6).

## The settlement transaction (where most postings happen)

On `sweeps.finality {status:"final"}`, `confirmator` — sole `settled` writer (CR-11) — executes ONE Postgres tx: payment → `settled` + `settled_at` + frozen `usd_value_minor`; `events` + `webhook_outbox` rows (`payment.completed`); R3a+R3b; R2/R2b if due — then the metering Lua post-commit (P-01; sequence diagram 04-lld §3.6). On `"failed"`, nothing posts; the payment stays pre-settled and the sweep routes to the retry/operator path.

## Custody context (pointer)

The ledger accounts for fees, gas and treasury — **never payer principal as a platform balance**: disclosed short-dwell custody with Option-B direct sweep means custody exposure is the dwell window itself, published as NFR-5. Decision of record: `docs/adr/0002-custody-model.md` (charter §2.1; T §13.1; DESIGN 0.2).

## Repo-operational notes

- `packages/ledger` (P1.T6) implements R1–R9 as the **only** posting API, chart-of-accounts resolution, `txn_group_id` discipline, in-transaction call contract, and the frozen `gas_cost` DTO type (02-lld §7.3).
- **As built (P1.T6, 2026-10-14):** one function per rule (`postSubscriptionCharge` R1, `postOverageFee` R2, `postValueCapFee` R2b, `postGasCost` R3a+R3b, `postGasWalletFunded` R4, `postFeeInvoicePaidStripe` R5a, `postFeeInvoicePaidStablecoin` R5b, `postCreditTopup` R6a, `postCreditConsumed` R6b, `postReceivableWrittenOff` R7, `postAdjustment` R8, `postReversal` R9). Each writes one balanced group with one parameterised INSERT inside a savepoint, one posting at a time per connection, at READ COMMITTED or SERIALIZABLE: outside a transaction it refuses, a replay returns the original group, a replay that differs or would add legs is refused and leaves nothing, and any refusal leaves the caller's transaction usable. Every rule touching a merchant's `ar.*` or `liab.credits` account first takes that merchant's one ledger lock (a transaction advisory lock), so a merchant's postings serialise in one order: at READ COMMITTED, R6b, R7 and R9 read their balance after the lock; at SERIALIZABLE a stale read is aborted by Postgres (`40001`, retryable). A transaction posting for several merchants posts them in merchant-id order. Inputs are bound to Postgres truth: R3 to the recorded `sweeps` row (payment, merchant, chain, native total, USD re-bill), R2/R2b to the payment's merchant, R8 to a chart account (`ChartRef`). Computed amounts round down (GD-78, operator ruling). Cross-unit rules complete each unit through `adj.clearing` (USD) and `adj.clearing:{chain}` (crypto) (operator ruling, GD-75). Migration 005 backs this in the database: a leg is reversed at most once, `event_type` is one of the 13 §3.3 names, each leg's amount form matches its account's `currency_mode`, and a crypto leg's asset is on its account's chain. Caller contracts the design leaves open: GD-79; re-posting an event after its reversal: GD-80.
- Property tests required before any money feature: balanced groups per rule, trigger kill on unbalanced, replay no-op, derived-balance query (P1.T6.S2; DoD 8 class).
- Daily reconciliations (a)–(d) over this ledger: `docs/RECONCILIATION.md`. Open items: GD-19, GD-31, GD-33. Live register: `docs/DECISION_LOG.md`.
