# IDEMPOTENCY — Gateway

**Purpose:** the one map of every idempotency/dedupe mechanism — API keys, detection dedupe, queue job-ids, webhook fan-out, ledger postings, signing — and the delivery-semantics rule that ties them together.

**Sources (authoritative):** `docs/design/00-design-charter.md` §2.10 (pin); `docs/design/03-lld-api-integrations.md` §3 (API idempotency semantics); `docs/design/DESIGN.md` II.2.4 (store rules), II.1.2 (dedupe keys), II.1.8 (delivery semantics), II.4.7 (queue job-id schemes, P-03); `docs/design/02-lld-chain.md` §9.7 (signer idempotency); `docs/design/bootstrap/02-project-bootstrap.md` §8.

**Supersession:** This doc summarizes; docs/design/ governs until an explicit supersession note appears here.

## The system rule

**At-least-once on the message plane, exactly-once effect at the dedupe points** (DESIGN II.1.8). Duplicate delivery is the design assumption everywhere: every consumer is idempotent against Postgres; transitions are CAS updates; consumers order by `(block.number, log_index)`, never arrival time.

## Public-API idempotency (frozen F3 — DESIGN II.2.4; 03-lld §3)

- `Idempotency-Key` honored on **all** POSTs; **required on money-mutating creates**.
- Store `idempotency_keys`, logical key `(api_key_id, method, path, idempotency_key)`, 24 h window (purged at 48 h), body fingerprint + response snapshot.
- First sight executes and stores (2xx + deterministic 4xx; never 429/5xx).
- Same key + same fingerprint ⇒ stored response verbatim + `Idempotency-Replayed: true`.
- Same key + different fingerprint ⇒ 409 `idempotency_conflict`.
- Still executing ⇒ 409 `idempotency_in_flight` + `Retry-After` (90 s watchdog reaps crashed executions ⚠).
- Belt-and-braces on payment create: partial unique `payments_app_idem_uq (app_id, idempotency_key)`.

## Coverage map (02-bootstrap §8 — every draft item resolves to a mechanism)

| Surface | Mechanism (authority) |
|---|---|
| Payment create | API store above + `payments_app_idem_uq` (II.2.4; 04-lld §2.3) |
| Detection/ingestion | Frozen dedupe keys — token `(chain, tx_hash, log_index)`, native `(chain, tx_hash, 'native', to)`, balance `(chain, address, 'balance', epoch)` — + deterministic BullMQ job-ids (II.1.2; P-03) |
| State transitions | Idempotent CAS updates; sole-writer map CR-11 (`docs/PAYMENT_STATE_MACHINE.md`) |
| Settlement | One `confirmator` transaction triggered by `sweeps.finality` (jobId `swp:{sweep_id}:fin`); re-delivery no-ops on the ledger partial-unique index + terminal-state CAS (P-01; 04-lld §3.6) |
| Ledger postings | Partial unique `(event_type, source_id, account_id, direction) WHERE reversal_of IS NULL` — replayed jobs post once (04-lld §3.4) |
| Webhook fan-out | Outbox `UNIQUE (event_id, endpoint_id)`; `Webhook-Id` = stable `evt_` ULID across retries/redelivery; consumer dedupe on it (II.3.2; CR-02) |
| Our inbound webhooks (Stripe, IDV) | Signature verify + provider event-id dedupe before any state mutation (II.5.3; RULES.md §5 class) |
| Refund/payout execution | Per-item `client_reference` idempotency (03-lld §2.4); signer idempotency below |
| Rate locking | Quote persisted with the payment — a record, never recomputed (II.2.3) |
| Signing | `X-Idempotency-Key` = `sweep_id:leg:attempt`; 48 h response cache returns **byte-identical** prior responses — a replayed sign never burns a second nonce; key collision with different body hash ⇒ 409 + audit (02-lld §9.7; DoD 5) |
| Queue jobs generally | Deterministic job-id schemes per queue (DESIGN II.4.7 table; P-03): `pay:{payment_id}:confirm`, `swp:{sweep_id}`, `swp:{sweep_id}:gas`, `swp:{sweep_id}:energy`, `out:{outbox_id}:a{attempt}`, `rollup:{yyyymmddhh}`, `invoice:{mer}:{period_end}`, `mail:{template}:{entity_id}` |

## Retry interplay

Never retry financial operations blindly: `sw_*_broadcast` re-polls `getTxStatus` before any re-send; broadcast treats `nonce too low`/`already known` as idempotent success when the hash is found (02-lld §1.2); deterministic (PERMANENT) errors short-circuit to DLQ on attempt 1; UNKNOWN routes to reconciliation, never guesses (02-bootstrap §39; DESIGN II.4.7).

## Repo-operational notes

- **P1.T7.S1 (2026-10-13):** `packages/auth/src/idempotency.ts` holds the `IdempotencyStore` contract and the in-memory reference implementation of DESIGN II.2.4 rules 1–4; `idempotency.spec.ts` is the DoD 5 API-half test (same key + same fingerprint ⇒ stored response verbatim for `Idempotency-Replayed: true`; different fingerprint ⇒ `conflict`; in flight ⇒ `in_flight` + `Retry-After: 2`; 429/5xx never stored; 24 h window; 90 s watchdog). The Postgres store over `idempotency_keys` (P1.T5) implements the same interface and must pass the same spec.
- Dedupe keys and job-id schemes are frozen vocabulary — transcribe from II.1.2/II.4.7, never invent variants.
- Open item: in-flight watchdog value (⚠, DESIGN IV.2 API group). Live register: `docs/DECISION_LOG.md`.
