# Scoped rules — security

Authoritative: /RULES.md §4 (security) + §10 (AI-agent). This file is pointers only (02-bootstrap §22); on any divergence RULES.md wins.

Load when touching: auth/session code, secrets handling, KMS/signer boundaries, RBAC/step-up, payout destinations, CSP/headers, CI security gates.

- Keys/KMS: only `signer` holds seed decrypt grants; no export/sign-blob op ever — RULES.md §4.1.
- Secrets at runtime from Secrets Manager only; never in images, bundles, committed env, docs — §4.2, §4.3.
- The six CI gates block merge and are un-skippable — §4.4 (05-lld §2.4).
- Sessions: server-side, opaque, hashed, `__Host-` cookies; no JWT/JS-readable tokens — §4.5; CSRF — §4.6.
- TOTP mandatory; step-up gates destinations/secrets/keys/roles/exports — §4.7.
- Payout-destination lifecycle (24 h cooldown, undo, signer enforcement, no API surface) — §4.8, §4.9.
- RBAC deny-by-default; admin separate origin + SSO + hardware keys; dual control — §4.10; view-as consented — §4.11.
- Hash-only vs envelope-encrypted storage split — §4.12. KYB gates live keys server-side — §4.13.
- Bundles: zero secrets, `NEXT_PUBLIC_` allowlist only — §4.14; CSP/HSTS/frame-ancestors + local QR — §4.15.
- SSRF guard on all webhook/vendor egress — §4.17; inbound webhook HMAC before parsing — §7.7.
- Agent restrictions (testnet-only keys, signer/KMS unreachable, no mainnet broadcast, no gate weakening) — §10.1–§10.11.

Design sources: 05-lld §§1–3, §6; charter §2.6/§2.13; DESIGN II.5.
