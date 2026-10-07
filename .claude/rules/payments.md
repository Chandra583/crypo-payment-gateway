# Scoped rules — payments & money

Authoritative: /RULES.md §2 (financial). Pointers only (02-bootstrap §22); RULES.md wins.

Load when touching: payment lifecycle, ledger/postings, billing/metering, quotes, settlement, refund/overpayment flows.

- Integer base units everywhere; decimals only from `assets`; no floats on money paths — RULES.md §2.1, §2.2.
- Rates are records, never calculators; quotes locked server-side — §2.3. Redirect ≠ payment; tx hash ≠ success — §2.4.
- `settled` is written only by `confirmator`, in the single `sweeps.finality`-triggered transaction — §2.5.
- Ledger is append-only; corrections = R9 reversals; R1–R9 are the only ways money appears; balanced groups enforced — §2.6, §2.7.
- Derived balances only — no `balance` column exists anywhere — §2.8.
- Metering unit = one settled inbound payment, nothing else — §2.9. Fees billed, never deducted; no pooled custodial balance — §2.10.
- Suspension never blocks sweeps/confirmations/payouts; `sweeper`/`confirmator` have zero billing reads — §2.11.
- Dwell SLO is published with a 24 h cap — §2.12. State machine verbatim per charter §2.7 (incl. `energy_provisioning`, `expiry_reason: window_elapsed|canceled`) — §2.13.
- Every balance-affecting event auditable — §2.14. Gas re-bill ≤ gas spent, priced at execution — §2.15.
- UI never implies success before backend verification — §2.16.
- No refund state machine: overpaid-resolution + single-send payout; cancel = `expired(canceled)` (02-bootstrap §1/§4).

Design sources: charter §2.7/§2.11/§2.12; 04-lld §3–§4; DESIGN II.1.5, II.2.3, II.4.4–II.4.6.
