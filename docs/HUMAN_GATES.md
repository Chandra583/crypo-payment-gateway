# HUMAN_GATES.md — The G1–G8 human gate system, mapped to this project

**Sources:** `docs/design/bootstrap/03-graph-os-core.md` ("03") §53 (authoritative gate table — G-numbering is G1's), 05-lld §6.3–§6.4 (dual control, view-as), DESIGN III.2 gate criteria + III.3 DoD, `docs/design/bootstrap/senior-review.md` §6 (operator items). Summarize-and-point. Authored at P0.T11, 2026-10-07. Statuses below are as of 2026-10-07; AWAITING_HUMAN tasks in PHASES.md name these gates.

## 0. What graphs/agents may and may not do (03 §53, kept verbatim)

The graph **prepares and summarizes evidence, identifies risk, and recommends**. It **cannot approve, deploy, broadcast, withdraw, or rewrite ledger history** — ever, under any gate, at any phase. Corollaries already binding elsewhere: no agent broadcasts mainnet (A.3-R3); signer/KMS never agent-reachable (A.3-R2); no gate-weakening (A.3-R4); corrections enter only as R8/R9 compensating postings under dual control — history is never rewritten (04-lld §3; 04-catalog §2.9).

## 1. Gate table

| Gate | Our mapping | Status 2026-10-07 |
|---|---|---|
| **G1 — Architecture Approval** | The design package itself | **SATISFIED 2026-10-05.** Evidence: `docs/design/DESIGN.md` + the three build-readiness reviews (R1/R2/R3) + `docs/design/FIX-PLAN.md` P-01…P-14 applied + `docs/design/bootstrap/senior-review.md` Part 1 **APPROVED-WITH-EDITS** (and Part 2 for the graph-OS wave) |
| **G2 — Custody/Security Model Approval** | Disclosed short-dwell custody, Option-B direct sweep; ADR-0002 records it | **SATISFIED 2026-10-05.** Evidence: charter §2.1; teardown §13.1 lesson (honesty-as-architecture); same review set as G1 |
| **G3 — Wallet Strategy Approval** | **= GD-56** (seed-DR & KMS regional-outage posture) — the one live wallet-strategy decision; signer architecture itself is decided (ADR-0007) | **OPEN — blocks first mainnet alpha** (operator item O7). Owner: leadership + B (operator convenes). Bites first at P6.T7 (production-ceremony design input), hard-blocks P6.T8 (S9). Surfaced in every phase report until closed (02 §12) |
| **G4 — Smart Contract Mainnet Approval** | — | **DORMANT** (no contracts in MVP — GD-12; 04-catalog §3). Reactivation itself requires a new ADR referencing GD-12 + this gate + mandatory external human audit |
| **G5 — Ledger/Settlement Approval** | Double-entry append-only ledger (ADR-0004) + per-payment direct-sweep settlement (charter §2.1; CR-11/P-01 seam) | **SATISFIED 2026-10-05.** Evidence: as G1 (DESIGN II.4 + 04-lld §3 + the review set) |
| **G6 — Mainnet Launch Approval** | **Not one approval box — a dated sequence with named owners:** (1) GD-56 closed (O7, leadership + B) → (2) counsel's **written** partial OK (GD-01 partial, P-13c; O6) gates the Q2-exit **small-amount mainnet alpha** (S9 = P6.T8, AWAITING_HUMAN) → (3) 30-day dwell-SLO + 14-day zero-drift evidence accumulates (DoD 2/8) → (4) full DoD III.3 items 1–25 walk (S10 = P7.T3) → (5) **GD-01 full counsel sign-off** (O6) → GA (P7.T4) | **OPEN by definition until GA.** Both human decisions are operator-track items (O6, O7) |
| **G7 — High-Risk Production Change Approval** | 05-lld §6.4 dual-control flows (`dual_control_requests`, initiator ≠ approver server-enforced, `sta_` staff identities, `params_hash`, 24 h TTL) + CODEOWNERS human review on signer-policy / migration / ledger / authz diffs (A.3-R4; 02 §34). Instances: production migration apply (graph 19), KYB staff overrides (graph 12) | **Mechanism designed; live from first mainnet alpha.** The CODEOWNERS half is live from P1 (CI) |
| **G8 — Emergency Financial Operation Approval** | Staff maker-checker on treasury ops (graph 14) + runbook-gated actions: catastrophic-freeze resume = **two-human ack** (02-lld §4.4), payout-release under RB-03/RB-04, destination-lock removal, risk-hold release, R8/R9 corrective postings (graphs 09/26); superadmin break-glass is itself dual-controlled | **Mechanism designed; live with `admin` v1** (P5.T7.S2 implements it) |

## 2. Operating notes

- **Per-payment/per-sweep execution has NO human gate — deliberately** (04-catalog §2.11 gate ruling): the human-controlled *policy* is the signer guard set + the destination lifecycle (step-up, 24 h cooldown, 7-day undo, first-use notice — DESIGN II.5.4) + dual-control treasury; humans gate the policy's inputs, the machine executes within it. Testnet development carries no human gate (03 §11).
- **Phase 0's one human gate:** operator approval of `docs/BOOTSTRAP_REPORT.md` (P0.T18 → STOP; 03 §73 step 18). Until approved, Phase 0 exit status is AWAITING_HUMAN.
- **AWAITING_HUMAN discipline:** a task at a gate records the gate name (this file's row), the owner, and the evidence bundle presented; the graph/agent side stops there (§0). On the step-3 fallback, a gated sequence resumes as a fresh run after the human decision is recorded in `docs/DECISION_LOG.md`.
- **Scope changes are gates too:** any scope expansion beyond charter §1/MVP is flagged AWAITING_HUMAN under the G1 class (04-catalog §2.1) — never merged silently; the GD register is the recording mechanism (02 §40).
