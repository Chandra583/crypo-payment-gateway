# ADR-0006 — Event processing: BullMQ on Redis 7 + transactional outbox, per-chain event queues

**Status:** Accepted (recorded from design, 2026-10-05) — pre-made by charter §2.4 + DESIGN II.3.2/II.4.7; records, does not re-open

## Context

Money paths are async by default (DESIGN I.4 #7); delivery must survive crashes, duplicates, and Redis loss without ever emitting an event for an uncommitted state change. Kafka/SQS were rejected at this team size and volume (re-decide at ~100k/day — DESIGN I.9).

## Decision

- **BullMQ on Redis 7** for all queues; the topology is **frozen** (DESIGN II.4.7): `chain.events.{chain_id}` (separate queue per chain — no head-of-line blocking across chains, CR-08), `confirmations`, `sweeps`, `sweeps.finality`, `gas.topups`, `tron.energy`, `webhooks.deliver`, `billing.rollup`, `billing.invoice`, `notifications.email` — with pinned concurrency, retry/backoff, and **deterministic job-id dedupe schemes** (P-03).
- **Transactional outbox** (DESIGN II.3.2; 04-lld §2.5 frozen DDL): every business state transition commits state change + `events` row + `webhook_outbox` rows in ONE Postgres transaction; the dispatcher is a relay, not a source.
- **Delivery semantics:** at-least-once transport, exactly-once effect at the dedupe points (DESIGN II.1.8); every consumer idempotent against Postgres; deterministic (PERMANENT) errors short-circuit to a real `{queue}.dlq` on attempt 1; UNKNOWN routes to reconciliation, never guesses.
- **Redis loss is recoverable in ≤10 min** by the requeue sweep — Postgres is truth; no webhook or state is lost.

## Consequences

Queue names and job-id schemes are contract vocabulary (never invent variants); a halted chain cannot stall the others; DLQs are operable (admin replay); crash recovery is resume-from-cursor/CAS-replay; the outbox write ships inside Q1 state-transition code even though the dispatcher lands in Q2 (DESIGN III.1-4).

## Sources

`docs/design/00-design-charter.md` §2.4; `docs/design/DESIGN.md` II.3.2, II.4.7, II.1.8, I.9; `docs/design/04-lld-data-billing.md` §2.5, §5; Appendix A CR-08; `docs/design/bootstrap/02-project-bootstrap.md` §30.
