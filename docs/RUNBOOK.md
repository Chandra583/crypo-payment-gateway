# RUNBOOK — Gateway (index)

**Purpose:** the operational runbook index RB-01…RB-10 — symptom → first moves → authority for the full procedure. **Skeletons live in the design package; full text is written at implementation** (each runbook must be written in full and walked once before GA — DoD 20).

**Sources (authoritative):** `docs/design/05-lld-security-dashboard-ops.md` §9 (RB-01…RB-10 skeletons); `docs/design/DESIGN.md` II.5.9 (index), II.5.8 §8.3 (alert → runbook routing); `docs/design/bootstrap/04-graph-catalog-roles.md` §2.16 (graph 18 incident-response wraps these).

**Supersession:** This doc summarizes; docs/design/ governs until an explicit supersession note appears here.

| # | Runbook | Symptom / trigger | First moves (full skeleton: 05-lld §9) |
|---|---|---|---|
| RB-01 | RPC vendor failover / stuck watcher | `watcher_lag_*` alert; vendor error spike | Check per-vendor health; confirm auto-failover; both degraded ⇒ standby third endpoint (⚠ keep configured-but-unused); poison block ⇒ restart from last safe cursor + re-scan the gap; update "Detection — {chain}" status component |
| RB-02 | Chain reorg beyond policy depth | `confirmator` flags; reorg-depth SEV1 | Freeze webhooks for the chain (pause dispatcher by chain tag); re-evaluate `confirming/confirmed` payments on the new canonical chain; vanished funding txs revert per 02-lld §4.4 (state + ledger reversal); unpause; review depths; comms per status page |
| RB-03 | Stuck sweep queue / gas spike | Dwell alert; sweep queue growing | Gas oracle vs policy ceiling; in order: raise fee cap within treasury band → delay-and-batch (accept dwell burn, post "Settlement delayed — {chain}") → bump stuck txs; **document the gas-spike exception against the dwell SLO; never bypass signer policy** |
| RB-04 | `signer` unavailable — fail closed | Signer SEV1 (>2 min / KMS errors) | Detection continues; sweeps/payouts queue by design; check task health/KMS reachability; **never route signing anywhere else**; restore, drain, watch dwell recovery; regional KMS outage ⇒ GD-56 posture |
| RB-05 | Gas wallet depletion | Runway alert (<3 d warn, <1 d page) | Treasury dual-control top-up to the per-chain gas wallet; runway <1 day ⇒ sweep throttling (prioritize high value) + status notice; post-incident re-tune float targets |
| RB-06 | TRON energy exhaustion | Energy-pool >80% / delegation failures | Delegate more from stake → emergency stake (dual control) → burn fallback (bounded by policy) → queue TRON sweeps (`energy_provisioning` holds); track burn spend; review stake sizing weekly |
| RB-07 | Webhook consumer outage | Per-endpoint failure streak | Automatic: ladder → DLQ ~3 days. Manual: merchant-requested pause; bulk redelivery after recovery (verify consumer `Webhook-Id` dedupe first); our-side global outage ⇒ drain with elevated concurrency + status incident |
| RB-08 | Suspected key compromise | Signer refusal spike; audit-chain mismatch; credential alert | **Scope first**: merchant credential (rotate, revoke sessions, risk-hold) vs platform keys (freeze `sweeper`/`payout`; rotate master seed to a new plane via ceremony; priority-sweep; forensic snapshot + KMS CloudTrail; verify audit chain; staff-credential sweep; disclosure assessment) |
| RB-09 | Postgres failover drill | Scheduled (quarterly staging / annual prod window) | Trigger multi-AZ failover; verify RPO ≤5 min, RTO ≤1 h, idempotent reconnects, **no double-sweeps**, audit continuity; record timings (see `docs/DISASTER_RECOVERY.md`) |
| RB-10 | Status-page comms | Any SEV1; settlement incidents | Templates: Investigating ("payments already on-chain are unaffected") → Identified → Resolved; **first post ≤15 min from SEV1**; settlement incidents always name the chain; no public root-cause speculation; post-mortem ≤5 business days |

## Routing and discipline

- Alert → runbook mapping is the 05-lld §8.3 table; incident flow (severity → containment → recovery → **human gate** → reconciliation full pass → postmortem) is graph 18 (04-catalog §2.16).
- UNKNOWN financial outcomes inside any incident route to graph 26 investigation — never to assumption; `sw_failed_operator` parks funds for RB-03, never auto-abandons (DESIGN II.1.5 note 3).
- Treasury actions inside runbooks (top-ups, stake/unstake) are dual-control staff actions (05-lld §6.4); signer policy is never bypassed in any runbook, ever.

## Repo-operational notes

- Full runbook texts are implementation deliverables (Q3, with status page + on-call rotation; pager live by Q2-exit — P-13a); each walked once (tabletop or live) before GA (DoD 20).
- On-call tooling = GD-50; standby third RPC endpoint ⚠ per RB-01. Live register: `docs/DECISION_LOG.md`.
