# ADMIN_SECURITY — Gateway

**Purpose:** authorization of every high-risk operation — merchant RBAC + step-up, the payout-destination lifecycle (the crown-jewel control), staff tiers, dual control, consented view-as.

**Sources (authoritative):** `docs/design/05-lld-security-dashboard-ops.md` §3.4–§3.5 (session + step-up), §4 (RBAC), §6 (admin console §6.1–§6.4); `docs/design/DESIGN.md` II.5.3–II.5.6; Appendix A CR-06 (24 h activation delay), CR-17 (no gas-withdrawal op); `docs/design/00-design-charter.md` §2.13; `docs/design/bootstrap/02-project-bootstrap.md` §13, §38.

**Supersession:** This doc summarizes; docs/design/ governs until an explicit supersession note appears here.

## Merchant-side: RBAC + mandatory 2FA + step-up

- Roles `owner / admin / finance / developer / viewer` (charter §2.13, verbatim); the **frozen 24-row × 5-role matrix** is DESIGN II.5.5 — deny-by-default, server check is the control, denials emit `auth.permission.denied`. Do not re-derive the matrix; transcribe it into the `can()` layer (DoD 12: full deny-by-default test sweep).
- TOTP 2FA mandatory at signup (locally rendered QR; 10 hashed one-time recovery codes). Sessions: Postgres-backed opaque tokens, `__Host-` cookies, 60 min/12 h (merchant), rotation at login + elevation, **no stateless JWT sessions anywhere** (05-lld §3.4).
- **Step-up ("sudo mode"):** TOTP re-entry opens a 10-minute `elevated_until` window (never extended by use; elevation rate-limited 5/h). Required deny-by-default for: payout-destination add/replace/disable, webhook-secret reveal/rotate, API-key create, member-role change/ownership transfer, data export, 2FA/password/email change, org security policy (DESIGN II.5.4).
- **API-scope projection:** no API scope exists for payout destinations, team, KYB, exports, org security — dashboard + step-up only; payout **approval** is dashboard-only, never an API scope (DESIGN II.5.5).

## The payout-destination lifecycle (CR-06; DESIGN II.5.4 — protects asset A4, the #1 merchant-side target)

Add/replace flow (sequence diagram at II.5.4): format+checksum validation → full-address confirm screen → step-up → insert `pending_activation` with `activation_at = now + 24 h` → audit + **notice to all owner/admin members with a single-use 7-day undo link** → on activation the signer policy feed marks it active → **first-use notice** on the first sweep. Properties: sweeps continue to the prior active binding during cooldown (no gap); first-binding-per-asset before any settled live payment activates immediately (server-evaluated, audited, once); replace = add-new + auto-disable-old at activation; **undo is catastrophic-safe** — it assumes ATO: binding disabled in any state, ALL sessions revoked, password reset + TOTP required, merchant risk hold (sweeps queue fail-closed; signer signs nothing new for that merchant) until support verification + dual-control staff release. The signer is the backstop (guard a-3): a compromised dashboard or sweeper cannot redirect funds; destination mutations have **zero public-API surface**. Residual: attacker holding email + TOTP who waits out the cooldown → destination lock (GD-14), emergency override (GD-15), undo-comms wording (GD-16).

## Staff side: `admin` console

- **Access (05-lld §6.1):** separate origin, SSO + WebAuthn hardware keys mandatory, internal network exposure (VPN vs IdP-proxy = GD-48), staff sessions 15 min/8 h in their own `staff_sessions` table (`sts_`; P-08 — never a partition of merchant sessions).
- **Tiers (one per person):** `support` (read-only context, consented view-as, webhook redeliver; never KYB docs or secrets) · `ops` (+ KYB review with purpose-logged doc access, risk queue, suspension/plan-override **initiate**, status publishing) · `treasury` (gas floats, energy pool, top-up initiate, payout release) · `superadmin` (second approver for all dual control; tier assignment; break-glass — `admin.breakglass.used` alerts). MVP screens trimmed to **support + treasury** (P-13d); risk queues are Phase-2.
- **Dual control (05-lld §6.4):** `dual_control_requests` rows (`{action, params_hash, ttl 24 h}`, approver step-up, executor validates hash); **initiator ≠ approver, server-enforced**. Covers: gas top-ups/withdrawals beyond threshold, TRON stake/unstake, plan overrides, suspension/reinstatement, KYB overrides, risk-hold release, bulk PII export, destination-lock removal. Manual ledger adjustments are R8 maker-checker postings referencing audit rows (04-lld §3.3).
- **No gas-wallet withdrawal op exists at MVP** (CR-17); treasury recovery path is the GD-17 phase-2 question.
- **Consented view-as (05-lld §6.3 — vs T E28's silent `/login-as-user`):** consent via merchant grant (default 24 h, max 72 h) or ticket-bound single-use link — never implied; read-only; staff UI shows a persistent "Support session" frame, merchant dashboard shows its own banner + revocable grant; secrets/KYB docs stay masked, exports disabled; audited `admin.view_as.*` and **merchant-visible** — disclosure is the point.
- Admin never exposes secrets or raw KYB documents beyond purpose-logged access (02-bootstrap §38).

## Audit spine

Every mutating route emits its taxonomy event **in the same transaction** (05-lld §7; coverage test = DoD 13); staff actors are `sta_` ids; `admin.*` family (17 events) is staff-only in visibility; hash chains + nightly WORM anchors; view-as sessions are merchant-visible by design.

## Repo-operational notes

- Build order: RBAC/`can()` + audit plumbing land in Q2 (P-13d); the destination lifecycle must be live **before the first mainnet sweep** (DESIGN III.1 constraint 3); dual control live = Phase-5 acceptance (PHASES.md).
- DoD hooks: 11 (destination protection e2e), 12 (RBAC sweep), 13 (audit coverage).
- Open items: GD-14/15/16 (lock, override, comms), GD-43 (IdP), GD-46 (session lifetimes ratification), GD-48 (admin exposure). Live register: `docs/DECISION_LOG.md`.
