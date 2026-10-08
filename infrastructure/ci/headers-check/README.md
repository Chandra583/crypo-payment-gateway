# Gate 5 — security-headers integration test

Implements CI gate 5 of `docs/design/05-lld-security-dashboard-ops.md` §2.4, which asks for an *"integration test [that] asserts CSP (nonce-based, no `unsafe-inline` script), HSTS, `frame-ancestors 'none'`, COOP, and cookie attributes on every response."*

It boots each app and asserts against **live responses** across three paths (`/`, `/v1/health`, and a 404). A config-file check would miss a header lost to middleware, a rewrite, or an error path.

## What it asserts today

| ✔ Enforced now | |
|---|---|
| HSTS | present, `max-age ≥ 1 year` |
| CSP (enforcing) | `frame-ancestors 'none'`, `base-uri 'none'`, `object-src 'none'` |
| CSP-Report-Only | full strict policy incl. `default-src 'self'`, `script-src 'self'` |
| COOP | `same-origin` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `no-referrer` |
| `X-Powered-By` | **absent** |
| **`unsafe-inline` / `unsafe-eval`** | **absent from BOTH CSP headers** |
| Any `Set-Cookie` | must already satisfy §4.5 — `__Host-` prefix, HttpOnly, Secure, SameSite=Lax |

## What it does NOT assert yet — and why

**The nonce.** RULES.md §4.15 pins a *nonce-based* CSP. Measured on this skeleton: a Next App Router page emits **6 inline `<script>` tags** carrying the RSC flight payload. So `script-src 'self'` breaks hydration, and `'unsafe-inline'` is forbidden outright. A nonce requires per-request middleware, which lands with real pages at **P4/P5**.

Until then: the **enforcing** CSP omits `script-src` entirely, and the full strict policy ships **Report-Only** so violations are visible and the policy is pre-validated for the switch. Neither header ever contains `unsafe-inline` — this checker fails the build if either does.

**Cookie attributes.** There is no auth surface yet; no response sets a cookie. `assertNoInsecureCookies()` is nonetheless wired, so a careless `Set-Cookie` added before **P5.T1** fails immediately rather than waiting for the gate to be extended.

## Running it

```bash
pnpm run build                                             # needs built apps
node infrastructure/ci/headers-check/check.mjs             # the gate
node infrastructure/ci/headers-check/check.mjs --json
node --test infrastructure/ci/headers-check/check.test.mjs # 23 tests, incl. §8.11 bad-input proofs
```

Exit 0 pass · 1 assertion failures · 2 an app would not start (so a skipped build cannot look like a pass).

Header lookups are case-normalised — HTTP header names are case-insensitive (RFC 9110 §5.1), and a lookup that silently missed would report a present header as absent, or miss an `unsafe-inline`.

## Do not relax it

Weakening an assertion to get green is forbidden (RULES.md §4.4, §10.4 / A.3 R4). Fix the header. No dependencies — plain Node 22.
