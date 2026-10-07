# DISASTER_RECOVERY — Gateway

**Purpose:** RPO/RTO targets and the machinery behind them — backups/PITR, the Redis-loss recovery procedure, drills — plus the two open DR postures (seed/KMS = GD-56, region = GD-53).

**Sources (authoritative):** `docs/design/04-lld-data-billing.md` §7.3 (backup/replication), §7.1 (retention); `docs/design/DESIGN.md` II.4.9 (lifecycle/backups), II.4.7 (Redis-loss requeue sweep), I §1.3 NFR-8; `docs/design/02-lld-chain.md` §9.3 (seed DR posture); `docs/design/05-lld-security-dashboard-ops.md` §9 RB-04/RB-08/RB-09; GD-53/GD-56 in DESIGN IV.1.

**Supersession:** This doc summarizes; docs/design/ governs until an explicit supersession note appears here.

## Targets (NFR-8)

**RPO ≤ 5 min; RTO ≤ 1 h**, runbook-driven, drilled quarterly; ledger and audit rows append-only forever. Availability inclusion rules (what 99.9% covers): 01-hld §9.5.

## Postgres (the only durable truth) — 04-lld §7.3

- RDS 16 **multi-AZ sync standby**: in-AZ failure ⇒ RPO ≈ 0, failover in minutes (1–2 min write pause; 503 + `Retry-After`; workers resume idempotently — DESIGN I.8).
- **Continuous WAL archiving + PITR (35 d)**: restore-to-timestamp ≈ seconds; WAL-lag alarm at 60 s keeps disaster RPO under 5 min.
- **Daily encrypted cross-region snapshot**: region-loss RPO 24 h, documented as **best-effort/beyond-target** — acceptance or cross-region WAL shipping = **GD-53** (multi-region posture, post-GA; ⚠ confirm).
- **Logical safety net**: nightly schema dump + per-table COPY of `ledger_entries`/`payments` to WORM storage (ransomware/fat-finger class; auditor export).

## Redis — no backups, by design

Redis is always a rebuildable projection (DESIGN II.4.8). **Redis-loss recovery (≤10 min, inside RTO — II.4.7):** flush → run the requeue sweep (re-enqueue outbox `pending`/`delivering` rows; non-terminal payments → `confirmations`/`sweeps`; non-terminal sweeps → `gas.topups`/`tron.energy`; re-register repeatables) → rebuild today's `meter:*` counters from rollups + live counts → caches refill lazily. Watcher cursors live in Postgres, so detection resumes gapless; the outbox means **no webhook is ever lost**; SSE degrades to polling. Sessions live in Postgres — Redis loss logs nobody out and elevates nobody.

## Seed / KMS disaster posture

The seed exists only as a KMS-wrapped ciphertext (+ wrapped DEK, `key_version` in `signer_keys`); **no mnemonic was ever displayed — DR relies on KMS durability + ciphertext backups, not paper shards** (02-lld §9.3). `signer_keys` rows are never hard-deleted (the ciphertext is the DR artifact — 04-lld §7.1). KMS regional outage ⇒ signer fail-closed (RB-04: sweeps queue, never re-routed).

- **GD-56 — seed-DR & KMS regional-outage posture** (KMS-durability-only vs multi-region key replication vs sharded offline backup): leadership + B sign-off; **BLOCKS first mainnet alpha**; human gate G3; ADR stub `docs/adr/0010-seed-dr-kms-outage.md`. Surfaced in every phase report until closed.
- GD-13 — the broader CloudHSM/MPC + Shamir question (post-GA/annual) remains separate.
- Compromise-triggered recovery (vs disaster): RB-08 — freeze derivation, new plane via ceremony, priority-sweep old plane.

## Failure-mode quick map (DESIGN I.8 — full table there)

Chain halt ⇒ that chain parks, others unaffected · both RPC vendors down ⇒ same, status component degrades · `signer` down ⇒ sweeps/payouts queue (delayed, never misrouted); payment creation survives on the address pool · Stripe down ⇒ billing delayed, crypto path unaffected · price feed stale ⇒ last-good to ceiling, then fail-fast on new quotes.

## Drills (evidence-bearing)

- **RB-09 Postgres failover drill** — quarterly in staging, annually in a prod window: verifies RPO ≤5 min, RTO ≤1 h, idempotent reconnects, **no double-sweeps**, audit-chain continuity; timings logged.
- **Quarterly PITR restore drill** — restore → staging against RTO 1 h; validates partitions/triggers/roles survive restore; **replays the requeue sweep afterwards** (Redis empty by design post-restore) (04-lld §7.3).
- **Redis flush drill** — recovery ≤10 min (TEST_STRATEGY L3).
- **KMS restore drill + documented seed ceremony** — GA DoD 22.
- Pre-GA: one full restore drill executed (DoD 15).

## Repo-operational notes

- Backup/alarm wiring lands with the Terraform baseline (P1.T3); drill cadence enters the ops calendar at first mainnet alpha.
- The requeue sweep is a deliverable script/runbook referenced by RB-09 and the restore drill — treat it as code with tests, not a wiki page.
- Open items: **GD-56 (blocks alpha)**, GD-53 (region posture), GD-02 (retention minima feed the WORM schedule). Live register: `docs/DECISION_LOG.md`.
