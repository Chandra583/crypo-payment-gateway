# LLD-E — Security, Dashboard & Ops

Agent E. Run date 2026-10-01. Inputs: `00-design-charter.md` (binding; esp. §2.5 service names, §2.6 signer isolation, §2.13 security baseline, §2.14 deployment baseline, §2.15 NFRs, §3 diagram rules) and `../cryptrum/synthesis-final.md` (teardown; cited as "teardown §n" / evidence ids E6, E13, E28, etc.).

**Contracts owned here (other agents reference verbatim, per charter §5.4):** the session/auth contract (§3.4), the step-up "sudo mode" flow (§3.5), the RBAC permission matrix (§4), the audit-log event taxonomy (§7), and the alerting/SLO definitions (§8). Agent B owns the `signer` internals and its API; this document owns the human/process controls around it. Agent C owns the public API and webhook payloads; Agent D owns table names and retention.

Design stance in one line: Cryptrum's teardown (§10) is the anti-pattern catalog — JS-readable auth tokens, TOTP QR via quickchart.io, silent `/login-as-user`, secrets baked into the public bundle, KYC collected with no ToS, manual KYC review, 3× conflicting DMARC p=none. Every one of those has an explicit inverse in this document, per the charter §2.13 pinned baseline.

> **Amendment log (2026-10-05).** Post-review patch wave (FIX-PLAN.md, binding). Applied here: **CR-10** (§4.3 API scopes restated verbatim on C's canonical set `read` / `write:payments` / `write:payouts` / `admin`, 03-lld §1.6), **CR-12** (§5.1 daily meter resets at the 00:00 UTC day boundary, replacing the earlier timezone wording), **CR-01/NFR-5** (§8.2 dwell SLO row replaced by the canonical chain-tiered table from DESIGN.md Part I §1.3, incl. the Ethereum two-lane carve-out; §11.9 closed), **CR-13** (§2.3 rotation header = **space-separated** `v1=` values, replacing the comma form), **P-08** (staff identity: `staff_users` `sta_` ids + a dedicated `staff_sessions` table, DDL 04-lld §2.12 — closes §3.4's open point on where admin sessions live; §6 view-as/dual-control actor references now `sta_` ids), and **GD-55** references for the MLRO/SAR owner (§1.3, §10.4).

---

## 1. Threat model

### 1.1 Asset inventory

| # | Asset | Where it lives (zone, §2) | Value if compromised |
|---|---|---|---|
| A1 | Master seeds (one BIP-32 master per environment, two planes) | `signer` only, KMS-wrapped (money zone) | Total: every deposit address ever derived; all in-flight funds |
| A2 | `signer` service itself (policy engine + signing path) | Money zone | Arbitrary signing if policy bypassed |
| A3 | Operator gas wallets (per chain) + TRON energy stake | Keys in `signer`; balances on-chain | Bounded float theft; denial of sweeps (funds strand at deposit addresses) |
| A4 | Merchant payout bindings (`collect`-style destination addresses, per-asset) | `postgres` + `signer` policy snapshot | Redirect of all future sweeps — the #1 merchant-side target |
| A5 | API secrets (per app, HMAC keys) | `postgres`, envelope-encrypted (see §2 design note) | Forge payment intents, read payment data, (never: move funds — no destination mutation via API, §4) |
| A6 | Webhook endpoint secrets | `postgres`, encrypted columns | Forge `payment.completed` to merchant systems → goods released without payment |
| A7 | Dashboard/admin session tokens | Browser cookie (hash only in `postgres`) | Account takeover up to role's power, gated by step-up |
| A8 | KYB PII (entity docs, director/UBO identity data) | IDV vendor (system of record) + report refs in `postgres` | Privacy breach, PDPA/GDPR exposure (teardown §10: Cryptrum collects KYC with no privacy policy — the exact liability we must not replicate) |
| A9 | Staff/admin access (`admin` console, SSO identities) | Staff zone | Cross-tenant read, treasury ops, policy overrides |
| A10 | Audit log integrity | `postgres` append-only table (LLD-D) + anchors | Cover-up of any of the above |
| A11 | Billing/fee ledger integrity | `postgres` double-entry tables (LLD-D) | Revenue fraud, gas re-billing manipulation |
| A12 | Email-sending domain (DKIM keys, DMARC posture) | DNS + mail vendor | Phishing merchants with authentic-looking mail (undo links, payout notices) |

### 1.2 STRIDE-style threat table (per asset: threat → control → residual risk)

| Asset | Threat (STRIDE) | Controls | Residual risk |
|---|---|---|---|
| A1 Master seeds | I/E: seed extraction via service compromise | Seed exists only KMS-wrapped at rest; decrypted in-process in `signer` only; private subnet, no NAT egress except KMS VPC endpoint (charter §2.14); mTLS + caller allowlist; allow-listed operation types only; **no key-export endpoint, ever** (charter §2.1; teardown §13 Avoid E5) | Host-level compromise of `signer` task → memory scraping. Accepted at MVP; HSM/MPC is the upgrade path ⚠ verify at implementation |
| A2 `signer` | T: policy tamper (make it sign to attacker destination) | Policy check *inside* `signer`: sweep destination must equal a registered **active** payout binding (charter §2.6); policy snapshot fed only from `postgres` destination lifecycle (§3.5); refusal = SEV1 alert (§8.3); append-only signing audit log (LLD-B) | Collusion of DB-writer + policy-feed path; mitigated by cooldown window (§3.5) and refusal alerting |
| A2 `signer` | D: signer down | Fail-closed stance: detection continues, sweeps queue (RB-04) | Dwell SLO breach, not fund loss |
| A3 Gas wallets | D: depletion / E: withdrawal abuse | Balance + days-of-runway metrics and alerts (§8); top-ups and withdrawals are dual-control staff actions (§6.4); withdrawal destinations restricted to a treasury allowlist enforced in `signer` policy | Gas-price spikes outrun float (RB-03/RB-05) |
| A4 Payout bindings | S/T: payout-address swap after merchant ATO | Step-up TOTP (teardown §13 Adopt E6) + 24 h activation cooldown + notification to all `owner`/`admin` members + undo link + first-use notice + `signer` enforcement; **not mutable via public API at all** (§4.3) | Attacker who controls merchant email + TOTP + waits out cooldown. Residual accepted; optional destination-lock (§11) reduces further |
| A5 API secrets | I: exfiltration from merchant infra | Scopes deny-by-default (teardown §13 Adopt E10); optional per-key IP allowlist; HMAC request signing with ±5 min window (charter §2.10) makes a captured request non-replayable beyond 5 min and the secret never transits after creation; one-time display; anomaly alerts (new ASN, scope-denied spike); fast self-serve rotation | Full secret theft from merchant servers → forged API calls within scopes until rotated. Cannot move funds (no destination mutation surface) |
| A6 Webhook secrets | S: webhook spoofing / replay | HMAC-SHA256 over raw body, per-endpoint secret, `Webhook-Timestamp` ±5 min replay window, `Webhook-Id` consumer dedupe (charter §2.9, LLD-C); reveal/rotate behind step-up; rotation with dual-secret overlap (§2.3) | Merchant-side verification bugs; mitigated by published verification snippets + plugin reference code (LLD-C) |
| A7 Sessions | S: theft/fixation/CSRF | `__Host-` prefixed, HttpOnly, Secure, SameSite=Lax cookies (charter §2.13; inverse of teardown §10 JS-readable `authToken`); opaque token, hash-at-rest; rotation on login and on elevation; CSRF header double-submit; idle + absolute timeouts; device list + revoke (§3.4) | XSS in dashboard could ride the session for non-step-up actions; CSP + no-inline-script policy (§2.4) reduces |
| A8 KYB PII | I: bulk PII exfiltration | PII lives at IDV vendor; we store applicant/report references + decision, not document images ⚠ verify vendor contract allows this split; staff access tiered (support cannot open KYB docs, §6.2); access logged `admin.kyb.viewed`; retention per LLD-D | Vendor-side breach; vendor due-diligence is a procurement gate |
| A9 Staff access | E: staff account takeover; insider | SSO + hardware-key (WebAuthn) MFA mandatory (charter §2.13); `admin` on separate origin, internal network exposure (§6.1); role tiers; dual control on money-adjacent actions; consented view-as only (vs teardown E28 silent `/login-as-user`); all actions audited with real staff identity | Malicious superadmin pair; board-level control, out of technical scope — noted in §10 |
| A10 Audit log | R/T: repudiation, tamper | Append-only table (no UPDATE/DELETE grants, LLD-D); hash chain + periodic external anchor (§7.3, ⚠ optional at MVP); writes in same transaction as the mutation | Pre-commit suppression (not writing the event) by a compromised service; code review + coverage tests for "every mutation emits audit" |
| A11 Ledger | T: falsified fee/gas entries | Double-entry invariants (LLD-D); gas re-bill entries reference on-chain `tx_` ids; reconciliation job + drift alert (§8.3) | Low — detectable by invariant checks |
| A12 Email domain | S: phishing from lookalike or from our own domain | SPF + DKIM + **single** DMARC at `p=reject` (ramped none→quarantine→reject; charter §2.13 — contrast Cryptrum's three conflicting `p=none` records, teardown §10/§11); all security emails follow a fixed template with the merchant's registered display name; undo links are our-domain only | Lookalike domains; CT monitoring + takedown process (§10) |

### 1.3 Abuse cases — the §13.1 problem

Teardown §13.1: a flat-fee subscription plus no payer KYC "is a laundering-shaped product absent controls" — the pricing model itself (charter §2.12 adopts the subscription + hybrid cap) attracts flow that wants volume without percentage friction, and Cryptrum openly courted iGaming with no AUP (teardown §2, §10). Controls, all MVP unless dashed:

| Abuse case | Control | Enforcement point |
|---|---|---|
| Anonymous shell merchant onboards, runs volume | **KYB mandatory before live keys** — `pk_live_…` issuance hard-gated on `kyb = approved` (§3.2); sandbox keys unrestricted (testnets only) | `api` key-issuance path + `dashboard` |
| Structuring under the plan's value ceiling | Per-payment value ceiling (charter §2.12 hybrid cap) **and** rolling 24 h / 30 d aggregate value caps per plan; breach → velocity flag in `admin` risk queue; sustained breach → acceptance pause (open decision §11.10) | `billing` meters + `api` payment-intent creation |
| Fronting: one KYB'd merchant processes for third parties | Declared industry + project URL at KYB; periodic URL/content re-check; payment-pattern review (many unrelated reference descriptors); AUP clause against aggregation | KYB stage + ongoing risk review (§6.5) |
| Sanctioned/illicit-origin deposits | Address-screening hook: vendor-interface stub `POST screen {type: address, chain, value} → {decision: clear/review/block, lists[], ref}` called at detection; `block/review` holds the sweep pending compliance review — *phase-2, dashed in diagrams*; MVP relies on KYB-stage entity/watchlist screening via the IDV vendor | `confirmator` → screening stub (phase-2) |
| Payout fan-out laundering (mass payouts) | Phase-2 feature ships **with** maker-checker (charter §2.7 payout states), per-destination screening hook, and batch value caps | `payout` + `admin` risk queue |
| Prohibited industries (per AUP) | Prohibited-industries list published in AUP; declared at KYB; enforcement: reject at KYB, suspend on discovery (dual-control, §6.4) | KYB + ongoing |
| Internal: suspicious-activity handling | SAR-escalation internal process: velocity/screening flag → compliance review queue → decision (dismiss / monitor / escalate) recorded in staff audit; escalation = file per jurisdiction through counsel/MLRO (**MLRO/SAR owner to be named — GD-55**, owner: operator, needed by Q2); no tipping-off in merchant comms. **Process note, not legal advice** (§10) | `admin` risk queue |

AUP + ToS + Privacy are published **before** any onboarding and acceptance is a versioned, timestamped record — teardown §10 shows Cryptrum's registration checkbox linked to a 404; that is both a trust-killer and PDPA/GDPR exposure.

### 1.4 Payment-specific threats

1. **Payout-address swap** — the #1 merchant-side attack. Full control stack in §3.5 (step-up + cooldown + undo + `signer` enforcement + no-API-surface + first-use notice). Everything else in this document exists to protect this flow and the keys.
2. **Webhook spoofing** — covered in A6 above; contract pinned in charter §2.9, delivery system in LLD-C. Our additions: per-endpoint secret reveal gated by step-up; rotation keeps old secret valid 24 h (dual-signature headers during overlap) so consumers rotate without a gap.
3. **Deposit-address substitution** (payer is shown an attacker's address): deposit addresses are only ever rendered by `checkout` served from our origin (CDN + TLS + HSTS preload + CAA + DNSSEC ⚠ verify registrar support) or returned by the authenticated server-to-server API; the WooCommerce plugin fetches addresses server-side, never composes them client-side (LLD-C). QR codes render locally (charter §2.13; teardown §13 Avoid quickchart.io). BIP-70-style *signed* payment requests (address + amount signed by a platform key the wallet can verify) noted as ⚠ future hardening — not MVP; most payer wallets won't verify them anyway.
4. **API-key exfiltration** — A5 above: scopes, IP allowlist, HMAC + timestamp, one-time display, anomaly alerts, and the structural control that **no key scope can touch payout destinations**.
5. **Insider risk** — dual control on treasury and overrides (§6.4), consented view-as only (§6.3), tiered staff roles, audit hash chain, no standing production DB access (break-glass procedure, logged, alerts on use — RB catalogue).

---

## 2. Key-management zones

### 2.1 Zone diagram

```mermaid
flowchart TB
    subgraph Z1["Zone 1 - public edge"]
        CF["CloudFront + WAF"]
        CHK["checkout"]
        DASH["dashboard"]
        API["api"]
    end
    subgraph Z2["Zone 2 - app services"]
        WHD["webhook-dispatcher"]
        BIL["billing"]
        PRC["pricing"]
        CNF["confirmator"]
        WEV["watcher-evm (xN)"]
        WTR["watcher-tron"]
        SWP["sweeper"]
        PYO["payout"]
    end
    subgraph Z3["Zone 3 - money (private subnet, no NAT)"]
        SGN["signer - KMS-wrapped master seeds"]
        KMS["AWS KMS (VPC endpoint)"]
    end
    subgraph Z4["Zone 4 - data"]
        PG[("postgres - encrypted columns for secrets")]
        RDS[("redis - no durable secrets")]
        S3[("S3 - exports, audit anchors, backups")]
    end
    subgraph Z5["Zone 5 - staff"]
        ADM["admin (separate origin)"]
        IDP["SSO IdP + hardware keys"]
    end
    IDV["IDV vendor (KYB PII system of record)"]
    SCR["address-screening vendor"]

    CF --> CHK
    CF --> DASH
    CF --> API
    API --> PG
    Z2 --> PG
    Z2 --> RDS
    SWP -->|"mTLS, allow-listed ops"| SGN
    PYO -->|"mTLS, allow-listed ops"| SGN
    API -->|"derive-address only"| SGN
    SGN --> KMS
    ADM --> PG
    IDP --> ADM
    API -.-> IDV
    CNF -.-> SCR

    style SCR stroke-dasharray: 5 5
    style IDV stroke-dasharray: 5 5
```

Notes (keyed to node ids):
1. **CF** — WAF rules: rate-based, bot control on auth endpoints, geo controls per policy; TLS terminates here; HSTS preload on all three public hosts.
2. **CHK / DASH / API** — zone 1 services hold **no** long-lived secrets in images or env beyond service credentials injected at runtime (ECS task role + secrets manager); client bundles hold none at all (§2.4).
3. **Z2 services** — hold runtime credentials only: `postgres`/`redis` auth, RPC vendor keys, IDV vendor key (in `api`'s KYB module), email vendor key. All via AWS Secrets Manager references, never baked.
4. **SGN** — the only service that touches key material (charter §2.6): envelope-encrypted master seed per environment, decrypted in-process; allow-listed ops `derive-address`, `sign-sweep`, `sign-payout`, `sign-gas-topup`; destination policy check in-service; append-only signing log (LLD-B). Gas-wallet keys also live here, same discipline.
5. **KMS** — only egress from the money zone; key policy restricts decrypt to the `signer` task role; CloudTrail on every KMS call feeds §8 alerting.
6. **PG** — secrets stored encrypted-at-rest (RDS) **plus** application-layer envelope encryption for: webhook secrets, API secrets (see design note below), TOTP secrets, IDV applicant refs. Session tokens and recovery codes are stored only as hashes.
7. **ADM / IDP** — staff zone: `admin` is its own origin on internal exposure (§6.1), auth delegated to SSO with mandatory WebAuthn hardware keys (charter §2.13).
8. **IDV / SCR** — dashed: external partners. IDV is MVP but external (PII stays there); SCR (address screening) is phase-2.

### 2.2 What secret lives where

| Secret | Zone / store | Form at rest | Who can use it | Notes |
|---|---|---|---|---|
| Master seeds (per env) | `signer` ← KMS | KMS-wrapped blob; plaintext only in `signer` process memory | `signer` only | Never exported, never logged; no backup copies outside KMS-wrapped blob + documented seed-ceremony artifacts ⚠ verify ceremony design at implementation |
| Gas wallet keys | `signer` ← KMS | Same | `signer` (op `sign-gas-topup`) | Treasury withdrawal destinations allow-listed in policy |
| Merchant API secrets | `postgres` | Envelope-encrypted (KMS data key), **not** hashed — see design note | `api` request-verification path (bounded in-memory cache, TTL ≤ 5 min) | One-time display at creation |
| Webhook endpoint secrets | `postgres` | Envelope-encrypted | `webhook-dispatcher` (sign), `dashboard` reveal path (step-up) | Dual-secret overlap on rotation |
| Dashboard passwords | `postgres` | argon2id (m=64 MiB, t=3, p=1 ⚠ tune) | compare-only | |
| TOTP secrets | `postgres` | Envelope-encrypted | `dashboard` auth service | Needed in plaintext to verify codes — encrypted, not hashed |
| Recovery codes | `postgres` | argon2id hashes | compare-only | 10 codes, one-time, regenerating invalidates set |
| Session tokens | Browser cookie | SHA-256 hash in `postgres` sessions table (LLD-D) | compare-only | Opaque 256-bit random |
| Undo-/consent-link tokens | Email → `dashboard` | Hash in `postgres`; signed, versioned key id | compare-only | Single-use |
| RPC vendor keys, email/IDV vendor keys | AWS Secrets Manager | AWS-managed encryption | Owning service task role | Per-service least privilege |
| Staff credentials | IdP | n/a (WebAuthn) | Staff | No passwords in our systems at all for staff |

> **Design note — "argon2id hashes only" vs HMAC signing.** The brief's rule "API secret hashes only (argon2id)" applies cleanly to credentials the server only *compares* (passwords, recovery codes, session tokens, one-time links) and is adopted for those. The merchant API secret, however, is pinned by charter §2.10 as an **HMAC request-signing key** — the server must possess the key to verify signatures, so a hash-only store is impossible. Resolution: envelope-encrypt under KMS with a short-TTL in-memory cache in `api`, one-time display unchanged, rotation self-serve. If a future bearer-token auth mode is ever added, those tokens are hash-only.

### 2.3 Secret rotation table

| What | Trigger | Procedure | Blast radius if compromised / notes |
|---|---|---|---|
| Master seed | Suspected compromise only (no scheduled rotation) | RB-08: freeze derivation on old plane → provision new seed via ceremony → new payments derive from new plane → sweep residual balances from old-plane addresses → watch old plane until drained | Catastrophic; the entire runbook exists for this. Scheduled rotation deliberately avoided (address-plane migration risk > stale-key risk) ⚠ revisit annually |
| KMS CMKs | AWS annual auto-rotation | Transparent (envelope re-wrap on next write) | None (AWS-managed) |
| Merchant API secret | Merchant-triggered; or forced by anomaly/compromise | New secret issued, shown once; old valid for a 24 h overlap (both verify) then dead; `keys.api_key.rotated` audit + email | One app's API surface, no fund movement possible |
| Webhook endpoint secret | Merchant-triggered (step-up); forced on suspected leak | New secret active immediately for signing **alongside** old (`Webhook-Signature: v1=<new> v1=<old>` — **space-separated** `v1=` candidates per CR-13; C's verifier splits on spaces, 03-lld §6.3/§6.7) for 24 h | Forged status callbacks to that endpoint until rotated |
| Session cookie | n/a (opaque per-session) | Rotation on login + on step-up elevation; mass revoke via device list / password change | One user's session |
| CSRF/link-signing keys | 30-day schedule, keyed versions | Dual-key verify window = max token TTL | Low |
| Gas wallet keys | Compromise or planned treasury migration | New wallet in `signer` → transfer float (dual control) → update funding references | Float balance only |
| RPC / email / IDV vendor keys | 90-day schedule or vendor advisory | Secrets Manager rotation, rolling deploy | Vendor-scope abuse |
| `postgres` credentials | IAM auth preferred; else 90-day | Managed rotation | Data-zone access |
| DKIM keys | 180-day schedule | Publish new selector, switch, retire old | Email spoofing of our domain |
| Staff access | Instant on offboarding | IdP deprovision kills SSO; `admin` sessions max 8 h so orphans die same day | §6.1 |

### 2.4 CI/CD security gates

All gates block merge/deploy (GitHub Actions, charter §2.14):

1. **Secret scanning** — gitleaks/trufflehog-class over diffs and history on every PR; pre-commit hook locally.
2. **Dependency audit** — `pnpm audit` + a supply-chain scanner (Socket-class) on lockfile changes; Renovate for patch cadence.
3. **SAST** — semgrep ruleset: no `dangerouslySetInnerHTML` without sanitizer, no dynamic SQL, no `process.env` reads in client-side source trees, crypto-misuse rules.
4. **Bundle scan — the Cryptrum E13 lesson.** Post-build job walks every `checkout`/`dashboard` client artifact and fails the build if it finds: (a) any env var outside the `NEXT_PUBLIC_` allowlist (allowlist reviewed in PR), (b) known secret formats (AWS keys, `pk_live_`/secret patterns, PEM blocks), (c) high-entropy string anomalies above threshold. Rationale: Cryptrum shipped `REACT_APP_SECRET_KEY` in its public bundle where it directly keyed the app's AES helpers (teardown §10, E13/C10) — "client-held constants are public" (teardown §13 Avoid). This gate makes that class of mistake un-shippable, not just discouraged.
5. **Headers/CSP test** — integration test asserts CSP (nonce-based, no `unsafe-inline` script), HSTS, `frame-ancestors 'none'` (checkout embedding is a phase-2 decision), COOP, and cookie attributes on every response.
6. **IaC scan** — Terraform plan checked for public-S3 / open-SG regressions; `signer` subnet rules are policy-as-code with a required second review (CODEOWNERS).

---

## 3. Authentication flows

### 3.1 Signup → verified → KYB → live

Order of gates: **email verify → ToS/Privacy/AUP acceptance (versioned record) → sandbox immediately → KYB → plan → live keys.** Sandbox-first is deliberate (teardown §12 cross-cutting row: Cryptrum ships no sandbox; integrators need test mode before they commit) — a developer can integrate fully on `pk_test_…` keys against testnets before KYB completes.

```mermaid
flowchart TB
    SU["Signup - email + password (argon2id)"] --> EV["Email verification link"]
    EV --> TOS["Accept ToS + Privacy + AUP - versioned, timestamped record"]
    TOS --> TFA["TOTP enrollment - locally rendered QR + recovery codes"]
    TFA --> SBX["Sandbox unlocked - pk_test keys, testnets"]
    TFA --> K1["KYB form - legal entity, directors/UBOs, industry, project URL"]
    K1 --> K2["IDV vendor - create-applicant, hosted verification session"]
    K2 --> K3["Vendor webhook - verification result"]
    K3 --> DEC{"KYB status"}
    DEC -->|"approved"| LIVE["Live keys unlockable - pk_live issuance enabled"]
    DEC -->|"needs-info"| NI["Merchant notified - resubmit specific items"]
    NI --> K2
    DEC -->|"rejected"| REJ["No live keys - appeal via support only"]
    DEC -->|"pending"| QUE["admin KYB review queue - manual decision, dual control for overrides"]
    QUE --> DEC
    LIVE --> PLAN["Plan selection + billing setup (billing)"]

    style K2 stroke-dasharray: 5 5
    style K3 stroke-dasharray: 5 5
```

Notes:
1. **SU** — password policy: length ≥ 12, deny-list of breached passwords (HIBP k-anonymity ⚠ open decision §11.6), argon2id per §2.2; signup rate-limited per IP.
2. **TOS** — acceptance stored as `{user, doc_version, ts, ip}`; re-acceptance forced on material version bumps. Direct inverse of teardown §10 (checkbox → 404).
3. **TFA** — TOTP enrollment is mandatory before sandbox keys (cheap, and normalizes 2FA from minute one).
4. **K1–K3** — IDV vendor interface (Sumsub/Onfido/Veriff-class per teardown §12): `create-applicant(mer_…, entity payload) → {applicant_ref, flow_url}`; merchant completes the vendor-hosted flow; vendor webhook posts `{applicant_ref, result, report_ref}` (signature-verified, IP-pinned ⚠ per vendor docs). KYB statuses: **`pending` / `approved` / `rejected` / `needs-info`**. Entity-level sanctions/PEP watchlist screening rides on the IDV vendor at MVP; dedicated address-screening is phase-2 (§1.3).
5. **LIVE** — the single hard gate: `pk_live_…` key issuance checks `kyb = approved` server-side (not UI-only). No live keys before approved, no exceptions, including staff overrides (override = dual-control KYB status change, audited, not a gate bypass).

### 3.2 Login

1. `POST login {email, password}` → generic failure message regardless of which factor failed; per-IP (5/min) and per-account (10/h, exponential backoff) throttles; lockout notification email on threshold.
2. On password OK → TOTP step (6-digit, ±1 time-step skew, rate-limited 5 attempts then step back to password). Recovery code accepted in place of TOTP; use burns the code, emits `auth.recovery_code.used` + email.
3. On success: create server-side session (§3.4), rotate any pre-auth cookie, emit `auth.login.success` with ip/ua; new-device heuristic (unseen ua+ip ASN) → notification email.
4. **TOTP enrollment**: secret generated server-side, provisioning URI rendered as a QR **locally** — an SVG generated in our own frontend bundle, no third-party URL ever sees the secret (charter §2.13; teardown §13 Avoid: Cryptrum sent enrollment secrets to quickchart.io in a URL, E13/C1). Enrollment confirmed by a first valid code; 10 recovery codes displayed once, stored hashed.
5. Password change: requires current password + step-up; revokes all other sessions; email notice. Email change: step-up + confirm links to **both** old and new addresses.
6. Passkeys (WebAuthn) as a *phase-2* additional factor/replacement — dashed in UI plans; the session contract below is factor-agnostic so this adds without rework.

### 3.3 Checkout (payer) — out of scope here

`checkout` payer sessions are anonymous, short-lived, and owned by LLD-C. No PII, no accounts, no cookies beyond functional state.

### 3.4 Session contract (owned here — others reference verbatim)

| Property | `dashboard` (merchants) | `admin` (staff) |
|---|---|---|
| Mechanism | Server-side session row (`sessions` table, DDL 04-lld §2.8), opaque 256-bit random token, SHA-256 hash at rest | Same mechanism in a **separate `staff_sessions` table** (`sts_` ids, FK → `staff_users` `sta_` ids; DDL 04-lld §2.12) — **resolved 2026-10-05 per P-08: a distinct table, NOT a partition of merchant `sessions`** |
| Cookie | `__Host-gw_session`; HttpOnly; Secure; SameSite=Lax; Path=/; no Domain attribute | `__Host-gw_admin` on the `admin` origin |
| Idle timeout | 60 min sliding | 15 min sliding |
| Absolute timeout | 12 h (re-login required) | 8 h |
| Elevation field | `elevated_until` (step-up window, §3.5) | Same, used for dual-control confirmations |
| CSRF | SameSite=Lax **plus** per-session CSRF token required in `X-CSRF-Token` on every state-changing request; Origin/Sec-Fetch-Site checked | Same |
| Fixation | Session id rotated at login and at every elevation | Same |
| Concurrent sessions | Allowed; device list in Settings → Security shows ip, ua, created, last-seen; per-session revoke + "sign out everywhere" | Allowed; visible to superadmin |
| Revocation latency | Immediate (every request does a server-side lookup; no stateless JWT sessions anywhere) | Same |
| Session data | `user_id`, `merchant_id`, role snapshot, `elevated_until`, csrf secret, created/last-seen, ip, ua hash | `staff_user_id` (`sta_`), staff tier (from `staff_users.tier`), active view-as grant ref (`support_grants` FK), `elevated_until`, csrf secret |

Rationale: server-side lookups cost one indexed read and buy instant revocation and step-up semantics; JWT session tokens are explicitly rejected (and JS-readable tokens doubly so — teardown §10/§13 Avoid).

### 3.5 Step-up ("sudo mode") and the payout-destination change flow

Step-up = TOTP re-entry opening a **10-minute elevated window** on the current session (`elevated_until`), visualized with a countdown banner. Required for (deny-by-default list, enforced in middleware):

- payout-destination **add / replace / disable** (plus the cooldown machinery below)
- webhook-secret **reveal / rotate**
- **API-key create** (and scope edit = revoke+create)
- **member-role change**, member removal, ownership transfer
- **data export**
- 2FA changes (re-enroll TOTP, regenerate recovery codes), password/email change
- org security policy changes (e.g., require-2FA-for-members)

API returns RFC 9457 `problem+json` with `type: ".../step-up-required"`; `dashboard` catches it, prompts TOTP, calls the elevate endpoint (rate-limited 5/h), retries the original request. Elevation never extends by use; it expires at `elevated_until`, full stop.

**Payout-destination change — the crown-jewel flow** (teardown §13 Adopt E6: step-up on payout-address change is "precisely the right control on the highest-value mutation"; we add time + notification + undo on top):

```mermaid
sequenceDiagram
    autonumber
    actor U as Merchant owner or admin
    participant D as dashboard
    participant P as postgres
    participant SG as signer
    participant M as Email to all owners and admins

    U->>D: Add destination - chain family, asset binding, address
    D->>D: Format + checksum validation, full-address confirm screen
    D-->>U: step_up_required
    U->>D: TOTP code
    D->>P: elevated_until = now + 10 min, session id rotated, audit auth.step_up.success
    U->>D: Confirm add
    D->>P: Insert binding status=pending_activation, activation_at = now + 24 h
    D->>P: Audit payout_destination.added - actor, ip, ua, before/after hashes
    D->>M: Notice + single-use undo link valid 7 days
    Note over P,SG: Sweeps continue to the prior active binding during cooldown - no gap
    alt Cooldown elapses untouched
        P->>SG: Policy feed marks binding active at activation_at
        P->>P: Audit payout_destination.activated - actor system
        SG-->>SG: Will now sign sweeps to this destination - and only to active bindings
        D->>M: First sweep to new destination triggers first-use notice
    else Undo link clicked within 7 days
        D->>P: Binding disabled - any state, even already active
        D->>P: Revoke ALL sessions, require password reset + TOTP
        D->>P: merchant risk hold - sweeps queue, signer signs nothing new for this merchant
        D->>M: Incident notice + support path
        Note over D,P: Release requires support verification + dual-control staff action
    end
```

Notes:
1. (msg 1–2) Address validated per family (EVM checksum / TRON base58) and shown **whole** on a dedicated confirm screen — no truncation at the moment of commitment.
2. (msg 7) `pending_activation` + `activation_at` is the 24 h cooldown. **Exception:** a merchant's *first* binding per asset, created before any live payment has settled, activates immediately (there is nothing to steal yet, and a 24 h delay on go-live punishes every honest merchant); the exception is evaluated server-side as "no settled live payments for this merchant", audited, and never applies again.
3. (msg 9) Undo email goes to **all** `owner`/`admin` members, not just the actor — the actor may be the attacker.
4. (alt, else branch) Undo is deliberately catastrophic-safe: it assumes ATO. Funds keep being detected and confirmed; **sweeps queue** (fail-closed, consistent with the `signer`-unavailable stance) until a human-verified release. Residual risk: a legitimate panic click costs dwell-SLO, not funds.
5. Replacing a destination = add new (full flow) + auto-disable old at the new one's activation; disable-only is step-up but immediate (risk-reducing).
6. `signer` is the backstop: per charter §2.6 it refuses `sign-sweep` to anything but a registered **active** binding, on its own policy snapshot — a compromised `dashboard` or `sweeper` cannot redirect funds by itself. Refusals page on-call (§8.3).
7. Destination mutations have **no public-API surface** (§4.3) — an exfiltrated API secret can never move the payout target.

---

## 4. RBAC permission matrix

### 4.1 The matrix (owned here; deny-by-default)

Roles per charter §2.13, verbatim: `owner`, `admin`, `finance`, `developer`, `viewer`. ✓ = allowed; S = allowed with step-up (§3.5); blank = denied. "admin" below is the merchant role, not the staff console.

| # | Action | owner | admin | finance | developer | viewer |
|---|---|---|---|---|---|---|
| 1 | View payments, payment detail, timeline | ✓ | ✓ | ✓ | ✓ | ✓ |
| 2 | View payouts + payout destinations (addresses partially masked for `viewer`) | ✓ | ✓ | ✓ | ✓ | ✓ |
| 3 | Create/cancel payment links, invoices | ✓ | ✓ | ✓ | | |
| 4 | Record refund / overpayment-resolution note (sub-flow per LLD-C) | ✓ | ✓ | ✓ | | |
| 5 | Create / archive app | ✓ | ✓ | | ✓ | |
| 6 | Create API key (scoped, one-time display) | S | S | | S | |
| 7 | Revoke API key | ✓ | ✓ | | ✓ | |
| 8 | Manage webhook endpoints (create/update/delete, test-fire, redeliver) | ✓ | ✓ | | ✓ | |
| 9 | Reveal / rotate webhook secret | S | S | | S | |
| 10 | Add / replace payout destination (24 h cooldown per §3.5) | S | S | | | |
| 11 | Disable payout destination | S | S | | | |
| 12 | Initiate payout (phase-2) | S | S | S | | |
| 13 | Approve payout (phase-2, maker-checker: **approver ≠ initiator**, enforced server-side) | S | S | S | | |
| 14 | View billing, usage meter, fee invoices | ✓ | ✓ | ✓ | ✓ | ✓ |
| 15 | Change plan / billing payment method / pay fee invoice | ✓ | ✓ | ✓ | | |
| 16 | Invite member (role ≤ own) | ✓ | ✓ | | | |
| 17 | Change member role / remove member (never the `owner`; role ≤ own) | S | S | | | |
| 18 | Transfer ownership | S | | | | |
| 19 | View audit log (merchant-visible subset, §7.4) | ✓ | ✓ | ✓¹ | ✓¹ | |
| 20 | Data export (payments CSV, audit export) | S | S | S | | |
| 21 | Grant / revoke support view-as access (§6.3) | ✓ | ✓ | | | |
| 22 | Org security policy (require 2FA for all, session policy) | S | S | | | |
| 23 | Submit / update KYB; view KYB status | ✓ | ✓ | | | status only |
| 24 | Toggle test-mode data view (UI scope switch) | ✓ | ✓ | ✓ | ✓ | ✓ |

¹ `finance` sees billing/payout/payment events; `developer` sees key/webhook events — filtered views of the same log.

Every user manages their own 2FA, password, and sessions regardless of role. The last `owner` cannot be removed or downgraded; ownership transfer is the only path.

### 4.2 Enforcement

Single policy module (shared package) consumed by `dashboard` server routes and `api`: `can(actor, action, resource) → allow | deny | step_up_required`. Deny-by-default: an action absent from the matrix is denied and logged. Middleware order: authenticate → load role snapshot → policy check → (optional) step-up check → handler. UI hides what the policy denies, but the server check is the control — the UI is convenience. Policy decisions on denials emit `auth.permission.denied` audit events (staff-visible, rate-aggregated).

### 4.3 API-key scopes mapped to the same action space

Scopes are the machine projection of matrix rows (teardown §13 Adopt E10: scoped, revocable, one-time-shown tokens + optional IP allowlist). Deny-by-default; keys belong to an app; sandbox keys (`pk_test_…`) carry identical scopes against testnets. **Scope names are C's canonical set, adopted verbatim (CR-10; 03-lld §1.6): `read`, `write:payments`, `write:payouts`, `admin` — additive, `admin` implies all.** Every structural rule below survives the renaming unchanged.

| Scope | Covers (matrix rows) | Notes |
|---|---|---|
| `read` | 1, 2, 14, 19-equivalents (GET on every resource of the key's app: payments, events, payout/destination views, billing + usage) | Never reveals secrets |
| `write:payments` | 3 (API analogs: create/cancel/resolve payments; create/manage payment links, invoices) | Also manages webhook endpoints whose subscriptions are limited to `payment.*` (03-lld §1.6: an endpoint is an exfiltration channel for exactly the events its scope can read) |
| `write:payouts` | 12 (phase-2) | Creation only — **approval is dashboard-only, never an API scope** (maker-checker needs a human); manages endpoints subscribed to `payout.*` / `batch.completed` |
| `admin` | Everything above + 5–9 API analogs (apps/keys management, any webhook endpoint, secret rotations) | Webhook-secret **reveal** is still not API-accessible; a secret is returned only at endpoint creation |
| *(no scope exists)* | 10, 11, 16–23 | Payout destinations, team, KYB, exports, security: dashboard + step-up only, structurally unreachable with any API key |

---

## 5. Merchant dashboard IA (`dashboard`, app.<domain>)

### 5.1 Navigation map

- **Home** — activity feed (recent payments/state changes), today's meter vs plan (live daily count + value-ceiling usage, from `billing`), gas re-bill accrual, KYB/go-live checklist banner, sandbox/live switch.
- **Payments** — list (filters: state, chain, asset, app, date; the canonical states verbatim, with `confirming (n/N)` rendered live); detail: state timeline, on-chain txs (`tx_` links to explorers), quote + under/over-payment resolution panel, webhook deliveries for this payment (with per-attempt status), ledger entries (read-only from LLD-D).
- **Payment Links** — create/manage; QR rendered locally; link status; conversion stats (visits→paid) later ⚠ phase-2 metric.
- **Invoices** — line items, due dates, status, reminders (LLD-C owns objects).
- **Payouts** — *phase-2, dashed*: batches, maker-checker queue ("awaiting your approval" — approver ≠ initiator enforced), per-item states per charter §2.7.
- **Apps & API keys** — apps list; per app: `pk_…` public id, key list (created, last-used, scopes, IP allowlist), create key (scope picker, step-up, one-time secret display with "I stored it" confirm), revoke; sandbox tab mirrors with `pk_test_…`.
- **Webhooks** — endpoints per app (multiple, per charter §2.9); per endpoint: URL, event subscription list, secret (masked; reveal = step-up; rotate = dual-secret overlap note), **test-fire** button (sends a signed `ping`/sample event to the endpoint, shows the response inline), **delivery log** (event, attempt #, HTTP status, latency, next retry) and **redelivery** button per event; dead-letter view with bulk redeliver (pairs with RB-07).
- **Billing & usage** — current plan; **live daily meter** (count vs `N`/day, resets at the **UTC day boundary** — dashboard copy reads "resets 00:00 UTC (hh:mm local)"; CR-12, LLD-D §4.6 pins UTC day of `settled_at`), per-payment value ceiling indicator, rolling 30-d value; **overage accrual** (line items, at-cost gas re-bills distinguished from overage bps); fee invoices (pay via Stripe or the per-invoice stablecoin address — never a pooled balance, charter §2.12 per teardown §13.1); dunning state banner.
- **Settings**
  - *Team* — members, roles (matrix §4), invites, pending invites.
  - *Payout destinations* — §5.3.
  - *Security* — own 2FA (re-enroll, recovery codes), sessions/device list + revoke, org policies (require-2FA), **support access** (active view-as grants + revoke, §6.3), audit log (merchant-visible subset §7.4).
  - *KYB status* — current status (`pending`/`approved`/`rejected`/`needs-info`), vendor flow re-entry for needs-info, what's blocking go-live.
  - *Company profile* — legal/display names, statement descriptor, project URLs.

### 5.2 States and modes

- **Test mode** — global toggle scoping every list/screen to sandbox data; persistent amber banner + watermark; test-mode webhooks and keys clearly labeled. Empty live-mode states point to sandbox first ("integrate on testnets, then complete KYB").
- **Empty states** — every list ships a setup CTA (first app, first key, first endpoint w/ signature-verification snippet, first payment link); Home shows the go-live checklist (verify email → 2FA → sandbox payment → KYB → destination → plan).
- **Degraded states** — if status-page components report incidents (chain detection delayed, webhook backlog), affected screens show the banner inline (status API consumed client-side).

### 5.3 Payout-destination management screen (the detailed one)

List grouped by chain family (EVM / TRON), then asset binding (per-asset bindings adopted from teardown E6 — a destination row binds `{chain family or chain, asset}` → address):

- **Row**: address (middle-truncated + copy + explorer link), binding scope, status chip — `active`, `pending_activation` with **cooldown badge** (live countdown "activates in 17 h 22 m" + "cancel" that any owner/admin can hit = the in-app undo), `disabled`; added-by, added-at, last-swept-at.
- **Add** (owner/admin, §4 row 10): wizard — pick chain family → asset scope → paste address (format + EVM checksum validation; TRON base58 check; warning interstitial if the address is a known contract ⚠ verify heuristic at implementation) → full-address confirm screen → step-up TOTP → created `pending_activation`, cooldown badge appears, "all owners and admins have been emailed" confirmation. First-binding-before-first-live-payment exception per §3.5 note 2 (badge then reads "active — initial setup").
- **Replace**: add-new flow; old row shows "will be disabled when replacement activates".
- **Disable**: step-up, immediate, confirm dialog spells out the consequence ("payments for this asset will hold at confirmed and sweeps will queue until a new destination is active").
- **Banner** on any `pending_activation`: who added it, when it activates, undo guidance.
- Everything on this screen emits `payout_destination.*` audit events (§7) and is merchant-visible in the audit view — transparency is itself a control.

---

## 6. Admin console (`admin`, separate origin)

### 6.1 Access

Per charter §2.13/§2.14: own origin, internal-only exposure (VPN or IdP-proxied with IP allowlist — open decision §11.11), SSO via the staff IdP with **mandatory hardware-key (WebAuthn) MFA**, sessions per §3.4 (15 min idle / 8 h absolute). No local accounts, no password path, no API keys. Offboarding = IdP deprovision. **Staff identity (P-08, 2026-10-05):** each staff member is a `staff_users` row (`sta_` id, exactly one `tier`, keyed to the IdP subject; DDL 04-lld §2.12) and console sessions live in the separate `staff_sessions` table (`sts_`); every audit `actor`, view-as, and dual-control reference below points at `sta_` ids.

Staff role tiers (least privilege; a person holds exactly one):

| Tier | Can | Cannot |
|---|---|---|
| `support` | Merchant search, read-only merchant context, consented view-as (read-only), KYB status view (not documents), webhook ops (redeliver), annotate tickets | See KYB docs, see secrets (always masked platform-wide), any money or policy action |
| `ops` | All support powers + KYB review queue (incl. docs, purpose-logged), risk queue, suspension **initiate**, plan override **initiate**, status-page publishing, feature flags (non-money) | Approve own initiations; treasury |
| `treasury` | Gas float screens, top-up/withdrawal **initiate**, energy pool management, payout-release actions under RB-03/RB-04 | Approve own initiations; merchant-data actions beyond read |
| `superadmin` | Second-approver for all dual-control actions; staff-tier assignment; break-glass procedures | Act as sole approver of their own initiations (hard rule: initiator ≠ approver, same as merchant maker-checker) |

### 6.2 Screens

- **Merchant search / detail** — KYB status + history, plan + usage vs caps, risk flags, destinations (masked middle), apps/endpoints (secrets never displayed to staff, by construction), suspension state, audit tail.
- **KYB review queue** (`ops`) — pending/needs-info cases, IDV vendor report link, decision actions (approve / reject / needs-info with reason template); overrides of a vendor "rejected" are dual-control.
- **Treasury** (`treasury`) — per-chain gas floats: balance, 7-day average burn, **days-of-runway**, pending top-ups, low-balance state (mirrors §8 alerts); **TRON energy pool**: staked TRX, energy delegated out, energy price trend, burn-fallback TRX spend (24 h), stake/unstake actions (dual control). Withdrawals only to the treasury allowlist (§1.2 A3).
- **Risk** — velocity-flag queue (rolling-cap breaches, spike heuristics) with disposition actions feeding the SAR process (§1.3); **screening-hits queue** — *phase-2, dashed*, populated by the address-screening stub.
- **Webhook ops** — global delivery health, worst-failing endpoints, merchant-scoped pause/resume + bulk redeliver (RB-07).
- **Audit search** — staff-only full view (§7.4), filter by actor/merchant/event/date, export (dual-control for bulk PII-bearing exports).
- **Status page publisher** — incident create/update with the RB-10 templates.

### 6.3 Consented view-as (vs teardown E28)

Cryptrum shipped a silent staff `POST /login-as-user` with no disclosure anywhere (teardown §10, E28); the teardown's verdict is Adapt: "legitimate support need; ship it as consented, disclosed, audited view-as — never silent takeover". Design:

1. **Consent, two paths**: (a) merchant clicks *Grant support access* in Settings → Security (`owner`/`admin`, §4 row 21), choosing duration (default 24 h, max 72 h); or (b) support sends a **ticket-bound approval link** from the ticket thread — the merchant clicks it and confirms in-dashboard (link is signed, single-use, ties grant to the ticket id). Consent is never implied by the ticket's existence.
2. **Grant object**: `{merchant, scope: read_only, staff_tier_min, ticket_ref, expires_at, revocable}`; merchant sees active grants and can revoke instantly.
3. **During view-as**: staff UI renders the merchant dashboard in a visually distinct frame with a persistent banner ("Support session — ticket #… — read-only"); the merchant dashboard shows its own banner to any logged-in merchant user and lists the session under Settings → Security. Strictly read-only: no step-up actions exist in this mode, secrets and KYB docs stay masked, exports disabled.
4. **Audit**: `admin.view_as.granted/started/ended/revoked`, plus every page/object read logged `admin.view_as.read` with staff identity; the merchant-visible audit shows the session (as "Gateway support — ticket #…"), the staff-only log carries the individual staff id (`sta_…`, `staff_users` — P-08); the grant itself is a `support_grants` row (04-lld §2.12) referenced from the staff session.

### 6.4 Dual-control actions (staff maker-checker)

Implemented as action-request rows — the `dual_control_requests` table (04-lld §2.12): the initiator (per tier table; a `staff_users` **`sta_`** id) creates `{action, params, params_hash, ttl 24 h}`; a different staff member (**`sta_`**, approval rights per tier) confirms (step-up on their session); executor service validates `params_hash` unchanged, executes, audits **both `sta_` identities** (initiator ≠ approver enforced by CHECK). Applies to: gas-wallet withdrawals/top-ups beyond threshold, TRON stake/unstake, plan overrides, merchant suspension and un-suspension, KYB decision overrides, risk-hold release (§3.5 undo aftermath), bulk audit/PII export, destination-lock removal (§11.2).

---

## 7. Audit log

### 7.1 Record shape

Storage is Agent D's append-only table (name per LLD-D; no UPDATE/DELETE grants to any service role); this section owns the taxonomy and semantics. Every row:

| Field | Content |
|---|---|
| `id` | ULID, prefix `aud_` (**new prefix — Agent F: register in charter §2.11 list**, `evt_` is taken by webhook events) |
| `occurred_at` | UTC timestamp |
| `actor` | `{type: user \| api_key \| staff \| system, id}` — staff actor ids are **always `sta_…`** (`staff_users`, P-08), never personal merchant-side ids |
| `on_behalf_of` | View-as only: `{staff_id, grant_id, ticket_ref}` |
| `merchant_id` | Owning tenant (`mer_…`); null for platform-level staff events |
| `event` | Taxonomy name (§7.2) |
| `subject` | `{type, id}` of the acted-on object (`wh_…`, key id, member id, destination id, …) |
| `result` | `success \| denied \| failed` |
| `ip`, `ua` | Request origin (staff events: internal source) |
| `session_id`, `request_id`, `trace_id` | Correlation (§8.5) |
| `before_hash`, `after_hash` | SHA-256 of canonical JSON of the changed fields — proves *that* and *what kind of* change occurred without duplicating secret/PII payloads into the log; the row stores a minimal non-secret diff summary (e.g., masked address) for display |
| `prev_hash` | Hash-chain pointer (§7.3) |

Writes happen in the same DB transaction as the mutation they describe — a mutation without its audit row cannot commit.

### 7.2 Event taxonomy (owned here — consumers use names verbatim)

| Family | Events |
|---|---|
| `auth.*` | `auth.login.success`, `auth.login.failure`, `auth.logout`, `auth.session.revoked`, `auth.session.revoked_all`, `auth.password.changed`, `auth.password.reset_requested`, `auth.email.change_requested`, `auth.email.changed`, `auth.totp.enrolled`, `auth.totp.removed`, `auth.recovery_code.used`, `auth.recovery_codes.regenerated`, `auth.step_up.success`, `auth.step_up.failure`, `auth.permission.denied` |
| `team.*` | `team.member.invited`, `team.invite.accepted`, `team.invite.revoked`, `team.member.role_changed`, `team.member.removed`, `team.ownership.transferred` |
| `keys.*` | `keys.api_key.created`, `keys.api_key.revoked`, `keys.api_key.rotated`, `keys.scope.denied` (runtime scope violation, aggregated) |
| `webhook.*` | `webhook.endpoint.created`, `webhook.endpoint.updated`, `webhook.endpoint.deleted`, `webhook.secret.revealed`, `webhook.secret.rotated`, `webhook.test_fire.sent`, `webhook.redelivery.requested` |
| `payout_destination.*` | `payout_destination.added`, `payout_destination.activated`, `payout_destination.disabled`, `payout_destination.replace_scheduled`, `payout_destination.undo_used`, `payout_destination.first_use` |
| `payout.*` (phase-2 for merchant-initiated) | `payout.initiated`, `payout.approved`, `payout.rejected`, `payout.cancelled` (state transitions themselves live in payment/payout tables per LLD-D; audit records the human actions) |
| `billing.*` | `billing.plan.changed`, `billing.payment_method.updated`, `billing.invoice.paid`, `billing.dunning.suspended`, `billing.dunning.reinstated` |
| `kyb.*` | `kyb.submitted`, `kyb.needs_info`, `kyb.approved`, `kyb.rejected`, `kyb.resubmitted` |
| `data.*` | `data.export.requested`, `data.export.downloaded` |
| `security.*` | `security.policy.changed`, `security.support_grant.created`, `security.support_grant.revoked`, `security.risk_hold.applied`, `security.risk_hold.released` |
| `admin.*` (staff-only) | `admin.view_as.granted`, `admin.view_as.started`, `admin.view_as.read`, `admin.view_as.ended`, `admin.view_as.revoked`, `admin.kyb.viewed`, `admin.kyb.decided`, `admin.merchant.suspended`, `admin.merchant.reinstated`, `admin.plan.overridden`, `admin.gas_withdrawal.requested`, `admin.gas_withdrawal.approved`, `admin.energy.staked`, `admin.energy.unstaked`, `admin.dual_control.requested`, `admin.dual_control.approved`, `admin.dual_control.expired`, `admin.breakglass.used` |

`signer`'s own signing log (LLD-B) is a separate append-only stream; `admin.*` treasury events reference its entries by id rather than duplicating them.

### 7.3 Tamper-evidence

`prev_hash` chains each row to its predecessor per merchant partition; a nightly job recomputes chain heads and writes the day's root hashes to S3 with object-lock (WORM). Verification job alerts on mismatch (§8.3). Marked **⚠ optional at MVP** — the append-only grants + WORM backups are the floor; the chain is cheap and recommended, but ship-blocking only the floor.

### 7.4 Merchant-visible vs staff-only

- **Merchant-visible** (Settings → Security → Audit, role-filtered per §4 row 19): all families except `admin.*`, with staff identity abstracted ("Gateway support — ticket #…") and internal fields (trace ids, hashes) hidden. View-as sessions **are** visible to merchants — disclosure is the point.
- **Staff-only**: everything, including `admin.*`, real staff identities, denials, and aggregates. Access to the audit search is itself audited (`admin.*` reads are sampled-logged to avoid recursion blow-up ⚠ tune).

---

## 8. Observability & SLOs

### 8.1 Metrics by service (OpenTelemetry → managed Grafana/CloudWatch per charter §2.14)

| Service | Key metrics (name → meaning) |
|---|---|
| `api` | `http_request_duration` p50/p95/p99 by route; 5xx rate; auth-failure rate; rate-limit hits; idempotency replay count |
| `checkout` | SSE connect success %, status-update latency (payment state change → client event; NFR ≤ 5 s), page error rate (Sentry) |
| `watcher-evm` (per chain) / `watcher-tron` | **`watcher_lag_blocks`** and **`watcher_lag_seconds`** (head vs cursor); RPC vendor error/failover count; events emitted/s |
| `confirmator` | Queue depth; **oldest-item age**; confirmations evaluated/s; reorg events (depth histogram) |
| `sweeper` | **`sweep_dwell_seconds` histogram per chain — THE custody SLO** (measured `confirmed` → `settled`, per charter §2.1 "dwell time is a published SLO"); sweep queue depth; gas-estimate vs actual spread; stuck-tx bump count |
| `payout` | Batch/item throughput, failure rate (phase-2) |
| `signer` | Op latency p95 by op type; **refusal count by reason** (policy refusals page — §8.3); availability; KMS call latency/errors |
| `webhook-dispatcher` | **Delivery success %** (first-attempt and eventual); retry queue depth; dead-letter size; per-endpoint failure streaks |
| `billing` | Meter increments/s; Redis↔Postgres rollup drift; dunning state counts |
| `pricing` | Quote latency; feed staleness seconds |
| Treasury (emitted by `sweeper`/`payout`) | **Gas wallet balance** per chain (native units + days-of-runway at 7-d burn); **TRON energy pool**: available energy, staked TRX, delegation utilization %, burn-fallback TRX spent/24 h |
| Infra | RDS replication lag, failover events; Redis memory/evictions; BullMQ depth per queue; ECS task restarts |
| Security signals | Login failures per account/IP (credential-stuffing detector); step-up failure spikes; `keys.scope.denied` rate; audit-chain verification status; KYB vendor webhook age |

### 8.2 SLOs (published on the status page; dwell values **canonical** per DESIGN.md NFR-5 / CR-01 — ratified 2026-10-05)

| SLO | Target (proposal) | Notes |
|---|---|---|
| `api` availability | **99.9 %** monthly (charter §2.15) | Error budget ≈ 43 min/month |
| `api` latency | p95 ≤ 250 ms reads / ≤ 400 ms writes | Excludes payer-side chain latencies |
| Checkout status latency | State change → payer UI ≤ 5 s p95 (charter §2.15) | SSE with polling fallback |
| Detection freshness | `payment.detected` webhook ≤ 30 s p95 after on-chain inclusion | Watcher + dispatcher combined |
| **Sweep dwell** (`confirmed` → `settled`; TRON measurement includes `energy_provisioning`) — **canonical NFR-5 table (DESIGN.md Part I §1.3, CR-01), replacing this document's earlier proposal** | **T1** fast-final EVM (`bsc`, `polygon`): p50 ≤ 5 min / p95 ≤ 10 min · **T2** L2 rollups (`arbitrum`, `optimism`, `base`): p50 ≤ 10 min / p95 ≤ 25 min (bounded by `safe` L1 batch-posting lag on the collect leg) · **T3** `tron`: p50 ≤ 10 min / p95 ≤ 30 min (incl. energy delegation wait + the 120 s delegation-timeout → burn-fallback path) · **T4a** Ethereum L1 **immediate lane** (payments ≥ $25 and est. gas ≤ 10% of amount): p50 ≤ 30 min / p95 ≤ 60 min · **T4b** Ethereum L1 **batched lane** (below $25 min-sweep or fee-ratio deferral): p95 ≤ 8 h, rides 4 batching windows/day with early release. **p99 ≤ 2× p95 on every tier; universal hard cap: no sweep defers beyond 24 h** — at 24 h the sweep executes regardless of fee ratio (the published SLO outranks gas thrift, 02-lld §6.2 note 5) | The explicit, honest Ethereum two-lane carve-out replaces a quiet exception; T4a carries the documented gas-spike exception (RB-03; threshold = GD-18). Published per chain monthly on the trust page |
| Webhook delivery | ≥ 99.5 % of events delivered (2xx) within 5 min when the consumer is up; first-attempt success ≥ 95 % | Consumer-down time excluded, visible per endpoint |
| `signer` availability | 99.95 %; sign op p95 ≤ 200 ms | Money path — tighter than the public target |
| RPO / RTO | ≤ 5 min / ≤ 1 h (charter §2.15) | Drilled quarterly (RB-09) |

**Status-page components** (BetterStack-class, charter §2.14): API · Hosted checkout · Dashboard · Webhook delivery · Detection — per chain (7 components, grouped EVM + TRON) · Settlement (sweeps) — per chain · Sandbox. Publishing a real status page with per-chain settlement components is a direct answer to teardown §11/§13 Avoid ("99.99 % uptime" claims with no status page invert trust).

### 8.3 Alert table (condition → severity → channel → runbook)

SEV1 = page on-call 24/7; SEV2 = urgent ticket + ops channel, business-hours page; SEV3 = ticket.

| Condition | SEV | Channel | Runbook |
|---|---|---|---|
| `signer` unavailable > 2 min, or KMS errors > 0 sustained | 1 | Page | RB-04 |
| `signer` **policy refusal** (any `sign-sweep` to non-active destination) | 1 | Page + security channel | RB-08 triage |
| Watcher lag > 2× chain block interval for 5 min, or RPC failover exhausted (both vendors down) | 1 | Page | RB-01 |
| Reorg deeper than confirmation policy depth detected | 1 | Page | RB-02 |
| Sweep dwell p95 > SLO for 15 min, or sweep queue depth growing 30 min | 2 (1 if > 4× SLO) | Ops channel / page | RB-03 |
| Gas wallet days-of-runway < 3 (warning) / < 1 (critical) | 2 / 1 | Ops / page | RB-05 |
| TRON energy pool utilization > 80 % (warn) / delegation failures (crit) | 2 / 1 | Ops / page | RB-06 |
| Webhook first-attempt success < 90 % over 15 min (global) | 2 | Ops channel | RB-07 |
| Single endpoint failure streak ≥ 10 (merchant-scoped) | 3 | Dashboard notice to merchant + ticket | RB-07 |
| `api` 5xx > 1 % over 5 min, or availability budget burn > 2×/h | 1 | Page | status comms RB-10 |
| RDS failover / replication lag > 60 s | 1 | Page | RB-09 |
| Login-failure spike (> 10× baseline per 5 min) or step-up failure spike | 2 | Security channel | credential-stuffing response (RB catalogue) |
| Audit hash-chain verification mismatch | 1 | Page + security | RB-08 triage |
| KYB vendor webhook silence > 6 h with pending applicants | 3 | Ticket | vendor escalation |
| Billing meter drift (Redis vs Postgres rollup) > 0.1 % | 2 | Ops channel | reconciliation job |
| Domain/DMARC monitoring: DMARC report anomaly or new lookalike CT cert | 3 | Security channel | §10 takedown process |

### 8.4 Structured logs & redaction

JSON lines to stdout → collector. Schema: `{ts, level, service, env, msg, trace_id, span_id, request_id, merchant_id?, route?, status?, latency_ms?, err?}`.

**Redaction rules (hard, tested in CI):** never log — Authorization headers, cookies, API secrets, HMAC signatures, TOTP codes/secrets, recovery codes, webhook secrets, undo/consent tokens, passwords, **any key material (the `signer` logs op metadata and hashes only — enforced by its log serializer)**, KYB document contents or vendor PII payloads (log `applicant_ref` only), full email addresses outside dedicated audit rows (log `user_id`). On-chain data (addresses, tx hashes) is public and loggable. A serializer deny-list + unit tests assert redaction on representative payloads; Sentry scrubbers mirror the same list (Sentry on both webs + services per charter §2.14). PII field classification defers to LLD-D's data map.

### 8.5 Tracing

W3C `traceparent` propagated: HTTP (edge → `api`/`dashboard`) and **through queue jobs** (trace context embedded in BullMQ job payloads) so one trace spans the payment lifecycle: `api.create_payment` → `signer.derive_address` → `watcher.detect` → `confirmator.evaluate` (per confirmation tick) → `sweeper.plan` → `signer.sign_sweep` → `chain.broadcast` → `confirmator.settle` → `webhook.deliver`. The `pay_…` id is attached as a span attribute for id-based lookup; sampling 100 % on money-path spans, head-sampled elsewhere ⚠ tune volume at implementation.

### 8.6 Observability map

```mermaid
flowchart LR
    SVCS["All services (api, checkout, dashboard, admin, watchers, confirmator, sweeper, payout, signer, webhook-dispatcher, billing, pricing)"]
    OTEL["OpenTelemetry collector"]
    MG["Managed Grafana / CloudWatch - metrics + dashboards"]
    TR["Trace store"]
    LG["Log store (structured JSON)"]
    SEN["Sentry - web + services errors"]
    AL["Alert rules (8.3)"]
    PD["On-call pager"]
    OC["Ops + security channels"]
    SP["Public status page (BetterStack-class)"]

    SVCS --> OTEL
    OTEL --> MG
    OTEL --> TR
    OTEL --> LG
    SVCS --> SEN
    MG --> AL
    AL --> PD
    AL --> OC
    MG --> SP
    SEN --> OC

    style SP stroke-dasharray: 5 5
```

Notes: 1. **SVCS** — one shared telemetry package (monorepo) so field names/redaction are uniform. 2. **OTEL** — collector does tail-sampling and the §8.4 redaction backstop. 3. **SP** — dashed: external vendor; component states driven by the §8.2 SLO monitors, with manual incident overlay (RB-10). 4. **PD/OC** — SEV routing per §8.3.

---

## 9. Runbooks index (skeletons — full text at implementation)

- **RB-01 RPC vendor failover / stuck watcher.** Symptom: `watcher_lag_*` alert or vendor error spike. Verify per-vendor health probes; confirm auto-failover fired (LLD-B's two-vendor policy); if both vendors degraded, switch the standby third endpoint ⚠ keep one configured-but-unused; if the cursor is stuck (poison block), capture block range, restart from last safe cursor; verify no missed deposits by re-scanning the gap range; update status page component "Detection — <chain>".
- **RB-02 Chain reorg beyond policy depth.** `confirmator` flags affected payments; freeze webhooks for the affected chain (pause dispatcher queue by chain tag); reconcile: re-evaluate each `confirming/confirmed` payment against the new canonical chain; payments whose funding tx vanished revert per LLD-B's reorg procedure (state + ledger reversal per LLD-D); unpause; post-incident: review confirmation depths; merchant comms via status page + affected-merchant email.
- **RB-03 Stuck sweep queue / gas spike.** Dwell alert fires; check gas oracle vs policy ceiling; options in order: raise fee cap within treasury-approved band (treasury tier), delay-and-batch (accept dwell-SLO burn, post status incident "Settlement delayed — <chain>"), bump stuck txs (replace-by-fee per LLD-B). Document the gas-spike exception invoked against the dwell SLO. Never bypass `signer` policy to "speed things up".
- **RB-04 `signer` unavailable — fail-closed.** Detection continues; sweeps/payouts queue (by design, §1.2 A2). Page, check task health/KMS reachability; do **not** route signing anywhere else, ever; restore service, let queues drain; watch dwell SLO recovery; if KMS outage regional, invoke DR posture ⚠ define with LLD-B.
- **RB-05 Gas wallet depletion.** Runway alert; treasury initiates top-up (dual control §6.4) from treasury reserves to the per-chain gas wallet; if exchange withdrawal latency threatens runway < 1 day, apply sweep throttling (prioritize high-value payments) and status-page notice; post-incident: re-tune float targets + re-bill rates.
- **RB-06 TRON energy exhaustion.** Energy pool alert; options: delegate more from staked TRX, emergency stake (dual control), temporary burn-fallback (TRX fee burn — cost spike, bounded by policy), or queue TRON sweeps (`energy_provisioning` state holds, charter §2.7). Track burn spend; review stake sizing weekly.
- **RB-07 Webhook consumer outage.** Failure-streak alert on an endpoint; automatic: retries per charter §2.9 backoff to dead-letter ~3 days. Manual: merchant-requested pause (stops attempts, keeps queueing), then bulk **redelivery** from dashboard or `admin` after recovery; verify consumer dedupe on `Webhook-Id` before mass redelivery; for global outages (our side), drain dispatcher backlog with elevated concurrency and post status incident.
- **RB-08 Suspected key compromise.** Scope first: merchant credential (rotate keys/secrets, revoke sessions, risk-hold per §3.5) vs platform keys. Platform: freeze `sweeper`/`payout` (sweeps queue), rotate per §2.3 (master-seed procedure: new plane, re-derive, sweep-to-new from old-plane addresses using still-trusted `signer` policy), forensic snapshot of `signer` host + KMS CloudTrail, verify audit chain, staff-credential sweep, disclosure assessment per §10; `signer` policy refusals or audit-chain mismatch route here as triage.
- **RB-09 Postgres failover drill.** Quarterly: trigger RDS multi-AZ failover in staging (and annually in production window); verify RPO ≤ 5 min (replay from WAL/backups), RTO ≤ 1 h, queue workers reconnect idempotently, no double-sweeps (idempotent sweep planning per LLD-B), audit-chain continuity; record timings in the drill log.
- **RB-10 Status-page comms templates.** Pre-approved templates: *Investigating* ("We are investigating <component> degradation; payments already on-chain are unaffected"), *Identified* (cause + scope + ETA), *Resolved* (duration, impact numbers, follow-up commitment). Rules: first post ≤ 15 min from SEV1 page; settlement-affecting incidents always name the chain component; no root-cause speculation in public posts; post-mortem for SEV1 within 5 business days (internal; public summary for money-path incidents).

---

## 10. Compliance hooks & legal surface (process pointers — not legal advice)

1. **Publish before onboarding.** ToS, Privacy Policy, and AUP exist and are linked from footer + signup **before** the first user registers; acceptance is versioned and recorded (§3.1). Cryptrum collected KYC documents while its ToS/privacy links 404'd and no AUP existed anywhere (teardown §10, §13 Avoid) — contractual and PDPA/GDPR exposure plus an instant diligence failure. Gate: the signup route refuses to deploy if the three documents' published versions are missing (config assertion).
2. **Data protection (PDPA/GDPR).** Data map and retention schedule live in LLD-D (pointer; charter §5.4 — D owns data lifecycle); this document contributes: PII minimization (KYB docs stay at the IDV vendor, §1.2 A8), log redaction (§8.4), DSR handling (export/delete workflows — export rides §4 row 20 machinery; deletion per LLD-D retention exceptions for ledger/audit data ⚠ counsel on retention vs erasure conflict), breach-notification runbook pointer (RB catalogue, with counsel-set clocks).
3. **Prohibited industries.** Published list inside the AUP; enforcement points: KYB stage (declared industry + project URL review → reject) and **ongoing** (periodic URL re-check, payment-pattern review, risk queue §6.5); discovery → suspension (dual control) with documented notice. The teardown notes Cryptrum marketed explicitly to iGaming with no AUP at all (§2/§10) — the combination this list exists to prevent.
4. **Sanctions/screening.** MVP: entity + director/UBO watchlist screening via the IDV vendor at KYB, re-screened on vendor-pushed list updates ⚠ verify vendor capability. Phase-2 (dashed): transaction-level address screening via the §1.3 vendor stub, wired at `confirmator` with hold semantics. SAR-escalation internal process per §1.3 — triage, compliance decision log, counsel/MLRO filing path (**MLRO/SAR owner: GD-55** — owner to be named by the operator, needed by Q2; non-blocking for code), no tipping-off.
5. **Licensing & custody posture.** The charter pins **disclosed short-dwell custody** (§2.1): deposit keys are platform-held, dwell is a published SLO, and there is no key-export endpoint. The compliance consequences: maintain a jurisdiction/licensing checklist with counsel (for a Malaysian-style analysis, the teardown's §10.6 questions — whether platform-keyed routing is regulated "safekeeping" — are exactly the template); **keep marketing honest**: never the word "non-custodial" for the custodial rail (teardown §13 Avoid: "mislabeled custody is worse than disclosed custody"); publish a custody-disclosure page (who holds what, for how long, the dwell SLO, what happens on insolvency ⚠ counsel) — the phase-2 xpub watch-only tier is the only thing allowed to carry the non-custodial label.
6. **Trust surface.** security.txt on all public hosts; vulnerability-disclosure policy (scope, safe-harbor wording ⚠ counsel) and a security contact; CT-log monitoring for our domains + lookalikes (§1.2 A12); SPF/DKIM/single DMARC `p=reject` after ramp (charter §2.13). Each is a line-item answer to a teardown §10/§11 absence (no security.txt, no security page, 3× DMARC p=none, no status page).

---

## 11. Open decisions

1. **`aud_` ID prefix** — ~~register in the charter prefix list (Agent F)~~ **Resolved 2026-10-05:** registered in DESIGN.md §IV.3.
2. **Destination lock (opt-in freeze):** merchant can lock payout destinations entirely; unlock requires support verification + dual-control staff action. Recommend yes (cheap, high leverage for high-value merchants) — confirm UX cost.
3. **Cooldown emergency override:** allow a dual-control staff override of the 24 h activation for verified merchants (e.g., compromised old destination)? Recommend yes with superadmin approval + mandatory incident note; else the merchant is stuck sweeping to a known-bad address or holding.
4. **Staff IdP choice** (Okta-class vs Google Workspace) — procurement; hardware-key enforcement is non-negotiable either way.
5. **Audit hash-chain + WORM anchoring at MVP** — recommended but flagged optional (§7.3); decide before GA.
6. **Breached-password check (HIBP k-anonymity)** at signup/change — external call privacy tradeoff.
7. **IDV vendor selection** + whether ongoing watchlist re-screening rides the IDV contract at MVP or waits for the phase-2 screening vendor.
8. **Session lifetimes** — proposed 60 min/12 h (merchant) and 15 min/8 h (staff); ratify.
9. **Sweep-dwell SLO numbers** (§8.2) — **Resolved 2026-10-05 (CR-01):** the canonical NFR-5 chain-tiered table (DESIGN.md Part I §1.3), including the Ethereum two-lane carve-out, is adopted in §8.2; residual L1 gas-spike threshold tuning = GD-18.
10. **Rolling-cap breach behavior** — flag-only vs pause new payment-intent creation at N× plan cap (risk hard-cap); interacts with LLD-C API error semantics.
11. **`admin` network exposure** — VPN-only vs IdP-proxy + IP allowlist.
12. **Anti-automation on auth endpoints** — progressive delays only, vs adding Turnstile-class challenge (third-party script on an otherwise clean origin).
13. **On-call tooling** (PagerDuty-class) — procurement.
14. **Undo-link blast radius** — current design (§3.5): disable binding + revoke all sessions + risk-hold with queued sweeps. Confirm the hold's merchant-comms wording and release SLA.
15. **Checkout `frame-ancestors`** — `'none'` at MVP; revisit for embedded/POS mode (phase-2) with per-merchant allowlist.

---
*End of LLD-E. Contracts frozen here: session/auth (§3.4), step-up + destination lifecycle (§3.5), RBAC matrix + scopes (§4), audit taxonomy (§7.2), SLO/alert definitions (§8.2–8.3). Reference them verbatim; Agent F consolidates §11 into the open-decisions register.*
