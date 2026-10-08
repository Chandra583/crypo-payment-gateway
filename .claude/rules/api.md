# Scoped rules — public API

Authoritative: /RULES.md §5 (API) + §7 (webhook). Pointers only (02-bootstrap §22); RULES.md wins.

Load when touching: `backend/api`, `packages/api-contract`, `packages/auth`, webhook payloads, SDK/plugin surfaces.

- `packages/api-contract/openapi.yaml` is the source of truth; `/v1` additive-only, breaking-change CI + changelog — RULES.md §5.1.
- HMAC key-pair auth over the frozen 4-line canonical string, ±300 s window; worked examples are CI fixtures — §5.2.
- `Idempotency-Key` on all POSTs, required on money-mutating ones; 24 h window, body fingerprint, `Idempotency-Replayed`, 409 conflict/in-flight — §5.3, §5.4.
- RFC 9457 problem+json, closed 20-slug catalog (P-02) — §5.5. Scopes `read/write:payments/write:payouts/admin` — §5.6.
- Cursor pagination; `X-Request-Id` bare ULID — §5.7.
- Per-key token-bucket rate limits (10 rps/20 burst default), never IP-only, 429 + `Retry-After` + `RateLimit-*` — §5.8.
- Sandbox = same surface; `pk_test_` routes to testnets; API says `chain: "ethereum"`, env resolves the testnet key — §5.9.
- Checkout status ≤5 s via SSE + polling fallback — §5.10. Documented status/event vocabulary only — §5.11.
- Mutation checklist (authz, validation, idempotency, txn boundary, side effects, failure, audit, webhook) — §5.12.
- Webhook contract: closed event list, outbox-in-same-transaction, raw-body HMAC, stable `Webhook-Id`, ladder → DLQ, no ordering promise — §7.1–§7.11.

Design sources: charter §2.9/§2.10; 03-lld §§1–6; DESIGN II.2–II.3; 02-bootstrap §25/§29.
