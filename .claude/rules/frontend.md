# Scoped rules — frontend (checkout, dashboard, admin UIs)

Authoritative: /RULES.md §§2.16, 4.14–4.16, 5.10 (frontend-scoped rows). Pointers only (02-bootstrap §22); RULES.md wins.

Load when touching: `frontend/checkout`, `frontend/dashboard`, `frontend/admin` UI code.

- Never imply payment success before backend verification; rendered states map 1:1 to canonical states — RULES.md §2.16; progression per DESIGN II.2.6 ("payment seen" → `confirming (n/N)` → "Confirmed — finishing up" spans `confirmed/energy_provisioning/sweeping`).
- Zero secrets in client bundles; only `NEXT_PUBLIC_`-allowlisted env vars; the bundle scan enforces it — §4.14.
- Strict nonce-based CSP (no `unsafe-inline`), HSTS, `frame-ancestors 'none'`, COOP; QR codes rendered locally — never send secrets to a third-party URL — §4.15.
- Checkout: no third-party origins, no analytics; payer projection whitelist (never `metadata`/`app_id`/ledger data) — §4.16.
- SSE ≤5 s with polling fallback for payment status — §5.10.
- Sessions/CSRF contract per RULES.md §4.5–§4.6; no JS-readable tokens.
- Accessibility: WCAG 2.1 AA; Lighthouse a11y ≥95 in CI; no animation obscures financial state; tx hashes/states inspectable; mobile-first (02-bootstrap §37).
- Playwright covers the crown-jewel flows (02-bootstrap §27/§37).

Design sources: 02-bootstrap §37; DESIGN II.2.6; 03-lld §5; charter §2.13.
