# Workflow 06 — confirmation-finality (incl. `sweeps.finality` consumption + the `settled` write)

**Source:** `docs/design/bootstrap/04-graph-catalog-roles.md` §2.6 (Mermaid flow lives there — not redrawn), with §0 conventions and the **senior ownership ruling 2026-10-05**: on `sweeps.finality` this graph owns **only** the `settled` transition on `status:"final"`; on `"failed"` it takes **NO action** (payment stays pre-settled) — all retry/`sw_failed_operator`/RB-03 mechanics belong to graph 11 (SWEEP) alone. Spec of record per the step-3 verdict. Owner hat: B. Used by: P2.T6 confirmator + every confirmation/settlement-seam change.

## Goal

Own both ends of finality: deposit finality in (`detected → confirming → confirmed` on the FINAL per-chain basis only) and sweep finality out (`settled` written **only here**, in one transaction — CR-11/P-01).

## Nodes

| # | Node | Role | Objective | Acceptance | Evidence |
|---|---|---|---|---|---|
| 1 | consume | B | `chain.events.{chain}` + `cursor_advanced` ticks | EVM depth derived from cursors (P-04); TRON from per-tx finality events | Queue consumption |
| 2 | policy evaluation | B | Per-chain policy table (02-lld §4.1 incl. tag fallbacks ⚠ GD-07): provisional ⇒ `confirming (n/N)`; FINAL basis only ⇒ `confirmed` | No premature `confirmed`; value-tier ≥$50k escalates per `chain_policy` (P-07) | Policy-table tests |
| 3 | amount policy | B | CR-16: under 50 bps / over max(100 bps, dust floor); multi-tx accumulation to `expires_at + 15 min` | Branches `underpaid`/`overpaid` route to graph 10's lanes; overpaid continues in full, surplus recorded | Classification tests |
| 4 | reorg revert | B | Bounded reverts **exactly** `detected → pending`, `confirming → detected\|pending`; tombstone + re-credit under new keys; ledger R9 compensation | **No state ≥ `confirmed` ever reverts (I-3)**; fork below finalized ⇒ catastrophic freeze | Fork-fixture runs (DoD 3 class) |
| 5 | confirmed → sweep job | B | Create `swp:{sweep_id}` job (graph 11); TRON enters `energy_provisioning` | Writer map CR-11 honored | Job rows |
| 6 | settle on `final` | B + D (postings) | **ONE Postgres tx**: payment → `settled` + `payment.completed` event/outbox + postings R2/R2b/R3a/R3b via the shared library + `settled_at`; metering Lua **post-commit** (04-lld §4.2–4.3) | `settled` written only by `confirmator`; status↔event table (II.2.3) verbatim — `confirming`/`energy_provisioning`/`sweeping` emit no webhooks | Settle-tx test; outbox rows |
| 7 | `failed` branch | — | **No action** (ruling above): no payment transition, nothing posts | Nothing observable happens here | Absence asserted in test |
| 8 | independent-verify | Independent Verifier (blockchain-verifier) | Re-fetch receipt/status/depth for a sampled confirmed payment from the **second** vendor; reproduce the amount classification | Equal to confirmator's or REFUTED | Verifier verdict |

## Edges

1 → 2 → 3 → 5 → 6/7; 2 —reorg_detected→ 4; 6 → 8. State-machine property tests (every charter §2.7 legal/illegal transition + CAS idempotency under double delivery) are the deterministic L1 layer under all nodes.

## Failure routing (§0.2)

UNKNOWN finality (tag unsupported, vendor disagreement): hold state + alert (02 §39). Catastrophic fork below finalized: freeze + P1. Deterministic policy bugs: PERMANENT → finding, never retried into place.

## Human gates

None per-payment (deliberate — 04-catalog §2.11 ruling). Chain un-freeze = two-human ack (RB-02; G8 — `docs/HUMAN_GATES.md`).

## Exit condition

Q1-exit class evidence: a testnet payment runs `created → … → confirmed` with events + outbox rows (DESIGN III.2 Q1 verbatim); later, settle-tx evidence per node 6. 03 §71 report filed. Status ∈ {PASS, UNVERIFIABLE→hold+alert, BLOCKED(freeze→G8)}.
