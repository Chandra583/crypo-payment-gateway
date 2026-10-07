# Workflow 03 — generic-payment-feature

**Source:** `docs/design/bootstrap/04-graph-catalog-roles.md` §2.3 (the 01-stack B.5 19-step loop expressed as a graph), with §0 shared conventions. Spec of record per the step-3 verdict (`docs/CLAUDE_CODE_STACK.md` §3). Owner hat: whichever hat owns the feature's design section. Used by: every normal/financial feature (Phases 1–7); the default implementation graph.

## Goal

Deliver one feature as the smallest safe change, spine-ordered, tests-first, with the payment-risk review and independent verification — inside pipeline stages S1–S5 (01-stack Part B), never bypassing them.

## Nodes

| # | Node | Role | Objective | Acceptance | Evidence |
|---|---|---|---|---|---|
| 1 | intake/scope | owning hat | Locate the feature in DESIGN III.2's quarter + the GD item it closes | Sits inside the III.1 ordering; no charter pin re-opened | Citation |
| 2 | read rules + owning section | owning hat | RULES.md + the owning design section via the 02 §19 map | Sections named | Reading list |
| 3 | frozen-interface check | owning hat | Signer API II.1.7, chain-event schema, webhook contract II.3.1, error catalog P-02, table/queue names II.4.1/II.4.7 | Canonical vocabulary verbatim (charter §5.1) | Checklist |
| 4 | dependency check | A | Validate against the III.1 spine (no sweeper work before confirmator) | No build-ahead | Spine citation |
| 5 | hat analyses (∥) | Payment ∥ API ∥ Database ∥ Security — affected hats only | Per-domain design notes | §57 cost rule: only affected hats spawn | Notes |
| 6 | tests-first | Test Engineer (QA) | III.4 L1 classes for the new/changed behavior | Tests exist and fail before implementation | Red run |
| 7 | implement | owning hat | Smallest safe change; no speculative cleanup; no new libraries without a recorded reason | Diff minimal | Diff |
| 8 | unit + integration | QA | L1 incl. webhook/ledger/reconciliation classes (02 §27) | Green | CI run |
| 9 | security + code review | E + built-ins | `/security-review` + `/code-review` | No unmitigated ≥ high finding | Review outputs |
| 10 | payment-risk review (step 17) | Payment Domain Specialist (all hats) | Transition legality (charter §2.7), R1–R9 untouched-or-paired-tested, I-1…I-12 undisturbed, idempotency II.2.4, webhook contract II.3.1 | **Checklist passes in full** | Checklist w/ refs |
| 11 | E2E (conditional) | E2E Engineer | Testnet lane(s) for chain-touching; Playwright for checkout/dashboard-touching | Lane green | Run artifacts |
| 12 | independent-verify | Independent Verifier (non-author) | Run the L1 suite + retired-literal grep on the diff | Green + grep clean | Transcript |
| 13 | docs sync | owning hat | Spec-diff ⇒ changelog-diff (CI-enforced, II.6.3); dated amendment logs | CI gate green | Docs diff |

## Edges

1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → (11) → 12 → 13 → ship (S5). Any FAIL routes back to 7 (repair → reverify — Validation Chain).

## Failure routing (§0.2 default)

PERMANENT (design conflict found mid-loop): STOP → workflow 02 intake; never silently diverge. UNKNOWN: BLOCKED + GD row.

## Human gates

None intrinsic. Signer-policy / migration / ledger / authz diffs trigger **CODEOWNERS human review** (02 §34; A.3-R4 — agents may never weaken gates). Four-eyes pairing on III.5 shared surfaces.

## Exit condition

PR merged with the 03 §71 report; step-10 checklist attached; status PASS (or AWAITING_HUMAN at CODEOWNERS).
