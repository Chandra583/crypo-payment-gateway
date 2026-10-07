# Workflow 08 — ledger

**Source:** `docs/design/bootstrap/04-graph-catalog-roles.md` §2.8, with §0 shared conventions. Spec of record per the step-3 verdict (`docs/CLAUDE_CODE_STACK.md` §3). Owner hat: D (Ledger Specialist); paired with E1 on the shared surface (DESIGN III.5). Used by: P1.T5–T6 ledger core + posting library, billing postings (P5.T6), every posting-rule-touching change.

## Goal

Every financial event enters the ledger only through **posting rules R1–R9 — the only ways money appears** (DESIGN II.4.5; 04-lld §3.3) — as balanced, idempotent, append-only entry groups with derived balances only.

## Nodes

| # | Node | Role | Objective | Acceptance | Evidence |
|---|---|---|---|---|---|
| 1 | posting-rule resolution | Ledger Specialist (D) | Map the financial event to its R-rule; anything with no R-rule is a design defect, not a new posting | R1–R9 closed set; no ad-hoc postings | Rule citation |
| 2 | account resolution | D | Resolve against the chart of accounts (04-lld §3.2; II.4.4: `ar.fees:{mer}`, `rev.gas_recovery`, `gas_wallet:{chain}`, …) | Account names verbatim from the chart | Account refs |
| 3 | legs | D | Debit/credit legs under **one `txn_group_id`** | Per-group per-unit Σdebits = Σcredits | Group rows |
| 4 | transactional write | D | Write **inside the same tx** as the business transition (e.g. the settle tx of workflow 06) | In-transaction call contract honored (P1.T6) | Tx test |
| 5 | checks (∥) | D + E | Double-entry ∥ invariant ∥ duplicate ∥ authorization checks | `DEFERRABLE INITIALLY DEFERRED` COMMIT trigger kills an unbalanced group **in test** (DoD 8 class); partial-unique index `(event_type, source_id, account_id, direction)` no-ops replays; append-only (REVOKE + trigger) intact; R8 adjustments reference audit rows | Trigger-kill test; replay test |
| 6 | ledger verification | Independent Verifier | Recompute a sampled day's balances from `ledger_entries` and compare with the API's derived figures | **No `balance` column exists anywhere** (principle 31); recomputation matches | Recompute diff |

## Edges

1 → 2 → 3 → 4 → 5 → 6. The posting-rules L1 test class (every R-rule vs the trigger) runs under every edge; corrections enter only as **R9 reversals under a new `txn_group_id`** — never UPDATEs (02 §3).

## Failure routing (§0.2)

A trigger rejection is **PERMANENT** (a bug — fixed in code, never retried into place). A missing posting surfaces as reconciliation query (c) drift → workflow/graph 09 → graph 26 investigation — **never a hotfix UPDATE**. UNKNOWN: hold + investigate.

## Human gates

**R8 manual adjustments = staff dual control** (initiator ≠ approver, server-enforced — 05-lld §6.4; 03 §53 G8 class, `docs/HUMAN_GATES.md`). Posting-rule diffs are CODEOWNERS + paired-review surfaces (III.5; A.3-R4).

## Exit condition

Posting library green on: every R-rule balanced, unbalanced-commit death, replay no-op, derived-balance recomputation match; 03 §71 report filed. Status ∈ {PASS, FAIL(finding), AWAITING_HUMAN(R8)}.
