# ADR-0010 — Seed-DR & KMS regional-outage posture

**Status:** Proposed — awaiting **GD-56** (owner: leadership + B; needed **before first mainnet alpha — BLOCKS alpha**; human gate G3)

## Context

The seed exists only as a KMS-wrapped ciphertext — no mnemonic was ever displayed; DR currently relies on KMS durability + ciphertext backups (02-lld §9.3). A KMS **regional outage** makes the signer fail closed (RB-04: sweeps queue, never re-routed) — acceptable for hours, existential if the region, key, or ciphertext is permanently lost while funds sit on deposit addresses.

## Decision (pending — the GD-56 options)

Choose and record: **(a) KMS-durability-only** (status quo: ciphertext backups + AWS durability), **(b) multi-region KMS key replication**, or **(c) sharded offline backup** (Shamir-class — interacts with GD-13's no-paper-shards stance). Requires leadership + B sign-off; the decision defines RB-04's "regional KMS outage" branch and the DoD 22 KMS restore drill scope.

## Consequences (expected)

Closes human gate G3 and unblocks the first mainnet alpha (Q2-exit, P-13c alongside GD-01 partial); surfaced in every phase report until closed (02-bootstrap §12); distinct from GD-13 (HSM/MPC hardening, post-GA) and GD-53 (database region posture).

## Sources

GD-56 in `docs/DECISION_LOG.md` (= DESIGN IV.1, P-12); `docs/design/02-lld-chain.md` §9.3; `docs/design/05-lld-security-dashboard-ops.md` §9 RB-04; `docs/design/bootstrap/03-graph-os-core.md` §53 (G3); `docs/DISASTER_RECOVERY.md`; `docs/design/bootstrap/02-project-bootstrap.md` §12, §42 P5.
