# THREAT_MODEL — Gateway

**Purpose:** the ranked asset model, STRIDE controls, abuse cases, payment-specific threats — merged (per 02-bootstrap §14) with the AI/agent-plane threats the operator's draft demanded. Every row names a designed mitigation or a GD item; nothing is invented here.

**Sources (authoritative):** `docs/design/05-lld-security-dashboard-ops.md` §1 (assets §1.1, STRIDE §1.2, abuse cases §1.3, payment-specific §1.4); `docs/design/DESIGN.md` II.5.1; `docs/design/bootstrap/02-project-bootstrap.md` §14 (merge mandate), §15 (AI rules); `docs/design/bootstrap/01-stack-and-workflow.md` A.3 (agent-safety rules); 05-lld §2.4 (CI gates).

**Supersession:** This doc summarizes; docs/design/ governs until an explicit supersession note appears here.

## Ranked assets A1–A12 (05-lld §1.1; full STRIDE rows §1.2)

**A1 master seeds** (KMS-wrapped, signer-only, no export op; residual = signer host memory scraping, accepted at MVP — HSM/MPC upgrade = GD-13) · **A2 signer policy** (enforced *inside* the signer from Postgres-fed snapshots; refusal = SEV1) · **A3 gas wallets** (bounded float; outflows restricted per I-5; no withdrawal op — CR-17) · **A4 payout bindings — the #1 merchant-side target** (step-up + 24 h cooldown + all-admin notice + 7-day undo + first-use notice + signer enforcement + zero API surface; residual = email+TOTP attacker waiting out cooldown → GD-14) · **A5 API secrets** (scopes, IP allowlist, ±5 min HMAC window, one-time display; can never move funds) · **A6 webhook secrets** (forged `payment.completed`; per-endpoint secrets, replay window, step-up reveal, overlap rotation) · **A7 sessions** (`__Host-` HttpOnly cookies, hash-at-rest, rotation, step-up gate) · **A8 KYB PII** (lives at the IDV vendor; we store refs + decision ⚠ vendor contract) · **A9 staff access** (SSO + hardware keys, tiers, dual control, consented view-as) · **A10 audit integrity** (append-only + hash chain + WORM anchors) · **A11 ledger integrity** (double-entry invariants + reconciliation) · **A12 email domain** (SPF + DKIM + **single** DMARC ramped to `p=reject`).

Full threat → control → residual table: 05-lld §1.2 — transcribe rows into implementation tickets, do not re-derive.

## Payment-specific threats (05-lld §1.4)

1. **Payout-address swap** — the control stack of `docs/ADMIN_SECURITY.md`; everything else exists to protect this flow and the keys. 2. **Webhook spoofing** — `docs/WEBHOOK_SECURITY.md`. 3. **Deposit-address substitution** — addresses rendered only by our origin or the authenticated API; plugin fetches server-side; QR rendered locally; signed payment requests ⚠ future hardening. 4. **API-key exfiltration** — A5 controls + no destination surface. 5. **Insider risk** — dual control, consented view-as, tiers, audit hash chain, no standing prod DB access (break-glass logged + alerting).

## Abuse cases (05-lld §1.3 — the T §13.1 problem: flat-fee + no payer KYC is laundering-shaped absent controls)

KYB mandatory before live keys (hard server-side gate — DoD 10) · structuring → hybrid value cap + rolling 24 h/30 d caps + velocity flags → risk queue (GD-47) · fronting → declared industry/URL re-checks + AUP anti-aggregation clause · illicit-origin deposits → MVP: IDV entity/watchlist screening; phase-2: address-screening vendor hook at `confirmator` with hold semantics (dashed) · payout fan-out → phase-2 ships only with maker-checker + screening + batch caps · prohibited industries → published AUP, reject at KYB, dual-control suspension on discovery · SAR escalation → review queue → decision log → counsel/MLRO filing, no tipping-off (**MLRO owner = GD-55**). ToS/Privacy/AUP published before onboarding; acceptance versioned (`tos_acceptances`); signup refuses to deploy without them.

## AI / agent-plane threats (02-bootstrap §14 mandate — rows the draft adds; mitigations per §15 + 05-lld §2.4 + 01-stack A.3)

| Threat | Mitigation (authority) |
|---|---|
| Prompt injection via repository content (docs, code comments, fixtures steering an agent) | Binding instruction hierarchy (CLAUDE.md → RULES.md → design; 02 §41); agents never hold prod credentials so injected instructions cannot reach money (02 §15); human review on migrations/signer-policy/CI changes (CODEOWNERS); A.3 R1–R8 restated in RULES.md §10 |
| Malicious/compromised MCP server or tool | Tool audit gate before install (01-stack A.0–A.2, 9-point); registry record in `docs/CLAUDE_CODE_STACK.md`; no MCP may reach `signer`, KMS, prod secrets, or mainnet broadcast paths (02 §15/§31); MCP never a production dependency |
| Agent permission abuse (destructive commands, weakening gates) | Agents may never weaken CI gates (A.3-R4); never disable tests to go green (02 §15); never modify security policy without review; production restrictions in `.claude/rules/production.md` |
| Malicious npm package / supply chain | Lockfile-only installs + dependency/supply-chain audit gate (05-lld §2.4 gate 2; `docs/DEPENDENCY_POLICY.md`); Renovate cadence; Socket-class scanner |
| Compromised CI/CD | GitHub Actions OIDC (no long-lived cloud keys); IaC scan + CODEOWNERS second review on signer-subnet rules (gate 6); secret scanning over diffs + history (gate 1) |
| Malicious PR (human or agent) | Blocking gates 1–6 (secret, deps, SAST, bundle scan, headers/CSP, IaC); CODEOWNERS on signer/migrations/ledger paths; payment-risk review step 17 (02 §33) |
| Secrets reaching agents/bundles | Agent-reachable credentials testnet-only; no `sk_live_`/`whsec_` prod values/prod DB creds to agents (02 §15); post-build bundle scanner (gate 4 — the Cryptrum E13 lesson) |

## Repo-operational notes

- Every THREAT row's mitigation must cite its design section or GD item; new threats get a GD row first (02 §40).
- Verification hooks: DoD 4 (signer red-team), 10 (KYB gate), 11 (destination e2e), 13 (audit coverage), 19 (pen test); `/security-review` pass over governance + CI config at P0.T16.
- Open items: GD-14/15 (destination hardening), GD-44 (WORM anchoring), GD-45 (HIBP), GD-47 (rolling caps), GD-49 (anti-automation), GD-55 (MLRO). Live register: `docs/DECISION_LOG.md`.
