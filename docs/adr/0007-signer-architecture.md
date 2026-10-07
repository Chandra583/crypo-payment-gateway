# ADR-0007 — Signer architecture: isolated service, KMS envelope, allow-listed ops, policy at the signature boundary, no export ever

**Status:** Accepted (recorded from design, 2026-10-05) — pre-made by charter §2.6 + 02-lld §9; records, does not re-open

## Context

The teardown's clearest anti-pattern is key export and diffuse key handling (T §13 Avoid E5). The smallest trustworthy design puts every key behind one service whose policy cannot be bypassed by any compromised caller.

## Decision

- **`signer` is the only service that touches key material:** master seed envelope-encrypted under AWS KMS, unwrapped at boot into an mlock'd buffer; HD derivation in-service across segregated planes; private subnet with **no egress except the KMS VPC endpoint**; **no RPC access**; mTLS CN allow-lists per operation.
- **Allow-listed ops only:** DeriveAddress, SignSweep, SignGasTopup, SignPayout (+ NonceObservation, health). **No export, no raw-key read, no generic sign-blob, no admin route — permanently.**
- **Policy checks at the signature boundary** (02-lld §9.5): sweep destination MUST equal the live registered payout binding (refusal + page on mismatch — I-2); gas top-ups only to platform deposit addresses or self-ops; DB-first derivation; amount/fee caps; payment-state checks. Canonical refusal-code enum (P-06); refusals are first-class audit rows and the intrusion signal.
- **Append-only hash-chained signing audit** written before any response; sign idempotency (`sweep_id:leg:attempt`, byte-identical replays); the signer owns EVM nonce allocation (frozen contract, 02-lld §9.9).

## Consequences

A fully compromised `sweeper`/dashboard cannot redirect funds; signer outage fails closed (sweeps queue — RB-04); ceremony/rotation are deploy-time procedures (02-lld §9.3; RB-08); HSM/MPC remains the tracked upgrade path (GD-13); **seed-DR/KMS-outage posture is GD-56 and blocks mainnet alpha** (ADR-0010); fee-cap guard semantics need GD-58 before implementation; signer policy changes are four-eyes + CODEOWNERS and never agent-authored without human review.

## Sources

`docs/design/00-design-charter.md` §2.1, §2.6; `docs/design/02-lld-chain.md` §9 (§9.1–§9.10); `docs/design/DESIGN.md` II.1.7, II.1.8 (I-2/I-4/I-11); `docs/design/teardown/synthesis-final.md` §13 Avoid; `docs/design/bootstrap/02-project-bootstrap.md` §12.
