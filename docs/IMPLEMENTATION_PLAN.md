# IMPLEMENTATION_PLAN.md — Master goal graph + long-horizon state (SKELETON)

> **Status: SKELETON (P0.T14, 2026-10-07).** Deposited at unified bootstrap step 14 (03 §73); **completed by the orchestrator at step 17 (P0.T17)**, which adds DESIGN Part III by reference and binds this file to the live tracker. Until then, only the roadmap table, the spine, and the status log below are normative content.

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

<!-- Orchestrator (P0.T17): complete this skeleton — DESIGN Part III by reference, the 02 §42 P7 mapping cross-check, and the PHASES.md tracker-body binding. Then every milestone's definition of done appends a row here. -->
