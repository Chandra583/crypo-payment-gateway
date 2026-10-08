# IMPLEMENTATION_PLAN.md — Master goal graph + long-horizon state

> **Status: COMPLETE (P0.T14 skeleton 2026-10-07; completed at P0.T17 the same day, orchestrator).** This file is normative: the roadmap view of the persistent master goal graph, the dependency spine, and the append-only status log. **PHASES.md is the tracker body** (binding, P0.T17): phases → tasks → subtasks → checkboxes → evidence; every milestone's definition of done updates both files together.

**DESIGN Part III by reference (execution authority):** III.1 dependency ordering + constraints 1–9 · III.2 quarter plan (2-engineer envelope; months M1–M9 — months, not milestones) · III.3 MVP definition of done (25 items; walked at P7.T3) · III.4 test strategy (4 lanes; built per PHASES P1–P6) · III.5 team split (superseded in practice by the 7-hat agent model, `docs/AGENT_ROLES.md`, with III.5 as the human-capacity envelope). **02 §42 P7 cross-check (done 2026-10-07):** the bootstrap draft's M0–M15 mapping in 02-project-bootstrap §42 P7 is consistent with the table below; P7 remains authoritative for phase execution, this table for the graph-OS audit labels.

**Sources:** `docs/design/bootstrap/03-graph-os-core.md` ("03") §10 (M0–M18 roadmap, authoritative for the label mapping) + §73 step 14; `PHASES.md` §1 (phase overview) + §12 Appendix A (milestone ↔ phase mapping, transcribed below); DESIGN III.1 (dependency spine). Summarize-and-point; execution authority is **always DESIGN Part III**.

**Purpose.** On the step-3 fallback verdict (`docs/CLAUDE_CODE_STACK.md` §3), this file + **PHASES.md checkboxes** + `docs/DECISION_LOG.md` are where long-horizon graph state lives. **PHASES.md is the tracker body** — phases → tasks → subtasks, statuses, evidence refs; this file holds the graph-OS roadmap view (the persistent master goal graph "Build and productionize Gateway V1") and the running status log. The two must not drift: any milestone change edits PHASES.md, this table, and 03 §10's sources together (03 §10 both-files-edit rule; updating this file is part of every milestone's definition of done — 03 §60; 01-stack B.5 step 18).

**M-namespace hygiene (03 §10).** Three M-namespaces exist and are never conflated: this table's **M0–M18** (graph-OS audit labels), the bootstrap draft's M0–M15 (reconciled by 02 §42 P7, not here), and DESIGN III.2's M1–M9 which are **months**.

## 1. Roadmap — M0–M18 mapped to phases (03 §10 × PHASES.md Appendix A)

| OS-M (03 §10) | Lands in (DESIGN III) | Phase(s) (PHASES.md) | Note / deliberate deviation (design-ruled) |
|---|---|---|---|
| M0 Foundation | Q1 Foundations | **P1** | Incl. schema + **ledger core + posting library** — see M9 |
| M1 Identity | Q1 api substrate; merchant login rides M2 (Q2) | P1 + **P5.T1** | Split per 03 §10 |
| M2 Merchant system | Q2 dashboard core; Q3 KYB | **P5** (T1–T5) | RBAC plumbing pulled to Q2 (P-13d) |
| M3 API keys | Inside the Q1 api skeleton | P1.T7 + **P5.T4** | "Not a separate milestone" (03 §10) |
| M4 Assets/networks | Q1 catalog seed | **P1.T8** | GD-10 (O2) blocks testnet E2E |
| M5 Payment creation | Q1 api + pricing; Q2 checkout | **P3.T1** (+ P4.T3) | API lane parallel with P2 (III.1 note 2) |
| M6 Blockchain ingestion | Q1 first two watchers; Q2 rest + TRON | **P2.T3–T5** | TRON first-class, last in spine (III.1-5) |
| M7 Confirmation engine | Q1 confirmator | **P2.T6** | Gate example: 03 §11 |
| M8 Webhooks | Q2 dispatcher; outbox rows from Q1 | **P4.T1–T2** | Delivery retroactive (III.1-4) |
| M9 Ledger | **In M0/Foundations** | **P1.T5–T6** | **Deviation: not mid-roadmap** (III.1-1; 03 §10 correction) |
| M10 Reconciliation | Q2–Q3 daily (a)–(d) | **P6.T1** | 14-day zero-drift gates GA (DoD 8) |
| M11 Refunds | Overpaid-resolution + single-send payout | **P3.T6** (+ P4.T3) | **Deviation: no refund state machine** (02 §1/§4; senior ruling 4d) |
| M12 Settlement | Per-payment direct sweep, right after confirmator | **P3.T2–T5** | **Deviation: not a late batch milestone** — no windows, no merchant balance, no fee deduction (charter §2.1/§2.12; CR-11/P-01) |
| M13 Admin | Q3, trimmed to support + treasury | **P5.T7** | Risk queues → P8 (P-13d) |
| M14 Observability | Continuous from Q1 | P1 onward; completed **P6.T2** | Pager by Q2-exit (P-13a) |
| M15 Security hardening | Q2 plumbing; Q3 hardening + pen test | P5.T3 + **P6.T5** + P7.T1 | Pen test booked Q2, run pre-GA |
| M16 Staging | Sandbox IS staging (NFR-12) | **P4.T4** (+ P6.T4 load stage) | **Deviation: an MVP feature, not a pre-launch phase** |
| M17 Production ready | DoD III.3 items 1–25 | **P7.T3** | Every item checked or consciously signed off |
| HUMAN APPROVAL | The 03 §53 G6 dated sequence | **P6.T8 + P7.T2.S2/T3** | GD-56 → counsel partial OK → soak evidence → DoD-25 → GD-01 full (see `docs/HUMAN_GATES.md`) |
| M18 Mainnet launch | GA per III.2 Q3 | **P7.T4–T5** | Alpha precedes at Q2-exit, small amounts; GA plan month 9 (estimate late 6–9) |

Phase durations/dependencies/exit gates: PHASES.md §1 (critical path P0 → P1 → P2 → P3 → P6 → P7 ≈ 26–35 wks; P4/P5 on the parallel surface lane).

## 2. Dependency spine (DESIGN III.1 — every graph edge validates against this; P0.T15)

```text
F (Foundations) → S (signer v1 + planes + address pool) → W (watcher-evm + adapter + failover)
  → CFM (confirmator) → SW (sweeper + gas) → TR (watcher-tron + energy manager)
S → A1 (api + pricing + checkout + links/invoices)   [parallel on Engineer 2 once S lands]
A1 → WH (webhook-dispatcher + outbox) ← CFM
A1 → SBX (sandbox + docs site) → WOO (Woo plugin)
SW → BI (billing) ; A1 → DSH2 (dashboard)
WH + BI + DSH2 + WOO → GA2 (hardening, pen test, runbooks, status page, GA) -.-> P2 shelf
```

Mermaid of record: DESIGN III.1 (not redrawn). Ordering constraints 1–9 (ledger-in-Foundations, spec-first substrate, destination lifecycle before mainnet sweeps, outbox-before-dispatcher, TRON last in spine, 402s after clean recon, counsel from Q1, Shopify application Q3, procurement ahead): DESIGN III.1 notes — contradictions are defects in the graph, never the spine (03 §73 step 15).

## 3. Status log (append-only; one dated row per state change; evidence per 03 §55)

| Date | Entry | Evidence / ref |
|---|---|---|
| 2026-10-07 | Phase 0 in progress — repo bootstrap underway; P0.T2/T3 audits complete (fallback verdict recorded); graph-OS docs + Q1 workflow shortlist authored | `docs/CLAUDE_CODE_STACK.md` §§2–3; `docs/workflows/` |
| 2026-10-07 | P0.T15 validation PASS — roadmap table + 7 workflow specs checked against the III.1 spine (watchers→confirmator→sweeper→TRON; A1 parallel post-S; outbox-before-dispatcher); zero contradictions; 4 design-ruled deviations annotated in-table | this file §§1–2; `docs/workflows/` |
| 2026-10-07 | P0.T16 security pass — committed tree secret-scan clean (prefix-format doc mentions only); `.env.example` placeholder discipline verified; CI six gates fail-closed (YAML-validated); RULES §10 R1–R8 restated verbatim-in-spirit; INV substances verified in RULES §§2–4 (incl. no-key-export 4.1, confirmed-never-reverts 3.2–3.3). Note: built-in `/security-review` is diff-based — no code diff exists in a docs-only bootstrap; manual equivalent run; the tool gates every PR from Phase 1 (ci + B.4 step 12) | `docs/BOOTSTRAP_REPORT.md` §23 |
| 2026-10-07 | P0.T17 complete — this file completed and bound to PHASES.md as tracker body | this file header |
| 2026-10-07 | P0.T18 — `docs/BOOTSTRAP_REPORT.md` issued; **Phase 0 status: AWAITING_HUMAN** (operator approval of the report = the phase's one human gate) | `docs/BOOTSTRAP_REPORT.md` |
| 2026-10-08 | **Phase 0 APPROVED by the operator — gate closed, Phase 0 status `done`.** Report accepted as issued, no section re-opened. Phase 1 (Foundations) entry criterion satisfied; **Phase 1 active at P1.T1** (the report's §22 recommended first graph). Carried-forward blockers unchanged: GD-56/O7 (alpha, G3 — surfaced every phase per 02 §12), GD-01/O6 (GA), GD-05/O1 + GD-10/O2 (Q1 exit), GD-58 (P1 exit). No milestone row moved, so no M-table edit was required; `docs/design/**` untouched | `docs/BOOTSTRAP_REPORT.md` header approval record; `PHASES.md` §1 row 0 + §2 exit gate; `docs/HUMAN_GATES.md` §2 |
| 2026-10-08 | P1.T1 `in_progress` — Phase 1 Foundations opened. Scope of this wave: engines pin (Node 22 / pnpm, standalone per DEPENDENCY_POLICY §5) then the §72 monorepo tree (4 apps + 9 services + 7 packages, health endpoints only, zero domain logic) + the two 02 §35 baseline CI lanes the skeleton attributes to P1.T1.S1. Six security gates stay fail-closed until P1.T4 — `ci-gates-complete` is therefore still red by design | `PHASES.md` §3 P1.T1.S1/S2; `.github/workflows/ci.yml` lint-typecheck + tests TODOs |
| 2026-10-08 | **P1.T1 `done`** — §72 monorepo landed: 20 workspaces (4 apps + 9 services + 7 packages), canonical names verbatim, health endpoints only, zero domain logic. The two 02 §35 baseline CI lanes wired; the four security gates untouched and still fail-closed, so `ci-gates-complete` stays RED until P1.T4/P1.T3 — by design. Code review + independent verification (non-author, forced cold cache) both run BEFORE commit: Verifier PASS on all ten claims; **13 findings fixed**, two of them demonstrated gate defects — Next route type-checking was silently dead (`exclude` cancelled `.next/types`), and turbo had no `globalDependencies` so weakening `strict` replayed a cached PASS. Both now proven to block. One recorded dependency override (`next>postcss`, scoped+pinned) required by DEPENDENCY_POLICY §2. | commit `ac3658e`; `PHASES.md` §3 P1.T1.S1/S2; `docs/CLAUDE_CODE_STACK.md` §4.1 (toolchain decisions); `docs/DEPENDENCY_POLICY.md` §1 (override register + pnpm mechanism correction) |
| 2026-10-08 | **`docs/flow/` created — flow-diagram index + 2 authored diagrams; diagram-sync added to the task DoD.** Operator-directed, docs-only, outside any phase task. Scope narrowed on evidence: 02 §24 and `docs/ARCHITECTURE.md` both rule "do not redraw what exists", RULES §1.8 forbids forking design content, and `docs/design/DIAGRAMS.md` already holds 40 Mermaid diagrams — so 3 of 5 requested flows are pointed at and only the 2 lacking a standalone, full-fidelity rendering were authored (payment lifecycle, truth model). **GD-60 minted**, then **narrowed the same day after independent verification**: it now records only the `sweeping → failed` contradiction (`02-lld` §6.2 note 3 vs `03-lld` D3 / atlas #23) and the unstated reserved codes 8–9. Its original, wider claim — that the `underpaid`/`overpaid` exits and the `failed` entry set were unspecified and **blocked P1.T2's acceptance** — was **refuted and withdrawn**: `02-lld` §4.2 defers to "LLD-C/E's surface" and LLD-C (`03-lld` §2.1) specifies those edges. The diagram was completed from §2.1 and one edge corrected (`confirming → overpaid` → `confirmed → overpaid`). Lesson recorded: a deferral pointer is not evidence of ambiguity. **F-4 recorded, not fixed:** `DESIGN.md` II.2.5 still draws `sweeper` writing `settled` against RULES §2.5 — a defect inside a frozen file, same class as F18, left for an operator ruling. Archify assessed through the A.0-2 gate and **not adopted** (scope resolved without it). `docs/design/**` untouched; nothing installed; §19 docs-tree extension recorded | `docs/flow/README.md`; `docs/DECISION_LOG.md` GD-60 + Live updates; `docs/CLAUDE_CODE_STACK.md` §1 Archify row; `PHASES.md` §0 diagram-sync clause |
| 2026-10-08 | **P1.T2.S1 `done`** — `packages/shared` is the vocabulary source: ID-prefix registry (IV.3, 38 tables) + ULID codec + `idCheckSql`; ChainKeys (CR-02a) + sandbox resolution + chain family; closed 13-event webhook catalog; payment/payout enums with frozen codes, reserved 8–9 (payment) / 7–8 (payout); TRON-aware payment transition table. **GD-60 ruled by the operator** (no `sweeping → failed`; `overpaid` from `confirming`; TRON re-entry via `energy_provisioning`; 8–9 stay reserved); **GD-61** minted (labels draft). Evidence: 45 tests incl. exhaustive 288-case transition check; 5/5 mutants killed. CLAUDE.md CI-status line corrected (gate 5 is live; gate 6 + contract job are the fail-closed placeholders). |
| 2026-10-08 | **Repo layout moved to `frontend/` · `backend/` · `packages/` · `infrastructure/` (ADR-0015; operator-directed, outside any phase task).** `git mv` of the 13 deployables per the ADR-0015 mapping table (3 Next apps → `frontend/`; `api` + the 9 workers → `backend/`); package names, code, scripts and versions unchanged; ADR-0015 supersedes 03-graph §72 *directory layout only*. Config paths updated (pnpm globs, lockfile importer keys only, semgrep/ESLint/Renovate/CODEOWNERS/CI scan args); docs: root + 4 zone + 20 workspace READMEs; future-task paths in PHASES.md (`backend/migrations/` for P1.T5). Diagram-sync check: no `docs/flow` trigger fires (service set, trust zones, signer isolation unchanged). Enforced by `infrastructure/ci/layout-check` in the lint lane. Evidence: the PR's CI run for `chore/repo-layout` (same jobs green as main; link recorded at merge); in-repo blocking proof `infrastructure/ci/layout-check/check.test.mjs`; before/after matrix (build/test/lint/typecheck/format, gate 4/5 tests + live runs, 20 workspaces, 80 tests) and path-rule match counts are in the PR description. |
