# API_SPEC — Gateway

**Purpose:** public-API orientation — auth/HMAC, resource surface, errors, rate limits, versioning — and the OpenAPI-first rule that makes `packages/api-contract/openapi.yaml` (authored at M1) the executable source of truth.

**Sources (authoritative):** `docs/design/03-lld-api-integrations.md` §0–§4 (auth §1.3–§1.4, key lifecycle §1.5, scopes §1.6, IP allowlist §1.7, rate limits §1.8, resources §2, idempotency §3, pagination/errors §4), §7 (sandbox); `docs/design/DESIGN.md` II.2 (II.2.1–II.2.7); `docs/design/00-design-charter.md` §2.10 (conventions pin); `docs/design/bootstrap/02-project-bootstrap.md` §25, §29.

**Supersession:** This doc summarizes; docs/design/ governs until an explicit supersession note appears here. **`packages/api-contract/openapi.yaml` exists since P1.T7.S1 (2026-10-13) and is the single executable source of truth** (DESIGN II.2.1); this doc stays the orientation layer. Where the YAML and this doc differ, the YAML wins and this doc is the defect.

## OpenAPI-first (pinned)

Host `api.<domain>`, path-versioned `/v1`, JSON only, TLS 1.2+, behind CloudFront + WAF; dated `api_version: "2026-10-01"` echoed in webhook envelopes. CI gates on the spec: Spectral lint, breaking-change detection (additive-only within `/v1`), golden contract tests, runtime schema validation, changelog enforcement (DESIGN II.2.1/II.6.3). Live vs test selected by key prefix (`pk_live_`/`pk_test_`), never host; objects carry `livemode`; hard data partition per environment.

## Authentication — key pair + HMAC request signing (frozen F2)

Key id `pk_live_`/`pk_test_` (safe to log) + secret `sk_live_…` (shown once; the **entire displayed string including prefix** is the HMAC key, UTF-8). Headers: `X-Api-Key`, `X-Timestamp` (unix seconds), `X-Signature: v1=<hex>` (space-separated candidates mid-rotation). **Canonical string = exactly four `\n`-joined lines:** timestamp · uppercase method · path+`?`+raw query byte-for-byte · lowercase-hex SHA-256 of the raw body (empty-body = the well-known e3b0… digest). Verification order: key lookup → `|now − ts| ≤ 300 s` → constant-time compare each `v1=` candidate → IP allowlist → scope → idempotency. The **worked example whose values verify** is at 03-lld §1.4 / DESIGN II.2.2 — it becomes the CI golden vector (P1.T7.S2); do not re-derive it here. Key lifecycle: dashboard or `POST /v1/apps/{app_id}/api_keys` (admin scope); rotate = successor + 24 h dual validity; DELETE = immediate kill; `last_used_at/ip` exposed.

**Scopes (CR-10, canonical):** `read`, `write:payments`, `write:payouts`, `admin` — additive, immutable after creation. **Structurally out of reach of any API key:** payout destinations, team, KYB, exports, org security (dashboard + step-up only; DESIGN II.5.5). Optional per-key IP allowlist (≤20 CIDRs, post-auth ⚠ connecting-IP header plumbing).

## Resource surface (summary — full schemas 03-lld §2; endpoints table DESIGN II.2.3)

`payments` (create/get/list/cancel/resolve) · `payment_links` · `invoices` (documentary status; money truth stays on the payment) · `payouts` + `payout_batches` (**phase-2**: `feature_not_available` until enabled) · `apps` + `/api_keys` · `webhook_endpoints` (+`/rotate_secret`, `/test`) · `events` (`GET /v1/events` returns the exact delivered envelope bytes — the reconciliation backstop) · `rates` (non-binding preview) · `balances` (fee ledger + usage, read-only) · sandbox-only `POST /v1/test/payments/{id}/simulate` and `POST /v1/test/debug/signature` (P-10/P-11). Conventions: typed-prefix ULID `id`, `object`, `livemode`, `metadata` ≤50 keys (≤4 indexed filter keys per app — P-09 ⚠); crypto money = base-unit JSON strings + `asset_decimals` + `*_display`; fiat = minor units; status = `status` + `status_code` + `status_label` per the frozen II.2.3 table (see `docs/PAYMENT_STATE_MACHINE.md`).

## Idempotency, pagination, errors

Idempotency: `docs/IDEMPOTENCY.md` (frozen F3). Pagination: `limit` 1–100 + opaque base64url ULID-keyset cursor; envelope `{object:"list", data, has_more, next_cursor}`; unknown query params are a `validation` error, never ignored.

**Errors — RFC 9457 `application/problem+json`**, `type = https://docs.<domain>/errors/<slug>` + `request_id` (bare ULID, echoed `X-Request-Id`) + field `errors[]`. **Closed catalog — exactly 20 slugs (P-02), use verbatim:** `validation` 400 · `chain_unsupported` 400 · `authentication_error` 401 · `timestamp_out_of_range` 401 · `signature_invalid` 401 · `billing_suspended` 402 · `daily_limit_reached` 402 · `permission_denied` 403 · `ip_not_allowed` 403 · `account_suspended` 403 · `feature_not_available` 403 · `insufficient_plan` 403 · `not_found` 404 (anti-enumeration) · `idempotency_conflict` 409 · `idempotency_in_flight` 409 · `state_conflict` 409 · `quote_expired` 409 · `rate_limited` 429 · `internal_error` 500 · `service_unavailable` 503. The suspension three-way table (billing vs daily-limit vs account; what each blocks — **`billing_suspended` never blocks sweeps/confirmations/reads**) accompanies the catalog everywhere it appears (DESIGN II.2.4).

## Rate limiting (02-bootstrap §29 — documented here, pinned)

Per-API-key token bucket: default 10 rps sustained / 20 burst, per-endpoint-class overrides; 429 + `Retry-After` + `RateLimit-Limit/-Remaining/-Reset` (IETF-draft names — P-09 ⚠). Auth endpoints: per-IP and per-account throttles (05-lld §3). Checkout: per-IP/session/link limits (link→payment creation 5/hour/IP/link) + WAF rules. Step-up elevation 5/h; webhook dispatch self-limits 10 rps/endpoint. Dimensions: key, merchant, IP, session, endpoint class, risk tier (GD-47) — never IP-only.

## Sandbox / test mode (DESIGN II.2.7; NFR-12)

Same API, same host, same webhook machinery; `pk_test_` flips `livemode:false`, hard data partition, chain ops to the 7 testnets — **chain slugs do not change in test mode**; merchant code is byte-identical. Instant sandbox at signup, before KYB. Deposit simulator drives `detected|confirm|underpay|overpay|expire` with real webhooks (P-11); HMAC debug endpoint returns canonical string + expected signature for test keys (P-10). Live keys get `not_found` on the whole `/v1/test/*` tree.

## Repo-operational notes

- **P1.T7.S1/S2 landed 2026-10-13:** `packages/api-contract` holds the spec (41 operations), `.spectral.yaml`, `CHANGELOG.md`, committed `openapi-typescript` output and the golden-pair contract tests; `packages/auth` holds HMAC sign/verify (±300 s, pinned order 1–5), the problem builder over `@gateway/shared`'s 20-slug catalog, and the idempotency store contract + in-memory implementation; the 03-lld §1.4 vectors are committed CI fixtures (`packages/auth/fixtures/hmac-vectors.json`) validating both directions. CI's `api-contract` job runs Spectral → codegen drift → oasdiff (breaking = fail) → changelog enforcement (`infrastructure/ci/api-contract/`).
- Versioning/deprecation: additive-only in `/v1`; 12-month deprecation window, `Deprecation`/`Sunset` headers ⚠ (DESIGN II.6.3).
- Open items: P-09 ⚠ set (RateLimit header names, metadata index keys, invoice number format), GD-37/38/39/40 (egress IPs, auto-disable, nonce cache, SDKs), in-flight watchdog ⚠. Live register: `docs/DECISION_LOG.md`.
