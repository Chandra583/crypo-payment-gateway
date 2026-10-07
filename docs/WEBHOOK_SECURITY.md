# WEBHOOK_SECURITY — Gateway

**Purpose:** the pinned webhook contract and its delivery/security machinery — signing, replay, outbox, retry ladder, SSRF posture, rotation, consumer rules.

**Sources (authoritative):** `docs/design/00-design-charter.md` §2.9 (contract pin, verbatim); `docs/design/DESIGN.md` II.3 (II.3.1 contract, II.3.2 outbox, II.3.3 delivery, II.3.4 envelope + computed example, II.3.5 consumer guidance); `docs/design/03-lld-api-integrations.md` §6 (delivery LLD, §6.6 computed payloads, §6.7 rotation, §6.8 consumer guidance); `docs/design/05-lld-security-dashboard-ops.md` §1.2 asset A6 rows; `docs/design/bootstrap/02-project-bootstrap.md` §7.

**Supersession:** This doc summarizes; docs/design/ governs until an explicit supersession note appears here.

## The pinned contract (charter §2.9 — transcribe, never redesign)

- **Closed event list:** `payment.created|detected|confirmed|completed|underpaid|overpaid|expired|failed`, `payout.created|sent|confirmed|failed`, `batch.completed`. (`settled` state ⇒ `payment.completed` event; invoice/link activity rides payment events carrying `invoice_id`/`link_id`.)
- **Signature:** HMAC-SHA256 over the **raw body** with a per-endpoint secret (`whsec_`, full value shown only at create/rotate).
- **Headers:** `Webhook-Id` (= the event's `evt_` ULID — stable across every retry and redelivery, identical across endpoints of the same event, CR-02), `Webhook-Timestamp` (unix seconds of this attempt), `Webhook-Signature: v1=<hex>` (two **space-separated** `v1=` values during rotation grace — CR-13).
- **Replay tolerance:** ±5 min on `Webhook-Timestamp`.
- **Retry ladder:** 1m, 5m, 30m, 2h, 6h, 24h (+ full jitter ±10%, daily tail) → dead-letter ≈3 days, 9 attempts max; DLQ rows retained 90 d (CR-15); dashboard redelivery is **byte-identical** payload with fresh timestamp/signature.
- **Multiple endpoints per app; consumer dedupe on `Webhook-Id`.**
- **No ordering guarantee is promised to consumers — ever** (CR-14; per-endpoint serialization stays an internal courtesy).

Envelope (frozen): `{id, type, created_at, api_version: "2026-10-01", data: {object: <full resource snapshot at commit time>}}`. The computed, verifiable `payment.confirmed` example (secret, headers, body, signature) is at DESIGN II.3.4 — it becomes a CI golden vector (DoD 6); `payment.underpaid` example at 03-lld §6.6.

## Reliability hinge: the transactional outbox (DESIGN II.3.2; 04-lld §2.5 frozen DDL)

Every business state transition commits **in one Postgres transaction**: the state change + an `events` row (envelope serialized at creation — `GET /v1/events` serves it, every delivery sends it) + one `webhook_outbox` row per matching enabled endpoint (`UNIQUE (event_id, endpoint_id)`). No event is ever emitted outside a committed transaction. The dispatcher is a **relay, not a source**: `webhooks.deliver` is an accelerator; Redis loss loses no webhooks; claims use `FOR UPDATE SKIP LOCKED` with 10-min reclaim; every HTTP attempt records a `webhook_deliveries` row.

## Delivery and egress security (DESIGN II.3.3)

- Success = any 2xx within **10 s**; `3xx` is failure — **redirects are never followed** (that is how SSRF and signature-stripping proxies happen).
- HTTPS only (plain HTTP never; test mode uses tunnels).
- **SSRF guard:** resolve DNS, reject private/link-local/metadata ranges, pin the resolved IP for the connection (DNS-rebinding defense; ⚠ resolver-pinning mechanics in the chosen HTTP client — DESIGN IV.2).
- Failures are strictly per-endpoint; no automatic endpoint disablement at MVP (alert email at 24 h of consecutive failures + dashboard banner; auto-disable = GD-38). Dispatch self-limits 10 rps/endpoint.
- Never trust merchant endpoint input, response bodies, client-supplied status, or unvalidated timestamps (02-bootstrap §7, kept verbatim).

## Secret lifecycle

Per-endpoint `whsec_` secret, envelope-encrypted at rest (05-lld §2.2); **reveal/rotate behind step-up TOTP**, audited; rotation returns the new secret once and keeps the old valid 24 h with **both signatures sent** (dual `v1=` values) so consumers rotate without a gap (II.3.4; 05-lld §2.3). Test-fire (`POST /v1/webhook_endpoints/{id}/test`): synthetic `evt_test_…`, signed normally, never stored.

## Threat rows (05-lld §1.2 A6; §1.4-2)

Webhook-secret compromise = forged `payment.completed` to merchants → goods released without payment. Controls: per-endpoint secrets, raw-body HMAC, ±5 min window, `Webhook-Id` dedupe, step-up reveal, overlap rotation. Residual: merchant-side verification bugs — mitigated by shipping the verifier snippet + the Woo plugin as reference code (II.3.5; II.6.1). Our own **inbound** webhooks (Stripe, IDV) verify signature over the raw body before any parsing or state mutation (DESIGN II.3.5-class rule; RULES.md).

## Consumer contract (shipped verbatim in docs — DESIGN II.3.5)

1. Verify before parse (HMAC the raw body; constant-time compare against every `v1=` candidate). 2. Check timestamp ±5 min. 3. Dedupe on `Webhook-Id`, keep seen-ids ≥3 days. 4. Return 2xx fast (<10 s): enqueue, then process. 5. No ordering guarantee — treat `data.object` as a snapshot at `created_at`; reconcile via `GET /v1/events` or object re-fetch.

## Repo-operational notes

- Golden signature fixtures (Node + PHP) from the computed examples are CI assets (P1.T7.S2 class; DoD 6); SSRF tests must block RFC1918/metadata/redirects (DoD 6).
- Outbox writes ship inside Q1 state-transition code paths even though the dispatcher lands in Q2 (DESIGN III.1 constraint 4).
- Open items: GD-37 (static egress IPs), GD-38 (auto-disable), GD-39 (nonce cache). Live register: `docs/DECISION_LOG.md`.
