# ADR-0004 — Ledger model: double-entry, append-only, R1–R9, derived balances only

**Status:** Accepted (recorded from design, 2026-10-05) — pre-made by 04-lld §3; records, does not re-open

## Context

The teardown subject tracked money in a scalar `total_unpaid_fees` column and deducted fees from a pooled custodial balance (T §7, §13.1) — unauditable and dishonest by construction. A payment gateway needs money appearance to be enumerable, balanced, attributed, idempotent, and correctable without mutation.

## Decision

- **Real double-entry ledger:** `ledger_accounts` + append-only `ledger_entries` (REVOKE + trigger); per-`txn_group_id`, per-unit Σdebits = Σcredits enforced by a DEFERRABLE COMMIT-time constraint trigger.
- **Posting rules R1–R9 are the only ways money appears** (04-lld §3.3): subscription, overage/value-cap, gas spent + gas re-bill (inside the settlement transaction, CR-09/P-01), treasury funding, fee-invoice settlement (Stripe/stablecoin), credits, write-off, maker-checker adjustment, reversal.
- **Corrections are R9 compensating reversals** under a new `txn_group_id` — never UPDATE/DELETE.
- **Derived balances only — no `balance` column exists anywhere**; pending vs available is a query over entry states.
- Idempotent postings via the partial unique index `(event_type, source_id, account_id, direction) WHERE reversal_of IS NULL`.
- Chart of accounts per DESIGN II.4.4; cross-unit linkage via paired balanced sub-groups + recorded quote ids, never implicit conversion.

## Consequences

Every balance is reproducible from history (NFR-9); re-delivered jobs post once; daily reconciliations (a)–(d) become mechanical (04-lld §3.5) and 14 zero-drift days gate GA (DoD 8); the posting library (`packages/ledger`, shared, in-transaction) must exist before the first sweep (DESIGN III.1-1); fees are billed, never deducted (Rule 4: suspension never blocks money paths).

## Sources

`docs/design/04-lld-data-billing.md` §3 (§3.1–§3.6), §2.7; `docs/design/DESIGN.md` II.4.4–II.4.6; `docs/design/teardown/synthesis-final.md` §7, §13.1; `docs/design/bootstrap/02-project-bootstrap.md` §9.
