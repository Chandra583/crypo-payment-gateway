# Scoped rules — graph usage policy

Authoritative: /RULES.md §1.5–§1.10 (general) + §10 (AI-agent); policy detail in `docs/GRAPH_ENGINEERING.md` ← 03-graph-os-core §§6–9, 56–60, 71. Pointers only (02-bootstrap §22); RULES.md wins.

Load when: spawning agents, running workflows/graphs, writing node outputs or gate verdicts.

- **Cost rule (03-graph §57, kept word-for-word as this file's header rule):** the goal is maximum verification value, not maximum agent count. No multi-agent graph for renames, typos, formatting, imports, simple type errors. Graphs are for: signer/policy changes, payment state-machine changes, posting-rule/ledger changes, sweep/settlement logic, reconciliation investigations, security audits, release gates, GD-register architecture decisions, incidents, risky migrations — RULES.md §1.10.
- **Result states (03-graph §9):** `PASS, FAIL, REFUTED, UNVERIFIABLE, BLOCKED, AWAITING_HUMAN`, used verbatim; never convert UNVERIFIABLE→PASS or UNKNOWN→FAIL without evidence — §1.6. UNVERIFIABLE on money paths = hold state + alert; UNKNOWN money outcomes route to reconciliation/manual-match.
- **Node contract (03-graph §8):** every node declares NAME/ROLE/OBJECTIVE/INPUTS/ALLOWED CONTEXT/TOOLS/OUTPUT/EVIDENCE/ACCEPTANCE/FAILURE STATES/RETRY/NEXT; frozen interfaces are the only hand-off shapes; never output "Looks valid."
- **Output standard (03-graph §71):** the 11-field report, every major graph; evidence per §55 classes — §1.7. Never "Done."
- **Graph card (operator rule 2026-10-13):** post it before any work, simple lane included; skipped nodes are reported with a reason; unverified ≠ PASS — `docs/GRAPH_ENGINEERING.md` §11.
- Workflow storage follows the step-3 verdict in `docs/CLAUDE_CODE_STACK.md`: if `.claude/workflows/` is unsupported, specs live in `docs/GRAPH_ENGINEERING.md`, state in `docs/IMPLEMENTATION_PLAN.md`/`docs/DECISION_LOG.md` — never invent a graph runner (03-graph §6).
- Graph changes to release gates, invariant graphs, human gates, signer policy, posting rules, destination lifecycle = human-reviewed PRs (03-graph §59; RULES.md §12.9–§12.11).
- A graph edge contradicting the DESIGN III.1 spine is invalid; fix the graph, never the spine (PHASES.md P0.T15).
