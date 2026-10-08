# Payment lifecycle — canonical state machine

**Sources (authoritative):** `docs/design/00-design-charter.md` §2.7 (state names, pinned verbatim); `docs/design/DESIGN.md` II.2.3 (numeric codes, labels, event mapping, terminal set, reserved codes); `DESIGN.md` II.1.3 (`confirmed` only at the final basis); `docs/design/02-lld-chain.md` §4.2 (confirmator transitions), §4.3 (amount policy), §4.4 item 3 (allowed reorg reverts), §6.2 note 3 (sweep failure does not leave `sweeping`); **`docs/design/03-lld-api-integrations.md` §2.1 (the resolution sub-flow — `accept_partial` / `write_off` / top-up re-entry / `overpaid` continuation / cancel), §5.4 (payer-facing mapping)**; `DESIGN.md` Appendix A CR-11 + Appendix B P-01 (writer map, `sweeps.finality`); `RULES.md` §2.5, §2.13, §3.2, §3.3.

**Companion doc — read both.** `docs/PAYMENT_STATE_MACHINE.md` is the prose owner of this machine under the §19 docs tree: it holds the status↔event table, the writer map, the invariants and the 12-item per-state documentation checklist. **This file is its diagram, not a replacement:** `PAYMENT_STATE_MACHINE.md` is authoritative for facts, and where a note here restates one it is a convenience copy that defers to it.

**Relation to existing renderings.** Atlas **#23** (`DIAGRAMS.md` / `03-lld` D3) already draws this machine, but compressed and embedded inside a WooCommerce order-status mapping — it collapses `created`/`pending` into one node and omits the reorg reverts. Atlas **#5**/**#19** are the *job-level* `sw_*` sweep machine, a different machine that maps into `sweeping`. This file draws the payment machine at full fidelity; it copies neither (RULES §1.8).

```mermaid
stateDiagram-v2
    direction TB

    state "created (0)" as created
    state "pending (1)" as pending
    state "detected (2)" as detected
    state "confirming (3)" as confirming
    state "confirmed (4)" as confirmed
    state "energy_provisioning (5)" as energy_provisioning
    state "sweeping (6)" as sweeping
    state "settled (7)" as settled
    state "underpaid (10)" as underpaid
    state "overpaid (11)" as overpaid
    state "expired (12)" as expired
    state "failed (13)" as failed

    [*] --> created
    created --> pending : "address bound, quote locked"
    pending --> detected : "first credit above dust floor"
    detected --> confirming : "provisional basis met"
    confirming --> confirmed : "all credits final AND paid-in-full"
    confirmed --> energy_provisioning : "TRON only"
    energy_provisioning --> sweeping : "energy delegated"
    confirmed --> sweeping : "EVM, sweeper picks up job"
    sweeping --> settled : "sweeps.finality status final"

    confirming --> underpaid : "below under-tolerance"
    confirming --> overpaid : "above over-tolerance"
    underpaid --> confirming : "top-up confirms"
    underpaid --> sweeping : "resolve accept_partial (EVM)"
    underpaid --> energy_provisioning : "resolve accept_partial (TRON)"
    underpaid --> failed : "resolve write_off"
    overpaid --> sweeping : "continues for full received amount (EVM)"
    overpaid --> energy_provisioning : "continues (TRON)"

    created --> expired : "cancel"
    pending --> expired : "window elapsed, or cancel"

    detected --> pending : "reorg revert"
    confirming --> detected : "reorg revert"
    confirming --> pending : "reorg revert"

    settled --> [*]
    expired --> [*]
    failed --> [*]

    classDef tronOnly fill:#fff4e5,stroke:#b26a00,stroke-width:2px
    class energy_provisioning tronOnly
```

## Notes (keyed to node IDs)

1. **`created` → `pending`.** `created` is "intent exists; no rail chosen"; `pending` is "address bound + quote locked" (II.2.3 codes 0 and 1). Written by `api` (CR-11). The address comes from the pre-derived pool; the fiat quote is locked server-side at selection and persisted with the payment (`RULES` §2.3).

2. **`pending` → `detected`.** First `transfer_detected` for the quoted asset above `chain_policy.dust_floor_base_units` (02-lld §4.2). Emits `payment.detected`, which the design documents as **provisional** — merchants are told to ship only on `payment.confirmed`/`payment.completed` (02-lld §4.4 item 4). Detection is server-side ranged scanning; a payer-submitted tx hash is never an input (`RULES` §3.5).

3. **`detected` → `confirming`.** Provisional basis met; the UI renders `confirming (n/N)` (02-lld §4.2).

4. **`confirming` → `confirmed`.** Requires **both**: every credited tx at the final per-chain basis **and** the §4.3 amount policy returning paid-in-full. Emits `payment.confirmed`. `confirmed` is entered **only** at the final basis — that is what makes it irreversible by construction (`DESIGN` II.1.3). Multi-tx accumulation sums any number of txs before `expires_at` + 15 min grace (§4.3).

5. **`confirmed` → `energy_provisioning` → `sweeping`** — TRON only, highlighted. Charter §2.7 inserts this state between `confirmed` and `sweeping`; it covers energy delegation, the 120 s timeout and the burn-fallback. Written by `sweeper` as its job advances (CR-11).

6. **`confirmed` → `sweeping`** — the EVM path, when `sweeper` picks up the enqueued job (02-lld §4.2). The `sw_*` machine *inside* `sweeping` is atlas #5/#19 — not redrawn here.

7. **`sweeping` → `settled`.** On a `sweeps.finality` event with `status: "final"`, **`confirmator` — the sole writer of `settled`** — runs one Postgres transaction: state → `settled`, `events` + `webhook_outbox` (`payment.completed`), the R2/R2b/R3 postings; metering Lua post-commit (02-lld §4.2; CR-11; P-01; `RULES` §2.5).
   > ⚠ **Do not source this edge from `DESIGN.md` II.2.5** (atlas #7). That sequence still draws `SW->>API: sweep landed - state settled` — `sweeper` writing `settled`, which `RULES` §2.5 forbids. It is patched in prose only. The correct pair is `03-lld` D1. Recorded as **F-4** in `README.md`.

8. **`confirming` → `underpaid`.** `R < Q × 0.995` (under-tolerance 50 bps, CR-16). The payer-visible object gains `underpayment: {amount_remaining, tolerance_bps, top_up_quote_expires_at}` and **the same deposit address stays live for the top-up** (03-lld §2.1). Source state corroborated by atlas #23 (`g3 -.-> gu`).

9. **`confirming` → `overpaid` — source state RULED `confirming` (GD-60(ii), operator, 2026-10-08).** `R > Q + over_tolerance` where `over_tolerance = max(100 bps, dust_floor)` (CR-16, 02-lld §4.3).

   **Drawn from `confirming`, because the normative prose forces it.** §4.2 makes `confirming → confirmed` conditional on the amount policy returning **`paid-in-full`**; §4.3 defines paid-in-full as `R ≤ Q + over_tolerance` and `R > Q + over_tolerance` as `overpaid`. An overpaid payment is therefore *not* paid-in-full, so `confirming → confirmed` cannot fire for it and `confirmed` is never reached — `confirmed` cannot be the source. §4.2 also places the branch classification "at final basis", and the state at the final basis is `confirming`.

   **The contested alternative:** atlas #23 / `03-lld` D3 draw `g4 -.-> go`, i.e. `confirmed → overpaid`. That is a real second reading from a real source, but it comes from a diagram that compresses this machine (it also collapses `created`/`pending` and omits the reorg reverts), so it loses on specificity to the normative prose — the same precedence note 10 applies. Registered in **GD-60** rather than silently resolved; **ruled 2026-10-08 for the prose** — `confirmed → overpaid` is illegal and atlas #23 / D3 are superseded on this point.

   > **Correction record.** An earlier revision of this file drew `confirmed → overpaid` and justified it with "an overpaid payment has already satisfied the amount policy, so it is classified after confirmation". That sentence is **refuted by §4.3:318**, which defines satisfying the policy as `R ≤ Q + over_tolerance` — precisely what an overpaid payment does not do. The edge was changed on the strength of atlas #23 without re-deriving it from the prose, and the justification was written to fit. Recorded because the failure mode matters more than the edge: a compressed diagram was treated as authority over normative text.

10. **`underpaid` → `confirming` (top-up).** 03-lld §2.1: *"the same deposit address stays live for the top-up …; when the sum confirms, the payment **re-enters `confirming → confirmed`**."* Drawn to `confirming` per that text. Atlas #23 compresses it to `gu -.-> g4`; the prose is the finer-grained authority.

11. **`underpaid` → `sweeping` | `failed` — the `resolve` sub-flow.** `POST /{id}/resolve` takes `{"action": "accept_partial"}` → *"underpaid → proceed to sweep what arrived"* (object gains `underpaid_accepted: true`), or `{"action": "write_off"}` → *"underpaid → `failed`, `failure_reason: "underpaid_written_off"`"*. Unresolved underpayments auto-resolve 24 h after `expires_at`, default `accept_partial`. Resolving a non-branch state ⇒ `state_conflict` (03-lld §2.1). Per-app knobs stay open as **GD-21** — windows and defaults, not topology.

12. **`overpaid` → `sweeping`.** The continuation of note 9: the full received amount sweeps and settles, with surplus resolution handled out-of-band (refunds are out-of-band per 03-lld §8.5; `overpayment.refund_address` may be captured at checkout). No refund state machine exists at MVP (02-bootstrap §1/§4).

13. **`created` | `pending` → `expired`.** Cancel is *"allowed in `created|pending` only (nothing detected); sets `expired` + `expiry_reason: "canceled"`, emits `payment.expired`"* (03-lld §2.1; also `docs/PAYMENT_STATE_MACHINE.md`). The `window_elapsed` case is quote expiry passing with zero detected value (02-lld §4.2). Literals are `window_elapsed | canceled` — the retired `'timeout'` was corrected by senior review 2026-10-05. Written by `api` (CR-11). Funds arriving at a canceled address afterwards are a late-payment exception surfaced to the merchant, **not** a new state.

14. **Reorg reverts — the only three permitted.** 02-lld §4.4 item 3, verbatim: *"**`confirmed`, `sweeping`, `settled` never revert**."* Orphaned credits are marked `orphaned(pending-recheck)`, never deleted; corrections post as R9 reversals. A finalized-hash divergence takes the **catastrophic** path instead — freeze the chain, P1 page, two-human runbook ack — never auto-heal (`RULES` §3.3). There is deliberately no revert webhook.

15. **`sweeping` → `failed` — ABSENT, by ruling (GD-60(i), operator, 2026-10-08).** B governs; the conflict below is recorded for history. `02-lld` §6.2 note 3 says a stalled sweep parks in `sw_failed_operator` as an ops queue and *"the payment stays `sweeping`"* — so no such edge. But `03-lld` D3 and atlas #23 draw `g6 -.-> gf`. This is a live conflict between B's chain LLD and C's integration LLD, and charter §5.4 interface ownership does not obviously settle a *payment-state* edge. **Ruled 2026-10-08: the edge does not exist** (RULES §3.14 / I-9); atlas #23 / D3's `g6 -.-> gf` is superseded.

16. **Reserved codes 8–9.** II.2.3 says *"codes 8–9 reserved"* and nothing more, package-wide. Carried so nobody reuses them; GD-60(iv) ruled 2026-10-08 that the headroom is kept and never assigned.

17. **TRON branch re-entry — RULED: via `energy_provisioning` (GD-60(iii), operator, 2026-10-08).** On TRON, `underpaid → energy_provisioning` and `overpaid → energy_provisioning` are legal and the direct `→ sweeping` edges are not; on EVM the reverse. The ruling extends the charter §2.7 insert to every entry into the sweep. Original analysis, kept for history: The `energy_provisioning` insert is pinned by charter §2.7 strictly "between `confirmed` and `sweeping`", so it is scoped to that one edge. But `underpaid → sweeping` (note 11) and `overpaid → sweeping` (note 12) re-enter the sweep from a branch state, and on TRON a sweep needs energy provisioned first. No source says whether those re-entries route via `energy_provisioning` on TRON. The edges were initially left undrawn because drawing them would extend a charter pin — which is exactly what the ruling now does, explicitly. Flagged now rather than at P1.T2: a property test over the illegal-transition set would otherwise either reject a legal TRON path or accept an illegal one, depending purely on how it was written.

18. **Terminal set:** `settled`, `expired`, `failed` (II.2.3).

19. **Events.** Emitting transitions: `created`, `detected`, `confirmed`, `underpaid`, `overpaid`, `expired`, `failed`, and `settled` → **`payment.completed`** (the one deliberate name asymmetry). `confirming`, `energy_provisioning` and `sweeping` emit **none** — visible via `GET` and the checkout SSE.

20. **Styling.** Orange = TRON-only, the single deviation from default. Charter §3 reserves dashed boxes for phase-2/optional/external components; nothing here is phase-2, so **no dashing is used** and that convention is left intact.

21. **Code is the executable copy.** `packages/shared/src/payment-states.ts` (`PAYMENT_TRANSITIONS`) encodes exactly the edges above, per chain family, and its spec checks all 288 `(from, to, family)` cases against a hand-written oracle (P1.T2.S1). If this diagram and that table ever disagree, the diagram-sync DoD has been broken — fix both in the same change.
