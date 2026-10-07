# Workflow 02 — architecture-decision

**Source:** `docs/design/bootstrap/04-graph-catalog-roles.md` §2.2 (adapting the paste's graph 02), with §0 shared conventions. Spec of record per the step-3 verdict (`docs/CLAUDE_CODE_STACK.md` §3). Node contract + result states: `docs/VERIFICATION_POLICY.md`. Owner hat: A (Principal Architect). Used by: any genuinely new architecture decision; GD-register items with options.

## Goal

Take one decision statement from intake to a recorded outcome — either a citation to the already-pinned answer, or an operator-decided ADR + GD-register update — **without ever re-opening a pinned decision silently** (charter §0; 02 §40).

## Nodes

| # | Node | Role | Objective | Acceptance | Evidence |
|---|---|---|---|---|---|
| 1 | register-check | Principal Architect (A) | Is it pinned (charter §2) or an existing GD row (DESIGN IV.1)? **Pinned ⇒ STOP**: output = citation (+ optional "Design note — alternative considered") | Grep/citation against charter §2 vocabulary + `docs/DECISION_LOG.md`; no pinned item proceeds | The citation itself |
| 2 | current-state analysis | A | Name the DESIGN/LLD sections that govern today's state | Every claim cites file+section (Grounded Audit) | Section list |
| 3 | options (A ∥ B ∥ C) | A + affected hat(s) | Draft 2–3 real options | Each option in the DESIGN I.9/Appendix A format: why, alternative, tradeoff, failure mode, operational consequence (02 §44) | Option briefs |
| 4 | tradeoff/security/failure/ops analysis | affected hats (B/C/D/E as touched) | Analyze each option on all four axes | No frozen interface (DESIGN 0.4 owner map) changed without its owner hat present in the graph | Analysis notes w/ citations |
| 5 | architect review | A | Pick a recommendation | Recommendation names its losing alternatives | Review note |
| 6 | adversarial-refuter | Adversarial Refuter (never node 3–5's author) | Attack the chosen option's failure modes | Every attack answered or the option changes; REFUTED recorded, never dropped | Refutation log |
| 7 | independent-verify | Independent Verifier | Confirm no pinned decision was re-opened | Grep vs charter §2 vocabulary clean | Grep transcript |
| 8 | record | A | ADR (02 §42 P5 seed format — records, never re-decides) + GD-row add/close with next free number | ADR + register row consistent; `docs/DECISION_LOG.md` updated (W2 surface) | ADR diff + register diff |

## Edges

1 → (STOP with citation) | 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → human gate. Node 6 FAIL/REFUTED routes back to 3/5 with the finding.

## Failure routing (04-catalog §0.2 default)

PERMANENT: a proposal that re-opens a pin dies at node 1/7 with a finding. UNKNOWN (missing facts, e.g. vendor data): BLOCKED + a GD row naming owner/needed-by — never guessed prose.

## Human gates

**Operator decision on every ADR** (02 §7; 03 §53 G1 class — see `docs/HUMAN_GATES.md`). Scope expansion beyond MVP ⇒ AWAITING_HUMAN, never merged silently. **No code from this graph.**

## Exit condition

Either (a) STOP-with-citation delivered, or (b) ADR merged + GD row updated + operator decision recorded in `docs/DECISION_LOG.md`, with the 03 §71 11-field report filed. Final status ∈ {PASS, AWAITING_HUMAN, BLOCKED}.
