# SECURITY — Gateway

**Purpose:** the security baseline in one page — trust zones, what secret lives where, rotation, the six blocking CI gates, platform hardening, AI-tooling rules, and the public trust surface (disclosure contact ⚠ blocked on GD-04).

**Sources (authoritative):** `docs/design/05-lld-security-dashboard-ops.md` §2 (zones §2.1, secret inventory §2.2, rotation §2.3, CI gates §2.4), §10.6 (trust surface); `docs/design/DESIGN.md` II.5.2; `docs/design/00-design-charter.md` §2.13 (security baseline pin); `docs/design/bootstrap/02-project-bootstrap.md` §15 (AI/Claude Code security — pointer) and `docs/design/bootstrap/01-stack-and-workflow.md` A.3 (R1–R8).

**Supersession:** This doc summarizes; docs/design/ governs until an explicit supersession note appears here. Domain deep-dives: `docs/THREAT_MODEL.md`, `docs/WALLET_SECURITY.md`, `docs/ADMIN_SECURITY.md`, `docs/WEBHOOK_SECURITY.md`.

## Trust zones (05-lld §2.1; diagram at DESIGN II.5.2 — edges point inward only)

Z1 public edge (CloudFront+WAF; no long-lived secrets; client bundles hold none at all) → Z2 app services (runtime creds via Secrets Manager only, never baked) → Z3 money (`signer` + KMS VPC endpoint — the only money-zone egress) → Z4 data (`postgres` encrypted columns; `redis` holds no durable secrets; S3 exports/anchors/backups) → Z5 staff (`admin` separate origin, SSO + WebAuthn). External dashed: IDV vendor (KYB PII system of record), phase-2 screening vendor.

## Secret inventory + rotation (05-lld §2.2–§2.3 — full tables there; use verbatim)

Master seeds: KMS-wrapped, plaintext only in `signer` memory; rotation **only on suspected compromise** (RB-08; scheduled rotation deliberately avoided ⚠ revisit annually). Merchant API secrets: envelope-encrypted, **not hashed** (HMAC verification needs the raw secret — CR-03 design note; the "argon2id only" rule applies to compare-only credentials), one-time display, self-serve rotation with 24 h overlap. Webhook secrets: encrypted, step-up reveal, 24 h dual-signature rotation. Passwords/recovery codes/session tokens/one-time links: hash-only (argon2id ⚠ tune / SHA-256 for opaque tokens). TOTP secrets: encrypted (must verify codes). Vendor keys: Secrets Manager, 90 d. DKIM 180 d. Staff: no passwords in our systems at all (IdP + WebAuthn); instant deprovision, 8 h max session.

## The six blocking CI/CD gates (05-lld §2.4 — fail-closed from day one; agents may never weaken them, A.3-R4)

1 secret scanning (diffs + history) · 2 dependency/supply-chain audit (lockfile-only; `docs/DEPENDENCY_POLICY.md`) · 3 SAST (no dynamic SQL, no client-tree `process.env`, crypto-misuse) · 4 **post-build bundle scan** of client artifacts (non-allowlisted env vars, secret formats, entropy — makes the Cryptrum bundle-secret class un-shippable) · 5 headers/CSP integration test (nonce CSP, no `unsafe-inline`, HSTS, `frame-ancestors 'none'`, cookie attributes) · 6 IaC scan + CODEOWNERS second review on signer-subnet rules. Plus OpenAPI breaking-change + changelog gates (DESIGN II.6.3).

## Platform baseline (charter §2.13, pinned)

HttpOnly/SameSite server sessions, no JS-readable tokens, no stateless JWTs; TOTP 2FA mandatory with locally rendered QR; RBAC `owner/admin/finance/developer/viewer`; step-up on destination/webhook-secret mutations and key reveals; consented banner-disclosed view-as; no secrets in client bundles (CI-enforced); `admin` on its own origin behind SSO + hardware keys; append-only audit with hash chain + WORM anchors (GD-44); SPF/DKIM/**single** DMARC ramped to `p=reject`; PII application-layer envelope encryption with crypto-erase (04-lld §7.2).

## AI / Claude Code security (pointer — 02-bootstrap §15, binding)

No AI tooling may access production secrets or wallets, broadcast mainnet transactions, run unrestricted destructive commands, modify security policy without review, disable tests to go green, or weaken validation. Gateway additions: agent-reachable credentials are **testnet-only**; **`signer` and KMS are never agent-reachable** (no MCP/tool/script holds signer mTLS material or KMS decrypt grants); agents never receive `sk_live_`, production `whsec_`, or prod DB credentials; agent-authored migrations and signer-policy changes require human review. Tool-by-tool policy: `bootstrap/01-stack-and-workflow.md` + `docs/CLAUDE_CODE_STACK.md`; AI-plane threat rows: `docs/THREAT_MODEL.md`.

## Public trust surface (05-lld §10.6)

`security.txt` on all public hosts; vulnerability-disclosure policy with safe-harbor wording (⚠ counsel); CT-log monitoring for our domains + lookalikes; custody-disclosure page (who holds what, how long, the dwell SLO, insolvency treatment ⚠ counsel) — never the word "non-custodial" for the custodial rail. **⚠ Disclosure contact (security@<domain>) and security.txt contents are blocked on GD-04** (brand/domain/email provider; single DMARC from day one) — placeholder until the domain decision lands.

## Repo-operational notes

- Gates are wired failing-closed in Phase 0/1 (P0.T4, P1.T4); the bundle scanner is a first-party deliverable (01-stack A.1).
- `/security-review` runs over governance files + CI config at P0.T16; pen test booked in Q2, run in Q3 (DoD 19).
- Open items: GD-04 (⚠ contact/domain), GD-43/44/45/46/48/49 (IdP, WORM anchoring, HIBP, session lifetimes, admin exposure, anti-automation). Live register: `docs/DECISION_LOG.md`.
