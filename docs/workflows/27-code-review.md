# Workflow 27 — code-review

**Source:** `docs/design/bootstrap/04-graph-catalog-roles.md` §2.20, with §0 shared conventions. Spec of record per the step-3 verdict (`docs/CLAUDE_CODE_STACK.md` §3). Owner: the engineering loop (any hat) + built-ins. Used by: every PR (S4/S5); the heavy parallel lanes only on risk-tagged diffs (03 §57 cost rule).

## Goal

Review every diff with built-ins first, escalate risk-tagged diffs to parallel specialist lanes, and let nothing merge that weakens a gate, breaks a payment invariant, or skips its named human reviewer.

## Nodes

| # | Node | Role | Objective | Acceptance | Evidence |
|---|---|---|---|---|---|
| 1 | diff analysis | reviewer (any hat) | Changed files, risk tagging (money path? signer? migration? authz?) | Risk tag recorded | Tag note |
| 2 | built-ins | `/code-review` + `/security-review` | First-line review — **no marketplace double-install** (01-stack A.1/C4) | Findings triaged | Review outputs |
| 3 | parallel lanes (risk-tagged only, ∥) | specialist hats | correctness ∥ security ∥ **payment invariants** (B.5 step 17: charter §2.7 transition legality, R1–R9, I-1…I-12, idempotency II.2.4, webhook contract II.3.1) ∥ blockchain (dedupe keys, cursor semantics, finality bases) ∥ database (append-only, expand/contract) ∥ API (spec-first, closed catalogs P-02) ∥ testing (III.4 L1 coverage) ∥ observability (redaction deny-list, trace propagation) | Each lane reports findings with citations | Lane notes |
| 4 | dedupe + severity | reviewer | Merge findings; financial/security above cosmetic (paste §40 kept) | Ranked list | Findings table |
| 5 | independent verification on highs | Independent Verifier | Reproduce/falsify each high finding | REFUTED findings documented, not dropped | Verification notes |
| 6 | fixes | author | Apply fixes | Each finding closed or accepted-with-named-owner | Fix diff |
| 7 | re-review | reviewer (the verification node) | Re-run 2 (+3 where touched) on the fixed diff | Clean or re-cycled | Re-review output |

## Edges

1 → 2 → (3 iff risk-tagged) → 4 → 5 → 6 → 7 → merge lane (S5). 7 FAIL → 6. The re-review is the verification node (04-catalog §2.20).

## Failure routing (§0.2)

PERMANENT: a diff that weakens a blocking gate or invariant is rejected outright (never "merged to unblock" — A.3-R4). UNKNOWN behavior found in review: BLOCKED + investigation, never approved on hope.

## Human gates

**CODEOWNERS satisfied on signer/migrations/ledger/authz paths** (02 §34); **four-eyes on signer policy, posting rules, destination lifecycle** (DESIGN III.5; G7-class mechanics per `docs/HUMAN_GATES.md`). Pre-PR checklist (tests, diff, lockfile, migrations, authz, financial logic — 02 §34) complete before merge.

## Exit condition

Diff approved with: built-in reviews clean (or findings closed), risk lanes green where spawned, highs independently verified, CODEOWNERS/pairing satisfied; 03 §71 report on major reviews. Status ∈ {PASS, FAIL(finding), AWAITING_HUMAN(CODEOWNERS)}.
