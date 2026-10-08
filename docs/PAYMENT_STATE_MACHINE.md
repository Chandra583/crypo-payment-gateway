# PAYMENT_STATE_MACHINE — Gateway

**Purpose:** the canonical payment (and payout/sweep) state machines, their invariants and writer map — pinned vocabulary every service and doc uses verbatim.

**Sources (authoritative):** `docs/design/00-design-charter.md` §2.7 (states, verbatim pin); `docs/design/DESIGN.md` II.1.5 (sweep sub-machine + `sweeps.finality`), II.2.3 (status↔event table), Appendix A CR-11 (writer map); `docs/design/02-lld-chain.md` §4 (confirmator transitions, reorg reverts) and §6 (sweep job states); `docs/design/bootstrap/02-project-bootstrap.md` §4 (checklist mandate); `docs/design/bootstrap/04-graph-catalog-roles.md` §5.1 (retained per-state checklist template).

**Supersession:** This doc summarizes; docs/design/ governs until an explicit supersession note appears here.

**Diagram:** `docs/flow/payment-lifecycle.md` draws this machine (Mermaid `stateDiagram-v2`, full fidelity incl. the branch edges and the three reorg reverts). **This file remains the authority for facts** — states, codes, invariants, writer map, the per-state checklist; the diagram defers to it and must be regenerated in the same change that alters the machine (`PHASES.md` §0 diagram sync).

## Canonical states (charter §2.7 — permitted verbatim reproduction)

`created → pending → detected → confirming → confirmed → sweeping → settled`, with branch states `underpaid`, `overpaid` (resolution sub-flow), `expired`, `failed`. TRON inserts **`energy_provisioning`** between `confirmed` and `sweeping`. Payout machine: `created → approved → queued → signed → broadcast → confirming → confirmed | failed` (approval = maker-checker, Phase-2 active). Numeric codes + labels per DESIGN II.2.3; terminal = `settled`, `expired`, `failed`; codes 8–9 reserved.

The draft bootstrap's `REFUND_* / CANCELLED` states are **explicitly not adopted** (02-bootstrap §4): refunds ride the overpayment-resolution + single-send payout flow; cancel → `expired` with `expiry_reason: "canceled"` (allowed in `created|pending` only); the non-canceled literal is **`window_elapsed`** — use `window_elapsed | canceled` everywhere.

## Status ↔ event table (DESIGN II.2.3, frozen)

| status | code | event |
|---|---|---|
| `created` | 0 | `payment.created` |
| `pending` | 1 | — |
| `detected` | 2 | `payment.detected` |
| `confirming` | 3 | — |
| `confirmed` | 4 | `payment.confirmed` |
| `energy_provisioning` | 5 | — |
| `sweeping` | 6 | — |
| `settled` | 7 | **`payment.completed`** |
| `underpaid` | 10 | `payment.underpaid` |
| `overpaid` | 11 | `payment.overpaid` |
| `expired` | 12 | `payment.expired` |
| `failed` | 13 | `payment.failed` |

## Key invariants (DESIGN II.1.3/II.1.8; carry into code and tests)

1. **`confirmed` is only entered at the FINAL per-chain basis; no state ≥ `confirmed` ever reverts** (I-3). Finalized-hash divergence freezes the chain (P1).
2. Allowed reorg reverts are exactly `detected → pending` and `confirming → detected|pending` (02-lld §4.4; DESIGN II.1.3). Orphaned credits are tombstoned + re-credited under new dedupe keys; the ledger sees compensating entries only. No revert webhook exists by design (`payment.detected` is documented provisional).
3. **`settled` is written only by `confirmator`**, in ONE Postgres transaction with the `payment.completed` event + outbox rows, ledger postings (R2/R2b/R3), and `settled_at`; metering Lua runs post-commit; triggered solely by `sweeps.finality` (CR-11/P-01; 04-lld §3.6).
4. All transitions are idempotent CAS updates; delivery is at-least-once transport, exactly-once effect (DESIGN II.1.8).

## Writer map (CR-11, harmonized)

| Writer | States it writes |
|---|---|
| `api` | `created`, `pending`, `expired` (canceled path) |
| `confirmator` | `detected`, `confirming`, `confirmed`, branch classifications (`underpaid`/`overpaid`), reorg reverts, **`settled`** |
| `sweeper` | sweep-job progress (`sweeps.state`, `sw_*`) + the `energy_provisioning`/`sweeping` marks as its job advances |

## Sweep sub-machine (DESIGN II.1.5; 02-lld §6.2 — summary)

`sweeps` rows (`swp_`) run `sw_eligible → sw_deferred ⇄ … → sw_funding_check → (sw_energy_delegating/sw_gas_topup_* | direct) → sw_sweep_signing → sw_sweep_broadcast → sw_sweep_confirming → sw_swept (→ sw_undelegate)`, with bump states (EVM, fee ×1.25, ≤3), `sw_rebuild` (TRON expiry), and `sw_failed_operator` (ops queue — never auto-abandons funds). Mapping to payment states: TRON `sw_eligible…sw_energy_ready` = `energy_provisioning`; signing→`sw_swept` = `sweeping`. At `sw_swept`, `sweeper`'s own `getTxStatus` polling emits `sweeps.finality` (`{status: final|failed}`, jobId `swp:{sweep_id}:fin`, carries the `gas_cost` DTO); `confirmator` consumes it and settles. `sw_deferred` keeps the payment in `confirmed` — dwell clock runs; max deferral 24 h (SLO outranks gas thrift).

## Per-state documentation checklist (04-catalog §5.1 retained template; mandated by 02-bootstrap §4)

For every state, implementation docs/tests must cover the full 12-item template — the material exists in the cited sections; **transcribe, do not invent**:

1. Meaning · 2. Valid entry transitions (and writer, per the CR-11 map) · 3. Valid exit transitions · 4. Trigger for each transition · 5. **Forbidden transitions** (everything not listed; esp. no revert at/above `confirmed` — I-3) · 6. Allowed operations (e.g. cancel only in `created|pending`; resolve only in `underpaid`/`overpaid`) · 7. Timeout behavior (`expires_at`, +15 min grace, 24 h sweep cap) · 8. Retry behavior (queue policies, DESIGN II.4.7) · 9. Webhook behavior (table above, incl. the "emits none" rows: `pending`/`confirming`/`energy_provisioning`/`sweeping`) · 10. **Ledger behavior** (which R-rules post, if any — `settled` posts R2/R2b/R3a+R3b in the settlement tx; reverts post compensating entries only; 04-lld §3.3/§3.6) · 11. DB invariants (CHECK vocabulary, `settled_at` set exactly once, partial unique postings) · 12. Reconciliation behavior (04-lld §3.5; `docs/RECONCILIATION.md`).

**No core payment code ships before this file's states and invariants are reflected in it** (02-bootstrap §4; 04-catalog §5.1).
