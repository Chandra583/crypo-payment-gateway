# GRAPH_ENGINEERING.md — Graph OS governance for this repo

**Sources:** `docs/design/bootstrap/03-graph-os-core.md` ("03") §§1–3, 7–9, 10–11, 56–60, 71, 76–78 + `docs/design/bootstrap/04-graph-catalog-roles.md` ("04-catalog") §§0–2 (workflow shapes) — summarize-and-point per the 02-bootstrap §19 regime; the design package stays authoritative. Companion repo docs: `docs/VERIFICATION_POLICY.md` (result states/evidence), `docs/HUMAN_GATES.md` (G1–G8), `docs/AGENT_ROLES.md` (who executes nodes), `docs/CLAUDE_CODE_STACK.md` §3 (the storage verdict). Authored at P0.T12, 2026-10-07.

**Most important rule (03 §77, kept verbatim-in-spirit):** the graph is never the source of truth; it is the execution mechanism. Truth chain: charter → FIX-PLAN → DESIGN.md → LLDs → RULES.md → the invariant graphs (03 §§43–45) → evidence (03 §55). Graph state that disagrees with the package is a bug in the graph.

## 1. Mental model — five layers + frozen context (03 §1, condensed)

1. **Product/business** — done, vendored: charter §1, DESIGN Part I, DoD III.3, GD register → `docs/DECISION_LOG.md`.
2. **Engineering context** — CLAUDE.md, RULES.md, the 30-row docs tree, and the vendored package at `docs/design/` (the anchor).
3. **Graph orchestration** — this doc + the 03/04-catalog graph definitions: master graph (03 §10), gates (03 §11/§53), node contract (03 §8), invariant graphs (03 §§43–45), governance (03 §§56–60).
4. **Engineering tooling** — the 01-stack A.1 registry is the sole authority, live copy in `docs/CLAUDE_CODE_STACK.md`.
5. **Software/infrastructure** — the 13 canonical services + §72 tree; built from Phase 1, never during bootstrap.

Our addition (03 §1): the design package is a **sixth artifact class — frozen context** — outranking everything a graph produces.

## 2. Principles (03 §2, condensed)

The paste's principles 1–24 are adopted verbatim-in-spirit; Gateway appends **25–31** (same rank, each MUST-level elsewhere): 25 no key-export path ever; 26 suspension never blocks sweeps; 27 `settled` written only by `confirmator` (CR-11/P-01); 28 metering unit = one settled inbound payment; 29 agents testnet-only on the key/broadcast plane (01-stack A.3 R1–R8); 30 `confirmed` never reverts (I-3); 31 derived balances only — no `balance` column anywhere. Full text: 03 §2.

## 3. Source-of-truth hierarchy (03 §3 = 02-bootstrap §41)

`CLAUDE.md → RULES.md → docs/design/ (charter supreme → DESIGN.md → LLDs + FIX-PLAN) → docs/PRD.md → docs/ARCHITECTURE.md → domain docs → ADRs → graph workflows → implementation → test/evidence.`
Graph workflows rank **below ADRs, above implementation**: a workflow never overrides a domain doc; an agent's in-graph output never overrides a workflow definition. Conflict rules: security > convenience; financial safety > generic convention; decided architecture > assumption; record (GD register), never silently resolve.

## 4. Storage model — the step-3 verdict (P0.T3; 03 §6)

**Verdict 2026-10-07 (Claude Code 2.1.286): native support is partial — `.claude/workflows/` exists (dynamic-workflow JS scripts, session-scoped state, no mid-run human input); `.claude/graph-state/` does not exist → the 03 §6 fallback is ADOPTED.** Full evidence: `docs/CLAUDE_CODE_STACK.md` §3.

| Concern | Lives in |
|---|---|
| Execution | Orchestrator + role agents (01-stack Part C; `docs/AGENT_ROLES.md`) + the Workflow tool for single-session fan-out/verification runs |
| Workflow specs (source of record) | `docs/workflows/*.md` — Q1 shortlist, 03 §8 node-contract format |
| Long-horizon state | `docs/IMPLEMENTATION_PLAN.md` + `PHASES.md` checkboxes + `docs/DECISION_LOG.md` |
| Human gates | `docs/HUMAN_GATES.md`; a gated sequence splits into separate runs at each AWAITING_HUMAN |
| Parallel runners | **None, ever** (03 §6 rule; 01-stack A.0-3) |

Rider (03 §77 / open item 8): any native run state is rebuildable context — it may speed orchestration, never change a decision. Saved `.claude/workflows/` scripts, if ever created, are derived conveniences; the `docs/workflows/*.md` spec is authoritative and divergence is drift (graph 29).

## 5. Node contract (03 §7–§8)

Every graph declares: Goal, Inputs, Context, Nodes (specialists + verifier), Dependencies, Typed hand-offs, Evidence, Gates, Failure paths, Final artifact. Every important node declares: NODE NAME, ROLE, OBJECTIVE, INPUTS, ALLOWED CONTEXT, TOOLS, OUTPUT, EVIDENCE, ACCEPTANCE CRITERIA, FAILURE STATES, RETRY POLICY, NEXT NODE. A node must never output simply "Looks valid" (03 §8; backed by the §71 output standard). Typed hand-offs are the **already-frozen interfaces** — chain-event schema (02-lld §2.6), signer API + refusal enum (02-lld §9.1/P-06), webhook envelope (DESIGN II.3.4), `sweeps.finality` (P-01), `gas_cost` DTO (CR-09), error catalog (P-02) — never ad-hoc payloads for pinned surfaces. Worked example node (`blockchain-verifier`, incl. the TRON variant): 03 §8.

## 6. Result states (03 §9)

`PASS / FAIL / REFUTED / UNVERIFIABLE / BLOCKED / AWAITING_HUMAN` — used in every node output, milestone gate, and report. **Never convert UNVERIFIABLE into PASS; never convert UNKNOWN into FAIL without evidence.** Bindings: UNVERIFIABLE on money paths ⇒ hold + alert + explicit resolution; UNKNOWN financial outcomes ⇒ reconciliation/manual-match; AWAITING_HUMAN ⇒ a named §53 gate. Full policy: `docs/VERIFICATION_POLICY.md`.

## 7. Master goal graph + milestone gates (03 §§10–11)

One persistent goal graph — "Build and productionize Gateway V1" — decomposing **approved objectives only** (new scope = GD register + operator). The paste's M0–M18 are audit labels; execution authority is **DESIGN Part III** (spine III.1, quarters III.2, DoD III.3); the reconciled M0–M18 → phase mapping is deposited in `docs/IMPLEMENTATION_PLAN.md` (P0.T14) and must not drift from 03 §10 / 02 §42 P7 (three M-namespaces exist — never conflate; 03 §10 label hygiene). Every milestone keeps the full gate set (Objective, Dependencies, Deliverables, Security Requirements, Tests, Acceptance, Evidence, Verification, Rollback, Human Gate); the worked `confirmator` example is 03 §11. Each milestone spawns per-feature B.5-loop subgraphs (03 §70); the master graph never becomes one giant implementation graph.

## 8. Pattern selection (03 §56) and cost policy (03 §57)

Patterns with our worked instances (full list 03 §56): **Validation Chain** = the B.5 19-step loop; **Fan-Out/Merge** = threat-model refresh over assets A1–A12, DoD evidence collection; **Adversarial Verification** = any diff touching signer guards, posting rules R1–R9, destination lifecycle (the III.5 paired surfaces; DoD 4 red-team is the canonical instance); **Map-Reduce** = docs-tree authoring, DDL transcription, catalog/RBAC sweeps; **Gated Sequence** = S9 → S10 → S11; **Grounded Audit** = drift checks against the vendored package; **Consensus/Disagreement** = *reserved* for genuinely open GD items only — never to re-litigate a pin.

**Cost rule (03 §57, the `graph.md` header, kept word-for-word in spirit):** no multi-agent graph for renames, typos, formatting, imports, simple type errors — simple lane only (§10 below). Graph orchestration is for: signer/policy changes, payment state-machine changes, posting-rule/ledger changes, sweep/settlement logic, reconciliation investigations, security audits, release gates, GD-register architecture decisions, incidents, risky migrations. Maximum verification value, not maximum agent count. The smallest graph that provides sufficient confidence wins (04-catalog §0.3 extends this to compact-graph verifier economics).

## 9. Governance — naming, ownership, lifecycle (03 §58)

- **Instantiated specs:** `docs/workflows/NN-name.md`, numbered by the 04-catalog §1 index (02, 03, 05, 06, 08, 19, 27 instantiated at P0.T13; others instantiate only when a phase needs them — §57 cost rule).
- **Naming:** catalog number + canonical kebab-case name, vocabulary verbatim from charter §5.1 (services, states, events never renamed).
- **Ownership:** every graph names an owner hat (per `docs/AGENT_ROLES.md`) and an explicit exit condition; no ownerless graphs.
- **Versioning/lifecycle:** specs change only by PR with a dated amendment note; a graph is *active* (instantiated here), *catalog-only* (defined in 04-catalog §2, not yet needed), *dormant* (15/16 — contracts shelf, reactivation via ADR + G4), or *merged* (00 → unified bootstrap; 23 → the Part B pipeline; 24+25 → one deploy graph).
- **Inputs/outputs/failure/verification/security/cost/archival/state:** each spec declares them per the 03 §8 contract; defaults in 04-catalog §0 apply where a spec is silent (failure routing §0.2, verifier separation §0.3, tool deference §0.4, pipeline embedding §0.5).

## 10. Change management (03 §59) and drift policy (03 §60)

Graph change → impact analysis → security review → verification → version → test. Higher-scrutiny set: release-gate criteria (S9–S11), invariant graphs (03 §§43–45), human gates (03 §53), anything encoding signer policy, posting rules, or the destination lifecycle — exactly the A.3-R4 surfaces: **agents may not disable, skip, or threshold-loosen them; changes are human-reviewed PRs (CODEOWNERS).** A production release gate is never modified casually.

Drift: the change→doc table of 03 §60 applies with our filenames (payment-state → `PAYMENT_STATE_MACHINE.md`; ledger → `LEDGER.md`; webhook → `WEBHOOK_SECURITY.md`; chain → `BLOCKCHAIN_SPEC.md`; sweep/settlement → `RECONCILIATION.md` + `BLOCKCHAIN_SPEC.md`; architecture → `ARCHITECTURE.md` + ADR + GD row). Mechanisms: the 02 §19 source-mapping table (ownership), dated amendment logs (history), explicit-supersession headers (the only way a repo doc overrides the package), spec-diff ⇒ changelog-diff CI (DESIGN II.6.3). Drift-detection graphs 28/29: 04-catalog §2.24.

## 11. Output standard (03 §71)

Every major graph run produces the 11-field report: summary · work performed · files changed · decisions made (new GD rows cited) · tests executed · security checks · evidence (03 §55 classes, with refs) · failed checks · remaining uncertainty (⚠/GD items) · required human approval (named §53 gate) · final status (a §9 state). **Never "Done."** Same shape as the B.5 step-19 pre-commit self-check and the bootstrap report's per-phase sections.

**Graph card (operator rule, 2026-10-13).** Before any work starts, every task posts a graph card to the operator, and the card is updated as nodes finish. The 11-field report above closes it. A simple-lane task still posts a one-line card ("Lane: simple — no graph", with the §57 reason).

```text
GRAPH CARD
Task:         <PHASES id, or the operator's request>
Lane:         simple | normal | high-risk               (§12)
Graph(s):     <catalog number + docs/workflows file>   or "none — simple lane (§57)"
Pattern:      <03 §56 pattern>
Owner hat:    <A–E or QA>                                (docs/AGENT_ROLES.md)
Nodes:        # · node · executed by (worker / independent verifier / refuter / built-in / human) · status
Not spawned:  <lanes or nodes skipped, each with its reason>
Human gates:  <CODEOWNERS, four-eyes, G1–G8, A.0-2>
Exit:         <exit condition> → final state (a §9 state)
```

A skipped node is reported as skipped, with its reason; it is never dropped silently. A task whose verification nodes did not run is not PASS, even after it merges. Why the rule exists: P1.T3.S1 merged on 2026-10-13 without its node-9 built-in reviews, its node-12 independent verifier or the four-eyes check on signer rules, and nothing in the session showed that those nodes were missing.

## 12. Operating lanes (03 §76) and the final model (03 §78)

- **Simple task:** built-ins only — edit → test → `/code-review`. No graph.
- **Normal feature:** the B.5 19-step loop through S1–S5.
- **Financial / high-risk feature:** the loop **plus** the step-17 payment-risk review, the §§43–45 invariant checklists, an independent non-author verifier (03 §8), four-eyes pairing on III.5 shared surfaces, and S6 testnet lanes before "verified".
- **Smart-contract lane: dormant** (GD-12; reactivation = ADR + full 02 §32 regime + external human audit + G4).
- **Production:** S8 drills → S9 alpha gate → S10 production gate → S11 deploy → post-deploy verification + reconciliation watch.

Diagrams are **not redrawn here** (anti-drift, 03 §68/deviation 22): the delivery pipeline Mermaid is `docs/design/bootstrap/01-stack-and-workflow.md` B.2; the graph-OS final model Mermaid is `docs/design/bootstrap/03-graph-os-core.md` §78; the Part C org chart is 01-stack Part C.
