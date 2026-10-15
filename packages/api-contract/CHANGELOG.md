# API changelog — `packages/api-contract/openapi.yaml`

Every change to `openapi.yaml` ships an entry here in the same PR; CI refuses a spec diff without a changelog diff (DESIGN II.6.3; 03-lld §10.2). `/v1` is additive-only (RULES.md §5.1); a breaking change means `/v2` and the 12-month deprecation machinery. Entries are dated and newest-first. `api_version` date bumps get migration notes even when purely additive.

## Unreleased

### 2026-10-15 — RULES.md §8.11 proof (do not merge)

- Removed `GET /v1/rates` (`listRates`). A deliberately breaking change: CI's oasdiff step must reject it, since `/v1` is additive-only (RULES.md §5.1).

### 2026-10-14 — review corrections before first release (P1.T7 graph-03 review)

Unreleased contract, so these correct the initial entry below rather than change a published surface.

- `Idempotency-Replayed` is now declared on the 2xx responses of the three POSTs that honor `Idempotency-Key` but omitted it: `testWebhookEndpoint`, `simulatePayment`, `debugSignature` (RULES.md §5.3).
- `409` (`idempotency_conflict` / `idempotency_in_flight`) is now declared on `testWebhookEndpoint` and `debugSignature`, which accept `Idempotency-Key`.
- `400` (`validation`, e.g. a malformed `Idempotency-Key`) is now declared on `cancelPayment`, `deactivatePaymentLink`, `finalizeInvoice`, `sendInvoice`, `voidInvoice`, `rotateApiKey`, `rotateWebhookSecret`.
- `Problem.current_status` is a string, not `PaymentStatus`: the shared `409` also serves invoices and payment links, whose statuses are not payment statuses.

### 2026-10-13 — initial contract (P1.T7.S1)

`api_version: 2026-10-01` (the launch revision; unchanged).

- Added the complete `/v1` surface from 03-lld §2: `payments` (create, retrieve, list, cancel, resolve), `payment_links` (create, retrieve, list, deactivate), `invoices` (create, retrieve, list, finalize, send, void), `apps/current` (retrieve, update), `apps/{app_id}/api_keys` (create, list, revoke, rotate), `webhook_endpoints` (create, retrieve, list, update, remove, rotate secret, test), `events` (list, retrieve), `rates`, `balances` (+ `ledger_entries`), and the sandbox-only `test/payments/{id}/simulate` (P-11) and `test/debug/signature` (P-10).
- Phase-2 `payouts` and `payout_batches` are declared (`x-phase: 2`) so the enum and surface are stable; they return `feature_not_available` until enabled.
- Authentication: `X-Api-Key`, `X-Timestamp`, `X-Signature` (frozen 4-line canonical string, ±300 s).
- `Idempotency-Key` declared on every POST; required on the five money-mutating creates. `Idempotency-Replayed` on replayed responses.
- Errors: RFC 9457 `application/problem+json`, `ProblemSlug` closed at 20 (P-02), `request_id` + `X-Request-Id` bare ULID.
- Closed enums mirrored from `@gateway/shared` and asserted equal by the contract tests: payment status (12), status codes, chains (7), event types (13), payout states, scopes (CR-10).
