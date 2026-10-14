# packages/auth

HMAC request canonicalization and verification, API-key lookup contract and the pinned verification order, RFC 9457 problem documents over the closed catalog, and the idempotency store.

- **Package:** `@gateway/auth` — a shared library, never deployed alone
- **Status:** Filled at P1.T7.S1; golden vectors at P1.T7.S2. Session and step-up helpers (DESIGN II.5.3) arrive with the dashboard auth tasks.
- **Uses packages:** `@gateway/shared` (problem catalog, scopes, id prefixes)

## Owning design docs

- [`03-lld-api-integrations.md`](../../docs/design/03-lld-api-integrations.md) §1.3–§1.7 (auth, worked example, scopes, IP allowlist), §3 (idempotency), §4.3 (errors)
- [`DESIGN.md`](../../docs/design/DESIGN.md) II.2.2, II.2.4, II.5.3
- [`docs/IDEMPOTENCY.md`](../../docs/IDEMPOTENCY.md)
- [`.claude/rules/security.md`](../../.claude/rules/security.md), [`.claude/rules/api.md`](../../.claude/rules/api.md)

## What is here

| Module | Contract |
|---|---|
| `hmac.ts` | `canonicalString` (the frozen 4-line form), `sign`, `verifySignature` (constant-time, every `v1=` candidate), `isTimestampWithinWindow` (±300 s) |
| `api-key.ts` | `parseApiKeyId`, `ApiKeyLookup`, `verifyRequest` running the pinned order 1–5 (key → timestamp → signature → IP allowlist → scope) and returning the key **without its secret** (`VerifiedApiKey`); `isIpAllowed` (`node:net` BlockList, v4/v6; a malformed entry such as `10.0.0.0/` is skipped, never widened to `/0`). `clientIp` and `requiredScope` are required: pass `null` deliberately (no client IP; a route that needs no scope). A key with an allowlist and an unknown client IP fails closed |
| `problems.ts` | `problem(slug, …)` → RFC 9457 document with `request_id` and extensions; `problemSlugFromType` |
| `idempotency.ts` | `IdempotencyStore` interface + `InMemoryIdempotencyStore` implementing DESIGN II.2.4 rules 1–4 (24 h window, body fingerprint, replay, conflict, in-flight + 90 s watchdog). `begin` returns an owner token; `complete`/`abandon` act only on the row that token still owns, so a slow execution cannot overwrite or delete the row the watchdog handed to its retry. `isStorableResponse` stores 2xx and only the deterministic 4xx (`validation`, `state_conflict`, 03-lld §3). `replayResponse` adds `Idempotency-Replayed: true`. Expired rows are purged periodically |
| `fixtures/hmac-vectors.json` | The 03-lld §1.4 worked examples, verbatim — CI golden vectors for sign AND verify (RULES.md §8.5) |

The Postgres-backed store over `idempotency_keys` (P1.T5 DDL) implements the same interface and must pass `idempotency.spec.ts` unchanged.

## Run, build, test

```bash
pnpm --filter @gateway/auth run test       # 48 tests incl. the golden vectors and the DoD-5 replay test
pnpm --filter @gateway/auth run build      # tsc -> dist/
pnpm --filter @gateway/auth run typecheck
pnpm --filter @gateway/auth run lint
```

## Must never

- Accept a signature outside the ±300 s window or a canonical string other than the frozen 4-line form (RULES.md §5.2).
- Store a 429, a 5xx or a 4xx that can change on retry in the idempotency store, or replay without `Idempotency-Replayed: true` (RULES.md §5.3–§5.4). A stored body that carries a one-time secret (API key or webhook secret create/rotate) must be envelope-encrypted at rest by the persistent store (RULES.md §4.12; GD-66).
- Emit a problem `type` outside the 20-slug catalog (RULES.md §5.5).
- Log or return a secret; the lookup hands it in, verification consumes it, nothing else sees it.
- Issue JWT session tokens or JS-readable auth tokens (RULES.md §4.5).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
