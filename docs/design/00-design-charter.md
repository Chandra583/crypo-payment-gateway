# Design Charter — "Gateway" (working name)

Run date: 2026-10-01. Orchestrator: Claude (Fable 5). This charter is **binding** on every design agent. It pins the decisions that must be consistent across all documents. Do not re-open a pinned decision; if you disagree, keep the pinned choice in the main design and record your alternative in a clearly-marked "Design note — alternative considered" box.

## 0. Mission & grounding

Produce the High-Level Design (HLD) and Low-Level Design (LLD), with architecture diagrams, for the operator's own crypto payment gateway. The design implements the **build-equivalent specification** in `../cryptrum/synthesis-final.md` §12, applies every §13 Adopt/Adapt/Avoid verdict, and deliberately corrects the flaws the Cryptrum teardown evidenced (no key export, no pooled custodial fee balance, no secrets in bundles, docs + sandbox + ToS from day one). Where a design choice traces to teardown evidence, cite the section (e.g., "per §13 Adopt: step-up re-auth").

This is a **design run**, not a research run: no web research is required or expected. Design from this charter + the teardown document + sound engineering knowledge. Mark anything you are unsure of as `⚠ verify at implementation` rather than inventing a certainty.

## 1. Product scope

**MVP (design in full detail):**
1. Payment acceptance: payment intents, hosted checkout, payment links, invoices; per-payer deposit addresses; fiat-pegged quoting with expiry; under/over-payment handling.
2. Detection & settlement: multi-EVM + TRON detection, confirmation policy engine, **direct sweep** to merchant payout address, merchant gas re-billing.
3. Server-to-server API (OpenAPI-first) + webhooks (contract pinned below) + sandbox on testnets.
4. Merchant dashboard: onboarding + KYB, apps/API keys, payments/payouts views, RBAC, 2FA, audit log.
5. Billing: subscription plans + daily-count metering + hybrid value cap + overage accrual; collection via fiat PSP or per-invoice stablecoin addresses (never a pooled custodial balance).
6. WooCommerce plugin (reference integration, published source).
7. Ops: observability, status page, admin console (separate origin), runbooks.

**Phase-2 (design at architecture level, dashed in diagrams):** mass payouts/batching with maker-checker; POS mode of checkout; Shopify app; merchant-xpub **watch-only non-custodial tier**; additional chains.

**Out of scope (interface stubs only, one paragraph each):** swap module, card program, standalone wallet product — per §12 these are separate licensed businesses/partner integrations, not gateway features.

## 2. Pinned architecture decisions

1. **Custody stance (per §13.1):** *disclosed short-dwell custody.* Deposit keys are platform-held (HD-derived, signer-isolated); sweeps are **Option B direct sweep** — deposit address → merchant payout address in one hop; gas is fronted from per-chain operator gas wallets and re-billed at cost to the merchant's fee ledger. Dwell time is a published SLO. There is **no private-key export endpoint, ever** (§13 Avoid). Phase-2 adds the xpub watch-only tier as the true non-custodial option.
2. **Chains at launch:** Ethereum, BNB Smart Chain, Polygon PoS, Arbitrum One, OP Mainnet, Base + TRON. Assets: native coin + USDT + USDC per chain where they exist (canonical contract addresses resolved at implementation). Sandbox testnets: Sepolia, BSC Testnet, Polygon Amoy, Arbitrum Sepolia, OP Sepolia, Base Sepolia, TRON Nile.
3. **Address derivation:** one BIP-32 master per environment, two planes — coin 60 (same deposit address across all EVM chains) and coin 195 (TRON). One fresh child per payment; address reuse policy: never reuse across merchants; per-merchant re-use only after terminal state + cooldown (LLD-B details).
4. **Stack:** TypeScript monorepo (pnpm + Turborepo), Node 22 LTS. NestJS for HTTP services; BullMQ workers on Redis 7; PostgreSQL 16 as single source of truth (double-entry ledger tables); viem (EVM) + TronWeb 6 (TRON) behind a thin `chain-adapter` layer; two managed RPC vendors per chain with health-checked failover; Next.js 15 for `dashboard` and `checkout`; OpenAPI 3.1 spec is the API source of truth.
5. **Service decomposition (canonical names — use verbatim):** `api` (public REST), `checkout` (payer web, pay.<domain>), `dashboard` (merchant web, app.<domain>), `admin` (staff console, separate origin + SSO, internal-only), `watcher-evm` (one deployment per chain), `watcher-tron`, `confirmator` (confirmation policy engine), `sweeper` (gas top-up + collect orchestration), `payout` (single + batch sends), `signer` (isolated signing service), `webhook-dispatcher`, `billing` (plans, metering, ledger), `pricing` (fiat quotes), plus `postgres`, `redis` as shared infra.
6. **Signer isolation (per §12 reference architecture):** `signer` is the only service that touches key material: envelope-encrypted master seed(s) under AWS KMS, decrypted only in-process, HD derivation in-service, allow-listed operation types (derive-address, sign-sweep, sign-payout, sign-gas-topup) with policy checks (destination must equal registered merchant payout address for sweeps), mTLS + allowlisted callers, append-only signing audit log, no outbound internet.
7. **Canonical payment state machine (everyone uses these states verbatim):**
   `created → pending → detected → confirming → confirmed → sweeping → settled`, with branch states `underpaid`, `overpaid` (resolution sub-flow), `expired`, `failed`. TRON sweep inserts `energy_provisioning` between `confirmed` and `sweeping`. Payout states: `created → approved → queued → signed → broadcast → confirming → confirmed | failed` (approval = maker-checker, optional per merchant). Mirror Cryptrum's numeric-enum + human-label pattern (§13 Adopt) but with these names.
8. **Confirmation policy (defaults; `confirmator` config owns exact values):** Ethereum: `finalized` tag (fallback 12 blocks provisional); BSC: 15 blocks (fast-finality aware); Polygon: milestone-finalized; Arbitrum/OP/Base: `safe` + L1 inclusion; TRON: 19 blocks solidified. Provisional vs final credit distinction is first-class (payment shows `confirming (n/N)`).
9. **Webhook contract (pinned verbatim from §12):** events `payment.created|detected|confirmed|completed|underpaid|overpaid|expired|failed`, `payout.created|sent|confirmed|failed`, `batch.completed`; HMAC-SHA256 over raw body with per-endpoint secret; headers `Webhook-Id` (ULID), `Webhook-Timestamp`, `Webhook-Signature: v1=<hex>`; ±5 min replay tolerance; retry backoff 1m, 5m, 30m, 2h, 6h, 24h → dead-letter at ~3 days; dashboard redelivery; multiple endpoints per app; consumer dedupe on `Webhook-Id`.
10. **Public API conventions:** host `api.<domain>`, path-versioned `/v1`; auth = key pair (public `pk_…` id + secret) with HMAC request signing (timestamp + method + path + body hash; ±5 min window); `Idempotency-Key` honored on all POSTs (24h window); cursor pagination; RFC 9457 `application/problem+json` errors with stable `type` codes; per-key rate limits; sandbox = same API surface, `pk_test_…` keys route to testnets.
11. **IDs & money:** ULIDs with typed prefixes: `mer_`, `app_`, `pay_`, `inv_`, `link_`, `addr_`, `tx_`, `po_` (payout), `batch_`, `wh_` (endpoint), `evt_` (event), `led_` (ledger entry), `sub_`, `cred_`. Money stored as integer base units (`NUMERIC(78,0)`) + asset-decimals reference table; fiat in minor units; display rounding is presentation-only. Binding consolidated ID-prefix registry: DESIGN.md §IV.3 (addendum).
12. **Billing (per §13.1):** metering unit = **one settled inbound payment** (published definition); Redis atomic daily counters + durable Postgres rollups; hybrid cap: plan includes N payments/day AND per-payment value ceiling (e.g., $5k; above ceiling → small bp fee); overage accrues to the double-entry fee ledger; collection via Stripe (fiat) or a unique stablecoin address per invoice; dunning → suspension; prepaid credits optional. No fee deduction from payment flow at MVP.
13. **Security baseline (per §13 Avoid list):** HttpOnly/SameSite session cookies (no JS-readable tokens); TOTP 2FA with locally rendered QR; RBAC roles `owner, admin, finance, developer, viewer`; step-up TOTP on payout-address and webhook-secret mutations and on key reveals; support access = consented, banner-disclosed, fully-audited "view-as"; no secrets in client bundles (enforced by CI scanning); `admin` on its own origin behind SSO + hardware keys; append-only audit log; SPF/DKIM/single DMARC enforced.
14. **Deployment baseline (reference, AWS):** ECS Fargate services; RDS Postgres multi-AZ; ElastiCache Redis; CloudFront + WAF in front of `checkout`/`dashboard`/`api`; `signer` in private subnet, no NAT egress except KMS VPC endpoint; Terraform IaC; GitHub Actions CI/CD; OpenTelemetry → managed Grafana stack (or CloudWatch) + Sentry; BetterStack-class public status page.
15. **NFR targets (MVP):** 10k payments/day sustained, 20 rps API burst; checkout status latency ≤5s (SSE with polling fallback); 99.9% availability target with published status; RPO ≤5 min, RTO ≤1h; full auditability of money-moving actions; horizontal scale by adding watcher/worker instances per chain.

## 3. Diagram conventions

Mermaid only. Quote any label containing spaces/parentheses. Dashed boxes (`style X stroke-dasharray: 5 5`) = phase-2 / optional / external-partner components. Every diagram is followed by a numbered notes list keyed to node IDs. Use C4 vocabulary loosely: context (L1), container (L2), component (L3), plus sequence diagrams, state machines (`stateDiagram-v2`), and ERD (`erDiagram`).

## 4. Role assignments & outputs

All files in this `gateway-design/` directory. Each agent reads this charter + the named sections of `../cryptrum/synthesis-final.md`.

| Agent | Role | Owns | Output |
|---|---|---|---|
| A | Staff Architect (HLD) | Context/container/deployment views, trust zones, scaling & reliability, tech-choice rationale, phase plan | `01-hld.md` |
| B | Blockchain Infrastructure Engineer (LLD) | Watchers, confirmator, sweeper, signer, gas/energy management, derivation, reorg handling, RPC abstraction | `02-lld-chain.md` |
| C | Payments API & Integrations Engineer (LLD) | Public API spec, checkout/links/invoices/POS, webhook delivery system, plugin architecture, sandbox | `03-lld-api-integrations.md` |
| D | Data & Billing Engineer (LLD) | Full ERD + DDL sketches, ledger design, metering/billing engine, queue topology, caching, data lifecycle | `04-lld-data-billing.md` |
| E | Security, Dashboard & Ops Engineer (LLD) | Threat model, key-management zones, authN/RBAC/step-up flows, dashboard IA, admin console, observability, runbooks, compliance hooks | `05-lld-security-dashboard-ops.md` |
| F | Design Synthesizer | Merge into standalone `DESIGN.md` (HLD part + LLD part + implementation plan + open-decisions register + diagram index) | `DESIGN.md` |
| — | *Footnote (2026-10-05):* post-review patch wave | Binding corrections P-01…P-14 per `FIX-PLAN.md`, applied in-text across the outputs above by fix agents FX1–FX4 (amendment logs in each patched file) | `FIX-PLAN.md` |

## 5. Consistency rules

1. Use the canonical service names, state names, event names, ID prefixes, and role names **verbatim**.
2. Do not redesign another agent's area; reference it ("see LLD-B §…" style) — Agent F resolves overlaps.
3. Every section that implements a teardown lesson cites it (§12/§13/§10 of `synthesis-final.md`).
4. Interfaces between areas are defined by the owning agent: B owns the signer API + chain-event schema; C owns public API + webhook payloads; D owns table names; E owns auth/session contracts. Consumers reference, not reinvent.
5. Open questions go in a per-file "Open decisions" list (Agent F consolidates into the register).
