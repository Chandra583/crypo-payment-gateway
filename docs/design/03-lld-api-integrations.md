# LLD-C — Public API, Checkout & Integrations

Agent C (Payments API & Integrations Engineer). Run date 2026-10-01. Inputs: `00-design-charter.md` (binding; esp. §2.7, §2.9, §2.10, §2.11, §2.12, §3) and `../cryptrum/synthesis-final.md` (teardown; esp. §8, §12, §13). Companion LLDs referenced: `01-hld.md` (Agent A), `02-lld-chain.md` (Agent B), `04-lld-data-billing.md` (Agent D), `05-lld-security-dashboard-ops.md` (Agent E).

Conventions used throughout: `<domain>` is rendered as `gateway.example` in examples (`api.gateway.example`, `pay.gateway.example`, `docs.gateway.example`) — a placeholder, not a name decision. All IDs, hashes, addresses and signatures in examples are **real computed values** (the HMAC examples verify against the stated inputs), but the addresses/tx hashes are synthetic. Anything uncertain is marked `⚠ verify at implementation`.

## Amendment log (2026-10-05)

Post-review patch wave per `FIX-PLAN.md` (binding), applied by fix agent FX2. Existing section numbering unchanged; new content inserted as a suffixed subsection (§2.5a).

- **CR-11** — Diagram D1 and its notes corrected: `confirmator` (sole writer), not `sweeper`, writes `settled`, triggered by the sweeper's `sweeps.finality` event (P-01).
- **CR-15** — Retention back-ported: `events` 13 months (§2.7, §11 item 6); webhook-delivery DLQ 90 days (§6.5, D2 label, §11 item 6).
- **CR-16** — Tolerance defaults now asymmetric: under 50 bps / over max(100 bps, dust) (§2.1, §11 item 3).
- **CR-21** — `TRX` added to the asset set and examples (§2 conventions, §2.8).
- **P-02** — Error catalog closed at **20** slugs: `daily_limit_reached` (402) and `billing_suspended` (402) added, with the three-way suspension/limit distinction table (§4.3); §2.9 dunning cross-reference corrected.
- **P-09** — Pinned (each still ⚠ verify at implementation): invoice `number` = `INV-{YYYY}-{6-digit per-merchant sequence}` (§2.3); metadata filtering = up to 4 merchant-declared indexed keys per app (§2.1, §2.5a); `RateLimit-*` response headers (§1.8).
- **P-10** — Test-mode HMAC debug endpoint `POST /v1/test/debug/signature` added (§7).
- **P-11** — Deposit-simulator response body pinned: 200 shape + 409 `state_conflict` (§7).
- **New §2.5a** — Consolidated full object schemas for `app` and `api_key` (fields gathered from §1.5–§1.8, §2.1, §2.5 — no new surface).
- **WooCommerce** — §8.4 `wp_options` secret-storage paragraph: libsodium secretbox keyed by a `wp-config.php` constant; residual limitation documented (⚠).

## 0. Scope and frozen interfaces

This document owns the merchant-facing integration surface. Other agents consume these interfaces verbatim; changes go through Agent F's open-decisions register.

| # | Frozen interface | Defined in | Primary consumers |
|---|---|---|---|
| F1 | Public REST resource set, request/response schemas, status enums (1:1 with charter §2.7) | §2 | A (HLD views), D (persistence), E (dashboard views), F |
| F2 | Authentication & request-signing scheme (`X-Api-Key` / `X-Timestamp` / `X-Signature`) | §1.3–1.4 | E (key UX, step-up), plugins, merchants |
| F3 | Idempotency semantics | §3 | D (`idempotency_keys` storage), merchants |
| F4 | Error catalog (RFC 9457 `problem+json` types) | §4.3 | all services returning public errors |
| F5 | Webhook envelope, event payload schemas, delivery semantics | §6 | D (`events`, `webhook_outbox` tables), E (redelivery UI), merchants |
| F6 | Checkout session contract + SSE stream schema | §5 | A (NFR trace), B (status publication hand-off), E |
| F7 | Plugin↔API contract (endpoints a plugin uses, auto-provisioning flow) | §8 | plugin maintainers |

What this document consumes (reference, never redefine): the signer API and chain-event schema (LLD-B §signer); table names and DDL (`events`, `webhook_outbox`, `webhook_deliveries`, `idempotency_keys` — LLD-D); session/auth contracts and dashboard IA (LLD-E); the canonical state machine, event list, ID prefixes and API conventions (charter §2.7/§2.9/§2.10/§2.11).

Teardown gaps this LLD exists to close (cite once, apply everywhere): Cryptrum shipped **no public API docs, no sandbox, no plugins anywhere, and exactly one unsigned `callback_url` per app** (teardown §8, E26); its only adoptable API ideas were per-app credentials and permission-scoped, revocable, one-time-shown tokens with an optional IP allowlist (teardown §13 Adopt, E10). We adopt the good parts and design the missing contract from scratch, per the teardown §12 "Webhooks" row.

## 1. API design overview

### 1.1 OpenAPI-first workflow

- The spec is the artifact: `packages/api-contract/openapi.yaml` (OpenAPI **3.1**) in the monorepo is the source of truth (charter §2.4). Handlers in the `api` service (NestJS) are written against generated types; nothing ships that the spec does not describe.
- CI gates (GitHub Actions, charter §2.14): (a) Spectral ruleset lint (naming, every operation has `operationId`, every error response references the problem schema); (b) breaking-change detection against the last released spec (oasdiff-class tool ⚠ pick at implementation) — within `/v1` only additive diffs pass; (c) contract tests replay golden request/response pairs against a spun-up `api` and validate both sides against the spec; (d) runtime validation: requests are schema-validated (reject with `validation` problem), responses are validated in staging and log-only in production.
- Generated per release: typed TS client (internal use by `dashboard`/`checkout`), Postman collection (§10), docs site reference (§10).

### 1.2 Host, versioning, environments

- Host `api.<domain>`, path-versioned `/v1` (charter §2.10). TLS 1.2+ only, HSTS, behind CloudFront + WAF (charter §2.14). JSON only (`application/json`; errors `application/problem+json`).
- `/v1` is the compatibility contract: additive evolution only (new fields, new endpoints, new enum values **only where the spec marks the enum open** — payment `status` is a **closed** enum pinned to charter §2.7 and will not grow within v1 except by charter change). Dated schema revisions are tracked as `api_version: "2026-10-01"` (the launch revision) — this is the value echoed in webhook envelopes; a future revision date only ever adds fields. Breaking changes mean `/v2` and the 12-month deprecation machinery (§10.3).
- Live vs test is **not** a separate host: the key prefix selects the environment (`pk_live_…` / `pk_test_…`, charter §2.10), objects carry `livemode`, and data is partitioned per environment (§7). One host keeps plugin configuration to a single toggle.

### 1.3 Authentication — key pair + HMAC request signing

Each integration app (§2.5) holds one or more API keys. A key is a pair:

- **Key id** — `pk_live_01M2YXHZQGWRB8Q1M2JE73J8AR` / `pk_test_01M2YXJ1P0GF3BA7KY1RP5M9TC` (prefix + ULID). Public identifier: safe to log, shown in dashboards and audit lines.
- **Secret** — `sk_live_` + 32 random bytes base64url (43 chars), e.g. `sk_live_sp-LVwjwmUiDMv9vCedEv5excU6aPft6GgIa1pnJwcs`. Displayed **once** at creation (adopts teardown §13 E10 one-time display); used only as the HMAC key, never sent on the wire.

Every request carries three headers (charter §2.10 pins the scheme; this section pins the bytes):

| Header | Value |
|---|---|
| `X-Api-Key` | the key id (`pk_…`) |
| `X-Timestamp` | Unix seconds at send time |
| `X-Signature` | `v1=<hex hmac>` (space-separated list if the client holds two secrets mid-rotation) |

**Canonical string** (exactly four lines joined with `\n`, no trailing newline):

```
1. X-Timestamp value, as sent            e.g. 1790847000
2. HTTP method, uppercase                e.g. POST
3. path + "?" + raw query (if any)       e.g. /v1/payments  — byte-for-byte as sent: no re-ordering, no re-encoding
4. lowercase hex SHA-256 of the raw request body bytes; for an empty body the well-known
   e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
```

`X-Signature: v1=` + lowercase hex of `HMAC-SHA256(secret_string_as_UTF-8, canonical_string)`. The HMAC key is the **entire secret string as displayed** (including the `sk_live_` prefix), UTF-8 bytes, no decoding — one rule, zero integrator ambiguity.

Server-side verification order: (1) look up key by `X-Api-Key` → unknown/revoked ⇒ `authentication_error`; (2) `|now − X-Timestamp| ≤ 300 s` ⇒ else `timestamp_out_of_range` (charter §2.10 ±5 min window); (3) recompute signature over the received raw bytes, constant-time compare against every `v1=` candidate ⇒ mismatch `signature_invalid`; (4) IP allowlist (§1.7); (5) scope check (§1.6); (6) idempotency (§3). Replay within the window is neutralized by requiring `Idempotency-Key` on mutating POSTs (§3) — a replayed create returns the stored response, moving no new money. No nonce store at MVP (design note: a Redis nonce set keyed on `(key, signature)` is a cheap later hardening; deferred, §11).

Clock skew is the top integration failure mode: the error response for `timestamp_out_of_range` includes the server time in the problem `detail`, and the docs quickstart tells integrators to use NTP, not local clocks.

### 1.4 Worked example (values verify)

Request:

```
POST /v1/payments HTTP/1.1
Host: api.gateway.example
Content-Type: application/json
X-Api-Key: pk_live_01M2YXHZQGWRB8Q1M2JE73J8AR
X-Timestamp: 1790847000
Idempotency-Key: 9f1c6e2a-7b41-4d3a-9d2e-0b6a5c8d1f3e
X-Signature: v1=2fab3a501b12bc38cda2229d22517ed87d58047f76e3bef40d84cbf30b903c21

{"amount":10000,"currency":"USD","asset":"USDT","chain":"tron","description":"Order SO-1042","metadata":{"order_id":"SO-1042"},"success_url":"https://shop.example/thanks","cancel_url":"https://shop.example/cart"}
```

Derivation with secret `sk_live_sp-LVwjwmUiDMv9vCedEv5excU6aPft6GgIa1pnJwcs`:

```
SHA-256(body)      = d848237aee1b423b43786553fcc3690c4696dd4b801e451bc401dba0455892ae
canonical string   = "1790847000\nPOST\n/v1/payments\nd848237aee1b423b43786553fcc3690c4696dd4b801e451bc401dba0455892ae"
HMAC-SHA256(secret, canonical) = 2fab3a501b12bc38cda2229d22517ed87d58047f76e3bef40d84cbf30b903c21
```

GET example with query (empty body hash), same secret, `X-Timestamp: 1790847042`:

```
canonical = "1790847042\nGET\n/v1/payments?status=settled&limit=20\ne3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
X-Signature: v1=d671d27f674ff68ebc7078e004f40bf26f1ebb0ea72c466596d9ef15c17ecf98
```

Reference client (Node, the same snippet ships in docs + Postman pre-request script):

```js
import { createHash, createHmac } from "node:crypto";
function sign(secret, ts, method, pathWithQuery, rawBody = "") {
  const bodyHash = createHash("sha256").update(rawBody, "utf8").digest("hex");
  const canonical = `${ts}\n${method.toUpperCase()}\n${pathWithQuery}\n${bodyHash}`;
  return "v1=" + createHmac("sha256", secret).update(canonical, "utf8").digest("hex");
}
```

### 1.5 Key lifecycle

- **Creation**: dashboard (LLD-E) or `POST /v1/apps/{app_id}/api_keys` (requires `admin` scope). Secret returned exactly once in the creation response; the UI copy-to-clipboard flow is LLD-E's.
- **Storage**: HMAC verification requires the raw secret server-side, so secrets are **envelope-encrypted under KMS** (same pattern as the signer's seed handling, charter §2.6 — but a different key hierarchy; no shared infrastructure with `signer`), decrypted into an in-process LRU cache with short TTL, never logged. They are *recoverable by design*; policy, not cryptography, enforces one-time display — dashboard re-reveal exists but sits behind step-up TOTP per charter §2.13 ("key reveals") and writes an audit event.
- **Rotation**: `POST /v1/apps/{app_id}/api_keys/{key_id}/rotate` creates a successor key (new id + secret, same scopes/allowlist) and sets the old key `expires_at = now + 24h`. During the grace window both keys authenticate. Early kill: `DELETE /v1/apps/{app_id}/api_keys/{key_id}` (immediate).
- **Observability**: every key exposes `last_used_at` and `last_used_ip` (read via API/dashboard) so dead keys can be culled confidently.

### 1.6 Scoped permissions per key

Adopt-and-improve of teardown E10 (§13 Adopt): Cryptrum separated app credentials from scoped tokens; we make **every key scoped** — there is no unscoped credential.

| Scope | Grants |
|---|---|
| `read` | GET on every resource of the key's app (never reveals secrets) |
| `write:payments` | create/cancel/resolve payments; create/manage payment links, invoices; manage webhook endpoints whose event subscriptions are limited to `payment.*` |
| `write:payouts` | create payouts and payout batches (phase-2); manage webhook endpoints subscribed to `payout.*` / `batch.completed` |
| `admin` | everything, plus apps/keys management, any webhook endpoint, secret rotations |

Rules: scopes are additive; `admin` implies all. Webhook-endpoint management rides the scope of the events it subscribes to (an endpoint is an exfiltration channel for exactly those events — the scope that can read them may route them). A key's scopes are immutable after creation (rotate to change) — keeps audit history honest. Violations return `permission_denied` with a `required_scope` extension member.

### 1.7 Optional IP allowlist

Per key: up to 20 CIDR entries (v4/v6). Enforced after authentication so the audit log can attribute the attempt; failure returns `ip_not_allowed` (403) and never reveals the allowlist. Client source IP = the WAF/CloudFront connecting-IP header chain ⚠ verify exact header plumbing at implementation (spoofing risk if misconfigured). Recommended (docs + dashboard nudge) for any key carrying `write:payouts`. Mirrors teardown E10's `whitelist_ip` (§13 Adopt row).

### 1.8 Rate limits

Per-key token bucket in Redis (charter §2.4): default **10 rps sustained, burst 20** (sized to charter §2.15's 20 rps API burst), per-endpoint-class overrides (`POST /v1/payments` 10/s; `GET /v1/events` 5/s; everything else pooled). Exceeding returns `rate_limited` (429) with `Retry-After` plus `RateLimit-Limit` / `RateLimit-Remaining` / `RateLimit-Reset` headers — header names pinned per P-09 (IETF RateLimit draft style) ⚠ verify final draft form at implementation. Limits are per key, so a merchant can isolate a noisy subsystem by giving it its own key. Unauthenticated checkout-surface limits are separate (§5.10).

## 2. Resource specs

Common object conventions (charter §2.11): every object has `id` (typed-prefix ULID), `object`, `livemode`, `created_at`/`updated_at` (RFC 3339 UTC), and `metadata` (merchant key→value, ≤50 keys, ≤500 chars/value, never shown to payers). **Money**: crypto amounts are integer base units serialized as **JSON strings** (they exceed IEEE-754 safe integers; storage is `NUMERIC(78,0)` per charter §2.11) with `asset_decimals` and `*_display` companions (presentation only); fiat amounts are integer **minor units** as JSON numbers with ISO-4217 `currency`. Chain slugs (closed set, test mode maps each to its charter §2.2 testnet): `ethereum`, `bsc`, `polygon`, `arbitrum`, `optimism`, `base`, `tron`. Assets: `ETH`, `BNB`, `POL`, `TRX`, `USDT`, `USDC` (TRX restored per CR-21) — valid (asset, chain) pairs are served by `GET /v1/rates` and the method matrix (canonical token contracts resolved at implementation, charter §2.2).

Scope key: R = `read`, WP = `write:payments`, WO = `write:payouts`, A = `admin`.

### 2.1 `payments`

The core money-inbound object; one payment = one expected deposit to one per-payer address (teardown §13 Adopt: per-payer deposit addresses).

| Method + path | Purpose | Scope |
|---|---|---|
| `POST /v1/payments` | Create a payment intent | WP |
| `GET /v1/payments/{id}` | Retrieve | R |
| `GET /v1/payments` | List (cursor + filters) | R |
| `POST /v1/payments/{id}/cancel` | Cancel while still payable-not-paid | WP |
| `POST /v1/payments/{id}/resolve` | Resolve an `underpaid`/`overpaid` branch | WP |

**Create request** (the §1.4 body): `amount` (fiat minor units) + `currency` are required — MVP prices in fiat and quotes crypto (charter §1.1; crypto-denominated pricing is an open decision, §11). Optional: `asset` + `chain` (pin the rail now — server binds a deposit address and locks a quote immediately, response is already `pending`; omit both and the payer picks at checkout, response is `created` with `deposit_address: null, quote: null`), `description`, `metadata`, `success_url`, `cancel_url`, `expires_in` (seconds, default 3600, min 600, max 86400), `payer_email` (receipts; PII-minimization note §11).

**Response `201`** — the full object as shown in the `payment.confirmed` webhook example (§6.6); at creation time `status` is `created|pending`, `amount_paid` is `"0"`, `txs` is `[]`.

**Status enum — maps 1:1 to charter §2.7** (numeric-enum + human-label pattern adopted from teardown E1/E2 per §13 Adopt; the API returns all three fields `status`, `status_code`, `status_label`):

| `status` | code | Meaning | Event emitted (charter §2.9) |
|---|---|---|---|
| `created` | 0 | Intent exists; no rail chosen yet | `payment.created` |
| `pending` | 1 | Address bound + quote locked; awaiting funds | — |
| `detected` | 2 | Deposit tx seen, 0/N confirmations | `payment.detected` |
| `confirming` | 3 | `confirmations.count/required` rising (confirmator policy, LLD-B) | — |
| `confirmed` | 4 | Final per chain policy; amount within tolerance | `payment.confirmed` |
| `energy_provisioning` | 5 | TRON only: energy being provisioned pre-sweep (charter §2.7) | — |
| `sweeping` | 6 | Direct sweep to merchant payout address in flight (charter §2.1, Option B) | — |
| `settled` | 7 | Sweep landed; payment counts toward metering (charter §2.12) | `payment.completed` |
| `underpaid` | 10 | Confirmed amount < due − tolerance; resolution sub-flow open | `payment.underpaid` |
| `overpaid` | 11 | Confirmed amount > due + tolerance; surplus recorded, flow continues | `payment.overpaid` |
| `expired` | 12 | Window elapsed unpaid, or merchant-canceled (`expiry_reason`: `window_elapsed` \| `canceled`) | `payment.expired` |
| `failed` | 13 | Operational failure or written-off underpayment (`failure_reason`) | `payment.failed` |

Terminal: `settled`, `expired`, `failed`. Note the deliberate asymmetry: the state is `settled` but the pinned event name is **`payment.completed`** (charter §2.9 verbatim) — the mapping table above is the single place this is reconciled; consumers key on event names, dashboards key on states. `confirming`, `energy_provisioning` and `sweeping` emit no webhooks (internal progress; visible via `GET` and the checkout SSE). Numeric codes are frozen; 8–9 reserved.

**Quote block**: `quote: {fiat_amount, crypto_amount, crypto_amount_display, asset_decimals, rate, quote_expires_at}` — `rate` is a decimal string (fiat units per 1 whole crypto unit, display-grade; the binding numbers are the two integer amounts). Quote TTL default 15 min (`pricing` service owns the knobs — LLD-D/A); expiry at checkout triggers a re-quote flow (§5.5), never a silent re-price.

**Under/overpayment**: asymmetric tolerance defaults per CR-16 — **under 50 bps / over max(100 bps, dust_floor(chain, asset))** (B's §4.3 amount policy owns the dust floor) — merchant-configurable per app (`underpay_tolerance_bps`, `overpay_tolerance_bps`; both knobs stay per-app, GD-21). Within tolerance ⇒ treated as exact. Below ⇒ `underpaid` with `underpayment: {amount_remaining, amount_remaining_display, tolerance_bps, top_up_quote_expires_at}`; the same deposit address stays live for the top-up (checkout UX §5.4); when the sum confirms, the payment re-enters `confirming → confirmed`. Above ⇒ `overpaid` with `overpayment: {amount_surplus, amount_surplus_display, refund_address}` (refund address optionally captured from the payer at checkout; refunds are out-of-band — §8.5); flow continues to `settled` for the full received amount.

`POST /{id}/resolve` body: `{"action": "accept_partial"}` (underpaid → proceed to sweep what arrived; object gains `underpaid_accepted: true`) or `{"action": "write_off"}` (underpaid → `failed`, `failure_reason: "underpaid_written_off"`). Unresolved underpayments auto-resolve 24 h after `expires_at` per app policy (default `accept_partial`). Resolving a non-branch state ⇒ `state_conflict`.

**Confirmations**: `confirmations: {count, required}` — `required` comes from the confirmator policy (charter §2.8; tag-based policies like `finalized`/`safe` are normalized to an equivalent display count by LLD-B ⚠ exact normalization at implementation). **Tx details**: `txs[]` of `{id (tx_…), type: deposit|sweep, chain, hash, amount, detected_at, confirmed_at}` — sweep txs appear once sweeping starts, so a settled payment carries its full on-chain trail (explorer deep-links are composed client-side in dashboard/checkout from chain + hash).

**Cancel**: allowed in `created|pending` only (nothing detected); sets `expired` + `expiry_reason: "canceled"`, emits `payment.expired`. Later arrival of funds to a canceled/expired address is a late-payment exception handled by LLD-B's watcher policy (surfaced to the merchant via dashboard exception queue — LLD-E; no new state).

**List filters**: `status`, `chain`, `asset`, `link_id`, `invoice_id`, `created_gte`, `created_lte`, plus `metadata.{key}` exact-match on **up to 4 merchant-declared indexed keys per app** (P-09; declared on the `app` object, §2.5a; e.g. `metadata.order_id`) ⚠ verify at implementation.

### 2.2 `payment_links`

Reusable, shareable checkout entry points (closes teardown §12 links/invoices/POS row — marketed-but-absent at Cryptrum, E14).

Endpoints: `POST /v1/payment_links` (WP), `GET /{id}` (R), `GET` list (R), `POST /{id}/deactivate` (WP).

Object: `{id: link_…, object: "payment_link", url: "https://pay.gateway.example/l/link_…", active, amount_type: "fixed"|"open", amount, currency, min_amount, max_amount (open mode), description, reusable: true, max_uses, uses, expires_at, metadata}`. Semantics: a link **creates a fresh `payment` per completed payer flow** (address bound only when the payer commits — §5.10 anti-abuse), each carrying `link_id`; fixed links pin price, open links let the payer enter an amount within bounds (tips/donations/top-ups). Deactivation stops new payments; in-flight payments finish normally.

### 2.3 `invoices`

Billing documents a human pays once; email-deliverable.

Endpoints: `POST /v1/invoices` (draft, WP), `POST /{id}/finalize` (WP), `POST /{id}/send` (WP), `POST /{id}/void` (WP), `GET /{id}` (R), `GET` list (R).

Object core: `{id: inv_…, object: "invoice", number: "INV-2026-000042" (format pinned per P-09: `INV-{YYYY}-{6-digit per-merchant sequence}` ⚠ verify at implementation), status: draft|open|paid|void|past_due, line_items: [{description, quantity, unit_amount, amount}], amount_total, currency, due_date, url: "https://pay.gateway.example/i/inv_…", payment_id, email: {deliver: bool, to, cc[]}, reminders: {enabled, schedule: ["-3d","0d","+3d"]}, memo, metadata}`. Lifecycle: `draft` is editable; `finalize` freezes amounts and mints the URL; `send` emails it (platform mail, SPF/DKIM per charter §2.13 — ops in LLD-E); reminder schedule is relative to `due_date`; `past_due` is derived after `due_date` while unpaid. The money movement is a lazily-created `payment` (first payer commit at checkout) — invoice `status: paid` flips on that payment's `settled`, so invoice statuses are documentary while payment states remain the only money truth (charter §2.7). No `invoice.*` webhook events at MVP (charter §2.9 list is closed); consumers watch the payment's events, which carry `invoice_id`.

### 2.4 `payouts` + `payout_batches` — **phase-2** (dashed in diagrams; charter §1 phase-2)

Designed now so the enum and surface are stable; endpoints return `feature_not_available` (403) until enabled per merchant. Create requires WO scope; **approval is maker-checker in the dashboard** (LLD-E; optional per merchant, charter §2.7).

`POST /v1/payouts` `{asset, chain, amount (base-unit string), destination, description, client_reference}` → `{id: po_…, object: "payout", status, status_code, status_label, fee: {network_fee_estimate}, tx: {...}}`. Status enum, 1:1 with charter §2.7 payout machine: `created(0) → approved(1) → queued(2) → signed(3) → broadcast(4) → confirming(5) → confirmed(6) | failed(9)`. Events: `payout.created`, `payout.sent` (emitted at `broadcast`), `payout.confirmed`, `payout.failed` (charter §2.9).

`POST /v1/payout_batches` `{items: [{asset, chain, amount, destination, client_reference}, …≤1000]}` → `{id: batch_…, object: "payout_batch", status: processing|completed, counts: {total, confirmed, failed}}`; items are idempotent on `client_reference` (re-posting a batch never doubles an item), validated per address family before acceptance (whole-batch reject on any malformed row, `validation` problem listing row indexes). `batch.completed` fires when every item is terminal. Per-item progress via each payout's own events plus `GET /v1/payout_batches/{id}/items` (paginated).

### 2.5 `apps`

The integration app — the credential + webhook + payment container (adopted from teardown §8's per-app model, minus its single-callback limitation). API keys are app-scoped, so every API call is implicitly `app_id`-scoped; listing endpoints return only the authenticating app's objects. Cross-app views are a dashboard concern (LLD-E).

Endpoints: `GET /v1/apps/current` (R) — the authenticating app; `PATCH /v1/apps/current` (A: `name`, `url`); key management under `/v1/apps/{app_id}/api_keys` (§1.5, A). App creation/deletion is dashboard-only (owner/admin RBAC + step-up where charter §2.13 requires) — a deliberately missing API surface: apps bootstrap credentials, credentials should not bootstrap apps.

### 2.5a Consolidated object schemas — `app` and `api_key` (added 2026-10-05)

Assembly only: every field below already appears in §1.5–§1.8, §2.1 (per-app tolerance/resolution knobs), §2.5 or §7 — this subsection gathers them into one full schema per object; no new surface. The §2 common conventions (`id`, `object`, `livemode`, `created_at`/`updated_at`, `metadata`) apply to both.

**`app`** (`GET /v1/apps/current`, `PATCH /v1/apps/current` — §2.5):

| Field | Type | Null | Description |
|---|---|---|---|
| `id` | string, `app_` ULID | no | App identifier; appears as `app_id` on child objects (§2.5, §6.6 examples) |
| `object` | string, `"app"` | no | Type tag (§2 conventions) |
| `livemode` | boolean | no | Environment of the authenticating key's view — keys, endpoints and data are per-mode (§1.2, §7) |
| `name` | string | no | Display name; PATCHable (§2.5) |
| `url` | string | yes | Merchant site URL; PATCHable (§2.5) |
| `underpay_tolerance_bps` | integer | no | Per-app underpayment tolerance; default 50 bps (§2.1, CR-16) |
| `overpay_tolerance_bps` | integer | no | Per-app overpayment tolerance; effective bound max(100 bps, dust floor) (§2.1, CR-16) |
| `underpaid_auto_resolve` | string enum `accept_partial` \| `write_off` | no | Policy applied to unresolved underpayments 24 h after `expires_at`; default `accept_partial` (§2.1) ⚠ serialized field name at implementation |
| `indexed_metadata_keys` | string[], ≤4 | yes | Merchant-declared metadata keys indexed for list filtering (§2.1 filters; P-09) ⚠ verify at implementation |
| `metadata` | object | yes | §2 conventions |
| `created_at` / `updated_at` | RFC 3339 | no | §2 conventions |

**`api_key`** (created/managed under `POST /v1/apps/{app_id}/api_keys` — §1.5):

| Field | Type | Null | Description |
|---|---|---|---|
| `id` | string, `pk_live_`/`pk_test_` + ULID | no | The key id itself — public identifier, safe to log (§1.3) |
| `object` | string, `"api_key"` | no | Type tag (§2 conventions) |
| `app_id` | string, `app_` ULID | no | Owning app — keys are app-scoped (§2.5) |
| `livemode` | boolean | no | Derived from the key prefix (§1.2) |
| `secret` | string, `sk_live_`/`sk_test_` + 43 chars base64url | present **only** in the create/rotate response | HMAC secret, displayed once (§1.5); never readable via API afterwards (dashboard re-reveal is step-up TOTP, LLD-E) |
| `scopes` | string[] of §1.6 enum (`read`, `write:payments`, `write:payouts`, `admin`) | no | Immutable after creation — rotate to change (§1.6) |
| `ip_allowlist` | string[] CIDR v4/v6, ≤20 | yes | Optional allowlist, enforced post-auth (§1.7) |
| `last_used_at` | RFC 3339 | yes | Observability; null until first use (§1.5) |
| `last_used_ip` | string | yes | Observability (§1.5) |
| `expires_at` | RFC 3339 | yes | Set to now + 24 h on the predecessor by `/rotate`; null otherwise (§1.5) |
| `metadata` | object | yes | §2 conventions |
| `created_at` / `updated_at` | RFC 3339 | no | §2 conventions |

Note: deletion (`DELETE /v1/apps/{app_id}/api_keys/{key_id}`, §1.5) is immediate revocation — a deleted key fails verification with `authentication_error` (§1.3, §4.3); no `status` field is exposed at MVP.

### 2.6 `webhook_endpoints`

Multiple per app (charter §2.9; upgrades teardown E10's single `callback_url` per §13 Adapt).

| Method + path | Purpose | Scope |
|---|---|---|
| `POST /v1/webhook_endpoints` | Create `{url, events[], description}` | per-event rule §1.6 |
| `GET /v1/webhook_endpoints/{id}` / list | Retrieve/list | R |
| `PATCH /v1/webhook_endpoints/{id}` | Update url/events/`disabled` | per-event rule |
| `DELETE /v1/webhook_endpoints/{id}` | Remove | per-event rule |
| `POST /v1/webhook_endpoints/{id}/rotate_secret` | Rotate signing secret (§6.7) | A (API) / step-up in dashboard |
| `POST /v1/webhook_endpoints/{id}/test` | Fire a synthetic event at it (§6.6) | per-event rule |

Object: `{id: wh_…, object: "webhook_endpoint", url (https only), events: ["payment.*"] or explicit list, disabled: false, secret: "whsec_…" (full value only in the create/rotate response — one-time display), secret_hint: "whsec_YsTM…", last_delivery: {at, status}, created_at}`. URL constraints enforced at write time and re-checked at send time (SSRF guard §6.3). Default `events`: all types the key's scopes may subscribe to.

### 2.7 `events`

The event store **is** the source of webhook payloads (one write, two read paths): `GET /v1/events` (R; filters `type`, `created_gte/lte`, cursor) and `GET /v1/events/{id}` (R) return exactly the envelope bytes that were/will be delivered (§6.2). This is the reconciliation backstop: a consumer that missed deliveries pages forward through `events` by ULID cursor and converges without trusting delivery at all (§6.8). Retention: **13 months** hot via API (CR-15; lifecycle owner LLD-D §7.1); events older than retention return `not_found` with a `detail` pointing at dashboard export (LLD-E).

### 2.8 `rates`

Non-binding quote preview, backed by the `pricing` service (charter §2.5): `GET /v1/rates?currency=USD&pairs=USDT:tron,TRX:tron,USDC:base,ETH:ethereum` (R) → `{object: "list", data: [{asset, chain, rate: "0.9997", as_of}]}`. Explicitly labeled non-binding in the schema description: the binding quote is minted only inside a payment (`quote` block, §2.1). Also powers the checkout picker through an internal path (§5.8).

### 2.9 `balances`

Read-only merchant fee-ledger view — the API face of charter §2.12 billing touchpoints (ledger itself: LLD-D; collection via Stripe or per-invoice stablecoin address, never a pooled custodial balance — teardown §13.1 lesson).

`GET /v1/balances` (R) →

```json
{
  "object": "balance",
  "livemode": true,
  "fee_ledger": { "currency": "USD", "unbilled_fees": 1250, "credits": 0 },
  "usage_today": { "date": "2026-10-01", "settled_payments": 132, "plan_included": 150,
                   "value_ceiling": 500000, "subscription_id": "sub_01M2YXKGJ0XSK6M9M7A7J2EB20" },
  "as_of": "2026-10-01T09:35:00Z"
}
```

`GET /v1/balances/ledger_entries` (R, cursor) → entries `{id: led_…, type: overage_fee|gas_rebill|value_cap_fee|invoice_settlement|credit_grant, amount, currency, payment_id?, description, created_at}` — e.g. `led_01M3VD2CD0EGPZ3YYRMZ03F5NG` (`gas_rebill`, the at-cost gas re-bill from charter §2.1). The metering unit surfaced here is **one settled inbound payment** (charter §2.12, published definition). Nothing under `/v1/balances` mutates: collection, dunning and suspension live in `billing` (LLD-D) and surface as `billing_suspended` (402, P-02) on this API when dunning escalates — `account_suspended` (403) stays reserved for compliance/risk suspension (§4.3 distinction table).

### Diagram D1 — end-to-end payment sequence (MVP, happy path + webhooks)

```mermaid
sequenceDiagram
    autonumber
    participant MS as Merchant-server
    participant API as api
    participant CK as checkout
    participant PB as Payer
    participant CH as Chain
    participant WT as watchers
    participant CF as confirmator
    participant SW as sweeper
    participant WD as webhook-dispatcher

    MS->>API: POST /v1/payments with Idempotency-Key
    API-->>MS: 201 pay_... status created, checkout_url
    MS-->>PB: redirect to checkout_url
    PB->>CK: GET /p/pay_...
    CK->>API: internal payer projection fetch
    PB->>CK: picks asset+chain
    CK->>API: POST select - quote lock + address bind via signer per LLD-B
    API-->>CK: pending, deposit_address, quote, countdown
    CK-->>PB: local QR + SSE /p/pay_.../stream opens
    PB->>CH: wallet sends USDT to deposit address
    WT->>CH: scan blocks and logs per LLD-B
    WT->>CF: transfer event enqueued
    CF->>API: deposit seen - state detected
    Note over API,WD: every state write commits events + webhook_outbox rows in one Postgres tx
    WD->>MS: POST payment.detected signed per charter 2.9
    CF->>API: n of N reached - confirming then confirmed
    WD->>MS: POST payment.confirmed
    MS-->>WD: 200 within 10s
    SW->>CH: direct sweep to merchant payout address per charter 2.1
    SW->>CF: sweep tx final - sweeps.finality event per CR-11 and P-01
    CF->>API: settled transition commits - state settled
    WD->>MS: POST payment.completed
    CK-->>PB: SSE pushes settled - success page, then success_url
```

Diagram notes — **1** `MS` = merchant's backend; all four `WD→MS` posts go to the merchant's registered `webhook_endpoints` (§2.6). **2** `WT` stands for `watcher-evm`/`watcher-tron`, and `CF`/`SW`/`signer` interactions are reference-only here — LLD-B owns them; per CR-11, `confirmator` is the **sole writer** of `settled`: `sweeper` tracks its own collect tx and emits the `sweeps.finality` event (P-01), and `confirmator` consumes it and commits the settled transition (state + events + outbox + metering in one Postgres tx). **3** Step 7's select is a checkout-session call (§5.3), not a merchant-API call; with `asset`+`chain` pinned at create, steps 6–8 collapse into step 1. **4** The outbox note is the delivery-reliability hinge — §6.2. **5** TRON inserts `energy_provisioning` between `confirmed` and the sweep (charter §2.7). **6** Status pushes to `CK` ride Redis pub/sub published on state commit (§5.7). **7** Merchant fulfillment may trigger on `payment.confirmed` (funds final at the deposit address) or conservatively on `payment.completed` (swept) — plugin default is `confirmed` (§8.5).

## 3. Idempotency

`Idempotency-Key` is honored on **all** POSTs and **required** on money-mutating creates (`payments`, `payment_links`, `invoices`, `payouts`, `payout_batches`) — the charter §2.10 "honored" floor, tightened because a required key also neutralizes HMAC replay (§1.3). Missing-where-required ⇒ `validation` problem.

Storage model (table `idempotency_keys`, DDL owned by LLD-D): logical key = `(api_key_id, method, path, idempotency_key)`; stored: `request_fingerprint` = SHA-256 of the raw body, `state` (`in_flight` | `completed`), `response_status`, `response_body`, `created_at`, `expires_at = created_at + 24h` (charter §2.10 window; purge job per LLD-D lifecycle).

Semantics:

1. **First sight** → row inserted `in_flight`, request processed, final response stored, state `completed`. Responses stored include 2xx and deterministic 4xx (validation, state_conflict); 429/5xx are **not** stored (the retry should re-execute).
2. **Replay, same fingerprint, `completed`** → stored response returned verbatim with header `Idempotency-Replayed: true`. No handler re-execution, no new side effects.
3. **Same key, different fingerprint** → `409` `idempotency_conflict` (the §4.3 example) — never guesses which body was meant.
4. **Same key, still `in_flight`** → `409` `idempotency_in_flight` with `Retry-After: 2` — the client retries until the first execution lands (crash-recovery: an `in_flight` row older than a 90 s watchdog is reaped and the next replay re-executes ⚠ exact watchdog at implementation).

Keys are ≤255 ASCII chars; docs recommend UUIDv4/ULID derived from the merchant's own order id (the Woo plugin uses `wc_{order_id}_{attempt}` — §8.3). Scoping by `api_key_id` means two apps can reuse a key value without collision; rotating keys mid-retry breaks replay matching — docs call this out.

## 4. Pagination, filtering, errors

### 4.1 Cursor pagination

Every list endpoint: `limit` (1–100, default 20) + `cursor` (opaque). The cursor encodes `{a: <anchor id>, d: next}` base64url — e.g. `eyJhIjoicGF5XzAxTTNWN01FMDBaUUJYVjExNFpGR1I2TUYwIiwiZCI6Im5leHQifQ` — and is **ULID-anchored**: ULIDs sort by creation time, so keyset pagination (`WHERE id < anchor ORDER BY id DESC LIMIT n`) is stable under concurrent inserts, index-only, and offset-free (charter §2.10). Clients treat cursors as opaque and short-lived (valid ≥24 h; re-derive from the last seen id otherwise). Response envelope:

```json
{ "object": "list", "data": [ { "...": "..." } ], "has_more": true,
  "next_cursor": "eyJhIjoicGF5XzAxTTNWN01FMDBaUUJYVjExNFpGR1I2TUYwIiwiZCI6Im5leHQifQ" }
```

### 4.2 Filtering

Flat query params only (no bracket syntax — it survives naive URL encoders and the §1.3 raw-query signing rule): `status=settled`, `chain=tron`, `created_gte=2026-10-01T00:00:00Z`, `created_lte=…`, resource-specific extras per §2. Unknown filter params are a `validation` error, not silently ignored (silent ignoring corrupts reconciliation scripts).

### 4.3 Errors — RFC 9457 `application/problem+json`

Every non-2xx body is a problem document: `type` (`https://docs.gateway.example/errors/<slug>` — the slug is the stable contract, the URL resolves to the docs page), `title`, `status`, `detail` (human, safe), `instance` (request path), plus extensions `request_id` (bare ULID, echoed in the `X-Request-Id` response header on every request) and `errors[]` (field-level `{field, message}` for validation).

```json
{
  "type": "https://docs.gateway.example/errors/idempotency_conflict",
  "title": "Idempotency key reused with a different body",
  "status": 409,
  "detail": "Idempotency-Key '9f1c6e2a-…' was used in the last 24h with a different request fingerprint.",
  "instance": "/v1/payments",
  "request_id": "01M3VCS7E0W5PSVP2443J04CPN"
}
```

**Stable `type` slug catalog** (closed list — **20 slugs** per P-02; additions are additive API changes):

| Slug | HTTP | When | Client action |
|---|---|---|---|
| `validation` | 400 | Schema/param violation; `errors[]` populated | Fix request |
| `chain_unsupported` | 400 | Unknown/disabled (asset, chain) pair | Consult `GET /v1/rates` |
| `authentication_error` | 401 | Unknown, revoked or expired key | Check key |
| `timestamp_out_of_range` | 401 | `X-Timestamp` outside ±5 min (server time in `detail`) | Fix clock, retry |
| `signature_invalid` | 401 | HMAC mismatch | Recompute per §1.3 |
| `daily_limit_reached` | 402 | `POST /v1/payments` when the plan's `hard_limit` soft-block applies (new creations only — LLD-D §4.5; P-02) | Upgrade plan or wait for the UTC-day reset |
| `billing_suspended` | 402 | Merchant suspended by dunning — blocks creating new payments/links/invoices; NEVER blocks sweeps, confirmations, or reads (P-02) | Settle outstanding platform fees |
| `permission_denied` | 403 | Scope missing (`required_scope` extension) | Use properly scoped key |
| `ip_not_allowed` | 403 | Source IP outside key allowlist | Update allowlist |
| `account_suspended` | 403 | Compliance/risk suspension (LLD-E) — reserved per P-02; blocks all non-read API (dunning uses `billing_suspended`) | Contact support |
| `feature_not_available` | 403 | Phase-2 surface not enabled (payouts, POS) | — |
| `not_found` | 404 | Missing id **or foreign app's id** (indistinguishable — anti-enumeration) | — |
| `idempotency_conflict` | 409 | §3 rule 3 | New key for new request |
| `idempotency_in_flight` | 409 | §3 rule 4 | Retry after `Retry-After` |
| `state_conflict` | 409 | Action illegal in current state (e.g. cancel after `detected`); `current_status` extension | Re-fetch, re-decide |
| `quote_expired` | 409 | Acting on a stale quote (checkout select/refresh race) | Re-quote |
| `insufficient_plan` | 403 | Plan gate: app count, feature tier (charter §2.12) | Upgrade plan |
| `rate_limited` | 429 | §1.8 | Back off per `Retry-After` |
| `internal_error` | 500 | Unhandled fault (`request_id` is the support handle) | Retry with same Idempotency-Key |
| `service_unavailable` | 503 | Maintenance/overload | Retry with backoff |

**Three-way suspension/limit distinction (P-02 — this table accompanies the catalog everywhere it appears):**

| Slug | HTTP | Trigger | What it blocks |
|---|---|---|---|
| `daily_limit_reached` | 402 | Plan's `hard_limit` reached for the UTC day (metering, LLD-D §4.6) | New payment creation only (`POST /v1/payments`); everything else unaffected |
| `billing_suspended` | 402 | Dunning escalation — unpaid platform fees (LLD-D) | Creating new payments/links/invoices; **never** sweeps, confirmations, or reads |
| `account_suspended` | 403 | Compliance/risk suspension (LLD-E) | All non-read API |

Design note — alternative considered: a Stripe-style `{error: {code, message}}` envelope is more familiar but non-standard; RFC 9457 is charter-pinned (§2.10) and tooling-friendly (problem `type` registries, typed client generation). No alternative pursued.

## 5. Checkout app LLD (`checkout`, `pay.<domain>`)

### 5.1 Purpose and shape

`checkout` is the payer-facing Next.js 15 app (charter §2.4/§2.5) on its own origin `pay.<domain>` — isolated from `dashboard`/`api` origins by design (charter §2.14; teardown §13 Avoid: co-hosted surfaces). It renders three entry routes and one stream, holds no merchant credentials, and talks to `api` over an internal, payer-session-scoped path. Cryptrum marketed a hosted payment URL that was never observed (teardown §6a note 3, §14.7); this is that surface, built first-class.

### 5.2 Routes

| Route | Purpose |
|---|---|
| `GET /p/{payment_id}` | Pay a payment (`pay_…` ULID in path is the capability) |
| `GET /l/{link_id}` | Payment-link landing: amount entry (open links) → picker → creates the payment on commit |
| `GET /i/{invoice_id}` | Invoice presentment (line items, due date) → pay flow |
| `GET /p/{payment_id}/stream` | SSE status stream (§5.7) |
| `GET /p/{payment_id}/status` | Polling fallback, JSON payer projection (§5.7) |
| `POST /p/{payment_id}/select` | Bind asset+chain: locks quote, binds deposit address |
| `POST /p/{payment_id}/refresh-quote` | New quote after countdown expiry (same address) |
| `POST /p/{payment_id}/refund-address` | Optional payer refund address for overpaid branch |
| `/pos/*` | **Phase-2** kiosk mode (§5.11, dashed) |

### 5.3 Checkout session contract (frozen interface F6)

- **Session**: first `GET` sets an HttpOnly, `Secure`, `SameSite=Lax` cookie scoped to `pay.<domain>` (24 h), bound server-side to the payment ids this browser has opened; all `POST` routes require it plus a double-submit CSRF token. The URL ULID is the capability to *view*; the session binds *actions* to the browser that opened it.
- **Payer projection** (what the page and `/status` ever see) — a strict whitelist of the §2.1 object: `id, status, status_code, status_label, amount, currency, asset, chain, quote, deposit_address, amount_paid(+display), confirmations, underpayment, overpayment, expires_at, merchant_display: {name, logo_url}, success_url, cancel_url`. Never exposed to payers: `metadata`, `app_id`, fee/ledger data, other txs' payer data. `txs[]` is reduced to `{hash, chain}` for an explorer link.
- Checkout's server (Next.js route handlers) calls `api` over the internal network with a service credential + the payment id; the browser never holds an API key of any kind.

### 5.4 Page states ↔ payment states (charter §2.7, 1:1)

| Payment state | Page |
|---|---|
| `created` | Asset/chain picker (§5.8); for open-amount links, amount entry first |
| `pending` | **Pay screen**: amount in crypto + fiat, deposit address (copy button), local QR, quote countdown, chain/asset badge, "waiting for payment" pulse |
| `detected` | "Payment seen" — tx hash link, 0/N confirmations, QR collapses |
| `confirming` | Progress `n/N` (confirmator numbers via SSE) |
| `confirmed` / `energy_provisioning` / `sweeping` | Single payer-facing "Confirmed — finishing up" state (payers don't care about sweep mechanics; states still exposed in `status_code` for debugging) |
| `settled` | Success: receipt summary, then auto-redirect to `success_url` (3 s, with manual button) |
| `underpaid` | **Top-up UX**: "You sent 200.000000 of 250.050010 USDC" + `amount_remaining` as the new QR/amount (same address), fresh top-up countdown (`top_up_quote_expires_at`), reassurance copy that the partial amount is safe |
| `overpaid` | Success-with-notice: "You sent more than required" + surplus shown + optional refund-address form (→ §2.1 overpayment) |
| `expired` | Expired screen; if `link_id` present, "start again" re-enters the link flow; `cancel_url` honored |
| `failed` | Neutral failure screen + support reference (payment id) |

### 5.5 Quote lock, countdown, refresh

`select` locks `{crypto_amount, rate}` for the quote TTL (default 15 min). The countdown is visually prominent at <2 min. On expiry *before any deposit*: pay screen blurs, "rate expired — refresh" CTA calls `refresh-quote`, which re-prices at the current rate **on the same address** and restarts the countdown (re-selection of a different chain re-binds — new address allowed per LLD-B reuse policy). A deposit detected within ±tolerance of an expired quote is honored if it confirms within the payment window (the quote is a payer promise, not a protocol rule — under/overpay tolerance absorbs drift; the hard boundary is `expires_at`). Payment window default 60 min (`expires_in` at create, §2.1).

### 5.6 QR codes and wallet deep links

- QR rendered **locally** in-app (bundled generator lib; zero third-party calls) — teardown §13 Avoid (quickchart.io exfiltrated TOTP secrets; adjudication C1 showed even Cryptrum rendered address QRs locally). CSP (§5.10) makes remote QR structurally impossible.
- Default QR payload: the **bare address** (maximum wallet compatibility), with amount shown beside it for manual entry.
- "Open in wallet" buttons emit payment-request URIs: EVM native per EIP-681 `ethereum:<address>@<chainId>?value=<wei>`; EVM tokens `ethereum:<tokenContract>@<chainId>/transfer?address=<deposit>&uint256=<baseUnits>`; TRON has no settled equivalent standard (TronLink-style deep links exist). ⚠ verify exact URI forms **and per-wallet support matrix** at implementation — mis-encoded token URIs cause wrong-amount sends, so the feature ships behind a per-wallet allowlist, and the copy-address path remains primary.

### 5.7 Server-driven state: SSE + polling fallback (charter §2.15: status latency ≤5 s)

- `GET /p/{id}/stream` — SSE, named event `payment_status`, `id:` = a monotonically increasing sequence per payment (so `Last-Event-ID` resume replays missed transitions), heartbeat comment every 15 s, `retry: 3000`. Data payload = the payer projection delta: `{status, status_code, status_label, confirmations, amount_paid, underpayment, overpayment, updated_at}`.
- Transport: `api` publishes on Redis pub/sub channel `payment.status.{payment_id}` at every state commit (the same commit that writes the outbox — §6.2); state producers are the watchers/confirmator/sweeper via their LLD-B write paths. `checkout` server subscribes per open stream; on Redis hiccup the stream emits a `resync` event telling the client to hard-fetch `/status`.
- Fallback: clients without SSE (or after 2 failed reconnects) poll `GET /p/{id}/status` every **5 s** (the charter NFR bound; jittered ±1 s). The page works identically on either transport.
- Capacity note: streams are per-open-checkout (payers, not merchants), bounded by concurrent open checkouts; at charter-scale (10k payments/day) this is hundreds of concurrent streams, trivial for one Next.js node pool — scale-out is plain horizontal (sticky not required; any node can subscribe to any channel).

### 5.8 Asset/chain picker

Lists the 7 charter §2.2 chains × enabled assets for this merchant (served by `api` from the method matrix; cached 60 s). UX rules: group by asset then chain ("USDT — on TRON / Ethereum / BSC…"), show indicative fiat total per rail (rates from §2.8 path), badge slow/expensive rails (Ethereum L1) with expected confirmation time from policy metadata (LLD-B). The deposit address is revealed **only after selection** — although all EVM chains share one derived address (charter §2.3), showing it pre-selection invites wrong-chain sends; post-selection the page states exactly one chain. Wrong-chain deposits to a shown EVM address are detectable cross-chain by LLD-B's watchers (same address plane) and surface in the merchant exception queue, not in payer UX.

### 5.9 Accessibility & mobile-first

Mobile is the primary layout (payers arrive from phones; QR is the desktop affordance, copy-address the mobile one — auto-detected, both always reachable). WCAG 2.1 AA: `aria-live="polite"` region for status transitions; countdown conveyed by text + progress bar, never color alone; copy buttons with explicit labels + confirmation toast; touch targets ≥44 px; `prefers-reduced-motion` respected (no pulse animation); full keyboard path; semantic landmarks; `lang` attribute + i18n framework from day one (launch locale set: open decision §11; RTL-safe layout primitives). Lighthouse a11y budget ≥95 in CI.

### 5.10 Anti-abuse

- **No enumeration**: `pay_/link_/inv_` ULIDs carry 80 bits of randomness; any miss (or foreign-app id — §4.3) is a uniform `not_found`; no sequential ids anywhere on the surface (charter §2.11).
- **Rate limits** (per IP + per resource): page loads 60/min/IP; `select`/`refresh-quote` 10/min/session; link→payment creation **5/hour/IP/link** (defaults; config in `api`) — links are the abuse magnet since each commit binds an address (derivation cost + address-space hygiene, LLD-B). The picker commit is the gate: page views never bind addresses.
- No CAPTCHA at MVP (payer friction defeats the product); abuse pressure is absorbed by the commit-gate + limits; revisit flag §11.
- Strict CSP (`default-src 'self'`; no third-party origins at all — fonts/QR/analytics are all local or absent), `X-Frame-Options: DENY` (no checkout framing at MVP; embeddable widget is explicitly out of scope until a threat review), `noindex`, no payer analytics, payer PII limited to optional invoice email.
- Session cookies HttpOnly (charter §2.13); zero secrets in the client bundle, enforced by CI scanning (charter §2.13; teardown §13 Avoid E13 — Cryptrum shipped a live AES key in its bundle).

### 5.11 POS mode — phase-2 (dashed)

Same `checkout` app, kiosk layout at `/pos` (teardown §12 links/invoices/POS row): merchant-attended device, registered via a dashboard-issued device token (revocable, per-store; LLD-E owns issuance UX). Flow: attendant enters amount → ephemeral payment (link-like, `pos_device_id` in metadata) → full-screen QR + huge n/N progress → paid splash (green, audible tick) → auto-reset 10 s. Kiosk specifics: wake-lock, offline-tolerant SSE reconnect banner, no payer-reachable navigation, attendant PIN to leave kiosk. Phase-2 because it rides entirely on MVP primitives (payments + SSE) — zero new API surface beyond device registration (`feature_not_available` until enabled).

## 6. Webhook delivery system LLD (`webhook-dispatcher`)

### 6.1 Contract (pinned)

Charter §2.9 verbatim: events `payment.created|detected|confirmed|completed|underpaid|overpaid|expired|failed`, `payout.created|sent|confirmed|failed`, `batch.completed`; HMAC-SHA256 over the **raw body** with a per-endpoint secret; headers `Webhook-Id` (ULID), `Webhook-Timestamp`, `Webhook-Signature: v1=<hex>`; ±5 min replay tolerance; retry backoff 1m, 5m, 30m, 2h, 6h, 24h → dead-letter ≈3 days; dashboard redelivery; multiple endpoints per app; consumer dedupe on `Webhook-Id`. The event↔state mapping is §2.1's table. The closed event list is deliberate — invoice/link activity is observable through payment events carrying `invoice_id`/`link_id` (§2.3). This contract exists because Cryptrum's was unknowable (teardown §8, E26; §12 "Webhooks" row designed from scratch).

### 6.2 Event creation — transactional outbox

Every state transition commits, **in one Postgres transaction** (tables owned by LLD-D):

1. the state change itself (payment/payout row),
2. an `events` row — the full envelope (§6.6) serialized at creation time; `evt_…` ULID; this row is what `GET /v1/events` serves and what every delivery sends: *the event store IS the source of webhook payloads* — redelivery months later sends byte-identical JSON,
3. one `webhook_outbox` row per endpoint whose subscription matches the event type (endpoint set resolved at commit time).

No event is ever emitted outside a transaction; a crash between commit and dispatch loses nothing (outbox rows survive), and a rollback emits nothing. `data.object` is the object snapshot at commit time — consumers treat it as point-in-time, not current truth (§6.8).

### 6.3 Dispatcher worker

- **Claim**: `webhook-dispatcher` polls `webhook_outbox` with `FOR UPDATE SKIP LOCKED` batches (100 rows / 250 ms; a Postgres `LISTEN/NOTIFY` fast-path cuts idle latency ⚠ choose at implementation) and enqueues one BullMQ delivery job per row (Redis, charter §2.4), then marks the row dispatched. Horizontal scale = more dispatcher replicas; SKIP LOCKED makes claims contention-free.
- **Send**: `POST` to the endpoint URL. Headers: `Webhook-Id: <evt_… id>` (**stable across every retry and redelivery** — this is what makes consumer dedupe work, charter §2.9), `Webhook-Timestamp: <unix seconds of this attempt>`, `Webhook-Signature: v1=<hex HMAC-SHA256(endpoint_secret_string_UTF-8, raw_body)>` (two `v1=` values space-separated during rotation grace — §6.7), `Content-Type: application/json`, `User-Agent: Gateway-Webhooks/1.0`. Body: the stored envelope bytes, compact JSON.
- **Success** = any `2xx` within **10 s** total (connect+TLS+response). `3xx` is a failure (redirects are not followed — a redirect is how SSRF and signature-stripping proxies happen). Response bodies are read to ≤64 KB and stored truncated to 1 KB for the dashboard.
- **Egress safety**: HTTPS required (HTTP allowed only for `pk_test_` endpoints pointing at explicitly private dev URLs? **No** — plain HTTP never; test mode uses tunnels, docs say so). SSRF guard: resolve DNS, reject private/link-local/metadata ranges (RFC1918, 169.254.0.0/16, ::1, etc.), pin the resolved IP for the connection (DNS-rebinding defense) ⚠ verify resolver pinning mechanics in the chosen HTTP client at implementation. Delivery attempts are recorded in `webhook_deliveries` (LLD-D) with attempt #, latency, status, response snippet (secrets scrubbed).

### 6.4 Retry ladder (charter §2.9 + jitter)

Attempt 1 immediate; on failure, retries after **1 m → 5 m → 30 m → 2 h → 6 h → 24 h** (the charter §2.9 ladder), then every 24 h while the delivery is younger than 72 h — i.e. dead-letter at **~3 days**, 9 attempts max — each delay with full jitter ±10% (BullMQ custom backoff). Terminal state: `dead_lettered`. Per-delivery state machine: `pending → delivering → delivered | retrying → dead_lettered`. Failures are per-endpoint — one broken endpoint never delays another (separate jobs), and per-endpoint circuit data (consecutive-failure count, last success) feeds the dashboard health badge. No automatic endpoint disablement at MVP: silent disablement is how merchants lose money quietly; instead alert email at 24 h of consecutive failures + dashboard banner (LLD-E), open decision §11 for auto-disable after sustained DLQ.

### 6.5 DLQ + redelivery hooks

`dead_lettered` deliveries are retained **90 days** (CR-15; lifecycle owner LLD-D §7.1). Dashboard (LLD-E) surfaces per endpoint: failing-since, last response code/snippet, and two actions wired to internal API: **redeliver one** (new delivery row, same `Webhook-Id`, fresh timestamp/signature) and **redeliver range** (all dead-lettered events for this endpoint in a time window, enqueued in order). The same internal hook powers support tooling (`admin`, LLD-E). Because payloads come from `events`, redelivery is always byte-identical to the original.

### 6.6 Envelope + example payloads

Envelope (frozen): `{ "id": "evt_…", "type": "<event name>", "created_at": "<RFC3339>", "api_version": "2026-10-01", "data": { "object": { …full resource… } } }`. `livemode` rides on the object. The two examples below are **computed**: their `Webhook-Signature` values verify as HMAC-SHA256 over the compact (no-whitespace, key-order-as-shown) serialization of the displayed payload, with secret `whsec_YsTMnQJKnEOWP7wYB7NLx09Lf-Eld4-G` — the key is the entire secret string, UTF-8, no decoding (same rule as §1.3).

**`payment.confirmed`** — delivery headers:

```
Webhook-Id: evt_01M3VD1YQGXT19G2Q4PQYW6K9G
Webhook-Timestamp: 1790847287
Webhook-Signature: v1=d4c1b17766895e07b851d930ea5a9797178dc5de1edf302ac507d6b120495bc2
```

```json
{
  "id": "evt_01M3VD1YQGXT19G2Q4PQYW6K9G",
  "type": "payment.confirmed",
  "created_at": "2026-10-01T09:34:46Z",
  "api_version": "2026-10-01",
  "data": {
    "object": {
      "id": "pay_01M3VCSCA85BX0YWH28F5PQEDM",
      "object": "payment",
      "livemode": true,
      "app_id": "app_01M2YXHNZ0KKC67MXE869KR2WK",
      "status": "confirmed",
      "status_code": 4,
      "status_label": "Confirmed",
      "amount": 10000,
      "currency": "USD",
      "asset": "USDT",
      "chain": "tron",
      "quote": {
        "fiat_amount": 10000,
        "crypto_amount": "100030009",
        "crypto_amount_display": "100.030009",
        "asset_decimals": 6,
        "rate": "0.9997",
        "quote_expires_at": "2026-10-01T09:45:05Z"
      },
      "deposit_address": "TVPD7fiDDeHdTPmz23jesRai5BXh7QLktd",
      "address_id": "addr_01M3VCSCA8649KA8H2ZZX546JW",
      "amount_paid": "100030009",
      "amount_paid_display": "100.030009",
      "confirmations": { "count": 19, "required": 19 },
      "txs": [
        {
          "id": "tx_01M3VCZY901S23ZMT09XY1E5VF",
          "type": "deposit",
          "chain": "tron",
          "hash": "631273198f00b426fec6b8f686fe566c9eac98a0196fcf1ea663cb89c808cc79",
          "amount": "100030009",
          "detected_at": "2026-10-01T09:33:40Z",
          "confirmed_at": "2026-10-01T09:34:46Z"
        }
      ],
      "underpayment": null,
      "overpayment": null,
      "description": "Order SO-1042",
      "metadata": { "order_id": "SO-1042" },
      "checkout_url": "https://pay.gateway.example/p/pay_01M3VCSCA85BX0YWH28F5PQEDM",
      "success_url": "https://shop.example/thanks",
      "cancel_url": "https://shop.example/cart",
      "expires_at": "2026-10-01T10:30:05Z",
      "created_at": "2026-10-01T09:30:05Z",
      "updated_at": "2026-10-01T09:34:46Z"
    }
  }
}
```

**`payment.underpaid`** — headers `Webhook-Id: evt_01M3VBG12GB8PXC8EA7AB2JA04`, `Webhook-Timestamp: 1790845651`, `Webhook-Signature: v1=876a010800d069ab8b2a789dd88e22bf01c08a75c2692551c2b5d50830cad6f2`:

```json
{
  "id": "evt_01M3VBG12GB8PXC8EA7AB2JA04",
  "type": "payment.underpaid",
  "created_at": "2026-10-01T09:07:30Z",
  "api_version": "2026-10-01",
  "data": {
    "object": {
      "id": "pay_01M3VB69HRPTX6BDD238TPYWX6",
      "object": "payment",
      "livemode": true,
      "app_id": "app_01M2YXHNZ0KKC67MXE869KR2WK",
      "status": "underpaid",
      "status_code": 10,
      "status_label": "Underpaid — awaiting top-up",
      "amount": 25000,
      "currency": "USD",
      "asset": "USDC",
      "chain": "base",
      "quote": {
        "fiat_amount": 25000,
        "crypto_amount": "250050010",
        "crypto_amount_display": "250.050010",
        "asset_decimals": 6,
        "rate": "0.9998",
        "quote_expires_at": "2026-10-01T09:17:11Z"
      },
      "deposit_address": "0x0ae0d3856f700a6c5b05d23b71aa3eca52d7ad4b",
      "address_id": "addr_01M3VB69HRP5561NTDHCQV4HFN",
      "amount_paid": "200000000",
      "amount_paid_display": "200.000000",
      "confirmations": { "count": 12, "required": 12 },
      "txs": [
        {
          "id": "tx_01M3VBBGHGE9D6NP6AQSV64B0P",
          "type": "deposit",
          "chain": "base",
          "hash": "0xc149d054e67af946b8a87882a9e538efc9059b9c3ffd9c1591e28a04f1d72cdc",
          "amount": "200000000",
          "detected_at": "2026-10-01T09:05:02Z",
          "confirmed_at": "2026-10-01T09:07:30Z"
        }
      ],
      "underpayment": {
        "amount_remaining": "50050010",
        "amount_remaining_display": "50.050010",
        "tolerance_bps": 50,
        "top_up_quote_expires_at": "2026-10-01T09:22:30Z"
      },
      "overpayment": null,
      "description": "Invoice INV-2026-0042",
      "metadata": { "order_id": "SO-1077" },
      "checkout_url": "https://pay.gateway.example/p/pay_01M3VB69HRPTX6BDD238TPYWX6",
      "success_url": null,
      "cancel_url": null,
      "expires_at": "2026-10-01T10:02:11Z",
      "created_at": "2026-10-01T09:02:11Z",
      "updated_at": "2026-10-01T09:07:30Z"
    }
  }
}
```

**Test-fire** (`POST /v1/webhook_endpoints/{id}/test`, §2.6): sends a synthetic event of the requested type with a fixture object, id prefixed `evt_test_…`, **not** written to the event store, signed normally — lets an integrator exercise their verifier end-to-end in 30 seconds.

### 6.7 Secret rotation — dual-validity window

`POST /v1/webhook_endpoints/{id}/rotate_secret` mints a new `whsec_…` (returned once), keeps the old secret valid for **24 h**, during which every delivery's `Webhook-Signature` carries both: `v1=<sig_new> v1=<sig_old>` — consumers that verify "any candidate matches" (the documented rule) upgrade with zero downtime. After the window the old secret is deleted and single signatures resume. In the dashboard this mutation sits behind step-up TOTP (charter §2.13 "webhook-secret mutations"); over the API it requires `admin` scope; both paths audit-log.

### 6.8 Consumer guidance (shipped verbatim in docs)

1. **Verify before parse**: compute HMAC-SHA256 of the raw body with your endpoint secret; constant-time-compare against every `v1=` candidate in `Webhook-Signature`.
2. **Check `Webhook-Timestamp`** within ±5 min of your clock (charter §2.9 replay tolerance); reject otherwise.
3. **Dedupe on `Webhook-Id`** (stable across retries/redeliveries); keep seen-ids ≥3 days (the retry horizon).
4. **Return 2xx fast** (<10 s): enqueue, then process. Processing errors must not 5xx the receipt unless you want a retry.
5. **No ordering guarantee** — there is **no global order** (parallel chains, retries, per-endpoint queues); per-payment events are *usually* in order, never provably. Treat `data.object` as a snapshot at `created_at`; on any doubt, reconcile by paging `GET /v1/events` from your last cursor, or `GET` the object — that is why the `events` API exists (§2.7).
6. A worked verifier (Node):

```js
import { createHmac, timingSafeEqual } from "node:crypto";
function verify(secret, rawBody, headers, skewSec = 300) {
  if (Math.abs(Date.now()/1000 - Number(headers["webhook-timestamp"])) > skewSec) return false;
  const mine = createHmac("sha256", secret).update(rawBody).digest("hex");
  return headers["webhook-signature"].split(" ").some(c => {
    const hex = c.replace(/^v1=/, "");
    return hex.length === mine.length && timingSafeEqual(Buffer.from(hex), Buffer.from(mine));
  });
}
```

> **Design note — alternative considered.** Signing `id.timestamp.body` (Svix/Stripe style) binds the headers into the signature, closing cross-request header-splicing. The charter §2.9 contract pins HMAC over the **raw body** with timestamp checked as a header — simpler for integrators, and replay is still bounded by the ±5 min check + `Webhook-Id` dedupe. Pinned contract kept; the `v1=` version tag leaves room for a `v2` signed-headers scheme later without breaking anyone.

### Diagram D2 — webhook delivery + retry

```mermaid
flowchart TB
    SC["State transition commits in Postgres"] --> EV["events row written - envelope frozen (same tx)"]
    EV --> OB["webhook_outbox rows - one per matching endpoint (same tx)"]
    OB --> CL["webhook-dispatcher claims batch - FOR UPDATE SKIP LOCKED"]
    CL --> EQ["BullMQ delivery job per endpoint"]
    EQ --> AT["POST raw envelope - 10s timeout, HTTPS, SSRF guard"]
    AT -->|"2xx"| OK["delivered - recorded in webhook_deliveries"]
    AT -->|"timeout / non-2xx / 3xx"| Q{"younger than 72h?"}
    Q -->|"yes"| BK["retry ladder 1m, 5m, 30m, 2h, 6h, 24h then daily - each with 10% jitter"]
    BK --> AT
    Q -->|"no (~3 days)"| DL["dead_lettered (DLQ, 90d retention per CR-15)"]
    DL --> RD["dashboard redelivery (LLD-E) - same Webhook-Id, fresh signature"]
    RD --> AT
    OK -.-> RC["consumer: verify sig, check timestamp, dedupe Webhook-Id, 2xx fast"]
```

Diagram notes — **1** `SC→EV→OB` is one transaction (§6.2): the atomicity point of the whole system; `events`/`webhook_outbox`/`webhook_deliveries` DDL is LLD-D's. **2** `CL` scales horizontally; SKIP LOCKED prevents double-claims. **3** `AT` failures count per endpoint; other endpoints of the same event are unaffected. **4** The ladder is charter §2.9 verbatim plus jitter and a daily tail; dead-letter when a delivery turns ~72 h old (§6.4). **5** `RD` reuses the stored envelope — byte-identical payload, new `Webhook-Timestamp`/signature. **6** `RC` is §6.8's consumer contract.

## 7. Sandbox / test mode

- **Same API, same host, same webhook machinery** — `pk_test_` keys flip everything (charter §2.10): objects carry `livemode: false`, data is partitioned per environment (LLD-D), and chain operations route to the charter §2.2 testnet set: Sepolia, BSC Testnet, Polygon Amoy, Arbitrum Sepolia, OP Sepolia, Base Sepolia, TRON Nile.
- **Chain slugs do not change in test mode** (`chain: "ethereum"` means Sepolia under a test key): merchant/plugin code is byte-identical across modes; only the key differs. Testnet token contracts per charter §2.2 ⚠ canonical testnet USDT/USDC contracts (or platform-deployed equivalents) resolved at implementation.
- **Quotes in test mode** use live rates against worthless testnet assets — realistic amounts, zero value; `rate` is real so integrations exercise real rounding.
- **Instant sandbox**: test keys are issued at signup **before KYB completes** (KYB gates live keys only — LLD-E onboarding). This + public docs closes Cryptrum's two loudest gaps (teardown §8: "no docs, no sandbox"; §13 Avoid row).
- **Deposit simulator** (test mode only): `POST /v1/test/payments/{id}/simulate` with `{"scenario": "detected"|"confirm"|"underpay"|"overpay"|"expire", "amount": optional}` — drives the full state machine + webhooks without faucet friction; CI-friendly (the Woo plugin's integration tests use it, §8.7). Response (P-11): `200` `{"payment": <payer projection incl. status/status_code>, "applied": {"from_status":"…","to_status":"…","event_emitted":"payment.…"}}`; illegal transitions return `409` `state_conflict`. Live keys get `not_found` on the whole `/v1/test/*` tree. Design note: "magic amounts" (e.g. send exactly 0.001 to trigger failure) were rejected — they collide with real quoting and leak test semantics into live code paths.
- **HMAC debug endpoint** (test mode only — P-10): `POST /v1/test/debug/signature` — auth with a `pk_test_` key; request `{"method":"POST","path":"/v1/payments","query":"","body":"{…}","timestamp":1759650000}`; response `{"canonical_string":"…","body_sha256":"…","expected_signature":"v1=…"}` computed with the calling test key's secret. Test keys only: a live key gets the uniform `not_found` of the `/v1/test/*` tree — an existing catalog slug, no new error type (the §4.3 catalog stays closed at 20). Purpose: kills the #1 integrator failure mode (canonicalization drift) — integrators diff their §1.3 canonical string against the server's.
- **Faucet guidance**: docs page per testnet linking official faucets ⚠ verify links at implementation (faucets churn); plus the simulator as the no-faucet path.
- **Dashboard toggle**: live/test switch recolors chrome + filters all views (LLD-E owns UX); webhook endpoints, keys and data are per-mode (a test endpoint never receives live events — hard partition, not a filter).

## 8. WooCommerce plugin LLD (reference integration)

### 8.1 Positioning

Published-source PHP plugin, on WordPress.org **and** GitHub from day one. This is a trust asset, not just a feature: Cryptrum claimed WordPress/WooCommerce/Shopify plugins and had **zero artifacts on any registry** — the directly falsifiable claim that anchors the teardown's credibility verdict (teardown §8, §12 "E-commerce plugins" row, §13 Avoid "marketing features that don't exist"). The plugin is also the reference consumer of frozen interfaces F2/F5/F7: its source doubles as executable documentation of request signing and webhook verification.

`<Name>` below is the final brand (working name "Gateway"); plugin slug `<name>-crypto-payments` ⚠ final naming at implementation.

### 8.2 Requirements & compatibility

PHP ≥ 8.1 (8.x line); WordPress ≥ 6.4, WooCommerce ≥ 8.x ⚠ verify exact floor + "Tested up to" at implementation; HPOS (custom order tables) compatible from v1; WooCommerce Blocks checkout supported (classic shortcode checkout too). No Composer runtime deps shipped (single-file HTTP via WP APIs; the HMAC needs only `hash_hmac`) — keeps WP.org review simple and the supply chain empty. CI secret-scan on the repo (charter §2.13).

### 8.3 Class map (PHP 8.x, namespaced `GatewayPay\` ⚠ final ns with naming)

| Class | Responsibility |
|---|---|
| `WC_Gateway_<Name> extends WC_Payment_Gateway` | Registration (`id: <name>_crypto`), settings schema (§8.4), `process_payment($order_id)`: create payment via API with `Idempotency-Key: wc_{order_id}_{attempt}`, `amount` = order total in minor units, `metadata: {order_id, site_url}`, `success_url` = thank-you page, `cancel_url` = checkout; store `_<name>_payment_id` in order meta (HPOS-safe); return redirect to `checkout_url` |
| `Api_Client` | §1.3 signing (`hash('sha256', $body)` + `hash_hmac('sha256', $canonical, $secret)`), `wp_remote_request` with 15 s timeout, problem+json → `WP_Error` mapping, server-clock drift warning when `timestamp_out_of_range` (§1.3) |
| `Webhook_Controller` | `register_rest_route('<name>/v1', '/webhook')`; raw body via `$request->get_body()`; verify per §6.8 (`hash_equals` per candidate, ±5 min timestamp); dedupe `Webhook-Id` (order-meta ring of last 50 event ids); dispatch to `Order_State_Mapper`; always 200 on verified-but-irrelevant events |
| `Order_State_Mapper` | The §8.5 table as code; writes order notes with amounts, confirmations, explorer link per `txs[]` |
| `Blocks_Support extends AbstractPaymentMethodType` | Blocks checkout registration + payment method script |
| `Admin_Settings` | Connection test button (`GET /v1/balances`), webhook auto-provision state machine (§8.4), masked key display |
| `Uninstall` | Best-effort `DELETE /v1/webhook_endpoints/{id}`, wipe options |

### 8.4 Settings fields

`enabled`, `title`, `description` (payer-facing); `api_key_id` (`pk_…`), `api_secret` (`sk_…`); `test_mode` toggle (switches which key pair fields are used — both pairs storable, mirroring §7's same-host design); `order_complete_on`: `confirmed` (default) | `completed` (§8.5 note); `underpaid_policy`: `hold` (default) | `fail_after_expiry`.

**Webhook secret auto-provision via API** (frozen flow F7): on settings save with valid keys, the plugin calls `POST /v1/webhook_endpoints` `{url: rest_url('<name>/v1/webhook'), events: ["payment.*"]}` — allowed under `write:payments` per the §1.6 subscription rule, so the recommended key scope for the plugin is `read + write:payments`, **never `admin`** — stores `wh_…` id + `whsec_…`, and shows a green "webhooks connected" state after a self-test (`POST …/test`). URL change (site migration) re-provisions and deletes the stale endpoint. **Secret storage in `wp_options`.** The stored secrets (`api_secret` `sk_…`, webhook `whsec_…`) live in `wp_options` — WordPress has no OS-grade secret store. The plugin encrypts them at rest with **libsodium secretbox** (`sodium_crypto_secretbox`, bundled with PHP since 7.2 — no new dependency) under a key derived from a dedicated constant in `wp-config.php` (defined at install, never stored in the database), so a DB-only leak (SQL injection, stray backup, `wp_options` export) yields ciphertext rather than credentials. Residual limitation, documented honestly in the readme rather than pretended away: an attacker who can read both the database **and** the filesystem (`wp-config.php`) still recovers the secrets — this raises the bar, it is not a vault; the DB/file-hardening guidance stays, and no plaintext secrets appear in exports. ⚠ verify constant name, key-derivation details and the migration path for pre-existing plaintext rows at implementation.

### 8.5 Order-state mapping (payment states → Woo statuses)

| Event (charter §2.9) | Payment state | Woo status | Action |
|---|---|---|---|
| — (create) | `created`/`pending` | `wc-pending` | Order holds stock per Woo inventory rules |
| `payment.detected` | `detected` | `wc-on-hold` | Note: tx hash, 0/N |
| `payment.confirmed` | `confirmed` | `wc-processing` (or `wc-completed` for virtual-only orders via `payment_complete()`) **when `order_complete_on=confirmed` (default)** | `$order->payment_complete(pay_id)` |
| `payment.completed` | `settled` | as above **when `order_complete_on=completed`**; otherwise note-only | — |
| `payment.underpaid` | `underpaid` | `wc-on-hold` | Note with remaining amount + top-up link (= `checkout_url`); optional customer email |
| `payment.overpaid` | `overpaid` | proceeds as paid | Note flags surplus for manual goodwill handling |
| `payment.expired` | `expired` | `wc-failed` (or `wc-cancelled` when `expiry_reason=canceled`) | Stock released |
| `payment.failed` | `failed` | `wc-failed` | Note with `failure_reason` |

Default `order_complete_on=confirmed` rationale: at `confirmed` the payer's funds are final on-chain at the deposit address (charter §2.8 policy); the sweep is the platform's obligation under its published dwell SLO (charter §2.1), so merchant fulfillment need not wait for it. The conservative `completed` option exists for merchants who want to fulfill only after settlement. Woo→Gateway direction: admin cancel of a `wc-pending` order calls `POST /v1/payments/{id}/cancel` (only valid pre-`detected`; later cancels get a `state_conflict` note instead).

**Refund stance (documented, deliberate)**: `process_refund()` returns `WP_Error('<name>_manual_refund', …)` — **refunds are manual and out-of-band**. Crypto has no pull-refund rail: the gateway never holds payer funds post-sweep (charter §2.1 direct sweep) and a payer's sending address is not a safe return address (exchange deposits, shared wallets). The merchant collects a payer-provided refund address (the overpaid flow captures one at checkout — §5.4) and sends from their own wallet. The plugin renders this as an admin notice with a help-doc link, not a silent failure. Cryptrum published no refund policy at all (teardown §14.3) — ours is explicit.

### 8.6 i18n

Text domain `<name>-crypto-payments`, `load_plugin_textdomain`, all strings gettext-wrapped, `.pot` generated by `wp i18n make-pot` in CI; translations via translate.wordpress.org once hosted; RTL-safe admin CSS. Payer-facing strings live on `checkout` (§5.9), not in the plugin — the plugin only redirects.

### 8.7 Release & update channel

GitHub = source of truth (public repo, issues, SECURITY.md with disclosure address); WordPress.org SVN = distribution (trunk/tags, readme.txt, assets) with updates flowing through the WP.org updater; GitHub Actions builds the SVN artifact from a tagged release (no vendored secrets; CI secret-scan per charter §2.13). Semver; `Tested up to` bumped each WP/Woo release cycle. Integration tests run against sandbox using the §7 simulator (`pk_test_` keys in CI secrets). ⚠ WP.org plugin review timeline and current guideline specifics at implementation.

### Diagram D3 — WooCommerce order lifecycle mapping

```mermaid
flowchart LR
    subgraph GW["Gateway payment states (charter 2.7)"]
        g0["created / pending"] --> g2["detected"] --> g3["confirming n/N"] --> g4["confirmed"] --> g6["sweeping"] --> g7["settled"]
        g3 -.-> gu["underpaid"]
        gu -.->|"top-up confirms"| g4
        g4 -.-> go["overpaid"]
        g0 -.-> ge["expired / canceled"]
        g6 -.-> gf["failed"]
    end
    subgraph WC["WooCommerce order statuses"]
        w1["wc-pending"]
        w2["wc-on-hold"]
        w3["wc-processing or wc-completed"]
        w4["wc-failed"]
        w5["wc-cancelled"]
    end
    g0 ==> w1
    g2 ==>|"payment.detected"| w2
    gu -.->|"payment.underpaid + top-up note"| w2
    g4 ==>|"payment.confirmed (default order_complete_on)"| w3
    g7 ==>|"payment.completed (conservative option)"| w3
    go -.->|"payment.overpaid - surplus note"| w3
    ge ==>|"payment.expired"| w4
    ge -.->|"expiry_reason canceled"| w5
    gf ==>|"payment.failed"| w4
```

Diagram notes — **1** Left box is the charter §2.7 machine verbatim (TRON's `energy_provisioning` omitted for brevity; it maps with `sweeping` into no Woo transition). **2** Thick arrows = the status-changing webhook events; thin dotted = annotate-only paths. **3** `w3` choice (`processing` vs `completed`) is Woo core's virtual/downloadable logic via `payment_complete()`, not the plugin's. **4** `gu` loops back through `g4` after a confirmed top-up (§2.1). **5** Exactly one of the two `==>` arrows into `w3` fires per order, per the `order_complete_on` setting (§8.5).

## 9. Shopify app — phase-2 (one page, dashed)

Model: **hosted offsite payments app** (Shopify's payments-app framework), not a checkout-script hack. Architecture: a thin Node service in the monorepo (`integrations/shopify`): (1) standard OAuth 2.0 install (authorization code → shop access token; scopes limited to payments-app needs); (2) registration as a payments provider via the Payments Apps GraphQL API; (3) at checkout, Shopify POSTs a payment-session create to our session URL → we create a `payment` (test/live key per shop config) and answer with the redirect to `pay.<domain>/p/{id}`; (4) on terminal states our webhook consumer (own endpoint on the app service, verified per §6.8) calls `paymentSessionResolve` (settled/confirmed per shop setting, mirroring §8.5's `order_complete_on`) or `paymentSessionReject` (expired/failed, with reason mapping); (5) refund sessions are **rejected with an explanatory message** — same manual-refund stance as §8.5 ⚠ Shopify review may require a documented refund workflow; prepare the help-doc before submission. Constraints to verify at implementation ⚠: payments-app program access is partner-gated with an approval process; crypto-gateway eligibility varies by region/policy; review requires a working **test mode** — our §7 sandbox satisfies this requirement by design. Everything here is dashed/phase-2 (charter §1); no interfaces frozen beyond reusing F1/F2/F5 unchanged — deliberately zero Shopify-specific API surface on `api`.

## 10. Docs toolchain

### 10.1 Pipeline

`packages/api-contract/openapi.yaml` → CI: Spectral lint + breaking-change gate (§1.1) → bundle → (a) docs site, (b) Postman collection, (c) typed TS client. Docs site: Mintlify/Redocly-class generator ⚠ vendor choice at implementation, hosted at `docs.<domain>`, deployed from the same monorepo PRs that change the spec — docs cannot lag the API because they are built from it. Content set at launch: quickstart (first payment in test mode in <10 min), signing guide (§1.3–1.4 verbatim incl. the worked example), webhook guide (§6.6–6.8 incl. the verifier snippet), sandbox/faucets + simulator, under/overpayment handling, go-live checklist, plugin guides, error catalog (§4.3 — each `type` URL lands on its entry). Public from day one, no login wall (teardown §8: Cryptrum's docs vacuum made its plugin claims unverifiable; we invert that).

### 10.2 Changelog policy

`docs.<domain>/changelog`: dated entries, RSS feed; every additive spec change ships a changelog entry in the same PR (CI-enforced: spec diff without changelog diff fails). `api_version` date bumps (§1.2) get migration notes even when purely additive.

### 10.3 Deprecation policy (12-month window)

Deprecating anything (field, endpoint, `/v1` itself once `/v2` exists): announce in changelog + email to owners of keys observed using the surface in the trailing 90 days + dashboard banner; responses gain `Deprecation: true` and `Sunset: <http-date>` headers ⚠ verify current RFC status of these headers at implementation; removal no earlier than **12 months** after announcement; `/v1` remains fully supported ≥12 months after `/v2` GA. Telemetry (per-key endpoint usage, LLD-E observability) decides when a deprecated surface is actually dead before removal.

### 10.4 Postman collection

Generated from the spec each release; published to a public Postman workspace + downloadable JSON in docs; ships a pre-request script implementing §1.3 signing against collection variables (`key_id`, `secret`) — with `pk_test_` keys this makes the first signed call a two-minute exercise.

## 11. Open decisions (for Agent F's register)

1. **Crypto-denominated pricing** (`amount_crypto` at create, no fiat peg): merchant demand exists (donations); interacts with quoting + metering value-cap — deferred, needs LLD-D input.
2. **Quote TTL / payment window defaults** (15 min / 60 min here): final numbers belong to `pricing` config; validate against rate-volatility data at implementation.
3. **Under/overpay tolerance default** (under 50 bps / over max(100 bps, dust) per CR-16) and whether overpay auto-continue (chosen) vs. hold-for-resolution should be per-app configurable beyond bps.
4. **TRON deep-link URI**: no settled standard ⚠; ship copy-address-only for TRON at MVP?
5. **Webhook egress IPs**: publish static egress IPs (NAT gateway) for merchant firewall allowlists — ops cost vs. integrator demand (LLD-E/A).
6. **Event retention** — resolved (CR-15): `events` 13 months API-hot, webhook-delivery DLQ 90 days; lifecycle owner LLD-D §7.1.
7. **Endpoint auto-disable** after sustained DLQ (vs. alert-only chosen at MVP) — needs support-load data.
8. **`payer_email` on payments** (receipts) vs. PII minimization on the payment object — currently invoice-only; confirm with LLD-E privacy review.
9. **Nonce cache** to harden HMAC replay beyond Idempotency-Key coverage (§1.3) — cheap, deferred.
10. **Checkout launch locales** and whether POS phase-2 needs offline queueing beyond SSE reconnect.
11. **CAPTCHA-free stance** under link-abuse pressure (§5.10) — revisit with real traffic.
12. **Plugin naming/branding** (slug, namespace) blocked on final product name; **Shopify program eligibility** timeline (§9).
13. **`req_`-style prefix for request ids**: charter §2.11 doesn't define one; this LLD uses bare ULIDs in `request_id` — Agent F to confirm or extend the prefix table.
14. **SDK languages** beyond the generated TS client (PHP first, given the plugin? Python for scripts?) — post-MVP.
