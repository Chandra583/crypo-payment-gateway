# DESIGN.md — "Gateway" Master Design Document

Agent F (Design Synthesizer). Date 2026-10-01. This is the **standalone master design** for the operator's own crypto payment gateway ("Gateway", working name). It merges the five role documents produced under the binding `00-design-charter.md`, resolves every cross-document conflict found (Appendix A), and consolidates all open decisions (Part IV). A new engineer can build from this document; the per-role files remain as deep-dive appendices and are referenced by file + section wherever full DDL, endpoint schemas, or runbook text lives.

Grounding: the design implements the build-equivalent specification of the Cryptrum teardown (`../cryptrum/synthesis-final.md`, cited as "T §n") — every §13 Adopt/Adapt/Avoid verdict is applied, and the flaws the teardown evidenced are structurally prevented (no key export, no pooled custodial fee balance, no secrets in bundles, docs + sandbox + ToS from day one). Statements marked `⚠ verify at implementation` are consolidated in Part IV §2.

## Amendment log (2026-10-05)

Post-review patch wave per `FIX-PLAN.md` (binding; build-readiness reviews R1 core money path, R2 integrator surface, R3 data/security/plan). Applied in this document: **P-01** (`sweeps.finality` settlement seam — II.1, II.4.7), **P-02** (20-slug error catalog + suspension-distinction table — II.2.4), **P-03** (job-id scheme — II.1, II.4.7), **P-04** (EVM finality conveyance + topic-chunk cap — II.1.2), **P-05** (`chain_nonces.max_observed_pending` + NonceObservation response — II.1.7), **P-06** (signer refusal-code enum — II.1.7), **P-07** (`chain_policy` — II.1.3/II.1.5, II.4.1), **P-08** (`staff_users`/`staff_sessions`, `sta_`/`sts_` — II.5, IV.3), **P-09** (invoice number / metadata-filter / RateLimit-header pins — II.2), **P-10** (HMAC debug endpoint — II.2.7), **P-11** (simulate response — II.2.7), **P-12** (GD-55/56/57 — IV.1), **P-13** (plan amendments — Part III, mirrored in 01-hld), **P-14** (registry recount + retention rows — II.4). One-line rationale per patch: **Appendix B**. The CR back-ports into 02/03/04/05 are now applied in-text (Appendix A, dated note). Part II.3's envelope/headers/retry-ladder text was verified correct and left unchanged.

**Senior review (bootstrap wave, 2026-10-05):** three micro-edits in this file — (1) `expiry_reason` literal aligned package-wide to 03-lld §2.1's `window_elapsed` (04-lld DDL fixed; note appended to the Appendix B V-wave bullet); (2) **GD-59** (price-feed vendor selection) minted in IV.1, register now 59 open / 65 total; (3) one clarifying parenthetical on II.1.7's SignPayout caller note (MVP single-send lane vs phase-2 batch wiring, per I.6 note 7). Nothing else changed.

---

# Part 0 — Overview

## 0.1 What we are building

Gateway is a crypto payment gateway run by the operator as its own product: merchants integrate a server-to-server REST API (`/v1`), payment links, hosted checkout, invoices, and a published WooCommerce plugin; payers pay native coin, USDT, or USDC on six EVM chains (Ethereum, BNB Smart Chain, Polygon PoS, Arbitrum One, OP Mainnet, Base) and TRON. The platform detects deposits with its own watchers, applies a per-chain confirmation policy, and **sweeps funds directly to the merchant's registered payout address in one hop**, re-billing gas at cost. Billing is subscription + daily-count metering with a hybrid value cap, collected via Stripe or per-invoice stablecoin addresses — never a pooled custodial balance (T §13.1). MVP target: ~2 engineers × 5–7 months; 10k settled payments/day sustained; 99.9% availability on API/checkout.

## 0.2 The one architectural idea

**Disclosed short-dwell custody with direct sweep — honesty as architecture.** The teardown's central finding is that Cryptrum markets "non-custodial, no intermediary" while the platform demonstrably generates and holds every key and routes funds through platform wallets (T §5 H1b; T §13 Avoid). Gateway takes the opposite posture: we *say* we hold deposit keys, we make the custody window as short and as legible as possible (deposit address → merchant payout address, one hop, **published per-chain dwell-time SLO** — resolved in Part I §1.3), and we structurally prevent the evidenced failure modes: no private-key export endpoint ever (T §13 Avoid E5), no pooled fee balance (T §13.1), no secrets in client bundles (T §10 C10), no staff panel co-hosted on the API origin (T §4/§11). Everything money-moving is an explicit, replayable state machine over PostgreSQL (double-entry ledger, single source of truth); exactly one service (`signer`) touches key material, in a no-egress subnet, with policy checks at the signature boundary. Docs, testnet sandbox, status page, and ToS are launch features, because their absence is precisely what makes the teardown subject un-integratable and un-diligence-able (T §8, §11, §12). Architecture and marketing agree by construction — "the real lesson of this analysis" (T §13.1).

## 0.3 Reading guide

- **Part I** — the HLD: goals, requirements, NFRs (with the **resolved dwell-SLO table**), principles, the three C4 views, scaling/failure model, tech rationale, phase plan.
- **Part II** — the LLD by subsystem: chain (II.1), public API & checkout (II.2), webhooks (II.3), data & ledger (II.4), security/dashboard/ops (II.5), integrations (II.6). Frozen interfaces are reproduced verbatim from their owners.
- **Part III** — implementation plan: dependency-ordered quarters, MVP definition of done, test strategy, team split.
- **Part IV** — registers: consolidated open decisions, the ⚠ verify list, the **ID-prefix registry (charter addendum)**, diagram index, glossary.
- **Appendix A** — every cross-document conflict found, who won, and why (including the dwell-SLO rationale).

Canonical vocabulary (services, states, events, IDs, roles) is used verbatim throughout per charter §5.1; the glossary (Part IV §5) is the single lookup.

## 0.4 Document map — where the deep detail lives

| File | Owner (charter §5.4 interfaces) | Deep detail kept there |
|---|---|---|
| `00-design-charter.md` | Orchestrator — **binding** | All pinned decisions §2.1–§2.15; role assignments; consistency rules |
| `01-hld.md` (A) | Context/container/deployment, trust zones, NFRs, tech rationale, risks R-1…R-10 | Full requirement bullets; zone/data-classification table; 99.9% inclusion rules |
| `02-lld-chain.md` (B) | **signer API, chain-event schema, chain-adapter interface, nonce contract** | Full `ChainAdapter` TS interface (§1.2); RPC pool mechanics (§1.3); watcher scan math (§2); reorg procedure (§4.4); derivation + reuse (§5); sweeper funding math (§6.3); energy math (§8.3); signer key ceremony (§9.3); invariants I-1…I-12 (§11) |
| `03-lld-api-integrations.md` (C) | **Public API, webhook contract & payloads, checkout session, plugin contract** | Full resource schemas (§2); idempotency semantics (§3); error catalog (§4.3); checkout LLD (§5); webhook delivery LLD (§6); sandbox (§7); Woo plugin class map (§8); docs toolchain (§10) |
| `04-lld-data-billing.md` (D) | **Table registry, DDL, ledger accounts + posting rules, queue names, counter keys** | Full ERDs + DDL (§1–2); posting rules R1–R9 (§3.3); metering engine (§4); queue topology (§5); caching (§6); retention/backup/migrations (§7) |
| `05-lld-security-dashboard-ops.md` (E) | **Session/auth contract, step-up + destination lifecycle, RBAC matrix, audit taxonomy, SLO/alert definitions** | Threat model (§1); key zones + rotation (§2); auth flows (§3); RBAC (§4); dashboard IA (§5); admin console (§6); audit (§7); observability (§8); runbooks RB-01…RB-10 (§9); compliance (§10) |

---

# Part I — High-Level Design

## 1.1 Goals and non-goals

**Goals (MVP, charter §1):**
1. Accept crypto payments with clean attribution: one fresh deposit address per payment (T §13 Adopt).
2. Settle by **direct sweep** to the merchant's own wallet under a published dwell SLO (T §13 Adopt, made true).
3. Be integratable in an afternoon: OpenAPI-first `/v1`, signed webhooks, testnet sandbox, published WooCommerce plugin source, public docs (T §8 is the anti-model).
4. Run a merchant dashboard with real RBAC, TOTP 2FA, step-up re-auth, vendor KYB, and consented audited "view-as" (contrast silent `/login-as-user`, T E28).
5. Bill subscription + metered daily count + hybrid value cap, marketed as **commission-capped**, never "zero fees" (T §13.1).
6. Operate honestly: status page, observability, runbooks, `admin` on its own origin, ToS/privacy/AUP live before the first merchant.

**Non-goals (interface stubs only, charter §1):**
- **Swap module — stub.** No quoting, holding, or executing conversions at MVP or Phase 2; every venue option except user-keyed DEX execution creates a principal book and exchange-class licensing (T §6d, §12). Reserved: `/v1/swap-quotes`, `/v1/swaps` return RFC 9457 `not_implemented`; spread must be disclosed on any future quote object.
- **Card program — stub.** Separate licensed business (program manager + issuer-processor + BIN sponsor, 6–12 months partner lead, T §6e). Reserved: `card.*` webhook namespace; nothing else designed.
- **Standalone wallet — stub.** No consumer wallet; `checkout` links to third-party wallets via standard URI schemes/QR only. If ever built: client-side keys only, KDF-derived encrypted backups, server stores nothing that can spend (T §12; the anti-pattern is Cryptrum's server accounts + bundle AES constant, T C10).

**Phase-2 (architecture level, dashed in diagrams):** mass payouts/batching with maker-checker; POS mode of `checkout`; Shopify app; merchant-xpub **watch-only non-custodial tier**; additional chains as config.

## 1.2 Functional requirements (condensed; full bullets in 01-hld.md §3.1)

| Module | Requirements (traceable to charter §1) |
|---|---|
| FR-PA Payment acceptance | Intents with fiat-pegged quoting + expiry and a fresh `addr_` per payment; hosted checkout at `pay.<domain>` (local QR, countdown, SSE status ≤5 s); payment links (`link_`) + invoices (`inv_`); under/over-payment as first-class branch states with resolution sub-flow; canonical state machine verbatim (charter §2.7) |
| FR-DS Detection & settlement | `watcher-evm` ×6 + `watcher-tron` over dual health-checked RPC vendors; `confirmator` with per-chain policy and provisional-vs-final credit (`confirming (n/N)`); `sweeper` Option-B direct sweep with operator gas fronting re-billed at cost; TRON energy manager with explicit `energy_provisioning` state; reorg-safe cursors and replay |
| FR-API API, webhooks, sandbox | OpenAPI 3.1 source of truth; HMAC-signed requests; `Idempotency-Key` on POSTs; cursor pagination; RFC 9457 errors; webhook contract verbatim per charter §2.9; sandbox = same surface, `pk_test_` keys → 7 testnets |
| FR-DB Dashboard | Onboarding + KYB via IDV vendor; apps + scoped one-time-shown keys + optional IP allowlist (T E10); payments/payouts views, exports, fee-ledger + gas re-billing transparency; RBAC `owner/admin/finance/developer/viewer`, TOTP 2FA, step-up, append-only audit, consented view-as |
| FR-BL Billing | Published metering unit = **one settled inbound payment**; Redis atomic daily counters + Postgres rollups; hybrid cap (N/day AND per-payment value ceiling, bp fee above); overage to the double-entry fee ledger; collection Stripe or per-invoice stablecoin address; dunning → suspension; **no pooled balance, no fee deduction from the payment flow** |
| FR-PL WooCommerce plugin | Reference integration, published source on WP.org + GitHub (order → intent; webhook → order state) |
| FR-OPS Ops | OTel + Sentry; public status page with per-chain components; `admin` on separate origin behind SSO + hardware keys; runbooks for §1.7 failure modes |
| FR-P2 Phase-2 | Batch payouts + maker-checker; POS; Shopify; xpub watch-only tier; chains-as-config |

## 1.3 Non-functional requirements (charter §2.15 made measurable)

| # | NFR | Measurable statement |
|---|---|---|
| NFR-1 | Throughput | 10k settled payments/day sustained (≈0.12/s; design for 10× burst) without re-architecture; watcher cost is O(blocks), not O(payments) |
| NFR-2 | API latency | 20 rps burst per charter; p95 ≤300 ms reads / ≤500 ms writes (contractual floor; the tighter internal SLO targets of II.5 §8.2 — 250/400 ms — are operating margin, not a contradiction); 429 + `Retry-After` beyond per-key limits |
| NFR-3 | Checkout status latency | Payer-visible state change ≤5 s p95 (SSE push; 5 s polling fallback) |
| NFR-4 | Detection latency | 99% of qualifying deposits reach `detected` within 2 block intervals of inclusion while ≥1 RPC vendor per chain is healthy |
| NFR-5 | **Dwell SLO (published)** | **RESOLVED — the chain-tiered table below is the canonical NFR** (supersedes 01-hld NFR-5 and 05-lld §8.2 dwell row; rationale in Appendix A CR-01) |
| NFR-6 | Webhook delivery | First attempt ≤10 s p95 after state transition; retry ladder per charter §2.9; ≥99.5% of events delivered within 24 h to healthy endpoints (operational SLO: ≥99.5% within 5 min when the consumer is up — II.5 §8.2) |
| NFR-7 | Availability | 99.9% monthly on `api` + `checkout` (error budget ≈43.8 min/month), measured at the edge; published status page; inclusion/exclusion rules in 01-hld §9.5 |
| NFR-8 | Durability/recovery | RPO ≤5 min (RDS PITR + multi-AZ sync standby); RTO ≤1 h runbook-driven; ledger and audit rows append-only forever |
| NFR-9 | Auditability | Every money-moving action traceable to actor, request id, idempotency key, signer audit row, ledger entry pair, chain tx hash; per-group debits = credits |
| NFR-10 | Scale-out | Add a chain = one `watcher-evm` deployment + config; add capacity = worker concurrency on queue depth; no code change for either |
| NFR-11 | Security | No key material outside `signer` (no other service holds KMS decrypt grants on seed material); CI secret/bundle scanning; HttpOnly/SameSite sessions |
| NFR-12 | Sandbox parity | 100% of `/v1` endpoints and webhook events function identically under `pk_test_` keys on testnets |

### NFR-5 (resolved) — canonical sweep-dwell SLO

Measured **`confirmed → settled`** per payment per chain (TRON measurement includes `energy_provisioning`); published per chain monthly on the status/trust page; **p99 ≤ 2 × p95** on every tier; **universal hard cap: no sweep defers beyond 24 h** — at 24 h the sweep executes regardless of fee ratio (the published SLO outranks gas thrift; 02-lld §6.2 note 5).

| Tier | Chains | p50 | p95 | Carve-outs / basis |
|---|---|---|---|---|
| T1 — fast-final EVM | `bsc`, `polygon` | ≤ 5 min | ≤ 10 min | Sweep legs final in ~1–2 min (15 blocks / milestone); headroom covers fee bumps + queueing |
| T2 — L2 rollups | `arbitrum`, `optimism`, `base` | ≤ 10 min | ≤ 25 min | Bounded by `safe` (L1 batch-posting) lag on the **collect** leg, which `settled` waits for (02-lld §4.1/§6.2) |
| T3 — TRON | `tron` | ≤ 10 min | ≤ 30 min | Includes energy delegation wait (1 solidified conf), the 120 s delegation-timeout → burn-fallback path, and 19-block solidification of the collect tx |
| T4a — Ethereum L1, immediate lane | `eth`/`ethereum`, payments ≥ $25 **and** est. gas ≤ 10% of amount | ≤ 30 min | ≤ 60 min | Finality ≈ 13 min per leg basis; documented gas-spike exception (RB-03; threshold = GD-18) |
| T4b — Ethereum L1, batched lane | `eth`/`ethereum`, below $25 min-sweep or fee-ratio deferral | — | ≤ 8 h | Rides 4 batching windows/day with early release when baseFee ≤ 30-day p35 (02-lld §6.4); 24 h absolute cap |

What each source document said and why this table wins: 01-hld NFR-5 (p50 ≤15 / p95 ≤60 min all-EVM, TRON ≤90) was too coarse — it lumps Base with Ethereum L1; 05-lld §8.2 (p95 ≤10 min cheap chains, ≤30 min ETH L1, ≤20 min TRON) was per-chain but physically and economically unreachable: L2 `safe`-lag alone can exceed 10 min on the collect leg, and 02-lld's pinned ETH economics ($25 min-sweep + ≤10% fee-ratio gate + 4 batching windows/day, per A's risk R-3/OD-5) make a universal 30-min ETH target false for small payments by design. The resolution keeps E's per-chain ambition, corrects it with B's finality/economic mechanics, and publishes the L1 two-lane carve-out A anticipated. Full rationale: Appendix A CR-01.

**Value-tier note:** payments ≥ $50k USD-equivalent escalate the *confirmation* basis (02-lld §4.1), which lengthens time-to-`confirmed`, not dwell — the dwell clock starts at `confirmed` and is unaffected.

## 1.4 Architecture principles (01-hld §4, condensed)

1. **Custody honesty over custody theater** — hold deposit keys for a short, published window and say so everywhere (T §13.1).
2. **No key material outside the signer — and no export path, ever** (T §13 Avoid E5).
3. **Postgres is the source of truth; the chain is the source of events** — chain facts are ingested, never live-read in business logic; queues/caches are rebuildable projections.
4. **One EVM code path + one TRON path; chains are configuration** — two derivation planes, one watcher binary per chain, policy in config; coverage pages generate from the live method table (T §13 Avoid: stale chain curation).
5. **Blast-radius isolation by trust zone and origin** — `checkout`/`dashboard`/`api`/`admin` are separate origins; money-zone services unreachable from the edge (anti-pattern: T §4/§11 single Laravel host).
6. **Docs, sandbox, and status are features, not afterthoughts** (T §8, §11).
7. **Async by default on money paths; sync only at the edge** — every chain interaction is a queued job with an explicit state machine.
8. **Fail toward safety and visibility** — on ambiguity, hold state, alert, require explicit resolution; no state advances on partial information.
9. **Two of everything external; trust none singly** — dual RPC vendors, feed staleness ceilings, degradable PSP/email.
10. **Ship only what is marketed; market only what ships** — feature flags gate undone work out of docs and marketing (T §13 Avoid).

## 1.5 System context (C4-L1)

```mermaid
flowchart TB
    PAYER["Payer (pays in crypto; no account, no KYC)"]
    MERCHANT["Merchant (operator's customer)"]
    STORE["Merchant store / WooCommerce plugin (merchant's server)"]
    STAFF["Operator staff (support, finance, ops)"]

    GW["Gateway (this system): acceptance, detection, direct sweep, webhooks, dashboard, billing"]

    RPCA["RPC vendor A (per chain)"]
    RPCB["RPC vendor B (per chain)"]
    CHAINS["Blockchains: Ethereum, BSC, Polygon, Arbitrum, OP, Base, TRON (+7 testnets)"]
    PSP["Fiat PSP (Stripe)"]
    IDV["IDV / KYB vendor"]
    FEED["Price feed vendor"]
    MAIL["Transactional email provider"]
    STATUS["Hosted public status page"]

    PAYER -->|"hosted checkout (HTTPS, SSE)"| GW
    PAYER -->|"on-chain transfer to deposit address"| CHAINS
    MERCHANT -->|"dashboard (HTTPS)"| GW
    STORE -->|"server-to-server API /v1 (HMAC)"| GW
    GW -->|"signed webhooks (HMAC, retries)"| STORE
    STAFF -->|"admin console (separate origin, SSO + hardware keys)"| GW
    GW -->|"JSON-RPC reads + broadcasts"| RPCA
    GW -->|"JSON-RPC reads + broadcasts"| RPCB
    RPCA --- CHAINS
    RPCB --- CHAINS
    GW -->|"subscriptions, dunning"| PSP
    GW -->|"KYB checks, doc verification"| IDV
    GW -->|"fiat quotes (cached)"| FEED
    GW -->|"OTP, receipts, dunning (SPF/DKIM/DMARC enforced)"| MAIL
    GW -->|"component status push"| STATUS

    style RPCA stroke-dasharray: 5 5
    style RPCB stroke-dasharray: 5 5
    style PSP stroke-dasharray: 5 5
    style IDV stroke-dasharray: 5 5
    style FEED stroke-dasharray: 5 5
    style MAIL stroke-dasharray: 5 5
    style STATUS stroke-dasharray: 5 5
```

Notes (dashed = external partner per charter §3): **1 PAYER** never authenticates and is never KYC'd; touches only `checkout` and the chain. **2 STORE** is both API client and webhook consumer; plugin source is published. **3 RPCA/RPCB** — two managed vendors per chain, health-checked failover; vendor names `⚠ verify at implementation` (procurement, GD-05). **4 CHAINS** — six EVM + TRON; sandbox testnets per charter §2.2. **5 PSP** — Stripe for fiat subscription collection only, never in the crypto path. **6 IDV** — Sumsub/Onfido/Veriff-class (T §12), replacing inferred manual review (T §10). **7 FEED** — quoting input with staleness ceiling. **8 STATUS** — hosted outside our infrastructure so it survives our outages (T §11: status.cryptrum.com NXDOMAIN).

## 1.6 Container view (C4-L2) with trust zones

Canonical service names per charter §2.5, verbatim. Edge legend: `HTTP` = sync request/response; `queue` = async via BullMQ on `redis`; `SQL` = reads/writes on `postgres`; `mTLS` = mutual-TLS allow-listed internal call. Dashed = Phase-2 or external partner.

```mermaid
flowchart TB
    subgraph EDGEZ["Public edge zone (CloudFront + WAF)"]
        checkout["checkout - payer web, pay.domain (Next.js)"]
        dashboard["dashboard - merchant web, app.domain (Next.js)"]
        api["api - public REST /v1, api.domain (NestJS)"]
    end

    subgraph STAFFZ["Staff zone (separate origin, SSO + hardware keys)"]
        admin["admin - staff console (internal-only)"]
    end

    subgraph APPZ["App zone (private subnets)"]
        pricing["pricing - fiat quotes, feed cache"]
        billing["billing - plans, metering, fee ledger, collection"]
        webhookd["webhook-dispatcher - signed delivery + retry ladder"]
        confirmator["confirmator - confirmation policy engine"]
        watcherevm["watcher-evm x6 - one deployment per EVM chain"]
        watchertron["watcher-tron - TRON detection"]
        sweeper["sweeper - gas top-up + direct-sweep orchestration"]
        payout["payout - single sends MVP (refunds); batch Phase-2"]
    end

    subgraph MONEYZ["Money zone (no egress except KMS endpoint)"]
        signer["signer - sole key custodian: deposit planes + gas wallets"]
    end

    subgraph DATAZ["Data zone"]
        postgres[("postgres - RDS 16, source of truth, double-entry ledger")]
        redis[("redis - ElastiCache 7: BullMQ queues, counters, cache, pub/sub")]
    end

    MWH["Merchant webhook endpoints"]
    RPC["RPC vendors - 2 per chain"]
    FEED2["Price feed"]
    PSP2["Stripe"]
    IDV2["IDV vendor"]
    MAIL2["Email provider"]

    checkout -->|"HTTP + SSE"| api
    dashboard -->|"HTTP"| api
    admin -->|"HTTP (staff-scoped API, mTLS)"| api
    api -->|"SQL"| postgres
    api -->|"queue + counters"| redis
    api -->|"mTLS: derive-address"| signer
    api -->|"HTTP"| pricing
    pricing -->|"HTTPS"| FEED2
    pricing -->|"cache"| redis
    watcherevm -->|"HTTPS JSON-RPC"| RPC
    watchertron -->|"HTTPS JSON-RPC"| RPC
    watcherevm -->|"SQL: events + cursors"| postgres
    watchertron -->|"SQL: events + cursors"| postgres
    watcherevm -->|"queue: chain-event"| redis
    watchertron -->|"queue: chain-event"| redis
    confirmator -->|"queue in/out"| redis
    confirmator -->|"SQL: state transitions"| postgres
    sweeper -->|"queue in"| redis
    sweeper -->|"mTLS: sign-sweep, sign-gas-topup"| signer
    sweeper -->|"HTTPS: broadcast"| RPC
    sweeper -->|"SQL"| postgres
    payout -->|"mTLS: sign-payout"| signer
    payout -->|"HTTPS: broadcast"| RPC
    payout -->|"SQL + queue"| postgres
    webhookd -->|"queue in (outbox relay)"| redis
    webhookd -->|"SQL: outbox + attempts"| postgres
    webhookd -->|"HTTPS (egress-filtered)"| MWH
    billing -->|"SQL + counters"| postgres
    billing -->|"HTTPS"| PSP2
    billing -->|"counters"| redis
    api -->|"HTTPS"| IDV2
    api -->|"HTTPS"| MAIL2
    signer -->|"KMS only (decrypt in-process)"| KMS["AWS KMS"]

    xpub["watch-only xpub plane (Phase-2 non-custodial tier)"]
    shopify["Shopify app (Phase-2)"]
    pos["POS mode of checkout (Phase-2)"]
    batch["payout batch lane + maker-checker (Phase-2)"]
    xpub -.-> watcherevm
    shopify -.->|"HTTP"| api
    pos -.-> checkout
    batch -.-> payout

    style MWH stroke-dasharray: 5 5
    style RPC stroke-dasharray: 5 5
    style FEED2 stroke-dasharray: 5 5
    style PSP2 stroke-dasharray: 5 5
    style IDV2 stroke-dasharray: 5 5
    style MAIL2 stroke-dasharray: 5 5
    style xpub stroke-dasharray: 5 5
    style shopify stroke-dasharray: 5 5
    style pos stroke-dasharray: 5 5
    style batch stroke-dasharray: 5 5
```

Notes: **1 api** is the single ingress for business logic: public `/v1` (HMAC keys), dashboard BFF (HttpOnly sessions), staff-scoped surface consumed only by `admin` over mTLS; it never performs chain I/O inline — it enqueues. **2 checkout** renders hosted pages/links; status streams over SSE fed by `redis` pub/sub; no wallet-connect at MVP. **3 dashboard/admin** are separate deployments and origins; `admin` adds SSO + hardware keys + network restriction (contrast T §4). **4 watcher-evm ×6 / watcher-tron** ingest via the RPC abstraction, persist raw events + cursors, enqueue chain events; one deployment per chain isolates lag per chain. **5 confirmator** owns payment transitions `detected → confirming → confirmed`, amount classification, reorg rollbacks — and executes the terminal `settled` transition + metering on the `sweeps.finality` event (CR-11/P-01). **6 sweeper** plans gas top-ups and the one-hop sweep, requests signatures (destination policy: must equal the registered merchant payout binding), broadcasts, tracks; TRON adds `energy_provisioning`. **7 payout** at MVP serves single sends (overpayment refunds, ad-hoc returns); batch + maker-checker is Phase-2. **8 signer** exposes exactly four signing ops — `derive-address`, `sign-sweep`, `sign-payout`, `sign-gas-topup` — plus non-signing `nonce/observations` and `health` (II.1 §7); append-only audit; no outbound internet. **9 webhook-dispatcher** relays a Postgres outbox written in the same transaction as state changes; SSRF-filtered egress. **10 billing** owns plans, metering, the fee ledger (incl. gas re-billing at cost), Stripe + per-invoice stablecoin collection. **11 pricing** serves cached fiat quotes with staleness ceiling; quotes persist with the payment. **12 postgres/redis** are shared infra: `postgres` is the only durable truth; `redis` contents are always reconstructible from it.

### Trust zones and data classes (01-hld §7, condensed)

Data classes: **KEY** seed/private keys · **SEC** operational secrets · **PII** merchant/KYB data · **PAY** payment/chain data · **LED** ledger/billing · **TEL** telemetry (scrubbed).

| Zone | Runs | May touch | Must never touch | Inbound | Outbound |
|---|---|---|---|---|---|
| Public edge | CloudFront + WAF; public faces of `checkout`/`dashboard`/`api` | PAY (display), SEC (session cookies, HMAC verify), PII (forms), TEL | KEY | Internet | App zone only |
| App zone | `api`, web runtimes, `pricing`, `billing`, `webhook-dispatcher`, `confirmator`, watchers, `sweeper`, `payout` | PAY, LED, SEC (hashed/encrypted at rest), PII (api/billing only), TEL | KEY | Edge; staff (via `api` staff surface) | Data zone; money zone (mTLS allow-list, named ops); internet egress restricted to RPC/feed/Stripe/IDV/email/webhook URLs (SSRF-filtered) |
| Money zone | `signer` (+ KMS VPC endpoint) | KEY (in-process only), minimal PAY (what it signs), its own audit log | PII, LED, SEC beyond its own mTLS material | mTLS from `api`, `sweeper`, `payout` only | KMS VPC endpoint only — no internet, no NAT |
| Data zone | `postgres`, `redis` | All classes except KEY (SEC encrypted/hashed; PII column-encrypted) | KEY | App zone; signer's restricted DB role (II.1 §7) | None |
| Staff zone | `admin` | PII (support views), PAY, LED (read-mostly), TEL; actions step-up-gated + audited | KEY, SEC plaintext | Staff via SSO + hardware keys, network-restricted | App zone (`api` staff surface) only |

Call-direction rules: edges point inward only; the money zone never initiates calls; the staff zone is reachable only by humans and reaches only the staff API. Runtime secrets from AWS Secrets Manager at task start; nothing secret in images or client bundles, enforced by CI scanning (T C10).

## 1.7 Deployment view (AWS baseline, charter §2.14)

```mermaid
flowchart TB
    subgraph CICD["CI/CD"]
        GH["GitHub monorepo (pnpm + Turborepo)"]
        GA["GitHub Actions: lint, test, OpenAPI diff, secret scan, image build"]
        TF["Terraform plan/apply (IaC)"]
        ECR["ECR image registry"]
    end
    GH --> GA
    GA -->|"OIDC role, no long-lived keys"| ECR
    GA --> TF

    R53["Route 53 DNS"]
    CFT["CloudFront + WAF: pay. / app. / api. (admin on separate distribution + SSO)"]

    subgraph AWSR["AWS region (single region at MVP, multi-AZ)"]
        subgraph VPC["VPC"]
            subgraph PUBS["Public subnets (x2 AZ)"]
                ALB["ALB (HTTP ingress)"]
                NATG["NAT gateways"]
            end
            subgraph APPS["Private app subnets (x2 AZ, egress via NAT)"]
                FGWEB["Fargate: api, checkout, dashboard, admin"]
                FGWRK["Fargate: watcher-evm x6, watcher-tron, confirmator, sweeper, payout, webhook-dispatcher, billing, pricing"]
            end
            subgraph ISOS["Isolated signer subnet (no NAT, no IGW)"]
                FGSIG["Fargate: signer"]
                VPCE["VPC endpoints: KMS (+ ECR, S3, CloudWatch Logs for task boot)"]
            end
            subgraph DATS["Private data subnets (x2 AZ)"]
                RDSP[("RDS PostgreSQL 16 multi-AZ + PITR + read replica (Phase-2)")]
                ECR7[("ElastiCache Redis 7 (replicated)")]
            end
        end
        KMS2["AWS KMS (signer master-seed CMK, app CMKs)"]
        SM["Secrets Manager"]
        OTL["OTel collector to managed Grafana stack + Sentry"]
    end

    STP["Hosted status page (BetterStack-class, outside AWS account)"]

    R53 --> CFT --> ALB
    ALB --> FGWEB
    FGWEB --> RDSP
    FGWEB --> ECR7
    FGWRK --> RDSP
    FGWRK --> ECR7
    FGWRK -->|"HTTPS via NAT: RPC vendors, Stripe, IDV, price feed, email, merchant webhooks"| NATG
    FGWEB -->|"mTLS"| FGSIG
    FGWRK -->|"mTLS"| FGSIG
    FGSIG --> VPCE --> KMS2
    FGWEB --- SM
    FGWRK --- SM
    FGWEB -.-> OTL
    FGWRK -.-> OTL
    FGSIG -.->|"logs via VPC endpoint"| OTL
    TF -.-> AWSR
    ECR --> FGWEB
    ECR --> FGWRK
    ECR --> FGSIG
    OTL -.-> STP

    style STP stroke-dasharray: 5 5
    style OTL stroke-dasharray: 5 5
```

Notes: **1 FGSIG** (`signer`): isolated subnets, no route to NAT or IGW, only interface endpoints; KMS key policy grants decrypt on the seed CMK exclusively to the signer task role; CloudTrail on every KMS call; exact endpoint set for Fargate boot `⚠ verify at implementation`. **2 CFT**: WAF fronts the three public hosts; `admin` rides a separate distribution/origin with SSO (WebAuthn) and network restriction — never the same origin as `api` (T §4/§11). **3 FGWRK**: one ECS service per canonical worker; `watcher-evm` is six services from one image with per-chain config; workers scale on queue depth; watchers run 1 active + 1 standby via leader lease (`⚠` advisory-lock vs Redis lease). **4 RDSP**: multi-AZ sync standby; PITR ≤5 min RPO; read replica is Phase-2 (GD-36). **5 NATG**: all app-zone egress passes an allow-list; webhook egress SSRF-filtered at the dispatcher. **6 CI/CD**: Actions → OIDC federation → ECR → ECS rolling deploy; Terraform owns infra; secret scanning + dependency audit + OpenAPI breaking-change check gate merges. **7 STP/OTL**: status page outside our blast radius; OTel to managed Grafana (GD-52) + Sentry.

## 1.8 Scaling and failure-mode summary

**Why 10k/day is comfortable (01-hld §9.1):** 10k settled payments/day ≈ 0.12/s creations, ~60k webhook deliveries/day ≈ 0.7/s, ~0.25 outbound chain tx/s across 7 chains. The real ceilings are **block cadence** (watchers process every block regardless of volume), **nonce serialization on gas wallets** (sweep throughput per chain = gas-wallet lanes × inclusion rate; MVP = 1 lane/chain), and **Postgres write amplification** from chain-event ingestion (bounded by watch-set filtering; partition high-churn tables at Phase-2).

| Path | Unit of work | Scaling mechanism |
|---|---|---|
| `api`/`checkout`/`dashboard` | HTTP request | Stateless Fargate; autoscale on RPS/CPU; per-key limits in `redis`; 20 rps burst ≈ 1 task |
| watchers (per chain) | Block / log range | 1 active + 1 hot standby behind a leader lease; backfill parallelizes by block range; watch-set via Redis set/bloom + authoritative Postgres |
| `confirmator` | chain-event job | Worker pool on queue depth; transitions idempotent (CAS + dedupe key) |
| `sweeper` | sweep/gas job | Concurrency bounded per chain by nonce lanes; queue absorbs bursts; EIP-1559 fee bumping |
| `webhook-dispatcher` | delivery attempt | Autoscale on queue depth; per-endpoint circuit data; retry ladder per charter §2.9 |
| SSE fan-out | connection | Redis pub/sub → any task serves any stream; no sticky sessions |
| `billing` counters | increment | Redis atomic INCR + durable Postgres rollups + nightly reconciliation |
| `postgres` | transaction | Multi-AZ vertical headroom; replica + partitioning at Phase-2 (>50M rows) |

**Backpressure (01-hld §9.3):** watchers never shed — they lag and alert. If `confirmator` backlogs, payments wait in `detected`/`confirming` (money never moves late-wrong, it settles later; dwell burn is the pager). `api` sheds per key (429) before global shedding. `sweeper` enforces per-chain fee ceilings — on gas spikes, sweeps defer visibly ("sweep deferred: gas"); dwell SLO burns before operator money does.

| Failure | Degradation (full table: 01-hld §9.4) |
|---|---|
| One RPC vendor down | Auto-failover to vendor B; single-vendor mode flagged; nothing visible |
| Both vendors down / chain halt | That chain parks in current state; other 6 chains unaffected; status component degrades |
| Deep reorg | Provisional states roll back (`confirming → detected`); sweeps only run post-final, so swept funds are never at reorg risk |
| `redis` loss | Postgres is truth: reconciler re-enqueues open work, SSE degrades to polling, counters rebuilt from rollups; minutes of latency, no data loss |
| `postgres` AZ failover | 1–2 min write pause; 503 + `Retry-After`; workers resume idempotently; RPO ≈ 0 |
| `signer` down | Sweeps/payouts queue (delayed, never misrouted); payment creation survives on the pre-derived address pool |
| Webhook consumer down | Retry ladder → DLQ ~3 days → dashboard redelivery; payment flow unaffected |
| Price feed stale | Last-good quote up to ceiling, then new-quote creation fails fast; in-flight quotes locked |
| Stripe down | Billing collection delayed; crypto path has zero Stripe dependency |
| TRON energy stress | `energy_provisioning` holds; burn fallback at policy ceiling; beyond it, TRON sweeps defer |

**What 99.9% includes/excludes (01-hld §9.5):** included — `api` + `checkout` edge SLIs, webhook dispatch on schedule. Excluded — chain finality physics, chain halts (separate NFR-4 + per-chain status components), merchant consumer failures, announced `dashboard`-only maintenance. The status page carries API, checkout, webhooks, dashboard, and per-chain detection + settlement components so the claim is auditable (T §11).

## 1.9 Technology choices — rationale summary (full table with teardown contrasts: 01-hld §10)

| Choice | Why (alternative considered) |
|---|---|
| TypeScript monorepo (pnpm + Turborepo), Node 22 | One language across api/workers/web; shared types for enums/IDs/payloads; right for ~2 engineers (Go for watchers rejected at MVP: team-splitting cost) |
| NestJS for HTTP services | Structure + first-class OpenAPI tooling (bare Fastify rejected: convention value wins) |
| PostgreSQL 16, double-entry ledger, single source of truth | Money correctness = transactional integrity + append-only ledger (event-store-first rejected: operational weight) |
| Redis 7 + BullMQ | Delayed jobs/retries/backoff ladders + atomic counters, team-light (SQS/Kafka re-decide at ~100k/day) |
| viem + TronWeb 6 behind `chain-adapter` | Typed EVM client + TRON reality; one code path per family (contrast T §4's four bundled web3 libs) |
| Two managed RPC vendors/chain, health-scored failover | Detection is the product; single vendor is a SPOF (self-hosted nodes rejected at MVP) |
| `signer` isolated service; KMS envelope; allow-listed ops; no egress | Smallest key-touching surface; policy at the signature boundary (CloudHSM/MPC = GD-13 upgrade path) — the defining inverse of T Avoid E5 |
| Next.js 15, server sessions, HttpOnly/SameSite cookies | BFF keeps tokens out of JS (SPA + bearer tokens explicitly rejected; contrast T §10 C10) |
| OpenAPI 3.1 spec-first; docs + SDK generated | Docs cannot drift from implementation (contrast T §8: zero docs) |
| ULIDs with typed prefixes | Sortable, log-greppable, self-describing (registry: Part IV §3) |
| ECS Fargate + Terraform + GitHub Actions (OIDC) | No cluster ops; IaC reviewable; no long-lived cloud keys (EKS rejected at this team size) |
| CloudFront + WAF; `admin` separate origin + SSO + hardware keys | Edge filtering before app code; staff surface off the public attack surface (contrast T §11) |
| OTel → managed Grafana + Sentry; BetterStack-class status page | Traces across queue hops are the debugging backbone; public status is a trust feature |
| Stripe + per-invoice stablecoin addresses for billing | Fee collection stays out of custody entirely (pooled crypto balance **explicitly rejected**, T §3/§13.1) |
| IDV vendor (Sumsub/Onfido/Veriff class) for KYB | Review quality + sanctions screening + audit trail (in-house manual review rejected, T §10) |

Design note — status transport: SSE over WebSockets (server→client only, proxy-friendly, trivial polling fallback; charter §2.15 pins it).

## 1.10 Phase roadmap (summary — full plan with dependency ordering in Part III)

Quarters from project start, ~2 engineers (effort grounded in T §12 estimates: ≈28–44 one-builder weeks ⇒ 5–7 months): **Q1** chain spine on testnets (foundations, signer v1, first two watchers, confirmator, api skeleton, pricing). **Q2** money moves + integrator surface (sweeper, all chains, TRON energy, webhooks, checkout, sandbox + docs public, dashboard core). **Q3** productize and launch (billing, KYB, RBAC/step-up/audit, admin v1, Woo plugin, status page + runbooks, pen test, ToS/privacy/AUP, GA). **Q4+** Phase-2 (batch payouts + maker-checker, POS, Shopify, xpub tier, more chains, replica/partitioning). Top risks and mitigations (R-1 custody/licensing … R-10 Redis durability): 01-hld §12 — R-1 (jurisdiction counsel, GD-01) **blocks mainnet GA**. **Plan amendments 2026-10-05 (P-13):** procurement pulled earlier (brand/domain/DMARC from Q1; IDV vendor in Q2 for Q3 go-live; on-call pager by Q2-exit; pen test booked in Q2); ToS/Privacy/AUP drafts due Q2-end; the Q2-exit mainnet alpha is additionally gated on counsel's explicit written OK (GD-01 partial); RBAC/`can()` + audit plumbing move to Q2 and the admin MVP is trimmed to support + treasury screens — details and DoD additions in Part III.

---

# Part II — Low-Level Design (by subsystem)

## II.1 Chain subsystem (from 02-lld-chain.md — B owns the chain-adapter, chain-event schema, signer API, and nonce contract)

### II.1.1 `chain-adapter` and RPC pool

One thin abstraction, two implementations (EVM via viem, TRON via TronWeb 6). Everything above it (`watcher-*`, `confirmator`, `sweeper`, `payout`) is chain-family-agnostic except capability flags. Canonical chain keys are **frozen** and — per conflict resolution CR-02a — unified with the public API slugs and the `chains` table natural keys: `ethereum | bsc | polygon | arbitrum | optimism | base | tron` (+ `ethereum-sepolia`, `bsc-testnet`, `polygon-amoy`, `arbitrum-sepolia`, `optimism-sepolia`, `base-sepolia`, `tron-nile`). 02-lld §1.1's `eth`/`eth-sepolia` spellings are amended to `ethereum`/`ethereum-sepolia`; all other keys were already identical across B/C/D. Under a `pk_test_` key the public API still says `chain: "ethereum"` — the environment resolves it to the testnet ChainKey internally (03-lld §7).

Full TS interface (`BlockRef`, `LogQuery`, `TransferLog`, `TxStatus`, `FeeEstimate`, `UnsignedTx`, `ChainAdapter` with `getBlockRef/getLogsRange/getTxStatus/feeEstimate/buildTransfer/broadcast` etc.): **frozen in 02-lld §1.2** — consumers import, never re-declare. Key semantics: amounts are integer base-unit strings; `decimals` come from the `assets` reference table, never from chain at runtime; `broadcast` treats `nonce too low`/`already known` as idempotent success when the hash is found.

**RPC provider pool (02-lld §1.3):** two managed vendors per chain; EWMA health score over error rate, p95 latency, head lag, 429 incidence; failover below 0.5 with 5-min recovery hysteresis; `eth_chainId` verified against the configured ChainKey at pool init. **Consistency guard (pinned):** a ranged scan pins one vendor for the whole range; on mid-scan failover the range aborts and the new vendor must return the cursor block with the same hash — mismatch triggers the reorg procedure, and divergence on a *finalized* hash freezes the chain with a P1 (vendor-divergence guard). Rate budgets: token bucket per vendor; detection 70% / sweep-broadcast 20% / backfill 10%; under 20% budget watchers stretch polls and halve ranges; under 5% only broadcast + head polling survive. No archive requirement at MVP.

### II.1.2 Watchers

`watcher-evm` (one deployment per chain) and `watcher-tron` convert chain state into exactly-once-effect chain events. Detection is **server-side ranged scanning — never payer-submitted hashes** (T §6b, §12 row 1).

- **Tokens (EVM):** ranged `eth_getLogs` filtered on the USDT/USDC contracts + `topics[0] = keccak(Transfer(address,address,uint256))`; when the watch-set ≤ ~1,600 addresses, the set is passed as `topics[2]` chunks (≤200 padded addresses per call `⚠ verify vendor caps`; `caps.topicChunkMax ≤ vendor topicArrayMax` — the chunk size must respect the vendor cap, P-04); above that, contract-only logs matched in memory — filtering is an optimization, membership is always re-checked locally. Adaptive range sizing per chain (ethereum 500 blocks, bsc/polygon 1,000, L2s 2,000 defaults; halve on errors, grow ×1.5 after 10 clean scans).
- **Native coin (EVM, pinned decision):** full-tx block scan matching `to` ∈ watch-set, **only while a native quote is active on that chain** (otherwise header-only advancement), plus a **balance-check backstop** at payment half-life and expiry−60 s that catches contract-mediated transfers; a balance hit without a matching tx emits `detector: 'balance'` and routes to the manual-match flow (no auto-credit). Traces are a Phase-2 upgrade where both vendors support them (GD-08). Stray assets (not the quoted asset) are never auto-credited; recovery is an ops runbook.
- **TRON:** head loop (`getnowblock`) for provisional detection, solidified loop for finality; per-block `gettransactioninfobyblocknum` for TRC-20 logs (same topic0; TVM↔base58 conversion); native `TransferContract` scan always on. Differences vs EVM (02-lld §3.1): solidified finality (≈19 blocks), no nonces (ref-block + expiration; rebuild instead of fee-bump), energy instead of gas, reorg exposure only above solidified.
- **Cursors (02-lld §2.3):** one `chain_cursors` row per chain (`last_scanned`, `safe`, `finalized` — finalized is monotonic) + a 512-block `chain_recent_blocks` ring for reorg detection. Invariant: `finalized ≤ safe ≤ last_scanned ≤ head`. Scans commit outbox events + cursor advance in one Postgres transaction — crash recovery is resume-from-cursor; replays die on dedupe keys.
- **Dedupe keys (frozen):** token `(chain, tx_hash, log_index)`; native `(chain, tx_hash, 'native', to)`; balance-detector `(chain, address, 'balance', balance_epoch)`.
- **Queue job ids on `chain.events.{chain_id}` (P-03, standardized by kind):** token log `{chain}:{txid}:{log_index}`; native `{chain}:{txid}:native:{address}`; TRON per-tx finality `{chain}:{txid}:fin`; reorg `{chain}:reorg:{block_hash}`; cursor `{chain}:cursor:{height}`.
- **Backfill mode:** entered at `head − last_scanned > 3 × range_default`; max ranges, mandatory topic2 filtering, per-address balance-diff for native, 90% budget; events carry true block refs so ordering is by block number, not arrival.
- **Watch-set sync (02-lld §2.7):** Postgres is the source (`deposit_addresses` watch columns, II.4); Redis pub/sub deltas `watchset.evm`/`watchset.tron` with per-plane monotonic `seq`; gap ⇒ full reload; full reconcile every 60 s regardless; on `add` with `watch_from_block < last_scanned` the watcher runs a targeted mini-backfill for that address — the insert→refresh race is structurally closed. The EVM plane is watched across **all** EVM chains (one address, charter §2.3), so wrong-chain sends are at least observable and feed the merchant exception queue.

**Chain-event schema (frozen, 02-lld §2.6; transport = the per-chain queues of II.4 §5 per CR-08):**

```jsonc
{
  "v": 1,
  "event_id": "evt_01JD…",
  "kind": "transfer_detected",             // transfer_detected | transfer_finality_update | reorg_detected | cursor_advanced
  "chain": "polygon",
  "family": "evm",
  "dedupe_key": "polygon:0xabc…:17",
  "observed_at": "2026-10-01T12:00:00.000Z",
  "provider": "vendorA",
  "finality_at_emit": "latest",            // latest | safe | finalized
  "block": { "number": "65012345", "hash": "0x…", "timestamp": 1769900000 },
  "tx": { "hash": "0x…", "log_index": 17, "detector": "logs" },
  "asset": { "kind": "erc20", "contract": "0x…", "code": "USDT", "decimals": 6 },
  "from": "0x…",
  "to": "0x…",
  "amount_base_units": "25000000",
  "watch": { "address_id": "addr_01JD…", "payment_id": "pay_01JD…" }
}
```

`reorg_detected` carries fork point + affected dedupe keys; `cursor_advanced` carries the three cursor numbers — this is how `confirmator` learns depth without polling vendors. **EVM finality conveyance (P-04, stated explicitly):** on EVM chains, watchers do NOT emit per-tx `transfer_finality_update`; `confirmator` derives finality by comparing a tx's block height against `cursor_advanced` safe/finalized cursors. TRON emits per-tx `transfer_finality_update` at solidification (unchanged). Full EVM detection sequence diagram: 02-lld §2.8.

### II.1.3 `confirmator` — confirmation policy engine

Consumes chain events and the `sweeps.finality` queue; owns `detected → confirming → confirmed`, amount classification, reorg compensation — and (CR-11/P-01) the terminal `settled` transaction, as its **sole writer**. Stateless workers over Postgres; ticks on `cursor_advanced` for EVM finality (P-04) and on `sweeps.finality` (II.1.5) for settlement.

**Per-chain policy (config-owned defaults; charter §2.8).** Provisional drives UI `confirming (n/N)` and `payment.detected`; **`confirmed` is only ever entered at the FINAL basis** — which is what makes it irreversible by construction:

| Chain | Provisional basis | Final basis (`confirmed`) | Max-reorg assumption |
|---|---|---|---|
| `ethereum` | 1 block | `finalized` tag (fallback 12 blocks) | 2 epochs absent finality |
| `bsc` | 3 blocks | 15 blocks, or `finalized` fast-finality tag if exposed `⚠` | ~30 blocks |
| `polygon` | 3 blocks | milestone-`finalized` `⚠ verify vendor support`; fallback 128 | pre-milestone ~100+ |
| `arbitrum` / `optimism` / `base` | 10 L2 blocks | L2 block ≤ `safe` (batch posted to L1) | `safe` reverts only on L1 reorg of the batch |
| `tron` | seen at head | block ≤ solidified AND depth ≥ 19 | solidified irreversible |
| testnets | mirror the same code path (that is the point of the sandbox) | per 02-lld §4.1 | — |

**Value-tier escalation:** ≥ $50k USD-equivalent (threshold = `chain_policy.high_value_tier_usd_minor` — P-07) additionally requires `finalized` on L2s and `finalized`+32 on ethereum (config).

**Amount policy (frozen defaults; per-merchant overrides via the API — CR-16):** with `Q` quoted and `R` the confirmed sum of the quoted asset: `under_tolerance_bps = 50` (R ≥ Q×0.995 ⇒ paid-in-full; gap booked as quote-tolerance expense); `over_tolerance = max(100 bps of Q, dust_floor(chain, asset))` (surplus within it sweeps with principal); below ⇒ `underpaid` at expiry; above ⇒ `overpaid` (full amount swept, surplus resolution via the checkout/API sub-flow). Multi-tx accumulation until `expires_at + 15 min grace`; every counted tx must be independently final before the total confirms. Dust floors and the other per-chain economic values here and in II.1.5 are read from the `chain_policy` config table (P-07; DDL owned by D in 04, seed values `⚠ verify at implementation`).

**Reorg handling (02-lld §4.4):** detection by parent-hash mismatch in the ring, or finalized-hash divergence (catastrophic). Normal path: emit `reorg_detected`, rewind, rescan on the pinned vendor; orphaned credits are tombstoned and re-credited under new keys, never mutated; allowed reverts are exactly `detected → pending` and `confirming → detected|pending` — **`confirmed`/`sweeping`/`settled` never revert**. The pinned webhook catalog has no revert event by design: `payment.detected` is documented provisional, merchants ship on `payment.confirmed`/`payment.completed`, and corrections ride the existing vocabulary (`payment.expired`/`payment.underpaid` at expiry). Internally a `payment.detection_reverted` compensation is recorded as ledger reversals + `chain_txs.status='orphaned'` — it is **not** an `events`-table row (clarification H-4, Appendix A). Catastrophic path (fork below finalized, or vendor disagreement on a finalized hash): freeze the chain, P1 page, two-human runbook resume.

```mermaid
flowchart TB
    A["scan block n+1"] --> B{"parentHash == hash(n)?"}
    B -- yes --> C["commit range, advance cursor"]
    B -- no --> D["walk ring buffer to fork point f"]
    D --> E{"f >= finalized_number?"}
    E -- no --> F["CATASTROPHIC: freeze chain, P1 page, manual runbook (RB-02/RB-08)"]
    E -- yes --> G["emit reorg_detected(f, affected keys)"]
    G --> H["rewind last_scanned to f; rescan on pinned vendor"]
    H --> I{"per affected tx: re-included?"}
    I -- yes --> J["tombstone old key, credit under new key (amount unchanged)"]
    I -- "no, after 2x provisional depth" --> K["mark dropped; recompute R"]
    K --> L{"payment state >= confirmed?"}
    L -- no --> M["revert: confirming/detected to earlier state; ledger compensation (II.4)"]
    L -- yes --> N["impossible by construction - confirmed requires final basis; if ever observed, go to F"]
```

Notes — **1 (A–C)** hash-chain continuity is checked on every advance. **2 (D–E)** fork depth bounded by the policy table; ring = 512. **3 (F)** finalized divergence freezes, never auto-heals. **4 (G–K)** orphaned credits tombstoned + re-credited; the ledger sees compensating entries only. **5 (M–N)** the revert frontier is exactly the provisional/final boundary.

**Manual-match flow:** balance-detector events and late sends to grace-tier addresses open an ops review item in `admin`; a human attaches the credit with a full audit trail — heuristics never move money.

### II.1.4 Address service (module inside `api`)

Owns `deposit_addresses`, index allocation, and the watch-set protocol; it **never sees key material** — it calls `signer.DeriveAddress` (addresses out, nothing secret in).

**Derivation (charter §2.3; 02-lld §5.1, verbatim):** one BIP-32 master per environment (prod and sandbox are separate seeds), two deposit planes plus an operator plane under each coin:

```
m/44'/60'/0'/0/i    → EVM deposit plane (one address valid on all six EVM chains)
m/44'/195'/0'/0/i   → TRON deposit plane
m/44'/60'/1'/0/k    → EVM operator plane (per-chain gas wallets; k = chain slot)
m/44'/195'/1'/0/k   → TRON operator plane (gas wallet k=0, energy-stake wallet k=1)
m/…/2'/…            → reserved (future payout floats, phase-2)
```

Deposit custody and operator float never share an account subtree, so audit queries can never confuse them (T §12 row 2; Cryptrum's own scheme was UNKNOWN — we pin HD and publish it).

- **Index allocation:** Postgres sequence per plane (`nextval` recorded on the row before the address is ever shown); gaps explicitly allowed — the only invariant is that an index is never handed out twice per plane. A **pre-derivation pool of ~200 unassigned addresses per plane** (status `fresh`; CR-18/CR-19) means payment creation never waits on a signer round-trip and rides out signer outages; pool refill is the only steady-state `DeriveAddress` caller.
- **Binding/expiry/reuse (pinned):** `addr_ ↔ pay_` exclusive while non-terminal; `watch_from_block = head − 2`; binding outlives quote expiry by 15 min grace, then the address enters the grace watch tier (72 h, late sends → manual match), then dormant with a **30-day cooldown**; **reuse never crosses merchants** — an index once assigned to a merchant belongs to it forever; within a merchant, reuse only after terminal + cooldown (fresh-per-payment remains the default allocator behavior).
- **xpub watch-only tier (Phase-2, dashed):** merchant supplies an account-level EVM xpub; children derive locally (no signer), there is **no sweep leg at all** — the state machine short-circuits `confirmed → settled`; `signer` refuses any sign request whose `from` is `plane='merchant-xpub'`. This is the honest non-custodial option the custody disclosure points to (TRON xpub support = GD-09).

### II.1.5 `sweeper` — direct sweep, Option B

Deposit address → **merchant payout address in one hop**. We keep the teardown's evidenced two-step *gas-then-collect* mechanic for tokens (T §5 E1) but delete the intermediate custody hop: gas comes from operator gas wallets and the token leaves custody in the same motion it leaves the deposit address (T §5.2 falsifier 4 — the H1b′ shape built deliberately).

One sweep job per `(payment_id, asset)` (equivalent to per-payment: a payment quotes exactly one asset), created at `confirmed` (EVM) / `energy_provisioning` entry (TRON). Row: `sweeps` table, `swp_` ids (CR-04/CR-05), with destination snapshot at job creation — the signer re-checks the **live** binding at sign time and both must match.

```mermaid
stateDiagram-v2
    [*] --> sw_eligible
    sw_eligible --> sw_deferred : "below min-sweep / batching window (ETH)"
    sw_deferred --> sw_eligible : "window opens / fee ratio OK / value accrues"
    sw_eligible --> sw_funding_check
    state funding_fork <<choice>>
    sw_funding_check --> funding_fork
    funding_fork --> sw_energy_delegating : "TRON: pool has energy"
    funding_fork --> sw_gas_topup_signing : "EVM token or TRON fallback: native insufficient"
    funding_fork --> sw_sweep_signing : "native sufficient (native sweeps; pre-gassed retries)"
    sw_energy_delegating --> sw_energy_ready : "DelegateResource confirmed"
    sw_energy_delegating --> sw_gas_topup_signing : "delegation timeout/failed → burn fallback"
    sw_gas_topup_signing --> sw_gas_topup_broadcast : "signer: SignGasTopup"
    sw_gas_topup_broadcast --> sw_gas_topup_confirming
    sw_gas_topup_confirming --> sw_sweep_signing : "top-up at provisional depth"
    sw_gas_topup_confirming --> sw_bump_topup : "stuck > T_stuck"
    sw_bump_topup --> sw_gas_topup_broadcast : "same nonce, fee × 1.25, ≤ 3 bumps"
    sw_energy_ready --> sw_sweep_signing
    sw_sweep_signing --> sw_sweep_broadcast : "signer: SignSweep (dest = live binding)"
    sw_sweep_broadcast --> sw_sweep_confirming
    sw_sweep_confirming --> sw_swept : "collect tx final (policy basis)"
    sw_sweep_confirming --> sw_bump_sweep : "stuck > T_stuck (EVM)"
    sw_bump_sweep --> sw_sweep_broadcast : "same nonce, fee × 1.25, ≤ 3 bumps"
    sw_sweep_confirming --> sw_rebuild : "TRON tx expired"
    sw_rebuild --> sw_sweep_signing : "fresh ref block"
    sw_swept --> sw_undelegate : "TRON: release energy"
    sw_undelegate --> [*]
    sw_swept --> [*]
    sw_gas_topup_broadcast --> sw_failed_operator : "max attempts (5) exhausted"
    sw_sweep_broadcast --> sw_failed_operator : "max attempts (5) exhausted"
    sw_failed_operator --> sw_eligible : "operator retry (runbook RB-03)"
```

Notes — **1** Canonical-state mapping: on TRON, `sw_eligible…sw_energy_ready` = payment `energy_provisioning`; from `sw_gas_topup_signing`/`sw_sweep_signing` to `sw_swept` = payment `sweeping`; at `sw_swept` the sweeper's own `getTxStatus` polling has observed the collect tx reach the final basis — it emits `sweeps.finality` (`status: "final"`), and `confirmator`, sole writer of `settled`, executes the settlement transaction (`settled` + `payment.completed`) per CR-11/P-01. `sw_deferred` keeps the payment in `confirmed` — the dwell clock runs, which bounds deferral. **2** The two-step top-up → transfer is the teardown §5 E1 pipeline with the destination corrected to the merchant. **3** `sw_failed_operator` never auto-abandons: funds sit on a platform-controlled deposit address, so failure is an ops queue, not a terminal payment state. **4** Bumps are EVM-only; TRON rebuilds `raw_data`. **5** `sw_deferred` max age = 24 h, after which the sweep runs regardless of fee ratio — the published dwell SLO outranks gas thrift. **6** All transitions are CAS updates on `sweeps.state`; exactly one worker owns a job (BullMQ job id = `swp:{sweep_id}` — P-03).

**Sweep-leg finality transport — `sweeps.finality` (P-01, pinned).** New queue `sweeps.finality`. Producer: `sweeper` (it already tracks its own collect/gas txs via chain-adapter `getTxStatus` polling per 02 §6.7 — that mechanism is kept; watchers do NOT watch merchant payout addresses). Consumer: `confirmator` (sole writer of `settled`, per CR-11). BullMQ jobId: `swp:{sweep_id}:fin`. Payload v1:

```json
{"v":1,"sweep_id":"swp_…","payment_id":"pay_…","chain_id":"ethereum","collect_txid":"0x…","status":"final","basis":"finalized","block_height":123,"gas_cost":{"native_base_units":"…","usd_minor":"…","quoted_at":"…"},"observed_at":"…"}
```

`status`: `"final" | "failed"`. On `"final"`, `confirmator` executes the settled transition in ONE Postgres tx: payment → `settled`, `events` + `webhook_outbox` insert (`payment.completed`), ledger postings via D's posting library (R2 overage, R2b value-cap, R3 gas re-bill using the `gas_cost` DTO per CR-09); after commit, it runs the metering Lua (04 §4.3). On `"failed"`, `confirmator` routes to the sweep-retry/operator path defined in 02 §6; the payment stays pre-settled.

**Funding math (EVM, 02-lld §6.3):** needed native = `gas_limit(erc20 transfer, estimate ×1.2, fallback 65k) × maxFeePerGas` where `maxFeePerGas = baseFee×2 + priorityP50`; top-up headroom ×1.10 (residual dust stays negligible); if the deposit address already holds enough native, skip the top-up; native sweeps send `balance − 21000 × maxFeePerGas` (defer if ≤ dust). Residual native is operator property, recovered opportunistically by the next sweep from that address — no standalone dust-recovery txs.

**Thresholds / batching (02-lld §6.4):**

| Chain | Min-sweep | Fee-ratio gate | Batching window |
|---|---|---|---|
| `ethereum` | $25 | est. gas ≤ 10% of amount | 4 windows/day; early release if baseFee ≤ 30-day p35 `⚠` |
| `arbitrum`/`optimism`/`base` | $1 | ≤ 10% | none |
| `bsc`/`polygon` | $1 | ≤ 10% | none |
| `tron` | $2 | ≤ 10% | none |

Per-payment addresses mean batching = *scheduling*, not tx-merging; CREATE2 forwarder aggregation is rejected for MVP (GD-12). The min-sweep / fee-ratio / dust / high-value-tier values are seed rows of `chain_policy(chain_id TEXT, asset_id TEXT NULL, dust_floor_base_units NUMERIC(78,0), min_sweep_usd_minor BIGINT NULL, fee_cap_ratio_bps INT NULL, high_value_tier_usd_minor BIGINT NULL, updated_at)` — DDL owned by D in 04, seed values `⚠ verify at implementation` (P-07).

**Retry/stuck:** `T_stuck` = 3 × 10 × target block interval per chain; EVM bump +25% same nonce, ≤3 bumps, then rebuild; 5 attempts total → `sw_failed_operator` + P2. Cancel txs belong to the nonce reaper only — a sweep we no longer want is a contradiction. **Idempotency/crash recovery:** job creation unique on payment; signing idempotent by `sweep_id:leg:attempt` (replay returns the identical signed bytes — a replayed sign must not burn a second nonce); `sw_*_broadcast` re-polls `getTxStatus` before any re-send; on recovery the sweeper reconciles signer audit rows against job txids before acting.

**Gas re-billing (CR-09 resolution; call site per P-01):** `sweeper` persists 02-lld §7.3's record — now the posting-library **`gas_cost` DTO** (legs, native totals, USD quote at execution, `cost_basis: "execution"`) — with the sweep and carries it on the `sweeps.finality` payload; the R3 pair (R3a/R3b) posts via `billing`'s shared posting library **inside `confirmator`'s single settlement transaction** — there is no separate gas queue at MVP. TRON delegation legs bill at 0 at MVP (capital, not spend); burn-fallback legs bill real TRX at cost (GD-19). Operator-overhead spends (consolidation, staking ops) deliberately emit **no** re-bill — platform ops are never billable to a merchant.

### II.1.6 Gas management and TRON energy

- **Wallets:** per-chain operator gas wallets on the operator plane (`gas-ethereum` … `gas-tron`) plus `energy-stake-tron`. Keys live in `signer`; funding is a manual treasury→gas-wallet transfer from cold custody per runbook RB-05 (no signer op exists for "receive", and — CR-17 — **no withdrawal op exists at MVP**; gas wallets can pay only into platform deposit addresses or themselves).
- **Float sizing:** `float(chain) = sweeps_per_day × avg_gas_per_sweep × 2.0 price headroom × 3 days`; recomputed weekly from actuals. Alerts: warn < 1.5 days of trailing consumption, page < 0.5 day or < 2× largest single sweep; at dust, top-ups hard-stop and sweeps park (payments stay `confirmed` — degraded but safe).
- **TRON energy manager (inside `sweeper`):** TRC-20 transfers consume energy; there is no free quota — stake or burn (T §9). Operator stakes TRX (Stake 2.0) on `energy-stake-tron`; per sweep, just-in-time `DelegateResource(ENERGY)` to the deposit address at `estEnergy × 1.3`, one solidified confirmation ⇒ `sw_energy_ready`; undelegate after `sw_swept` (stuck undelegations strand capacity, not funds). Fallback to burn if the pool is short or delegation unconfirmed in 120 s: TRX top-up sized `estEnergy × price × 1.2 + bandwidth`, burned via `fee_limit`. Budget math (all figures `⚠` — they drift): ≈65k energy per USDT transfer to a fresh holder; burn ≈ 27 TRX/sweep at 420 sun; staking dominates burn once volume is steady (≥ ~1 sweep/day); size the stake for p50 daily sweeps, burn absorbs p95 days (GD-20). Stake/unstake are treasury runbook actions with dual control, executed as `SignGasTopup(kind: 'tron_stake'|'tron_unstake')` restricted to self-ops.

### II.1.7 `signer` service (interface owner: B — reproduced verbatim where frozen)

The only service that touches key material. Transport pinned: **mTLS HTTP/1.1 + JSON** (auditable bodies, low QPS; gRPC rejected as a one-service special case). Private subnet, no outbound internet except the KMS VPC endpoint; inbound only from allow-listed mTLS identities. The signer has **no RPC access** — chain context is supplied and validated, never fetched (nonces excepted; TRON ref-blocks re-validated).

**API surface (frozen, 02-lld §9.1).** All requests carry `X-Idempotency-Key`; all responses include `audit_id`; errors RFC 9457.

| Op | Route | Callers (mTLS CN allow-list) |
|---|---|---|
| DeriveAddress | `POST /v1/derive-address` | `api` (address-service module) |
| SignSweep | `POST /v1/sign/sweep` | `sweeper` |
| SignGasTopup | `POST /v1/sign/gas-topup` | `sweeper` |
| SignPayout | `POST /v1/sign/payout` | `payout` (phase-2 wiring) |
| NonceObservation | `POST /v1/nonce/observations` | `sweeper`, `payout` |
| Health/attest | `GET /v1/health` | all internal |

**There is no export, no raw-key read, no generic "sign blob" op — permanently** (charter §2.1/§2.6; T §13 Avoid E5 is the single clearest anti-pattern this design deletes). There is also no admin route: rotation and ceremony actions are deploy-time procedures, not API.

```ts
// Requests (zod-validated; amounts are base-unit strings)
type DeriveAddressReq = { plane: 'evm-deposit'|'tron-deposit'|'evm-operator'|'tron-operator'; index: number };
type DeriveAddressRes = { address: string; plane: string; index: number; key_version: number; audit_id: string };

type SignSweepReq = {
  idempotency: string;                   // sweep_id:leg:attempt
  payment_id: string; sweep_id: string;
  chain: ChainKey;
  from: { plane: 'evm-deposit'|'tron-deposit'; index: number; address: string };   // address double-entered; must re-derive equal
  asset: AssetRef;
  to: string;                            // DESTINATION — policy-checked, see guards below
  amount_base_units: string;
  fees: { evm?: { gasLimit: string; maxFeePerGas: string; maxPriorityFeePerGas: string }; tron?: { feeLimitSun: number } };
  tron_raw?: { rawDataHex: string; txID: string };   // TRON only
};
type SignRes = { signed_raw_hex: string; tx_hash: string; nonce?: number; audit_id: string };

type SignGasTopupReq = {
  idempotency: string;
  kind: 'native_transfer' | 'tron_delegate' | 'tron_undelegate' | 'tron_burn_topup' | 'tron_stake' | 'tron_unstake';
  chain: ChainKey;
  from: { plane: 'evm-operator'|'tron-operator'; index: number; address: string };
  to: string;                            // MUST be a platform deposit address (or self for stake ops)
  amount_base_units: string;             // native amount, or energy units for delegate kinds
  payment_id?: string;                   // required for all kinds except stake/unstake
  fees: SignSweepReq['fees'];
  tron_raw?: { rawDataHex: string; txID: string };
};

type SignPayoutReq = {
  idempotency: string;
  payout_id: string; batch_id?: string;
  chain: ChainKey;
  from: { plane: string; index: number; address: string };
  asset: AssetRef; to: string; amount_base_units: string;
  approval_ref?: string;                 // step-up / maker-checker record id
  fees: SignSweepReq['fees'];
  tron_raw?: { rawDataHex: string; txID: string };
};
```

```mermaid
flowchart LR
    subgraph CALLERS["Internal VPC - calling services"]
        SW[sweeper]
        PO[payout]:::p2
        AS["api (address service)"]
    end
    subgraph TB["signer trust boundary - private subnet, no internet egress"]
        GW["mTLS terminator + CN allow-list"]
        VAL["schema validation (zod) + idempotency cache"]
        POL["policy engine (per-op guards)"]
        HD["HD module (BIP-32, planes)"]
        MEM["seed buffer: mlock'd, zeroized on exit"]
        NONCE["nonce allocator"]
        AUD["append-only audit writer (hash-chained)"]
        TRP["TRON raw_data re-validator"]
    end
    subgraph DEPS["Signer-reachable dependencies (no other egress)"]
        KMS["AWS KMS (VPC endpoint): unwrap DEK"]
        PGR["postgres - restricted role: read bindings/addresses/approvals; write nonces+audit ONLY"]
    end
    SW -- mTLS --> GW
    PO -. mTLS .-> GW
    AS -- mTLS --> GW
    GW --> VAL --> POL
    POL --> PGR
    POL --> TRP
    POL --> NONCE --> PGR
    POL --> HD --> MEM
    MEM -. "boot-time unwrap only" .-> KMS
    POL --> AUD --> PGR
    classDef p2 stroke-dasharray: 5 5
    style PO stroke-dasharray: 5 5
```

Notes — **1 (GW)** caller identity = mTLS CN; op allow-list per CN: `sweeper` can never sign payouts, `payout` can never derive deposit addresses. **2 (POL→PGR)** policy reads `payout_destinations`, `deposit_addresses`, `payout_approvals` via a role that can write only `chain_nonces` + `signing_audit` — the signer cannot alter the policy data it enforces. **3 (MEM/KMS)** seed plaintext exists only in the mlock'd buffer; KMS touched at boot and rotation, never per-request. **4 (AUD)** every decision — approvals *and refusals* — lands in the hash-chained audit log before the response leaves. **5 (TRP)** node-built TRON `raw_data` is decoded and must semantically equal the declared intent — the signer never signs bytes it hasn't decoded (EVM is stricter: the signer *constructs* the tx; callers never submit EVM bytes). **6** no node exports a key, by construction. **7 (PO)** dashed = phase-2 wiring (senior review 2026-10-05: "phase-2" here means the *batch + maker-checker lane and the public `/v1/payouts` surface*; the MVP `payout` service's single-send lane — overpayment refunds/ad-hoc returns, I.6 note 7 — already calls SignPayout under guard (c), whose API is frozen now).

**Key hierarchy & KMS envelope (02-lld §9.3):** per-environment ceremony generates a 256-bit seed, derives verification vectors, wraps under a KMS data key; ciphertext + wrapped DEK + `key_version` in `signer_keys`; two-operator ceremony; **no mnemonic is ever displayed — DR relies on KMS durability + ciphertext backups, not paper shards** (Shamir backup = GD-13). Boot: unwrap into an mlock'd sodium buffer, self-test vectors, refuse to serve on mismatch. Rotation: new `key_version`; old addresses keep signing under their version until drained (short-dwell ⇒ converges in days); compromise-triggered rotation adds derive-freeze + priority-sweep (RB-08). Memory: guarded buffers, zeroized on drop/SIGTERM, no core dumps, keys never enter V8 strings `⚠ verify BIP-32 lib supports external-buffer keys`.

**Policy guards (the heart of the service, 02-lld §9.5):**
- **(a) SignSweep:** (1) `from.address` re-derives from `(plane, index)` exactly; plane ∈ deposit planes; never `merchant-xpub`. (2) `from` is live-bound to `payment_id`. (3) **`to` MUST equal the merchant's registered payout binding** for (merchant, chain-family, asset) — the live `payout_destinations` row, which must also match the job snapshot; mismatch = refusal + page. Binding mutations are step-up-guarded with a **24 h activation delay** (CR-06; II.5 §3). This control makes direct sweep un-redirectable even by a fully compromised `sweeper`. (4) amount ≤ recorded confirmed deposit; fee fields ≤ per-chain caps. (5) payment state ∈ {`confirmed`, `energy_provisioning`, `sweeping`}.
- **(b) SignGasTopup:** `from` ∈ operator plane; `native_transfer`/`tron_burn_topup` → `to` must be one of **our** deposit addresses with the bound `payment_id`; amount ≤ 2 × p99 top-up; delegate/undelegate → platform deposit address, ENERGY only; stake/unstake → self-op on `energy-stake-tron` + treasury `approval_ref`. Gas wallets can pay only into our own deposit addresses or themselves.
- **(c) SignPayout (phase-2 active, API frozen now):** destination must be a pre-registered, activation-delay-elapsed address-book entry, or carry `approval_ref` to a step-up/maker-checker approval row; amount ≤ approval.
- **(d) DeriveAddress:** plane allow-list per caller; the index must already exist as a pre-recorded pool row — DB-first, the signer never derives an index Postgres hasn't allocated.

**Idempotency:** response cache keyed on `X-Idempotency-Key` (48 h) returns byte-identical prior responses; key collision with different body hash ⇒ 409 + audit.

**Nonce contract (frozen, EVM only, 02-lld §9.9):** the signer owns allocation (the only place a signature is minted). `chain_nonces(chain, address, next_nonce, max_observed_pending, updated_at)` — `max_observed_pending BIGINT NOT NULL DEFAULT 0` (P-05), persisted by `GREATEST()` update (it can only rise); at sign time, in one Postgres tx: `SELECT … FOR UPDATE` → `n = max(next_nonce, max_observed_pending)` → `next_nonce = n+1` → audit → commit → sign. Observations (`POST /v1/nonce/observations`) may only *raise* the counter (external spend ⇒ P1 — that must be impossible), respond `{"accepted": true, "next_nonce": 7}` (P-05), and feed the reaper. Bumps carry `{reuse_nonce: n}` verified against the audit trail and do not advance the counter. Reaper: an allocated-but-unmined nonce with no pending tx for >30 min gets a 0-value self-transfer "cancel" at that nonce (audit-tagged), paging if the cancel itself sticks. TRON: no nonces; the analogue is expiration-based rebuild.

**Signing audit record (frozen shape, 02-lld §9.10):** `aud_` ULID, caller CN, op, decision (**approved | refused** — refusals are first-class rows; a refusal spike is the intrusion signal), `refusal_code` (canonical enum, extendable `⚠` — P-06: `REFUSED_DESTINATION_NOT_ACTIVE` | `REFUSED_AMOUNT_EXCEEDS_CONFIRMED` | `REFUSED_CALLER_NOT_ALLOWED` | `REFUSED_OP_NOT_ALLOWED` | `REFUSED_STALE_BINDING` | `REFUSED_NONCE_CONFLICT` | `REFUSED_MALFORMED_TX`), canonical-JSON request digest, per-guard results, key_version/plane/index, tx hash + nonce, idempotency key, and `prev_hash`/`row_hash` hash chain with a daily anchor into the audit stream.

### II.1.8 Chain-side invariants (testable; monitored per II.5 §8)

I-1 no `settled` without a final collect tx (xpub tier exempt: never enters `sweeping`). I-2 signer refuses any sweep whose destination ≠ the live registered binding — even from an authenticated caller. I-3 `confirmed` only at the final basis; no state ≥ `confirmed` ever reverts; finalized divergence freezes. I-4 only `signer` can produce signatures; it has no key-emitting op. I-5 every gas-wallet outflow lands on a platform deposit address or a self/stake op. I-6 an EVM nonce is allocated at most once per (chain, address) except documented bumps/cancels. I-7 every derivation index maps to at most one address row per plane; every signed `from` re-derives to its claimed address. I-8 every detected credit has exactly one dedupe key; ledger effects apply at most once per key. I-9 a sweep job exists for every custody-plane `confirmed` payment and never auto-terminates with funds on the deposit address. I-10 `finalized` cursors are monotonic. I-11 every money-moving signature has an audit row before the response releases; the hash chain is contiguous. I-12 gas re-billed ≤ gas actually spent on that merchant's payments, priced at execution.

Crash-recovery anchors per worker and the full failure-mode table: 02-lld §11.2–11.4. Delivery semantics pinned: **at-least-once on the message plane, exactly-once effect** at the dedupe points (event ingestion, ledger postings, CAS transitions, sign idempotency, nonce/hash identity); consumers order by `(block.number, log_index)`, never arrival time.

## II.2 Public API & checkout (from 03-lld-api-integrations.md — C owns the public API, checkout session, and webhook contract)

### II.2.1 OpenAPI-first conventions

`packages/api-contract/openapi.yaml` (OpenAPI 3.1) is the source of truth; handlers are written against generated types; CI gates: Spectral lint, breaking-change detection (additive-only within `/v1`), golden contract tests, runtime schema validation. Host `api.<domain>`, path-versioned `/v1`, JSON only, TLS 1.2+, behind CloudFront + WAF. Dated schema revision `api_version: "2026-10-01"` echoed in webhook envelopes; payment `status` is a **closed** enum pinned to charter §2.7. Live vs test is selected by key prefix (`pk_live_`/`pk_test_`), not host; objects carry `livemode`; data is hard-partitioned per environment.

### II.2.2 Authentication — key pair + HMAC request signing (frozen F2; C's text verbatim)

Key id `pk_live_…`/`pk_test_…` (prefix + ULID, safe to log); secret `sk_live_` + 32 random bytes base64url, displayed **once** at creation, used only as the HMAC key. Secrets are envelope-encrypted under KMS server-side (verification needs the raw secret — CR-03); dashboard re-reveal exists behind step-up TOTP + audit.

Every request carries three headers:

| Header | Value |
|---|---|
| `X-Api-Key` | the key id (`pk_…`) |
| `X-Timestamp` | Unix seconds at send time |
| `X-Signature` | `v1=<hex hmac>` (space-separated list if the client holds two secrets mid-rotation) |

**Canonical string** (exactly four lines joined with `\n`, no trailing newline):

```
1. X-Timestamp value, as sent            e.g. 1790847000
2. HTTP method, uppercase                e.g. POST
3. path + "?" + raw query (if any)       e.g. /v1/payments  — byte-for-byte as sent: no re-ordering, no re-encoding
4. lowercase hex SHA-256 of the raw request body bytes; for an empty body the well-known
   e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855
```

`X-Signature: v1=` + lowercase hex of `HMAC-SHA256(secret_string_as_UTF-8, canonical_string)`. The HMAC key is the **entire secret string as displayed** (including the `sk_live_` prefix), UTF-8 bytes, no decoding. Verification order: key lookup → `|now − X-Timestamp| ≤ 300 s` → constant-time compare against every `v1=` candidate → IP allowlist → scope check → idempotency. Replay inside the window is neutralized by the required `Idempotency-Key` on mutating POSTs (nonce cache = GD-39).

**Worked example (values verify)** — secret `sk_live_sp-LVwjwmUiDMv9vCedEv5excU6aPft6GgIa1pnJwcs`:

```
POST /v1/payments     X-Api-Key: pk_live_01M2YXHZQGWRB8Q1M2JE73J8AR     X-Timestamp: 1790847000
body: {"amount":10000,"currency":"USD","asset":"USDT","chain":"tron","description":"Order SO-1042","metadata":{"order_id":"SO-1042"},"success_url":"https://shop.example/thanks","cancel_url":"https://shop.example/cart"}

SHA-256(body)      = d848237aee1b423b43786553fcc3690c4696dd4b801e451bc401dba0455892ae
canonical string   = "1790847000\nPOST\n/v1/payments\nd848237aee1b423b43786553fcc3690c4696dd4b801e451bc401dba0455892ae"
X-Signature: v1=2fab3a501b12bc38cda2229d22517ed87d58047f76e3bef40d84cbf30b903c21

GET with query (empty-body hash), X-Timestamp: 1790847042:
canonical = "1790847042\nGET\n/v1/payments?status=settled&limit=20\ne3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
X-Signature: v1=d671d27f674ff68ebc7078e004f40bf26f1ebb0ea72c466596d9ef15c17ecf98
```

```js
import { createHash, createHmac } from "node:crypto";
function sign(secret, ts, method, pathWithQuery, rawBody = "") {
  const bodyHash = createHash("sha256").update(rawBody, "utf8").digest("hex");
  const canonical = `${ts}\n${method.toUpperCase()}\n${pathWithQuery}\n${bodyHash}`;
  return "v1=" + createHmac("sha256", secret).update(canonical, "utf8").digest("hex");
}
```

**Key lifecycle:** create via dashboard or `POST /v1/apps/{app_id}/api_keys` (admin scope); rotate mints a successor with a 24 h dual-validity window; immediate kill via DELETE; every key exposes `last_used_at`/`last_used_ip`. **Scopes (canonical names — CR-10):** `read`, `write:payments`, `write:payouts`, `admin`; additive; immutable after creation (rotate to change); webhook-endpoint management rides the scope of the events it subscribes to; violations return `permission_denied` + `required_scope`. **Structurally out of reach of any API key:** payout destinations, team, KYB, exports, org security (dashboard + step-up only; II.5 §4). **Optional IP allowlist:** up to 20 CIDRs per key, enforced post-auth, recommended for `write:payouts` keys `⚠ verify connecting-IP header plumbing`. **Rate limits:** per-key token bucket, default 10 rps sustained / burst 20, per-endpoint-class overrides; 429 + `Retry-After` + rate-limit response headers `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset` (IETF draft style — P-09 `⚠`).

### II.2.3 Resource surface (summary; full schemas 03-lld §2)

Common conventions: every object has `id` (typed-prefix ULID), `object`, `livemode`, timestamps, `metadata` (≤50 keys, never shown to payers; list-filtering on up to 4 merchant-declared indexed keys per app — P-09 `⚠`). **Money:** crypto = integer base-unit **JSON strings** + `asset_decimals` + `*_display`; fiat = integer minor units + ISO-4217 `currency`. Chain slugs (closed): `ethereum, bsc, polygon, arbitrum, optimism, base, tron` (test mode maps each to its testnet). Assets: `ETH, BNB, POL, TRX, USDT, USDC` (TRX restored per CR-21); valid pairs served by `GET /v1/rates` + the method matrix.

| Resource | Endpoints | Scope |
|---|---|---|
| `payments` | `POST /v1/payments` · `GET /{id}` · `GET` list · `POST /{id}/cancel` · `POST /{id}/resolve` | WP / R |
| `payment_links` | `POST` · `GET /{id}` · list · `POST /{id}/deactivate` — each completed payer flow spawns a fresh payment carrying `link_id`; fixed or open amounts | WP / R |
| `invoices` | `POST` (draft) · `/finalize` · `/send` · `/void` · `GET /{id}` · list — documentary status (`draft|open|paid|void|past_due`); money truth stays on the payment; `number` format `INV-{YYYY}-{6-digit per-merchant sequence}` (P-09 `⚠`) | WP / R |
| `payouts` + `payout_batches` | **Phase-2** (`feature_not_available` until enabled): `POST /v1/payouts`, `POST /v1/payout_batches` (≤1000 items, per-item `client_reference` idempotency), `GET /{id}/items` | WO |
| `apps` | `GET /v1/apps/current` · `PATCH` · `/api_keys` CRUD + `/rotate` — app creation/deletion is dashboard-only | R / A |
| `webhook_endpoints` | `POST` · `GET/{id}` · list · `PATCH` · `DELETE` · `/rotate_secret` · `/test` | per-event rule / A |
| `events` | `GET /v1/events` (+`/{id}`) — returns exactly the delivered envelope bytes; the reconciliation backstop | R |
| `rates` | `GET /v1/rates?...` — non-binding preview; the binding quote lives only inside a payment | R |
| `balances` | `GET /v1/balances` (fee ledger + usage today) · `GET /v1/balances/ledger_entries` — read-only; nothing under it mutates | R |
| sandbox | `POST /v1/test/payments/{id}/simulate` · `POST /v1/test/debug/signature` (P-10) — test keys only | — |

**Payment create:** `amount` (fiat minor) + `currency` required; optional `asset`+`chain` pin the rail now (address bound + quote locked ⇒ `pending`), else the payer picks at checkout (`created`); `expires_in` 600–86400 s (default 3600). Quote block `{fiat_amount, crypto_amount, asset_decimals, rate, quote_expires_at}` — quote TTL default 15 min; `rate` is a record, never a calculator. Tolerances: under 50 bps / over max(100 bps, dust) (CR-16), merchant-configurable per app. `resolve` actions: `accept_partial` | `write_off`; unresolved underpayments auto-resolve 24 h after expiry per app policy (default `accept_partial`). Cancel allowed in `created|pending` only.

**Status ↔ event mapping (frozen; the single place the `settled`-state/`payment.completed`-event asymmetry is reconciled):**

| `status` | code | Meaning | Event (charter §2.9) |
|---|---|---|---|
| `created` | 0 | Intent exists; no rail chosen | `payment.created` |
| `pending` | 1 | Address bound + quote locked | — |
| `detected` | 2 | Deposit seen, 0/N confirmations | `payment.detected` |
| `confirming` | 3 | `confirmations.count/required` rising | — |
| `confirmed` | 4 | Final per chain policy; amount within tolerance | `payment.confirmed` |
| `energy_provisioning` | 5 | TRON only: pre-sweep energy | — |
| `sweeping` | 6 | Direct sweep in flight | — |
| `settled` | 7 | Sweep landed; counts toward metering | `payment.completed` |
| `underpaid` | 10 | Below due − tolerance; sub-flow open | `payment.underpaid` |
| `overpaid` | 11 | Above due + tolerance; surplus recorded | `payment.overpaid` |
| `expired` | 12 | Window elapsed or canceled | `payment.expired` |
| `failed` | 13 | Operational failure / written-off underpayment | `payment.failed` |

Terminal: `settled`, `expired`, `failed`; codes 8–9 reserved; the API returns `status` + `status_code` + `status_label` (numeric-enum + human-label, T §13 Adopt E1/E2). `confirming`, `energy_provisioning`, `sweeping` emit no webhooks (visible via GET + SSE). Payout enum: `created(0) → approved(1) → queued(2) → signed(3) → broadcast(4) → confirming(5) → confirmed(6) | failed(9)`; events `payout.created`, `payout.sent` (at broadcast), `payout.confirmed`, `payout.failed`, plus `batch.completed`.

### II.2.4 Idempotency, pagination, errors

**Idempotency (frozen F3):** `Idempotency-Key` honored on all POSTs, **required** on money-mutating creates. Table `idempotency_keys` (registry addendum, II.4): logical key `(api_key_id, method, path, idempotency_key)`; stores body fingerprint + response snapshot, 24 h. Rules: first sight executes and stores (2xx + deterministic 4xx; never 429/5xx); same key + same fingerprint replays verbatim with `Idempotency-Replayed: true`; same key + different fingerprint ⇒ 409 `idempotency_conflict`; still in flight ⇒ 409 `idempotency_in_flight` + `Retry-After` (90 s watchdog reaps crashed executions `⚠`).

**Pagination:** `limit` (1–100) + opaque base64url cursor, ULID-anchored keyset (`WHERE id < anchor ORDER BY id DESC`); envelope `{object: "list", data, has_more, next_cursor}`. **Filtering:** flat query params; unknown params are a `validation` error, never ignored.

**Errors — RFC 9457 `application/problem+json`:** `type` = `https://docs.<domain>/errors/<slug>` (slug is the contract), `title`, `status`, `detail`, `instance`, + `request_id` (bare ULID, echoed as `X-Request-Id`; no prefix — registry decision, Part IV §3) and field-level `errors[]`. Closed slug catalog (**20 slugs — the catalog closes at 20, P-02**): `validation` 400 · `chain_unsupported` 400 · `authentication_error` 401 · `timestamp_out_of_range` 401 (server time in detail) · `signature_invalid` 401 · `billing_suspended` 402 (merchant suspended by dunning — blocks creating new payments/links/invoices; NEVER blocks sweeps, confirmations, or reads) · `daily_limit_reached` 402 (`POST /v1/payments` when the plan's `hard_limit` soft-block applies) · `permission_denied` 403 · `ip_not_allowed` 403 · `account_suspended` 403 (reserved for compliance/risk suspension — blocks all non-read API) · `feature_not_available` 403 · `insufficient_plan` 403 · `not_found` 404 (foreign-app ids indistinguishable — anti-enumeration) · `idempotency_conflict` 409 · `idempotency_in_flight` 409 · `state_conflict` 409 (+`current_status`) · `quote_expired` 409 · `rate_limited` 429 · `internal_error` 500 · `service_unavailable` 503.

**Suspension three-way distinction (P-02 — this table accompanies the catalog everywhere it appears):**

| Slug | HTTP | Trigger | What it blocks |
|---|---|---|---|
| `billing_suspended` | 402 | Merchant suspended by dunning (II.4.6) | Creating new payments/links/invoices; NEVER blocks sweeps, confirmations, or reads |
| `daily_limit_reached` | 402 | Plan `hard_limit` soft-block at `POST /v1/payments` | New payment creation only |
| `account_suspended` | 403 | Compliance/risk suspension | All non-read API |

### II.2.5 End-to-end payment sequence

```mermaid
sequenceDiagram
    autonumber
    participant MS as Merchant-server
    participant API as api
    participant CK as checkout
    participant PB as Payer
    participant CH as Chain
    participant WT as watchers
    participant CF as confirmator
    participant SW as sweeper
    participant WD as webhook-dispatcher

    MS->>API: POST /v1/payments with Idempotency-Key
    API-->>MS: 201 pay_... status created, checkout_url
    MS-->>PB: redirect to checkout_url
    PB->>CK: GET /p/pay_...
    CK->>API: internal payer projection fetch
    PB->>CK: picks asset+chain
    CK->>API: POST select - quote lock + address bind via signer per II.1
    API-->>CK: pending, deposit_address, quote, countdown
    CK-->>PB: local QR + SSE /p/pay_.../stream opens
    PB->>CH: wallet sends USDT to deposit address
    WT->>CH: scan blocks and logs per II.1
    WT->>CF: transfer event enqueued
    CF->>API: deposit seen - state detected
    Note over API,WD: every state write commits events + webhook_outbox rows in one Postgres tx
    WD->>MS: POST payment.detected signed per charter 2.9
    CF->>API: n of N reached - confirming then confirmed
    WD->>MS: POST payment.confirmed
    MS-->>WD: 200 within 10s
    SW->>CH: direct sweep to merchant payout address per charter 2.1
    SW->>API: sweep landed - state settled
    WD->>MS: POST payment.completed
    CK-->>PB: SSE pushes settled - success page, then success_url
```

Notes — **1** all `WD→MS` posts go to the merchant's registered `webhook_endpoints`. **2** `WT`/`CF`/`SW`/signer interactions are reference-only here — II.1 owns them; per CR-11/P-01 the `settled` write shown at step 19 is executed by `confirmator` on the `sweeps.finality` event emitted by `sweeper`. **3** step 7's select is a checkout-session call, not a merchant-API call; with asset+chain pinned at create, steps 6–8 collapse into step 1. **4** the outbox note is the delivery-reliability hinge (II.3). **5** TRON inserts `energy_provisioning` between `confirmed` and the sweep. **6** status pushes ride Redis pub/sub published on state commit. **7** merchant fulfillment may trigger on `payment.confirmed` (funds final at the deposit address) or conservatively on `payment.completed` — the plugin default is `confirmed`.

### II.2.6 Checkout app (`checkout`, `pay.<domain>`)

Routes: `GET /p/{payment_id}` (pay), `GET /l/{link_id}` (link landing), `GET /i/{invoice_id}` (invoice), `GET /p/{id}/stream` (SSE), `GET /p/{id}/status` (polling fallback), `POST /p/{id}/select` / `refresh-quote` / `refund-address`, `/pos/*` (Phase-2, dashed).

- **Session contract (frozen F6):** first GET sets an HttpOnly/Secure/SameSite=Lax cookie (24 h) bound server-side to the payment ids this browser opened; POSTs require it + double-submit CSRF. The URL ULID is the capability to view; the session binds actions. The **payer projection** is a strict whitelist (`id, status*, amount, currency, asset, chain, quote, deposit_address, amount_paid, confirmations, underpayment, overpayment, expires_at, merchant_display, success/cancel_url`; `txs[]` reduced to `{hash, chain}`); never `metadata`, `app_id`, or ledger data. The browser never holds an API key.
- **Page states** map 1:1 to payment states (03-lld §5.4): picker → pay screen (address, local QR, countdown) → "payment seen" → `confirming (n/N)` → a single payer-facing "Confirmed — finishing up" covering `confirmed`/`energy_provisioning`/`sweeping` → success/redirect; `underpaid` shows a top-up UX (remaining amount on the same address, fresh top-up countdown); `overpaid` shows success-with-notice + optional refund-address capture.
- **Quote mechanics:** `select` locks the quote for its TTL; expiry pre-deposit blurs the screen and `refresh-quote` re-prices on the same address; a deposit within tolerance of an expired quote is honored if it confirms inside the payment window (quote = payer promise; `expires_at` = the hard boundary).
- **QR + deep links:** QR rendered **locally** (T §13 Avoid: quickchart.io exfiltrated TOTP secrets); payload = bare address; EIP-681 wallet buttons behind a per-wallet allowlist `⚠ verify URI forms`; TRON deep-link = GD-24.
- **SSE:** named event `payment_status` with monotonic `id:` for `Last-Event-ID` resume, 15 s heartbeats; transport = Redis pub/sub `payment.status.{payment_id}` published on state commit; fallback polling every 5 s ± 1 s jitter. Hundreds of concurrent streams at charter scale — trivially horizontal, no sticky sessions.
- **Anti-abuse:** 80-bit-random ULIDs + uniform `not_found`; per-IP/session/link rate limits (link→payment creation 5/hour/IP/link — the commit is what binds an address, page views never do); no CAPTCHA at MVP (GD-26); strict CSP (`default-src 'self'`, zero third-party origins), `X-Frame-Options: DENY` (embedding = GD-51), `noindex`, no analytics, HttpOnly cookies, zero bundle secrets (CI-enforced).
- **A11y/mobile:** mobile-first; WCAG 2.1 AA (`aria-live` status region, countdown never color-only, ≥44 px targets, reduced-motion, full keyboard path); Lighthouse a11y ≥95 in CI; launch locales = GD-25.
- **POS mode (Phase-2, dashed):** kiosk layout on MVP primitives; dashboard-issued revocable device tokens; attendant PIN; zero new API surface beyond device registration.

### II.2.7 Sandbox / test mode

Same API, same host, same webhook machinery — `pk_test_` keys flip everything: `livemode: false`, hard data partition, chain ops route to Sepolia / BSC Testnet / Polygon Amoy / Arbitrum Sepolia / OP Sepolia / Base Sepolia / TRON Nile. **Chain slugs do not change in test mode** (`"ethereum"` means Sepolia under a test key) — merchant code is byte-identical across modes. Quotes use live rates against worthless testnet assets (real rounding). **Instant sandbox:** test keys at signup, before KYB (KYB gates live keys only). **Deposit simulator** (test only): `POST /v1/test/payments/{id}/simulate` `{"scenario": "detected"|"confirm"|"underpay"|"overpay"|"expire", "amount"?}` drives the full state machine + webhooks without faucet friction; response (P-11): 200 `{"payment": <payer projection incl. status/status_code>, "applied": {"from_status":"…","to_status":"…","event_emitted":"payment.…"}}`, 409 `state_conflict` for illegal transitions — full spec in 03 §7; live keys get `not_found` on the whole `/v1/test/*` tree ("magic amounts" rejected — they leak test semantics into live code paths). **HMAC debug endpoint (P-10, test mode only):** `POST /v1/test/debug/signature` — auth with a `pk_test_` key; request `{"method":"POST","path":"/v1/payments","query":"","body":"{…}","timestamp":1759650000}`; response `{"canonical_string":"…","body_sha256":"…","expected_signature":"v1=…"}` computed with the calling test key's secret; refused for live keys with the existing authentication-class slug (no new slug — 03 §4.3 catalog). Purpose: kills the #1 integrator failure mode, canonicalization drift. Faucet guidance per testnet in docs `⚠ links churn`. Dashboard live/test toggle recolors chrome and hard-partitions every view; a test endpoint never receives live events.

## II.3 Webhooks (contract: C; storage: D)

### II.3.1 Pinned contract (charter §2.9 verbatim)

Events `payment.created|detected|confirmed|completed|underpaid|overpaid|expired|failed`, `payout.created|sent|confirmed|failed`, `batch.completed` (closed list — invoice/link activity is observable through payment events carrying `invoice_id`/`link_id`); HMAC-SHA256 over the **raw body** with a per-endpoint secret; headers `Webhook-Id` (ULID), `Webhook-Timestamp`, `Webhook-Signature: v1=<hex>`; ±5 min replay tolerance; retry backoff 1m, 5m, 30m, 2h, 6h, 24h → dead-letter ≈3 days; dashboard redelivery; multiple endpoints per app; consumer dedupe on `Webhook-Id`. **Resolved (CR-02): `Webhook-Id` = the event's `evt_…` ULID — stable across every retry and redelivery and identical across endpoints of the same event**; the per-pair composite-id column 04-lld §2.5 once defined is dropped (the outbox row's own `out_` PK identifies the pair).

Endpoint object: `{id: wh_…, url (https only — plain HTTP never, test mode uses tunnels), events: ["payment.*"] or explicit list, disabled, secret: "whsec_…" (full value only in create/rotate response), secret_hint, last_delivery}`.

### II.3.2 Transactional outbox (frozen contract, 04-lld §2.5)

Every state transition commits **in one Postgres transaction**: (1) the state change; (2) an `events` row — the full envelope serialized at creation time (`GET /v1/events` serves it, every delivery sends it; redelivery months later is byte-identical); (3) one `webhook_outbox` row per matching enabled endpoint, resolved at commit time. No event is ever emitted outside a committed transaction.

```sql
CREATE TABLE webhook_outbox (
  id            TEXT PRIMARY KEY CHECK (id ~ '^out_[0-9A-HJKMNP-TV-Z]{26}$'),
  event_id      TEXT NOT NULL REFERENCES events(id),
  endpoint_id   TEXT NOT NULL REFERENCES webhook_endpoints(id),
  status        TEXT NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending','delivering','delivered','dead')),
  attempt_count SMALLINT NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),     -- schedule column: 1m,5m,30m,2h,6h,24h -> dead ~3d
  delivered_at  timestamptz,
  dead_at       timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, endpoint_id)                           -- exactly-once fan-out row per pair
);
CREATE INDEX webhook_outbox_due_ix ON webhook_outbox (next_attempt_at)
  WHERE status IN ('pending','delivering');
```

(Column set per CR-02: `webhook_id` removed; the `Webhook-Id` header is `event_id`.) Binding rules: same-transaction write by whoever flips the business state; the dispatcher is a **relay, not a source** — the `webhooks.deliver` queue is an accelerator and Redis loss loses no webhooks; claims use `FOR UPDATE SKIP LOCKED` with 10-min reclaim of stale `delivering` rows; every HTTP attempt inserts a `webhook_deliveries` row (headers, response code, ≤4 KiB body prefix, latency); redelivery resets the same row (`status='pending'`), so consumer dedupe still holds.

### II.3.3 Delivery mechanics

Send = `POST` of the stored envelope bytes; headers `Webhook-Id` (= `evt_` id), `Webhook-Timestamp` (unix seconds of this attempt), `Webhook-Signature: v1=<hex>` (two **space-separated** `v1=` values during rotation grace — CR-13), `User-Agent: Gateway-Webhooks/1.0`. Success = any 2xx within **10 s** total; `3xx` is a failure (redirects are never followed — that is how SSRF and signature-stripping proxies happen). **Egress safety:** HTTPS required; SSRF guard resolves DNS, rejects private/link-local/metadata ranges, and pins the resolved IP for the connection (DNS-rebinding defense `⚠ resolver-pinning mechanics in the chosen client`). Retry ladder = charter + full jitter ±10% + daily tail while <72 h ⇒ dead-letter at ~3 days, 9 attempts max. Per-delivery state machine `pending → delivering → delivered | retrying → dead_lettered`; failures are strictly per-endpoint. No automatic endpoint disablement at MVP (silent disablement loses merchants money quietly): alert email at 24 h of consecutive failures + dashboard banner (auto-disable = GD-38). DLQ rows retained 90 days (CR-15); dashboard + `admin` offer redeliver-one and redeliver-range (same `Webhook-Id`, fresh timestamp/signature).

```mermaid
flowchart TB
    SC["State transition commits in Postgres"] --> EV["events row written - envelope frozen (same tx)"]
    EV --> OB["webhook_outbox rows - one per matching endpoint (same tx)"]
    OB --> CL["webhook-dispatcher claims batch - FOR UPDATE SKIP LOCKED"]
    CL --> EQ["BullMQ delivery job per endpoint"]
    EQ --> AT["POST raw envelope - 10s timeout, HTTPS, SSRF guard"]
    AT -->|"2xx"| OK["delivered - recorded in webhook_deliveries"]
    AT -->|"timeout / non-2xx / 3xx"| Q{"younger than 72h?"}
    Q -->|"yes"| BK["retry ladder 1m, 5m, 30m, 2h, 6h, 24h then daily - each with 10% jitter"]
    BK --> AT
    Q -->|"no (~3 days)"| DL["dead_lettered (DLQ, 90d retention per CR-15)"]
    DL --> RD["dashboard redelivery - same Webhook-Id, fresh signature"]
    RD --> AT
    OK -.-> RC["consumer: verify sig, check timestamp, dedupe Webhook-Id, 2xx fast"]
```

Notes — **1** `SC→EV→OB` is one transaction: the atomicity point of the whole system. **2** `CL` scales horizontally; SKIP LOCKED prevents double-claims. **3** `AT` failures count per endpoint; other endpoints of the same event are unaffected. **4** ladder = charter §2.9 verbatim + jitter + daily tail. **5** `RD` reuses the stored envelope — byte-identical payload. **6** `RC` is the consumer contract below.

### II.3.4 Envelope + example payload (computed; signature verifies)

Envelope (frozen): `{ "id": "evt_…", "type": "<event name>", "created_at": "<RFC3339>", "api_version": "2026-10-01", "data": { "object": { …full resource snapshot at commit time… } } }`. Example `payment.confirmed` — secret `whsec_YsTMnQJKnEOWP7wYB7NLx09Lf-Eld4-G`, HMAC over the compact serialization:

```
Webhook-Id: evt_01M3VD1YQGXT19G2Q4PQYW6K9G
Webhook-Timestamp: 1790847287
Webhook-Signature: v1=d4c1b17766895e07b851d930ea5a9797178dc5de1edf302ac507d6b120495bc2
```

```json
{
  "id": "evt_01M3VD1YQGXT19G2Q4PQYW6K9G",
  "type": "payment.confirmed",
  "created_at": "2026-10-01T09:34:46Z",
  "api_version": "2026-10-01",
  "data": {
    "object": {
      "id": "pay_01M3VCSCA85BX0YWH28F5PQEDM",
      "object": "payment",
      "livemode": true,
      "app_id": "app_01M2YXHNZ0KKC67MXE869KR2WK",
      "status": "confirmed",
      "status_code": 4,
      "status_label": "Confirmed",
      "amount": 10000,
      "currency": "USD",
      "asset": "USDT",
      "chain": "tron",
      "quote": {
        "fiat_amount": 10000,
        "crypto_amount": "100030009",
        "crypto_amount_display": "100.030009",
        "asset_decimals": 6,
        "rate": "0.9997",
        "quote_expires_at": "2026-10-01T09:45:05Z"
      },
      "deposit_address": "TVPD7fiDDeHdTPmz23jesRai5BXh7QLktd",
      "address_id": "addr_01M3VCSCA8649KA8H2ZZX546JW",
      "amount_paid": "100030009",
      "amount_paid_display": "100.030009",
      "confirmations": { "count": 19, "required": 19 },
      "txs": [
        {
          "id": "tx_01M3VCZY901S23ZMT09XY1E5VF",
          "type": "deposit",
          "chain": "tron",
          "hash": "631273198f00b426fec6b8f686fe566c9eac98a0196fcf1ea663cb89c808cc79",
          "amount": "100030009",
          "detected_at": "2026-10-01T09:33:40Z",
          "confirmed_at": "2026-10-01T09:34:46Z"
        }
      ],
      "underpayment": null,
      "overpayment": null,
      "description": "Order SO-1042",
      "metadata": { "order_id": "SO-1042" },
      "checkout_url": "https://pay.gateway.example/p/pay_01M3VCSCA85BX0YWH28F5PQEDM",
      "success_url": "https://shop.example/thanks",
      "cancel_url": "https://shop.example/cart",
      "expires_at": "2026-10-01T10:30:05Z",
      "created_at": "2026-10-01T09:30:05Z",
      "updated_at": "2026-10-01T09:34:46Z"
    }
  }
}
```

A computed `payment.underpaid` example lives in 03-lld §6.6. **Test-fire** (`POST /v1/webhook_endpoints/{id}/test`): synthetic event, id `evt_test_…`, not written to the event store, signed normally. **Secret rotation:** new `whsec_` returned once; old valid 24 h with both signatures sent; step-up in dashboard / `admin` scope via API; audited.

### II.3.5 Consumer guidance (shipped verbatim in docs; 03-lld §6.8)

1. Verify before parse: HMAC the raw body, constant-time compare against every `v1=` candidate. 2. Check `Webhook-Timestamp` within ±5 min. 3. Dedupe on `Webhook-Id`; keep seen-ids ≥3 days. 4. Return 2xx fast (<10 s): enqueue, then process. 5. **No ordering guarantee** (CR-14 — per-payment events are usually in order, never provably); treat `data.object` as a snapshot at `created_at`; reconcile by paging `GET /v1/events` or re-fetching the object. The worked Node verifier snippet ships in docs and in the plugin source. Design note kept from C: Svix/Stripe-style signing of `id.timestamp.body` was considered; the charter pins body-HMAC, and the `v1=` tag leaves room for a `v2` signed-headers scheme without breaking anyone.

## II.4 Data & ledger (from 04-lld-data-billing.md — D owns table names, DDL, accounts, posting rules, queue names, counter keys)

### II.4.1 Canonical table registry (frozen names, verbatim; + synthesizer addendum)

| Domain | Tables |
|---|---|
| Identity & access | `merchants`, `users`, `merchant_members`, `sessions`, `totp_credentials`, `recovery_codes`, `audit_log` |
| Integration | `apps`, `api_keys`, `webhook_endpoints`, `webhook_outbox`, `webhook_deliveries`, `events` |
| Catalog | `chains`, `assets`, `payment_methods` |
| Money-in | `payments`, `payment_links`, `invoices`, `invoice_line_items`, `deposit_addresses`, `chain_txs`, `sweeps` |
| Money-out (phase-2) | `payouts`, `payout_batches`, `payout_batch_items`, `payout_destinations` |
| Treasury | `gas_wallets`, `gas_topups`, `energy_operations` |
| Billing | `plans`, `subscriptions`, `usage_rollups`, `fee_invoices`, `fee_invoice_items`, `credits`, `ledger_accounts`, `ledger_entries` |
| Compliance | `kyb_records`, `screening_results` (phase-2 hook) |

**Registry addendum (F — consolidating tables the per-role docs require but the registry missed; D owns final DDL):** `chain_cursors`, `chain_recent_blocks`, `chain_nonces`, `signer_keys`, `signing_audit` (02-lld §2.3/§9), `idempotency_keys` (03-lld §3), `payout_approvals` (02-lld §9.5c), `dual_control_requests` (05-lld §6.4 action-request rows), `support_grants` (05-lld §6.3), `tos_acceptances` (05-lld §3.1 versioned acceptance records). Resolved renames: `payout_destinations` is canonical (B's `merchant_payout_addresses` — CR-07); `watch_addresses` is folded into `deposit_addresses` as watch columns (CR-19).

**2026-10-05 patch wave:** full DDL for the ten addendum tables above now lives in 04 §2 (they are no longer registry-only names), and three tables join the registry: `chain_policy` (per-chain/asset dust-floor, min-sweep, fee-cap-ratio, high-value-tier config — P-07), and `staff_users` + `staff_sessions` (staff identity and staff sessions, `sta_`/`sts_`, separate from merchant `sessions` — P-08). Authoritative table count: **see 04 §registry** (P-14 recount lives there).

### II.4.2 Core ERD (money-in + billing; identity/integration ERD: 04-lld §1.1)

```mermaid
erDiagram
    merchants ||--o{ apps : "owns"
    apps ||--o{ payments : "creates"
    payment_links ||--o{ payments : "spawns"
    invoices ||--o{ payments : "collected by"
    payments ||--o| deposit_addresses : "assigned"
    deposit_addresses ||--o{ chain_txs : "receives"
    payments ||--o{ chain_txs : "credited by"
    payments ||--o| sweeps : "settled by"
    sweeps ||--o| gas_topups : "preceded by"
    sweeps ||--o| energy_operations : "preceded by (TRON)"
    gas_wallets ||--o{ gas_topups : "sends"
    merchants ||--o{ payout_destinations : "registers"
    payout_destinations ||--o{ sweeps : "receives"
    plans ||--o{ subscriptions : "priced by"
    merchants ||--o| subscriptions : "subscribes"
    merchants ||--o{ usage_rollups : "metered into"
    merchants ||--o{ fee_invoices : "billed via"
    fee_invoices ||--o{ fee_invoice_items : "itemizes"
    fee_invoice_items }o--o| ledger_entries : "claims"
    fee_invoices ||--o| deposit_addresses : "stablecoin pay-to"
    merchants ||--o{ ledger_accounts : "party to"
    ledger_accounts ||--o{ ledger_entries : "posts to"
```

Notes — **1** `chains`/`assets`/`payment_methods` (catalog) hang off this core: `assets.decimals` is **the only place decimals exist** (closes the 6-vs-18-decimal USDT risk, T §7); `chains.testnet_of` implements the charter §2.2 mainnet↔testnet mapping so coverage pages generate from data (T §13 Avoid: stale curation). **2** `deposit_addresses` carries derivation path/index, status `fresh → assigned → observed → retired → quarantined` + watch tier columns (CR-19), cooldown timestamps, and `purpose ∈ (payment, fee_invoice)` — per-invoice stablecoin collection reuses the entire deposit pipeline. **3** `sweeps.to_payout_destination_id` must reference a registered, step-up-verified, activation-elapsed destination — enforced again inside `signer` (I-2). **4** `payout_destinations` carries the step-up fields + `activation_delay_until` (24 h cooldown, CR-06). **5** The billing side never touches payment funds: `fee_invoices` collect via Stripe or a fresh `purpose='fee_invoice'` address — never a pooled balance (T §13.1). **6** `ledger_accounts`/`ledger_entries` replace the teardown's scalar `total_unpaid_fees` with real double-entry. Money-out (phase-2) ERD: 04-lld §1.3.

### II.4.3 DDL conventions and core excerpts (full DDL: 04-lld §2)

ULID-as-text PKs with typed prefix + CHECK (near-append B-tree inserts, self-describing ids); `timestamptz` UTC; amounts `NUMERIC(78,0)` + `asset_id` FK, fiat `BIGINT` minor units; FKs `ON DELETE RESTRICT` (money history never cascades away); state columns TEXT + CHECK against charter vocabulary (numeric codes live at the API layer). Key excerpt — `payments`:

```sql
CREATE TABLE payments (
  id              TEXT PRIMARY KEY CHECK (id ~ '^pay_[0-9A-HJKMNP-TV-Z]{26}$'),
  merchant_id     TEXT NOT NULL REFERENCES merchants(id),
  app_id          TEXT NOT NULL REFERENCES apps(id),
  payment_link_id TEXT REFERENCES payment_links(id),
  invoice_id      TEXT REFERENCES invoices(id),
  state           TEXT NOT NULL DEFAULT 'created' CHECK (state IN
    ('created','pending','detected','confirming','confirmed',
     'energy_provisioning','sweeping','settled',
     'underpaid','overpaid','expired','failed')),       -- charter §2.7 verbatim
  fiat_amount_minor   BIGINT NOT NULL CHECK (fiat_amount_minor > 0),
  fiat_currency       CHAR(3) NOT NULL,
  asset_id            TEXT NOT NULL REFERENCES assets(id),
  asset_amount_due    NUMERIC(78,0) NOT NULL,
  quote_rate          NUMERIC(38,18) NOT NULL,           -- record only; never arithmetic input
  quote_expires_at    timestamptz NOT NULL,
  asset_amount_received NUMERIC(78,0) NOT NULL DEFAULT 0,
  underpay_tolerance_bp SMALLINT NOT NULL DEFAULT 0,     -- effective value materialized from app config (business default 50)
  deposit_address_id  TEXT REFERENCES deposit_addresses(id),
  settled_at          timestamptz,                       -- METERING POINT: set exactly once on settled
  usd_value_minor     BIGINT,                            -- USD snapshot frozen at settlement for cap/overage math
  metadata            JSONB NOT NULL DEFAULT '{}',
  idempotency_key     TEXT,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX payments_app_idem_uq ON payments (app_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX payments_hot_states_ix ON payments (state, quote_expires_at)
  WHERE state IN ('created','pending','detected','confirming','confirmed','energy_provisioning','sweeping');
CREATE INDEX payments_rollup_ix ON payments (merchant_id, settled_at) WHERE settled_at IS NOT NULL;
```

`chain_txs` is monthly-partitioned, append-only history with dedupe unique `(chain_id, txid, log_index, observed_at)` and `status ∈ (seen, confirming, final, orphaned, replaced)` — chain-observation status deliberately distinct from business state; reorgs write `orphaned` rows, never updates. `sweeps` (ids `swp_`) carries the destination FK, gas cost (native + USD snapshot), and — per CR-04 — the **state vocabulary of II.1's sweep machine** (D's eight-state CHECK is regenerated from 02-lld §6.2 at implementation). `api_keys` stores `secret_enc` envelope-encrypted + `dek_id` (CR-03 — not a hash; HMAC verification needs the raw secret), scopes TEXT[], `ip_allowlist CIDR[]`, `revoked_at`. `events` CHECKs the charter event catalog verbatim.

**Ledger tables (04-lld §2.7):** `ledger_accounts(code UNIQUE, type ∈ asset|liability|revenue|expense|contra, currency_mode ∈ fiat_usd|crypto)`; `ledger_entries(txn_group_id, account_id, direction, exactly-one-of amount_minor | amount_base+asset_id, event_type, source_type/source_id, reversal_of, posted_at)` with: partial unique `(event_type, source_id, account_id, direction) WHERE reversal_of IS NULL` (idempotent postings); **role REVOKE + trigger = append-only**; a `DEFERRABLE INITIALLY DEFERRED` constraint trigger asserts per-group, per-unit Σdebits = Σcredits at COMMIT.

### II.4.4 Money rules and chart of accounts

Money rules (apply everywhere): never float (BigInt + NUMERIC only); base units at rest and in transit, decimals applied only at presentation edges (banker's rounding, display only); rates are records, not calculators; cross-unit postings never convert implicitly — balance is per unit, crypto↔USD linkage is two balanced sub-groups under one `txn_group_id` + a recorded quote id; **fees are billed, not deducted** — the sweep moves the payer's full amount; billing lives entirely in this ledger (the structural answer to T §13.1's custody-vs-fees tension).

| Code pattern | Type | Unit | Purpose |
|---|---|---|---|
| `ar.fees:{mer}` | asset | USD | Per-merchant fee receivable (subscription, overage, value-cap) |
| `ar.gas:{mer}` | asset | USD | Per-merchant gas re-billing receivable (at cost) |
| `rev.subscription` | revenue | USD | Subscription revenue |
| `rev.fees` | revenue | USD | Overage + value-cap fee revenue |
| `rev.gas_recovery` | revenue | USD | Gas re-billed at cost (pairs with `exp.gas.*`, net ≈ 0 by design) |
| `cash.stripe` | asset | USD | Funds received via Stripe `⚠ gross/fee split mapping` |
| `cash.stablecoin:{chain}` | asset | crypto | Stablecoins received on per-invoice fee addresses |
| `gas_wallet:{chain}` | asset | crypto | Mirror of each operator gas wallet; reconciled vs chain |
| `exp.gas:{chain}` | expense | crypto | Native burned fronting top-ups/sweeps/energy |
| `liab.credits:{mer}` | liability | USD | Prepaid credits (a ledger balance, not held funds) |
| `exp.writeoff` | expense | USD | Uncollectable receivables |
| `adj.clearing` | contra | USD/crypto | Manual adjustments — always paired, always referencing an audit row |

### II.4.5 Posting rules R1–R9 (the only ways money appears in the ledger; one `txn_group_id` each, idempotent, same transaction as the trigger)

| # | `event_type` | Trigger (producer) | Debit | Credit | Amount source |
|---|---|---|---|---|---|
| R1 | `subscription_charge` | period start / proration (`billing.invoice` job) | `ar.fees:{mer}` | `rev.subscription` | `plans.price_minor` (or prorated slice) |
| R2 | `overage_fee_accrued` | payment → `settled`, rollup position > plan N | `ar.fees:{mer}` | `rev.fees` | `usd_value_minor × overage_bp / 10000` |
| R2b | `value_cap_fee_accrued` | payment → `settled`, `usd_value_minor > value_cap_minor` | `ar.fees:{mer}` | `rev.fees` | excess × `value_cap_bp / 10000` |
| R3a | `gas_spent` | collect leg final — posted in `confirmator`'s settlement tx from the `sweeps.finality` `gas_cost` DTO, via billing's posting library (CR-09/P-01) | `exp.gas:{ch}` | `gas_wallet:{ch}` | `sweeps.gas_cost_native` (crypto legs) |
| R3b | `gas_rebill_accrued` | same trigger, same `txn_group_id` | `ar.gas:{mer}` | `rev.gas_recovery` | `sweeps.gas_cost_usd_minor` (USD quote at spend) |
| R4 | `gas_wallet_funded` | treasury top-up (admin action, dual control) | `gas_wallet:{ch}` | `adj.clearing` | on-chain amount |
| R5a | `fee_invoice_settled_stripe` | Stripe `invoice.paid` webhook | `cash.stripe` | `ar.fees:{mer}` + `ar.gas:{mer}` | invoice total per claim lines |
| R5b | `fee_invoice_settled_stablecoin` | `payment.settled` on the invoice's `purpose='fee_invoice'` address | `cash.stablecoin:{ch}` | `ar.fees:{mer}` + `ar.gas:{mer}` | received base units; over/short → carry per GD-31 |
| R6a/R6b | `credit_topup` / `credit_consumed` | credit purchase / invoice settled from credits | `cash.*` / `liab.credits:{mer}` | `liab.credits:{mer}` / `ar.*` | purchase / min(balance, total) |
| R7 | `receivable_written_off` | admin dunning terminal action (step-up + audit) | `exp.writeoff` | `ar.*:{mer}` | outstanding |
| R8 | `adjustment` | admin manual correction (maker-checker) | `adj.clearing` | target | operator-entered, role-bounded |
| R9 | `entry_reversed` | any correction of a posted group | mirror legs, sides swapped | — | original amounts; `reversal_of` set |

Invariants: balanced per group per unit (COMMIT-time trigger); append-only (reversals, never updates); attributed (`event_type` + `source_type/id`, no "misc"); idempotent (partial unique index — re-delivered jobs no-op); **derived balances only** — no `balance` column exists anywhere (vs Cryptrum's scalar `total_unpaid_fees`, T §7); daily reconciliations: (a) AR balances vs dashboard figures, (b) `gas_wallet:{chain}` vs on-chain balance ± in-flight, (c) every over-N settled payment has exactly one R2 entry, (d) `usage_rollups` vs `payments` recount — alert on non-zero drift. Settlement posting flow (P-01: ONE settlement transaction in `confirmator` — payment → `settled` + `events`/`webhook_outbox` + R2/R2b/R3 postings — then the metering Lua post-commit): diagram in 04-lld §3.6.

### II.4.6 Metering engine

**Published unit: one settled inbound payment** (charter §2.12) — payouts, refunds, expired/underpaid, sandbox, and payments to our own fee-invoice addresses do **not** count (the direct fix for Cryptrum's UNKNOWN "transaction" unit, T §3.2/§13.1).

- **Counter keys (frozen):** `meter:{merchant_id}:{yyyymmdd}` (count) and `…:usd` (INCRBY sum); **UTC day of `settled_at`** (CR-12 — dashboard copy shows "resets 00:00 UTC (hh:mm local)"); TTL 48 h; sandbox uses `meter:test:…` and never touches billing.
- **Metering point:** the settlement transaction (`settled_at` set exactly once under the terminal row lock — CR-11/P-01 place this in `confirmator`, triggered by `sweeps.finality`, with the Lua run post-commit); the atomic Lua INCR returns the payment's 1-based **position**, which decides overage (R2); if Redis is down the position is re-derived from Postgres — the ledger never depends on the counter.
- **Durable truth:** hourly `billing.rollup` recomputes whole days from `payments` into `usage_rollups` (idempotent upsert); drift resolves in favor of Postgres; counters are rebuilt by repair script.
- **Enforcement (≠ metering), at payment creation:** suspended ⇒ 402 `billing_suspended`; `count ≥ N` with `hard_limit=false` ⇒ allow + `overage_expected` flag; with `hard_limit=true` ⇒ 402 `daily_limit_reached` (soft-block on **new creations only**). Value-cap is applied at settlement, never at creation (amounts may be payer-chosen). Full flowchart: 04-lld §4.5.
- **Dunning:** `open → past_due (d3/d7/d12 emails) → suspended (+14 d) → canceled + write-off (+60 d, admin-approved)`. **Rule 4 (non-negotiable invariant): suspension never blocks sweeps, confirmations, or payout of already-received funds — merchant money is never hostage to fee collection.** `sweeper`/`confirmator` have no billing reads at all (the exact inversion of Cryptrum's custodial fee debit + forfeited top-ups, T §13.1 E8/E9).
- **Proration:** upgrades immediate with prorated R1; downgrades queue to period end; cancel lands on the PAYG floor plan; UTC period anchors; annual plans still invoice overage/gas monthly.

### II.4.7 Queue topology (frozen names; BullMQ on Redis 7)

Per-chain event queues are **separate queues per chain** — a halted or reorging chain must not head-of-line-block the others (CR-08); all other queues are single.

| Queue | Producer → Consumer | Concurrency / rate | Retry/backoff | Job id (dedupe) |
|---|---|---|---|---|
| `chain.events.{chain_id}` | watchers → `confirmator` | 8/chain | 5× exp 5s→5m | by kind (P-03): token `{chain}:{txid}:{log_index}` · native `{chain}:{txid}:native:{address}` · TRON finality `{chain}:{txid}:fin` · reorg `{chain}:reorg:{block_hash}` · cursor `{chain}:cursor:{height}` |
| `confirmations` | `confirmator` → self (delayed) | 16 | re-schedule til terminal | `pay:{payment_id}:confirm` |
| `sweeps` | `confirmator` (on `confirmed`) → `sweeper` | 4/chain (nonce lanes) | 8× exp 30s→30m, then DLQ | `swp:{sweep_id}` (P-03) |
| `sweeps.finality` | `sweeper` → `confirmator` (sole `settled` writer — P-01) | per 04 §5 | per 04 §5 | `swp:{sweep_id}:fin` |
| `gas.topups` | `sweeper` → self | 2/chain | 6× exp 30s→15m | `swp:{sweep_id}:gas` |
| `tron.energy` | `sweeper` → self | 2 | 6× exp 30s→15m | `swp:{sweep_id}:energy` |
| `webhooks.deliver` | outbox relay → `webhook-dispatcher` | 32; 10 rps per endpoint | schedule from `webhook_outbox.next_attempt_at` | `out:{outbox_id}:a{attempt}` |
| `billing.rollup` | hourly cron → `billing` | 4 | 3× exp 1m→15m | `rollup:{yyyymmddhh}` |
| `billing.invoice` | daily 00:10 UTC → `billing` | 2 | 3× exp 5m→1h | `invoice:{mer}:{period_end}` |
| `notifications.email` | `api`/`billing`/`dashboard` → `webhook-dispatcher` (doubles as mailer — GD-30) | 8 | 5× exp 1m→1h | `mail:{template}:{entity_id}` |

Conventions: exponential backoff with full jitter; completed jobs purged at 24 h, failures kept 7 d; **DLQ = a real `{queue}.dlq` queue** with replay/discard in `admin`; deterministic error classes (validation, schema mismatch) short-circuit to DLQ on attempt 1; every consumer is idempotent against Postgres. **Redis loss recovery (≤10 min, inside RTO):** flush, run the requeue sweep (re-enqueue outbox `pending/delivering`, non-terminal payments → `confirmations`/`sweeps`, non-terminal sweeps → `gas.topups`/`tron.energy`, re-register repeatables), rebuild today's `meter:*` from rollups + live counts, let caches refill lazily. Watcher cursors live in Postgres, so detection resumes gapless.

### II.4.8 Caching rules (Redis)

Cacheable: plan/subscription snapshot (5 m + explicit DEL), catalog (5 m), fiat quotes (TTL = validity window, immutable), API-key auth lookup (60 s + `key.revoked` pub/sub broadcast — 60 s is the documented revocation-lag ceiling), meter counters (rebuildable), idempotency snapshots (24 h, durable pair in Postgres). **Never cached:** ledger balances or any AR/credit position gating an action; payment/payout/sweep state read for money decisions; `payout_destinations` (signer re-verifies from Postgres); webhook secrets; KYB/suspension gates; anything feeding R1–R9. **Sessions live in Postgres, never Redis** (E's contract; Redis loss logs nobody out and elevates nobody). Binding rule of thumb: *Redis may make a request faster or a limit approximate; it may never make a money decision different.*

### II.4.9 Data lifecycle, PII, backups

- **Retention:** financial records ≥7 y after fiscal close (`⚠ counsel`, GD-02), WORM-archived after 3 y hot; `chain_txs` 24 monthly partitions hot then archived; webhook bodies/attempts 90 d; `events` 13 months for `/v1/events` (CR-15); audit append-only, 12 months hot then WORM ≥7 y; KYB PII = relationship + 5–7 y (`⚠ counsel`), deletion via maker-checker + crypto-erase; sessions purged 30 d after expiry; sandbox data 13 months rolling. **Addendum/new tables (P-14; full schedule in 04 §7):** `signing_audit` = financial 7 y class; `tos_acceptances` 7 y; `idempotency_keys` purged at 48 h; `support_grants` 2 y; `events` 13 months and webhook delivery bodies 90 d DLQ as above (CR-15-aligned); the remaining addendum + new tables (`staff_users`, `staff_sessions`, `chain_policy`, …) carry explicit rows in 04 §7.
- **PII encryption:** application-layer envelope encryption (AES-256-GCM, per-merchant/per-user DEKs wrapped by KMS — same boundary as the signer's envelope, different keys), not pgcrypto: gives crypto-erase across DB + replicas + backups, per-tenant blast radius, KMS audit; lookups via HMAC blind-index columns (GD-34). TOTP secrets and webhook secrets encrypted (not hashed — they must be read); passwords/recovery codes/session tokens hash-only.
- **Backups (NFR-8):** RDS multi-AZ sync standby; PITR 35 d (WAL-lag alarm at 60 s); daily cross-region encrypted snapshot (region-loss RPO 24 h, documented as best-effort — GD-54); nightly logical COPY of `ledger_entries`/`payments` to WORM storage; quarterly restore drills against RTO 1 h, replaying the requeue sweep after restore (Redis empty by design). Redis itself: no backups needed.
- **Migrations:** node-pg-migrate with raw SQL; forward-only in shared envs; expand/contract for zero-downtime; CHECK changes expand-first (`NOT VALID` → `VALIDATE`); partition pre-creation is a scheduled job with a missing-future-partition alarm, not a migration.

## II.5 Security, dashboard & ops (from 05-lld-security-dashboard-ops.md — E owns session/auth, step-up + destination lifecycle, RBAC, audit taxonomy, SLO/alert definitions)

### II.5.1 Threat-model summary (full STRIDE table: 05-lld §1)

Assets, ranked: **A1 master seeds** (total loss if compromised — KMS-wrapped, signer-only, no export op; residual = host memory scraping, accepted at MVP with HSM/MPC as the upgrade path, GD-13) · **A2 signer policy** (tamper ⇒ signing to attacker destinations — policy enforced *inside* the signer from Postgres-fed snapshots; refusal = SEV1) · **A3 gas wallets** (bounded float theft / sweep denial — outflows restricted to platform deposit addresses or self-ops per I-5; no withdrawal op at MVP, CR-17) · **A4 payout bindings** — **the #1 merchant-side target**: step-up + 24 h activation cooldown + all-admin notification + 7-day undo + first-use notice + signer enforcement + **no public-API surface at all**; residual = attacker holding merchant email + TOTP who waits out the cooldown (destination lock = GD-14) · **A5 API secrets** (forged calls within scopes until rotated; can never move funds — no destination mutation surface) · **A6 webhook secrets** (forged `payment.completed` to merchants — per-endpoint secrets, ±5 min window, step-up reveal, overlap rotation) · **A7 sessions** · **A8 KYB PII** (lives at the IDV vendor; we store refs + decision, not documents `⚠ vendor contract`) · **A9 staff access** (SSO + hardware keys, tiers, dual control, consented view-as) · **A10 audit integrity** (append-only + hash chain + WORM anchors) · **A11 ledger integrity** (double-entry invariants + reconciliation) · **A12 email domain** (SPF + DKIM + **single** DMARC ramped to `p=reject`; contrast T §11's three conflicting `p=none` records).

**Abuse cases (the T §13.1 problem — flat-fee + no payer KYC is laundering-shaped absent controls):** KYB mandatory before live keys (hard server-side gate); hybrid value cap + rolling 24 h/30 d aggregate caps with velocity flags → `admin` risk queue (GD-47); declared-industry/URL re-checks against fronting; address-screening vendor hook at `confirmator` with hold semantics (**phase-2, dashed** — MVP relies on IDV-vendor entity/watchlist screening); mass payouts ship only with maker-checker + screening + batch caps; published AUP with prohibited industries; SAR-escalation internal process (review queue → decision log → counsel/MLRO filing; no tipping-off; naming the MLRO/SAR owner = GD-55). ToS/Privacy/AUP are published **before** any onboarding and acceptance is a versioned record (`tos_acceptances`) — the signup route refuses to deploy without them (config assertion).

### II.5.2 Key-management zones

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

Notes — **1 CF** WAF: rate rules, bot control on auth, geo per policy; HSTS preload on all public hosts. **2** Zone-1 services hold no long-lived secrets beyond runtime credentials; client bundles hold none at all. **3** Zone-2 services hold runtime credentials only, via Secrets Manager, never baked. **4 SGN** — the charter §2.6 custodian; gas-wallet keys live here under the same discipline. **5 KMS** — the only money-zone egress; CloudTrail feeds alerting. **6 PG** — application-layer envelope encryption for webhook/API/TOTP secrets and IDV refs; session tokens and recovery codes hash-only. **7 ADM/IDP** — staff zone; WebAuthn hardware keys mandatory. **8 IDV/SCR** — dashed external partners; SCR is phase-2.

**Secret inventory & rotation (05-lld §2.2–2.3, condensed):** master seed — rotation only on suspected compromise (RB-08: freeze derivation → new plane via ceremony → priority-sweep old plane; scheduled rotation deliberately avoided `⚠ revisit annually`); merchant API secret — self-serve rotation, 24 h overlap; webhook secret — rotate with 24 h dual-signature overlap; sessions — rotate at login + elevation, mass revoke available; CSRF/link keys 30 d; gas-wallet keys on compromise or migration (dual control); vendor keys 90 d; DKIM 180 d; staff — instant IdP deprovision, 8 h max session. The **"argon2id only" vs HMAC design note** stands (CR-03): hash-only applies to compare-only credentials; the HMAC signing secret must be envelope-encrypted and recoverable, with one-time display as policy.

**CI/CD security gates (all block merge/deploy):** secret scanning over diffs + history; dependency + supply-chain audit; semgrep SAST (no dynamic SQL, no client-tree `process.env`, crypto-misuse rules); **bundle scan — the Cryptrum E13 lesson**: post-build walk of every client artifact fails on non-allowlisted env vars, known secret formats, or high-entropy anomalies (makes the bundle-secret class un-shippable, T §10 C10); headers/CSP integration test (nonce-based CSP, no `unsafe-inline`, HSTS, `frame-ancestors 'none'`, cookie attributes); IaC scan with CODEOWNERS second review on signer-subnet rules.

### II.5.3 Authentication and the session contract

**Signup → live gates, in order:** email verify → ToS/Privacy/AUP versioned acceptance → **TOTP enrollment mandatory** (locally rendered SVG QR — no third-party URL ever sees the secret, T §13 Avoid C1/E13; 10 recovery codes shown once, stored hashed) → **sandbox unlocked immediately** (`pk_test_`, before KYB — integrators need test mode before they commit) → KYB via IDV vendor (statuses `pending / approved / rejected / needs-info`; vendor webhook signature-verified) → **live keys hard-gated server-side on `kyb = approved`** (no UI-only gate, no staff bypass — overrides are dual-control KYB status changes) → plan selection. Full flow diagram: 05-lld §3.1. Login: generic failure messages; per-IP and per-account throttles; TOTP ±1 step; recovery-code use burns the code + emails; new-device heuristic notices; password change revokes other sessions; email change confirms to both addresses; passkeys are a phase-2 factor (the contract below is factor-agnostic).

**Session contract (frozen — reproduced verbatim in substance):**

| Property | `dashboard` (merchants) | `admin` (staff) |
|---|---|---|
| Mechanism | Server-side session row (Postgres), opaque 256-bit token, SHA-256 hash at rest | Same mechanism; separate **`staff_sessions`** table (`sts_`) keyed to `staff_users` (`sta_`) — NOT a partition of merchant `sessions` (P-08 resolves 05's open point; DDL in 04) |
| Cookie | `__Host-gw_session`; HttpOnly; Secure; SameSite=Lax; Path=/; no Domain | `__Host-gw_admin` on the `admin` origin |
| Idle / absolute timeout | 60 min sliding / 12 h | 15 min sliding / 8 h |
| Elevation | `elevated_until` (step-up window) | Same, used for dual-control confirmations |
| CSRF | SameSite=Lax **plus** per-session `X-CSRF-Token` on every state change; Origin/Sec-Fetch-Site checked | Same |
| Fixation | Session id rotated at login and at every elevation | Same |
| Concurrent sessions | Allowed; device list + per-session revoke + "sign out everywhere" | Allowed; visible to superadmin |
| Revocation latency | Immediate (server-side lookup every request; **no stateless JWT sessions anywhere**) | Same |

### II.5.4 Step-up ("sudo mode") and the payout-destination flow — the crown-jewel control

Step-up = TOTP re-entry opening a **10-minute** `elevated_until` window (countdown banner; never extended by use). Required, deny-by-default, for: payout-destination add/replace/disable; webhook-secret reveal/rotate; API-key create; member-role change/removal/ownership transfer; data export; 2FA/password/email changes; org security policy. API signals `step-up-required` as a problem type; dashboard prompts, elevates (rate-limited 5/h), retries.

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

Notes — **1** address validated per family and shown **whole** on a dedicated confirm screen. **2** `pending_activation` + `activation_at` is the **24 h cooldown (CR-06** — supersedes 02-lld's "15 min" reference). Exception: a merchant's *first* binding per asset, before any settled live payment, activates immediately (nothing to steal yet); evaluated server-side, audited, never applies again. **3** the undo email goes to **all** owner/admin members — the actor may be the attacker. **4** undo is deliberately catastrophic-safe: it assumes ATO; detection/confirmation continue, sweeps queue fail-closed until a human-verified dual-control release; a legitimate panic click costs dwell SLO, not funds. **5** replace = add-new + auto-disable-old at activation; disable-only is step-up but immediate. **6** the signer is the backstop (guard a-3): a compromised dashboard or sweeper cannot redirect funds by itself; refusals page. **7** destination mutations have **no public-API surface** — an exfiltrated API key can never move the payout target. Emergency cooldown override (dual-control) = GD-15.

### II.5.5 RBAC matrix (frozen; roles per charter §2.13 verbatim — merchant-side)

✓ = allowed; S = allowed with step-up; blank = denied. Deny-by-default; the server check is the control, UI hiding is convenience; denials emit `auth.permission.denied`.

| # | Action | owner | admin | finance | developer | viewer |
|---|---|---|---|---|---|---|
| 1 | View payments, detail, timeline | ✓ | ✓ | ✓ | ✓ | ✓ |
| 2 | View payouts + destinations (masked for viewer) | ✓ | ✓ | ✓ | ✓ | ✓ |
| 3 | Create/cancel payment links, invoices | ✓ | ✓ | ✓ | | |
| 4 | Record refund / overpayment-resolution note | ✓ | ✓ | ✓ | | |
| 5 | Create / archive app | ✓ | ✓ | | ✓ | |
| 6 | Create API key (scoped, one-time display) | S | S | | S | |
| 7 | Revoke API key | ✓ | ✓ | | ✓ | |
| 8 | Manage webhook endpoints (CRUD, test, redeliver) | ✓ | ✓ | | ✓ | |
| 9 | Reveal / rotate webhook secret | S | S | | S | |
| 10 | Add / replace payout destination (24 h cooldown) | S | S | | | |
| 11 | Disable payout destination | S | S | | | |
| 12 | Initiate payout (phase-2) | S | S | S | | |
| 13 | Approve payout (phase-2; approver ≠ initiator, server-enforced) | S | S | S | | |
| 14 | View billing, usage meter, fee invoices | ✓ | ✓ | ✓ | ✓ | ✓ |
| 15 | Change plan / billing method / pay fee invoice | ✓ | ✓ | ✓ | | |
| 16 | Invite member (role ≤ own) | ✓ | ✓ | | | |
| 17 | Change member role / remove (never the owner) | S | S | | | |
| 18 | Transfer ownership | S | | | | |
| 19 | View audit log (merchant-visible subset, role-filtered) | ✓ | ✓ | ✓¹ | ✓¹ | |
| 20 | Data export (payments CSV, audit export) | S | S | S | | |
| 21 | Grant / revoke support view-as access | ✓ | ✓ | | | |
| 22 | Org security policy (require 2FA, session policy) | S | S | | | |
| 23 | Submit / update KYB; view status | ✓ | ✓ | | | status only |
| 24 | Toggle test-mode data view | ✓ | ✓ | ✓ | ✓ | ✓ |

¹ `finance` sees billing/payout/payment events; `developer` sees key/webhook events. The last owner cannot be removed or downgraded. **API-scope projection (restated on C's canonical scope names per CR-10):** `read` → rows 1–2, 14, 19-equivalents (read surfaces); `write:payments` → row 3's API analogs (payments, links, invoices + `payment.*` endpoints); `write:payouts` → row 12 creation only (**approval is dashboard-only, never an API scope** — maker-checker needs a human); `admin` → key/app/webhook management incl. secret rotation. **No scope exists** for rows 10–11 and 16–23: payout destinations, team, KYB, exports, and org security are dashboard + step-up only, structurally unreachable with any API key.

### II.5.6 Dashboard IA and admin console (condensed; full IA 05-lld §5–6)

**Dashboard (`app.<domain>`):** Home (activity, today's meter vs plan, gas accrual, go-live checklist, live/test switch) · Payments (canonical states verbatim, `confirming (n/N)` live; detail = state timeline + on-chain txs + quote/resolution panel + per-payment webhook deliveries + read-only ledger entries) · Payment Links · Invoices · Payouts (phase-2, dashed; maker-checker queue) · Apps & API keys (scope picker, step-up, one-time secret display) · Webhooks (endpoints, masked secret + step-up reveal, test-fire, delivery log, redelivery, DLQ view) · Billing & usage (live daily meter **resetting 00:00 UTC** per CR-12, value-ceiling indicator, overage vs at-cost gas re-bills distinguished, fee invoices via Stripe or per-invoice stablecoin address, dunning banner) · Settings (Team, Payout destinations per §II.5.4, Security incl. sessions/device list + support-access grants + merchant-visible audit, KYB status, Company profile). Test mode = amber banner + hard-partitioned views; empty states point to sandbox first; degraded states surface status-page components inline.

**Admin (`admin`, separate origin, SSO + WebAuthn, internal exposure — GD-48):** staff tiers (one per person): `support` (read-only merchant context, consented view-as, webhook redeliver; never KYB docs or secrets) · `ops` (+ KYB review queue with purpose-logged doc access, risk queue, suspension/plan-override **initiate**, status publishing, non-money flags) · `treasury` (gas floats, energy pool, top-up/withdrawal initiate, payout-release under runbooks) · `superadmin` (second approver for all dual control; staff-tier assignment; break-glass). Staff identity is first-class (P-08): `staff_users` (`sta_`; tier CHECK ∈ `support|ops|treasury|superadmin`; unique `idp_subject`) + `staff_sessions` (`sts_`); `dual_control_requests`, `support_grants`, and audit `actor` references point at `sta_` ids. Hard rule everywhere: **initiator ≠ approver**. Dual-control action-request rows (`{action, params_hash, ttl 24 h}`, approver step-up, executor validates hash) cover: gas top-ups/withdrawals beyond threshold, TRON stake/unstake, plan overrides, suspension/reinstatement, KYB overrides, risk-hold release, bulk PII export, destination-lock removal.

**Consented view-as (vs T E28's silent `/login-as-user`):** consent via merchant grant (default 24 h, max 72 h) or ticket-bound single-use approval link — never implied; grant object scoped read-only; staff UI shows a persistent "Support session — ticket #" frame, merchant dashboard shows its own banner + revocable grant entry; secrets and KYB docs stay masked, exports disabled; audited as `admin.view_as.granted/started/read/ended/revoked`, merchant-visible as "Gateway support — ticket #…".

### II.5.7 Audit log

Record shape (storage = D's append-only partitioned `audit_log`): `aud_` ULID (registered prefix — Part IV §3), actor `{user|api_key|staff|system}` (staff actors are `sta_` ids — P-08), `on_behalf_of` for view-as, merchant scope, taxonomy event name, subject, result `success|denied|failed`, ip/ua, session/request/trace correlation, `before_hash`/`after_hash` (canonical-JSON digests proving what kind of change without copying secrets into the log), `prev_hash` chain. **Writes commit in the same transaction as the mutation they describe — a mutation without its audit row cannot commit.** Taxonomy families (names verbatim, 05-lld §7.2): `auth.*` (16 events incl. `auth.step_up.success/failure`, `auth.permission.denied`) · `team.*` (6) · `keys.*` (4) · `webhook.*` (7) · `payout_destination.*` (6: added/activated/disabled/replace_scheduled/undo_used/first_use) · `payout.*` (4, phase-2) · `billing.*` (5) · `kyb.*` (5) · `data.*` (2) · `security.*` (5) · `admin.*` (staff-only, 17 incl. view-as set, dual-control set, `admin.breakglass.used`). The signer's signing log is a separate append-only stream; `admin.*` treasury events reference its `aud_` entries by id. Tamper evidence: per-merchant hash chains + nightly root hashes to S3 object-lock (WORM); verification mismatch = SEV1. Merchant-visible subset: everything except `admin.*`, staff identities abstracted; view-as sessions **are** visible — disclosure is the point.

### II.5.8 Observability, SLOs, alerting

**Key metrics by service (full table 05-lld §8.1):** `api` latency/5xx/auth-failures/rate-limit hits; `checkout` SSE connect % + status-update latency (≤5 s NFR); watchers **`watcher_lag_blocks`/`watcher_lag_seconds`** + vendor failovers; `confirmator` queue depth + oldest-item age + reorg histogram; `sweeper` **`sweep_dwell_seconds` histogram per chain — THE custody SLO** (measured `confirmed → settled`) + gas spread + bump count; `signer` op latency + **refusal count by reason** (refusals page) + KMS errors; `webhook-dispatcher` first-attempt and eventual delivery % + DLQ size + per-endpoint streaks; `billing` meter drift; treasury gas-runway days + energy-pool utilization; infra RDS lag, Redis evictions, queue depths; security signals (login-failure spikes, step-up failures, scope-denial rate, audit-chain status).

**SLOs (operational targets; the published dwell SLO is Part I NFR-5's table — the 05-lld §8.2 dwell row is superseded by CR-01):** `api` availability 99.9% monthly; `api` latency p95 ≤250 ms reads / ≤400 ms writes (internal targets inside NFR-2's floor); checkout status ≤5 s p95; detection freshness — `payment.detected` webhook ≤30 s p95 after inclusion; webhook delivery ≥99.5% within 5 min when the consumer is up, first-attempt ≥95%; `signer` 99.95%, sign p95 ≤200 ms; RPO ≤5 min / RTO ≤1 h drilled quarterly. **Status-page components:** API · Hosted checkout · Dashboard · Webhook delivery · Detection per chain · Settlement (sweeps) per chain · Sandbox — published per-chain monthly dwell numbers make the custody claim auditable (T §11).

**Alert table (condensed; full 05-lld §8.3):** SEV1 pages — signer unavailable >2 min or KMS errors; **any signer policy refusal on sign-sweep**; watcher lag >2× block interval 5 min or both vendors down; reorg beyond policy depth; api 5xx >1% or budget burn >2×/h; RDS failover/lag >60 s; audit-chain mismatch; gas runway <1 day; dwell p95 >4× SLO. SEV2 — dwell p95 > SLO 15 min or sweep queue growing 30 min; gas runway <3 days; energy pool >80%; webhook first-attempt <90% global; login-failure/step-up spikes; billing meter drift >0.1%. SEV3 — single-endpoint failure streaks (merchant notice), KYB vendor silence, DMARC/CT anomalies. **Logs:** structured JSON with a hard, CI-tested redaction deny-list (no auth headers, cookies, secrets, TOTP, key material — the signer's serializer logs op metadata and hashes only; KYB payloads never logged). **Tracing:** W3C traceparent through HTTP **and queue jobs** so one trace spans `api.create_payment → signer.derive_address → watcher.detect → confirmator.evaluate → sweeper.plan → signer.sign_sweep → chain.broadcast → confirmator.settle → webhook.deliver`; `pay_` id as span attribute; 100% sampling on money paths. Observability map diagram: 05-lld §8.6.

### II.5.9 Runbook index (skeletons in 05-lld §9; full text at implementation)

RB-01 RPC vendor failover / stuck watcher (incl. gap re-scan + status component) · RB-02 chain reorg beyond policy depth (freeze chain webhooks, reconcile, revert per II.1, comms) · RB-03 stuck sweep queue / gas spike (fee-cap band → delay-and-batch → bump; document the gas-spike exception against the dwell SLO; never bypass signer policy) · RB-04 signer unavailable — fail closed (sweeps queue; never route signing elsewhere) · RB-05 gas wallet depletion (dual-control top-up; sweep throttling if runway <1 day) · RB-06 TRON energy exhaustion (delegate more / emergency stake / burn fallback / queue) · RB-07 webhook consumer outage (ladder → DLQ → bulk redelivery after dedupe check) · RB-08 suspected key compromise (scope: merchant credential vs platform; platform = freeze sweeper/payout, rotate master seed to a new plane, priority-sweep, forensics, disclosure assessment) · RB-09 Postgres failover drill (quarterly; verifies RPO/RTO, idempotent reconnects, no double-sweeps, audit continuity) · RB-10 status-page comms templates (first post ≤15 min from SEV1; settlement incidents always name the chain; post-mortem ≤5 business days).

### II.5.10 Compliance hooks (process pointers, not legal advice)

Publish ToS/Privacy/AUP before onboarding (versioned acceptance; deploy-blocking config assertion — the inverse of T §10's checkbox→404). PDPA/GDPR: data map + retention in II.4; PII minimization (KYB docs stay at the vendor); log redaction; DSR export/delete workflows (`⚠ counsel` on erasure-vs-retention). Prohibited industries: published AUP list, enforced at KYB and ongoing (URL re-checks, pattern review, dual-control suspension). Sanctions: entity/director watchlist screening via IDV at MVP; transaction-level address screening is the phase-2 vendor stub at `confirmator` with hold semantics; SAR escalation via counsel/MLRO, no tipping-off (MLRO/SAR-owner naming = GD-55). **Licensing & custody posture:** maintain the jurisdiction checklist with counsel (the teardown's §10.6 Malaysian DAC questions are the template — GD-01, blocks mainnet GA); **never the word "non-custodial" for the custodial rail**; publish the custody-disclosure page (who holds what, how long, the dwell SLO, insolvency treatment `⚠ counsel`); only the phase-2 xpub tier may carry the non-custodial label. Trust surface: security.txt, disclosure policy + safe harbor (`⚠ counsel`), CT-log monitoring for lookalikes, single DMARC ramped to `p=reject`.

## II.6 Integrations (from 03-lld-api-integrations.md §8–10)

### II.6.1 WooCommerce plugin (reference integration — a trust asset: Cryptrum claimed plugins with zero registry artifacts, T §8/§12)

Published-source PHP plugin on WordPress.org **and** GitHub from day one; it is the reference consumer of the signing and webhook contracts — its source doubles as executable documentation. PHP ≥8.1, WP ≥6.4, Woo ≥8.x `⚠ floors`, HPOS-compatible, Blocks + classic checkout, zero Composer runtime deps (empty supply chain), CI secret-scan.

Class map (03-lld §8.3): `WC_Gateway_<Name>` (settings; `process_payment` creates the payment with `Idempotency-Key: wc_{order_id}_{attempt}`, stores `_<name>_payment_id` in order meta, redirects to `checkout_url`) · `Api_Client` (§II.2.2 signing via `hash_hmac`; problem+json → `WP_Error`; clock-drift warning on `timestamp_out_of_range`) · `Webhook_Controller` (REST route; raw-body verification per II.3.5; `Webhook-Id` dedupe ring of 50; always 200 on verified-but-irrelevant) · `Order_State_Mapper` · `Blocks_Support` · `Admin_Settings` (connection test = `GET /v1/balances`; **webhook auto-provision**: on save, `POST /v1/webhook_endpoints {url: rest_url(...), events: ["payment.*"]}` under `write:payments` — the recommended plugin scope is `read + write:payments`, **never `admin`**; re-provisions on URL change) · `Uninstall`. Secrets live in `wp_options` — documented honestly (WordPress has no OS-grade secret store) `⚠ evaluate salt-derived encryption`.

**Order-state mapping:** create → `wc-pending`; `payment.detected` → `wc-on-hold` (tx note); `payment.confirmed` → `payment_complete()` (**default `order_complete_on=confirmed`** — funds are final on-chain at the deposit address; the sweep is the platform's obligation under the dwell SLO); `payment.completed` → same when the conservative option is chosen; `payment.underpaid` → `wc-on-hold` + top-up link; `payment.overpaid` → proceeds as paid + surplus note; `payment.expired` → `wc-failed`/`wc-cancelled`; `payment.failed` → `wc-failed`. Admin cancel of a pending order calls `POST /v1/payments/{id}/cancel`. **Refund stance (deliberate):** `process_refund()` returns an explanatory `WP_Error` — refunds are manual and out-of-band (crypto has no pull-refund rail; the gateway never holds payer funds post-sweep; a payer's sending address is not a safe return address) — rendered as an admin notice with a help doc, not a silent failure (Cryptrum published no refund policy at all, T §14.3). Full lifecycle mapping diagram: 03-lld D3. Release: GitHub = source of truth, WP.org SVN = distribution, CI-built artifacts, integration tests against sandbox using the simulator.

### II.6.2 Shopify app — phase-2 (dashed; one page in 03-lld §9)

Hosted offsite payments app on Shopify's payments-app framework (not a checkout-script hack): OAuth install → payments-provider registration (GraphQL) → payment-session create → redirect to `pay.<domain>/p/{id}` → resolve/reject on terminal webhooks (mirroring `order_complete_on`); refund sessions rejected with the documented manual-refund stance `⚠ Shopify review may require a refund workflow doc`. Partner-program gating, crypto eligibility by region, and required test mode (our sandbox satisfies it) are `⚠ verify`; deliberately zero Shopify-specific surface on `api`.

### II.6.3 Docs toolchain

`openapi.yaml` → CI (Spectral + breaking-change gate) → docs site (`docs.<domain>`, Mintlify/Redocly-class `⚠ vendor`), Postman collection (pre-request script implements the signing), typed TS client — deployed from the same PRs that change the spec, so docs cannot lag the API. Launch content: quickstart (first test payment <10 min), signing guide (the worked example verbatim), webhook guide + verifier, sandbox/faucets/simulator, under/overpayment handling, go-live checklist, plugin guides, error catalog (every problem `type` URL resolves). Public from day one, no login wall (T §8 inverted). Changelog with RSS; CI enforces spec-diff ⇒ changelog-diff. Deprecation: 12-month window, `Deprecation`/`Sunset` headers `⚠ RFC status`, usage telemetry before removal; `/v1` supported ≥12 months after any `/v2` GA.

---

# Part III — Implementation plan

## III.1 Dependency ordering across the five designs

```mermaid
flowchart LR
    F["Foundations: monorepo, IaC, CI/CD, schema + ledger core"] --> S["signer v1 + derivation planes + address pool"]
    S --> W["watcher-evm rollout + chain-adapter + RPC failover"]
    W --> CFM["confirmator policies"]
    CFM --> SW["sweeper + gas accounting"]
    SW --> TR["watcher-tron + energy manager + energy_provisioning"]
    S --> A1["api + pricing + checkout + links/invoices"]
    A1 --> WH["webhook-dispatcher + outbox"]
    CFM --> WH
    A1 --> SBX["sandbox on testnets + OpenAPI docs site"]
    SW --> BI["billing: metering, fee ledger, Stripe + stablecoin invoices"]
    A1 --> DSH2["dashboard: onboarding, KYB, apps/keys, RBAC, 2FA"]
    SBX --> WOO["WooCommerce plugin (published source)"]
    WH --> GA2["hardening, pen test, runbooks, status page, GA"]
    BI --> GA2
    DSH2 --> GA2
    WOO --> GA2
    GA2 -.-> P2["Phase-2: batch payouts + maker-checker, POS, Shopify, xpub watch-only tier, more chains"]

    style P2 stroke-dasharray: 5 5
```

Notes — **1** `F→S→W→CFM→SW` is the pinned spine: signer + addresses before watchers (watchers need a watch-set), watchers before confirmator, confirmator before sweeper (sweeps fire only on final credit). **2** `A1` parallelizes with `W` on the second engineer once `S` lands. **3** `SBX` precedes `WOO` — the plugin is developed against sandbox, like any external integrator (dogfooding the T §8 gap). **4** `P2` dashed per charter §3.

Cross-document ordering constraints the per-role docs imply (synthesized):

1. **D's registry + ledger core land in Foundations** — every later component writes through D's tables (`chain_cursors` and the outbox exist before the first watcher; `ledger_entries` + posting library before the first sweep so R3a/R3b are atomic from day one, CR-09).
2. **C's OpenAPI pipeline lands with the `api` skeleton** (Q1) so every endpoint built afterwards is spec-first; the error catalog and idempotency store are prerequisites for the first public endpoint, not retrofits.
3. **E's destination lifecycle (step-up + 24 h cooldown + undo) must be live before the first mainnet sweep** — signer guard a-3 depends on `payout_destinations` rows being trustworthy; alpha on mainnet (Q2 exit) therefore requires the Settings → Payout destinations screen, not just DDL.
4. **The outbox relay precedes any webhook promise**: `events` + `webhook_outbox` writes ship inside the same Q1 state-transition code paths even though the dispatcher itself lands in Q2 (events accumulate, deliverable retroactively).
5. **TRON last within the chain spine** (energy manager is the most novel operational piece; EVM sweeps prove the pipeline first).
6. **Billing enforcement gates (402s) only after metering rollups are trustworthy** — two weeks of clean reconciliation (a)–(d) before `hard_limit` or dunning suspension is enabled for anyone.
7. **Counsel track (GD-01) starts in Q1** — it has the longest lead time and blocks mainnet GA; the custody-disclosure page and ToS/Privacy/AUP drafts ride it (**drafts due by Q2-end — P-13b**; publication remains the pre-signup gate), and counsel's explicit written OK for the small-amount mainnet alpha (GD-01 partial) is a Q2-exit criterion (P-13c).
8. **Shopify partner-program application (phase-2) is submitted during Q3** — T §12 flags multi-week review latency; starting early costs nothing.
9. **Procurement runs ahead of integration (P-13a):** GD-04 brand/domain/DMARC starts in Q1; IDV-vendor procurement runs in Q2 for a Q3 go-live; the on-call pager is live by Q2-exit; the pen test is booked during Q2.

## III.2 Quarter plan (~2 engineers; effort grounded in T §12: ≈28–44 one-builder weeks ⇒ 5–7 months to MVP)

**Q1 (M1–M3) — chain spine on testnets.** Monorepo, Terraform envs, CI/CD with secret/bundle scanning; Postgres schema + double-entry ledger core + posting library; `signer` v1 (KMS envelope, ceremony, derive-address, audit log, mTLS); `chain-adapter` + first two `watcher-evm` deployments (Base + one L1-class chain) on testnets; `confirmator` with config-driven policies; `api` skeleton + OpenAPI pipeline + idempotency; `pricing` v1; brand/domain + email-provider procurement starts (GD-04, DMARC enforced from day one — P-13a). **Exit:** a testnet payment runs `created → confirmed` end-to-end on two EVM chains, with events + outbox rows written.

**Q2 (M4–M6) — money moves; integrator surface.** `sweeper` with gas fronting + the `gas_cost` DTO feeding the settlement-tx re-billing (P-01); remaining four EVM watchers; `watcher-tron` + energy manager + `energy_provisioning`; `webhook-dispatcher` + retry ladder + DLQ; `checkout` (hosted page, links, invoices, SSE, local QR); sandbox public incl. the simulate + signature-debug endpoints (P-10/P-11); docs site live; `dashboard` core (onboarding, apps/keys, payments view, destination management incl. cooldown/undo); RBAC/`can()` + audit plumbing pulled in from Q3 (P-13d, Engineer 2); procurement lands: IDV vendor selected (go-live Q3), on-call pager live by Q2-exit, pen test booked (P-13a); ToS/Privacy/AUP drafts complete by Q2-end — publication remains the pre-signup gate (P-13b). **Exit:** testnet `settled` end-to-end on all 7 chains incl. `energy_provisioning`; design-partner alpha with small mainnet amounts, additionally gated on **counsel's explicit written OK for small-amount mainnet alpha under the disclosed-custody posture (GD-01 partial)** (P-13c); **dwell SLO measured for the first time against the Part I NFR-5 table**.

**Q3 (M7–M9) — productize and launch.** `billing` complete (plans, counters, rollups, hybrid cap, Stripe + per-invoice stablecoin, dunning with Rule 4 verified); KYB/IDV integration + live-key gate (vendor procured in Q2 — P-13a); RBAC + step-up + audit + view-as (core plumbing landed in Q2 — P-13d); `admin` v1 **trimmed to support + treasury screens** (dual control; risk queues → phase-2 — P-13d); WooCommerce plugin published (WP.org submission = DoD item 24 — P-13e); status page + runbooks + on-call rotation (pager live since Q2-exit); external pen test (booked in Q2); ToS/Privacy/AUP + custody-disclosure page live (drafts done Q2-end) **before the first external merchant**; GA gated on the DoD below. The 5–7-month estimate lands GA between late M6 and M9; M9 is the planning commitment.

**Q4+ — Phase-2.** `payout` batch lane + maker-checker (the signer API and payout enum are already frozen — phase-2 adds a caller, not an interface); POS mode; Shopify app; xpub watch-only tier (the true non-custodial option); additional chains by config; `admin` risk queues (deferred from MVP — P-13d); read replica + partitioning as volume warrants; address-screening vendor at `confirmator`.

## III.3 MVP definition of done (GA checklist)

1. All 7 mainnets + 7 testnets: `created → settled` proven end-to-end, incl. TRON `energy_provisioning` and an exercised burn-fallback.
2. Dwell SLO instrumented per chain (`sweep_dwell_seconds`) and **within the NFR-5 table for 30 consecutive alpha days**; deferred-lane and gas-spike exceptions logged and published as designed.
3. Reorg drill passed on at least one EVM testnet (forced rollback `confirming → detected`, tombstone + re-credit verified, no state ≥ `confirmed` reverted).
4. Signer invariants I-1…I-12 each have a monitor or test; policy-refusal alert wired; a red-team attempt to sign a sweep to an unregistered destination fails and pages.
5. Idempotency: replayed creates return stored responses; a replayed SignSweep returns byte-identical bytes without burning a nonce.
6. Webhook contract: golden signature fixtures pass from Node + PHP verifiers; redelivery is byte-identical; DLQ + redeliver-range exercised; SSRF guard blocks RFC1918/metadata/redirects in tests.
7. Sandbox parity suite green: every `/v1` endpoint + every event type under `pk_test_` (NFR-12); simulate endpoint drives all five scenarios.
8. Ledger: reconciliations (a)–(d) zero-drift for 14 consecutive days under alpha load; append-only enforcement (REVOKE + trigger) tested; balanced-group trigger kills an unbalanced commit in test.
9. Billing Rule 4 verified: a suspended test merchant's in-flight payments still confirm, sweep, and settle.
10. KYB hard gate: `pk_live_` issuance impossible pre-approval by server-side test, including via staff paths.
11. Destination protection: 24 h cooldown + first-binding exception + undo (session revoke + risk hold + dual-control release) all exercised end-to-end.
12. RBAC matrix enforced server-side (deny-by-default test sweep across all 24 rows × 5 roles); step-up list enforced in middleware.
13. Audit: every mutating route emits its taxonomy event in-transaction (coverage test); hash-chain verification job green.
14. Observability: traces span queue hops for a full payment; SEV1 alerts fire in a game day; status page components driven by real monitors.
15. DR: quarterly restore drill executed once pre-GA — PITR restore + requeue sweep inside RTO 1 h, RPO ≤5 min evidenced.
16. CI gates all blocking: secret scan, bundle scan, SAST, CSP/header tests, OpenAPI breaking-change check, changelog enforcement.
17. Docs live: quickstart, signing + webhook guides with computed examples, error catalog URLs resolving, faucet/simulator pages; Postman collection published.
18. Legal: ToS/Privacy/AUP + custody-disclosure page published and acceptance-versioned; DMARC at `p=reject` (ramped); security.txt live; **GD-01 jurisdiction/licensing sign-off obtained — GA blocks without it**.
19. External pen test findings at sev-high or above remediated; bundle scan + log-redaction tests green on the final build.
20. Runbooks RB-01…RB-10 written in full and walked once each (tabletop or live).
21. Load/perf test demonstrating NFR-1/NFR-2 passed (P-13e; strategy addition in III.4).
22. Seed ceremony executed + documented; KMS restore drill passed (P-13e).
23. Per-chain gas floats funded, with low-balance alerts live (P-13e).
24. WooCommerce plugin submitted to WP.org — or consciously deferred with sign-off (P-13e).
25. Vendor DPAs collected: IDV, email, RPC, Stripe (P-13e).

## III.4 Test strategy

Three layers, each owning what it is uniquely good at. **Unit/integration (CI, minutes):** state machines as property tests (every charter transition legal/illegal case; CAS idempotency under double-delivery); ledger posting rules against the balanced-group trigger; HMAC canonicalization golden vectors (the computed examples in II.2/II.3 are CI fixtures); OpenAPI contract tests (golden request/response pairs validated both ways); chain-sim fixtures for reorgs (synthetic ring-buffer forks driving the II.1 rollback paths — A's R-6 mitigation); signer policy-guard table tests incl. refusal codes; SSRF/redaction/bundle-scan assertions. **Testnet e2e (nightly + pre-release):** full lifecycle on all 7 testnets through the real RPC vendors — create → pay (faucet or simulator) → confirm → sweep → settle → webhooks received by a harness consumer that verifies signatures and dedupes; TRON energy delegation + forced burn-fallback; underpay/overpay/expiry scenarios via the simulator; the WooCommerce plugin's CI suite runs here too. **Chaos/ops drills (scheduled, from E's runbooks):** RDS failover (RB-09) with no-double-sweep assertion; Redis flush + requeue-sweep recovery ≤10 min; RPC vendor kill + failover + gap re-scan (RB-01); signer outage (pool depletion behavior, fail-closed sweeps); webhook consumer blackhole → DLQ → bulk redelivery (RB-07); game-day SEV1 paging path. **Load/perf (P-13e, pre-GA):** a load/performance run demonstrating NFR-1 (sustained daily volume with 10× burst headroom) and NFR-2 (burst rps at the latency floor) against a production-shaped stage environment — DoD item 21. A release is cut only when layer 1 is green, layer 2 is green on all chains, and the most recent scheduled drill of layer 3 passed; GA additionally requires the load/perf run.

## III.5 Team allocation (2 engineers)

- **Engineer 1 — chain spine owner:** Q1 signer + chain-adapter + first watchers + confirmator; Q2 sweeper + gas/energy + remaining chains + TRON; Q3 hardening, invariants monitoring, RB-01…06 runbooks, pen-test remediation on money paths. Deep ownership of 02-lld.
- **Engineer 2 — surface owner:** Q1 schema/ledger core **with Engineer 1** (shared, deliberately — the ledger is the one artifact neither may misunderstand), then api + OpenAPI pipeline + pricing; Q2 checkout + webhooks + sandbox + docs + dashboard core + RBAC/`can()` + audit plumbing (P-13d pull-in); Q3 billing + KYB + step-up/view-as hardening + `admin` (support + treasury screens) + plugin. Deep ownership of 03/04/05-lld surfaces.
- **Shared, explicitly paired:** signer policy guards (four-eyes on every change), posting rules, destination lifecycle, anything touching charter pins. On-call rotates weekly from first mainnet alpha; the bus-factor mitigation is A's R-9 set: phase gates, feature flags, runbooks, IaC.

---

# Part IV — Registers

## IV.1 Consolidated open-decisions register

Inputs: A's 13 + B's 10 + C's 14 + D's 10 + E's 15 = 62 raw items, deduplicated below. **Closed by this synthesis (6):**

| Source IDs | Decision | Resolution (authority: Appendix A) |
|---|---|---|
| A-OD5, E-OD9 (numbers), B-OD4 (SLO side) | Sweep-dwell SLO values + L1 carve-out | **Set** — Part I NFR-5 table (CR-01); only window tuning + spike threshold remain (GD-18) |
| C-OD13 | Prefix for `request_id` | **Bare ULID, no prefix** — correlation values are not resources (IV.3) |
| E-OD1 | `aud_` prefix registration | **Registered** in IV.4 |
| D-OD3 | R3a/R3b posting ownership | **Shared posting library, in-transaction**; B's §7.3 schema is the library `gas_cost` DTO (CR-09; settlement-leg call site = `confirmator`'s settle tx per P-01, 2026-10-05) |
| C-OD6 | Event / DLQ retention | **13 months events, 90 d deliveries+outbox** per D §7.1 (CR-15) |
| A-OD6 | Address-pool shape/depth | **Global ~200 unassigned per plane** per B §5.2 (CR-18); depth tuning folded into GD-11-class config recalibration |

**Open register** (ID | decision | options | owner-role | needed-by | blocking?):

| ID (sources) | Decision | Options / default | Owner | Needed by | Blocking? |
|---|---|---|---|---|---|
| **Legal & compliance** ||||||
| GD-01 (A-OD1) | Operating jurisdiction + licensing posture for disclosed short-dwell custody | Counsel engagement; teardown §10.6 question set is the template | Operator + counsel | Before mainnet GA | **YES — blocks GA** |
| GD-02 (D-OD9, E §10.2) | Statutory retention minima + erasure-vs-retention conflicts per jurisdiction | 7 y assumption vs counsel numbers | Operator + counsel + D | GA (config) | Partially (data-lifecycle config) |
| GD-03 (E-OD7) | IDV vendor selection + whether ongoing watchlist re-screening rides the IDV contract at MVP | Sumsub/Onfido/Veriff class | E + procurement | Q3 KYB build | Yes for KYB go-live |
| GD-04 (A-OD13) | Brand/domain + email provider (single DMARC enforced from day one) | — | Operator | Q2 (first external mail/docs) | Yes for docs/plugin naming |
| **Chain & RPC** ||||||
| GD-05 (A-OD2) | RPC vendor pair per chain (pricing, SLA, archive) | Procurement shortlist | B + A | Q1 | Yes for Q1 exit |
| GD-06 (B-OD2) | Per-vendor `eth_getLogs`/topic caps → chunking constants | Measure at implementation | B | Q1–Q2 | No (defaults pinned) |
| GD-07 (B-OD3) | BSC fast-finality + Polygon milestone tags on both vendors | Tags vs pinned depth fallbacks | B | Q2 | No (fallbacks pinned) |
| GD-08 (B-OD1) | Trace-based internal-transfer detection | Traces where both vendors support vs balance backstop only; decision input: GD-57's Q2 testnet measurement (added 2026-10-05) | B | Phase-2 | No |
| GD-09 (B-OD8) | TRON xpub support in the watch-only tier | EVM-only launch vs wait | B + product | Phase-2 | No |
| GD-10 (A-OD12) | Canonical USDT/USDC contracts + decimals per chain incl. testnet equivalents | Resolve at catalog seed | B + D | Q1 | Yes for testnet E2E |
| GD-11 (B-OD10) | Per-token gas-limit table + TRON energy constants w/ weekly recalibration | Config + job | B | Q2 | No |
| GD-12 (B-OD6) | CREATE2 forwarder aggregation for ETH L1 | Rejected MVP; revisit with fee data | B | Phase-2+ | No |
| **Custody & keys** ||||||
| GD-13 (A-OD4, B-OD7, E A1) | Seed-custody hardening: KMS-only vs CloudHSM/MPC; Shamir offline backup vs KMS-durability DR | KMS envelope pinned MVP; the seed-DR / KMS-regional-outage slice is split out as GD-56 (2026-10-05 — blocks alpha) | B + E + leadership | Post-GA / annual review | No |
| GD-14 (E-OD2) | Destination lock (opt-in freeze; dual-control unlock) | Recommend yes | E | Q3 | No |
| GD-15 (E-OD3) | Emergency cooldown override (dual control + superadmin) | Recommend yes + incident note | E | Q3 | No |
| GD-16 (E-OD14) | Undo-link risk-hold comms wording + release SLA | — | E + support | Q3 | No |
| GD-17 (new; CR-17) | Phase-2 `treasury_withdrawal` SignGasTopup kind (gas-float recovery) + treasury allowlist | Additive op + dual control vs never | B + E | Phase-2 | No |
| **Sweep economics** ||||||
| GD-18 (B-OD4 residual, E-OD9 residual) | ETH batching window params (count, basefee percentile) + published gas-spike exception threshold | 4/day + p35 defaults pinned | B + product | Q2 first mainnet sweeps | No |
| GD-19 (B-OD5) | Amortized energy-delegation pricing in re-billing (delegation legs bill 0 at MVP) | Keep 0 vs amortize | B + D | Post-GA | No |
| GD-20 (A-OD3) | TRON stake size vs JIT rental vs burn ceiling ratio | Small stake + burn fallback at launch | B + treasury | Q2 | No |
| **Product & payments** ||||||
| GD-21 (A-OD7, C-OD3) | Under/overpay resolution defaults: windows, auto-refund vs merchant choice, refund gas economics; per-app knobs beyond bps | Merchant-choice, 72 h window; tolerances per CR-16 | C + product | Q2 | No |
| GD-22 (C-OD1) | Crypto-denominated pricing (no fiat peg) | Deferred; interacts with metering value cap | C + D | Post-MVP | No |
| GD-23 (C-OD2) | Quote TTL / payment window final numbers | 15 / 60 min vs volatility data; feed staleness ceiling (A §9.4, ~60 s) | C (pricing) | Q2 | No |
| GD-24 (C-OD4) | TRON payment-URI deep link | Copy-address-only at MVP | C | Q2 | No |
| GD-25 (C-OD10) | Checkout launch locales; POS offline queueing (phase-2) | — | C + product | Q3 / Phase-2 | No |
| GD-26 (C-OD11) | CAPTCHA-free stance under link-abuse pressure | Revisit with traffic | C | Post-GA | No |
| GD-27 (C-OD8) | `payer_email` on payments vs PII minimization | Invoice-only now | C + E | Q3 | No |
| GD-28 (A-OD10) | Stablecoin billing-invoice chains per region | TRON + Base USDT/USDC default | D + product | Q3 | No |
| **Billing & data** ||||||
| GD-29 (D-OD1) | Gas re-bill USD quote persistence (quote-id contract with `pricing`) | At-spend pricing pinned; persistence detail open | D + C | Q2 | No |
| GD-30 (D-OD2) | Email worker home | `webhook-dispatcher` doubles as mailer (lean) vs `notifier` service | D + A | Q2 | No |
| GD-31 (D-OD4) | Stablecoin fee-invoice over/under tolerance | Carry >$1 to next invoice (lean) | D | Q3 | No |
| GD-32 (D-OD6) | Rollup granularity (hourly table?) | Daily + `:usd` key (lean) | D | Post-GA | No |
| GD-33 (D-OD7) | Prepaid credits sellable at MVP | Dormant schema (lean) | D + product | Q3 | No |
| GD-34 (D-OD8) | Blind-index strategy for encrypted PII lookups | HMAC columns, email first (lean) | D | Q3 | No |
| GD-35 (D-OD10) | Multi-currency plan pricing | USD-only MVP | D | Post-GA | No |
| GD-36 (A-OD9) | Read replica at GA vs on demand | Defer until dashboard p95 regresses | D + A | Post-GA | No |
| **Webhooks & API** ||||||
| GD-37 (C-OD5) | Publish static webhook egress IPs for merchant firewalls | NAT IPs vs none | C + E + A | Q2 | No |
| GD-38 (C-OD7) | Endpoint auto-disable after sustained DLQ | Alert-only at MVP | C | Post-GA | No |
| GD-39 (C-OD9) | Redis nonce cache hardening HMAC replay | Cheap, deferred | C | Post-GA | No |
| GD-40 (C-OD14) | SDK languages beyond generated TS | PHP first (plugin), Python | C | Post-MVP | No |
| GD-41 (C-OD12a) | Plugin slug/namespace (blocked on brand) | — | C + operator | Q3 WP.org submission | Yes for plugin release |
| GD-42 (C-OD12b) | Shopify payments-app eligibility + timeline | Apply during Q3 | C | Phase-2 | No |
| **Security & ops** ||||||
| GD-43 (E-OD4) | Staff IdP (Okta-class vs Google WS; hardware keys non-negotiable) | Procurement | E | Q3 | No |
| GD-44 (E-OD5) | Audit hash-chain + WORM anchoring at MVP | Recommended; floor = append-only + WORM backups | E | GA decision | No |
| GD-45 (E-OD6) | HIBP k-anonymity breached-password check | Privacy tradeoff | E | Q3 | No |
| GD-46 (E-OD8) | Session lifetime ratification (60 m/12 h; 15 m/8 h staff) | Adopt as designed unless ops objects | E | Q3 | No |
| GD-47 (E-OD10) | Rolling-cap breach behavior | Flag-only vs pause intent creation at N× cap | E + C + billing | Q3 | No |
| GD-48 (E-OD11) | `admin` network exposure | VPN-only vs IdP-proxy + IP allowlist | E | Q3 | No |
| GD-49 (E-OD12) | Auth anti-automation | Progressive delays vs Turnstile-class challenge | E | Post-GA | No |
| GD-50 (E-OD13) | On-call tooling (PagerDuty-class) | Procurement | E | Q3 | No |
| GD-51 (E-OD15) | Checkout `frame-ancestors` / embedding + POS | `'none'` MVP; per-merchant allowlist Phase-2 | E + C | Phase-2 | No |
| GD-52 (A-OD8) | Observability stack: managed Grafana vs CloudWatch-native | Managed Grafana default | E + A + cost | Q1 | No |
| **Infra & phase-2 architecture** ||||||
| GD-53 (A-OD11, D-OD5) | Multi-region DR posture post-MVP | Best-effort region recovery vs cross-region replica (~+30% DB cost) | Operator + D | Post-GA | No |
| GD-54 (B-OD9) | Phase-2 payout funding model | Merchant payout float vs settle-and-send; chain side ready either way | A + D + B | Phase-2 | No |
| **Appended 2026-10-05 (P-12, post-review patch wave)** ||||||
| GD-55 (R3) | Name the MLRO / SAR-filing owner | Operator names the accountable owner; counsel supports the filing process | Operator | Q2 | No (non-blocking for code) |
| GD-56 (R3) | Seed-DR & KMS regional-outage posture | KMS-durability-only vs multi-region key replication vs sharded offline backup; needs leadership + B sign-off | Leadership + B | **Before first mainnet alpha** | **YES — blocks alpha** |
| GD-57 (R1) | Measure AA/contract-mediated native-send share on testnets | Q2 measurement; feeds the GD-08 trace decision | B | Q2 | No |
| GD-58 (FX1) | Signer absolute fee-cap semantics | Where the signer guard's `maxFeePerGas ≤ cap(chain)` cap lives: an absolute per-chain value in `chain_policy` vs derived from `fee_cap_ratio_bps` (a fee-to-amount ratio) — the two are not the same quantity | B + D | Q1 (sweeper/signer implementation) | No |
| GD-59 (senior review 2026-10-05; was only a ⚠ in I.5 note 7 / IV.2 "Product") | Price-feed vendor selection (the fiat-quote source `pricing` consumes; staleness ceiling ~60 s and TTL knobs already pinned via GD-23) | Procurement shortlist; dual-source/fallback posture per principle 9 ("two of everything external") evaluated in the same decision | C (pricing) + operator/procurement | Q2 (first live quotes at checkout; sandbox can run on a stub) | No (bootstrap ADR-0014 stub binds to this item) |

Register size: **59 open + 6 closed = 65 consolidated entries** (62 raw at synthesis, overlaps merged as marked; GD-55/56/57 appended 2026-10-05 per P-12; GD-58 appended in the same wave's verification pass; GD-59 appended 2026-10-05 by the bootstrap senior review — the price-feed vendor had procurement weight equal to GD-03/GD-05 but no register row).

## IV.2 Consolidated ⚠ verify-at-implementation list (grouped)

**Chain / RPC (B):** vendor CU pricing + per-method cost tables; per-vendor `eth_getLogs` topic-array/range/response caps (chunking constants); non-archive log-retention windows vs backfill depth; trace support/cost per vendor; BSC fast-finality + Polygon milestone tag availability; TRON vendors exposing `gettransactioninfobyblocknum` compatibly; TRON max accepted tx `expiration`; TRON bandwidth burn (~0.35 TRX/tx) and energy constants (65k/32k per transfer, e/TRX/day yield) — all drift, recalibrate weekly; live fee percentiles for float sizing (the formula, not the number, is the design); ETH basefee-percentile source for batch release; per-token `gas_limit` (USDT non-standard implementations); canonical USDT/USDC contract addresses + 6-vs-18-decimal variants per chain and testnet equivalents (charter §2.2).

**Signer / custody (B, E):** BIP-32 library support for external-buffer (sodium) keys — else vendor a thin HMAC-SHA512 derivation; exact VPC-endpoint set for Fargate task boot without NAT; leader-lease mechanism for watchers (Postgres advisory lock vs Redis lease); signer audit-log write path (own DB role vs sidecar-shipped append-only log); seed-ceremony design detail; annual revisit of the no-scheduled-rotation stance.

**API / integrations (C):** final RateLimit header names (defaults pinned per P-09: `RateLimit-Limit`/`-Remaining`/`-Reset`, IETF draft); CloudFront/WAF connecting-IP header plumbing for IP allowlists (spoofing risk); oasdiff-class breaking-change tool choice; in-flight idempotency watchdog value; EIP-681 URI forms + per-wallet support matrix (ship behind an allowlist); metadata filter-key indexing (4 indexed keys per app pinned per P-09); invoice `number` format (pinned per P-09); `Deprecation`/`Sunset` header RFC status; docs-site vendor; faucet links (churn); LISTEN/NOTIFY vs poll for the outbox fast-path; SSRF resolver-pinning mechanics in the chosen HTTP client; WP/Woo version floors + WP.org review guidelines/timeline; `wp_options` secret encryption via salt-derived key; Shopify partner gating, regional crypto eligibility, refund-workflow doc for review; display-count normalization for tag-based confirmation policies.

**Data / billing (D):** statutory retention minima per jurisdiction (counsel); Stripe gross-vs-fee reporting mapping into `cash.stripe`; cross-region DR acceptance (24 h snapshot RPO) or WAL shipping; per-merchant billing timezone only if enterprise demand (forces rollup re-keying); posting-library module boundary (confirmed shared-lib per CR-09 — finalize packaging).

**Security / ops (E):** argon2id parameter tuning; IDV vendor contract permitting the PII-stays-at-vendor split + webhook signature/IP pinning per vendor docs; registrar support for CAA/DNSSEC; known-contract-address warning heuristic on destination add; audit-read sampled-logging rate; money-path trace sampling volume; breach-notification clocks (counsel); DSR erasure-vs-retention reconciliation (counsel); vulnerability-disclosure safe-harbor wording (counsel); insolvency language on the custody-disclosure page (counsel); standby third RPC endpoint kept configured-but-unused (RB-01); KMS-regional-outage DR posture for the signer (define with B — now tracked as GD-56, 2026-10-05; blocks alpha).

**Product:** quote TTL / payment window vs volatility data; price-feed staleness ceiling (~60 s working value); checkout locales; per-chain minimum payment amounts vs sweep economics.

## IV.3 ID-prefix registry (charter §2.11 addendum — the consolidated, binding set)

ULID body in Crockford base32; every table PK carries a prefix CHECK. Charter-pinned prefixes marked ©; D-added (04-lld §0) marked Ⓓ; E-added Ⓔ; F-resolved Ⓕ.

| Prefix | Entity (table) | Source |
|---|---|---|
| `mer_` | merchants | © |
| `usr_` | users | Ⓓ |
| `mm_` | merchant_members | Ⓓ |
| `aud_` | audit_log rows (and signer `signing_audit` ids) | Ⓔ (registered per E-OD1) |
| `app_` | apps | © |
| `key_` | api_keys (row id; the public identifier is `pk_live_`/`pk_test_`) | Ⓓ |
| `pay_` | payments | © |
| `link_` | payment_links | © |
| `inv_` | invoices (merchant-issued) | © |
| `addr_` | deposit_addresses | © |
| `tx_` | chain_txs (on-chain observations; **not** sweeps — CR-05) | © |
| `swp_` | sweeps | Ⓓ (wins over B's `tx_` usage) |
| `gw_` | gas_wallets | Ⓓ |
| `gt_` | gas_topups | Ⓓ |
| `en_` | energy_operations | Ⓓ |
| `po_` | payouts | © |
| `batch_` | payout_batches (items carry no public prefix; they surface as their `po_` once executed) | © |
| `dest_` | payout_destinations | Ⓓ |
| `wh_` | webhook_endpoints | © |
| `out_` | webhook_outbox rows (the retired per-pair composite prefix is removed — CR-02) | Ⓓ |
| `whd_` | webhook_deliveries | Ⓓ |
| `evt_` | events — also the `Webhook-Id` header value (CR-02); synthetic test-fires use `evt_test_` and are never stored | © |
| `led_` | ledger_entries | © |
| `acct_` | ledger_accounts | Ⓓ |
| `sub_` | subscriptions | © |
| `plan_` | plans | Ⓓ |
| `roll_` | usage_rollups | Ⓓ |
| `finv_` | fee_invoices | Ⓓ |
| `cred_` | credits (prepaid credit lots) | © |
| `kyb_` | kyb_records | Ⓓ |
| `scr_` | screening_results | Ⓓ |
| `sta_` | staff_users | Ⓔ (P-08, 2026-10-05 addendum) |
| `sts_` | staff_sessions | Ⓔ (P-08, 2026-10-05 addendum) |
| `ses_` | sessions (merchant dashboard sessions) | Ⓓ (V-wave, 2026-10-05 addendum) |
| `tos_` | tos_acceptances | Ⓓ (V-wave, 2026-10-05 addendum) |
| `grant_` | support_grants | Ⓓ (V-wave, 2026-10-05 addendum) |
| `dcr_` | dual_control_requests | Ⓓ (V-wave, 2026-10-05 addendum) |
| `poa_` | payout_approvals | Ⓓ (V-wave, 2026-10-05 addendum) |

**Token/credential prefixes (not ULID resource ids):** `pk_live_` / `pk_test_` (API key public id), `sk_live_` / `sk_test_` (API secret, HMAC key), `whsec_` (webhook endpoint secret). **Deliberately unprefixed:** `request_id` / `X-Request-Id` (bare ULID — correlation value, not a resource; Ⓕ per C-OD13); W3C trace ids; `ChainKey` slugs (`ethereum`…`tron-nile`); `assets` natural keys (`asset_usdt_tron` namespace); `txn_group_id` (bare ULID grouping ledger legs); composite/infra tables (`chain_cursors`, `chain_recent_blocks`, `chain_nonces`, `signer_keys`, `idempotency_keys`) which key on natural/composite columns.

## IV.4 Diagram index (all diagrams across the six design files)

| # | Title | Type | Location | Inlined in DESIGN.md? |
|---|---|---|---|---|
| 1 | System context (C4-L1) | flowchart | 01-hld §5 | Yes — I §1.5 |
| 2 | Container view + trust zones (C4-L2) | flowchart | 01-hld §6 | Yes — I §1.6 |
| 3 | Deployment view (AWS) | flowchart | 01-hld §8 | Yes — I §1.7 |
| 4 | Phase plan / dependency spine | flowchart | 01-hld §11 | Yes — III §III.1 |
| 5 | EVM detection sequence | sequenceDiagram | 02-lld §2.8 | Referenced |
| 6 | Reorg detection & rollback | flowchart | 02-lld §4.4 | Yes — II.1.3 |
| 7 | Sweep job state machine | stateDiagram-v2 | 02-lld §6.2 | Yes — II.1.5 |
| 8 | Signer component / trust boundary | flowchart | 02-lld §9.2 | Yes — II.1.7 |
| 9 | D1 — end-to-end payment sequence | sequenceDiagram | 03-lld §2 (after §2.9) | Yes — II.2.5 |
| 10 | D2 — webhook delivery + retry | flowchart | 03-lld §6 (end) | Yes — II.3.3 |
| 11 | D3 — WooCommerce order lifecycle mapping | flowchart | 03-lld §8 (end) | Referenced |
| 12 | ERD-1 — identity, access & integration | erDiagram | 04-lld §1.1 | Referenced |
| 13 | ERD-2 — catalog, money-in & treasury | erDiagram | 04-lld §1.2 | Merged into II.4.2 |
| 14 | ERD-3 — billing, money-out & compliance | erDiagram | 04-lld §1.3 | Merged into II.4.2 |
| 15 | Ledger-posting settlement sequence | sequenceDiagram | 04-lld §3.6 | Referenced |
| 16 | Plan-enforcement read path | flowchart | 04-lld §4.5 | Referenced |
| 17 | Key-management zone diagram | flowchart | 05-lld §2.1 | Yes — II.5.2 |
| 18 | Signup → KYB → live flow | flowchart | 05-lld §3.1 | Referenced |
| 19 | Step-up / payout-destination change | sequenceDiagram | 05-lld §3.5 | Yes — II.5.4 |
| 20 | Observability map | flowchart | 05-lld §8.6 | Referenced |
| 21 | Core ERD (money-in + billing, merged from #13/#14) | erDiagram | DESIGN.md II.4.2 | — (new rendering, no new entities) |

12 diagrams inline in this document (#1–4, 6–10, 17, 19, 21); the charter contains none.

## IV.5 Glossary of canonical terms

| Term | Meaning (authority) |
|---|---|
| Services | `api`, `checkout`, `dashboard`, `admin`, `watcher-evm` (×6), `watcher-tron`, `confirmator`, `sweeper`, `payout`, `signer`, `webhook-dispatcher`, `billing`, `pricing` + shared infra `postgres`, `redis` (charter §2.5, verbatim) |
| Payment states | `created → pending → detected → confirming → confirmed → sweeping → settled`; branches `underpaid`, `overpaid`, `expired`, `failed`; TRON inserts `energy_provisioning` between `confirmed` and `sweeping` (charter §2.7; codes II.2.3) |
| Payout states | `created → approved → queued → signed → broadcast → confirming → confirmed | failed` (approval = maker-checker) |
| Sweep-job states | `sw_eligible, sw_deferred, sw_funding_check, sw_energy_delegating, sw_energy_ready, sw_gas_topup_signing/broadcast/confirming, sw_bump_topup, sw_sweep_signing/broadcast/confirming, sw_bump_sweep, sw_rebuild, sw_swept, sw_undelegate, sw_failed_operator` (02-lld §6.2; the `sweeps.state` vocabulary per CR-04) |
| Webhook events | `payment.created|detected|confirmed|completed|underpaid|overpaid|expired|failed`, `payout.created|sent|confirmed|failed`, `batch.completed` (charter §2.9; closed list; `settled` state ⇒ `payment.completed` event) |
| Chain-event kinds | `transfer_detected`, `transfer_finality_update`, `reorg_detected`, `cursor_advanced` (02-lld §2.6) |
| Merchant roles | `owner, admin, finance, developer, viewer` (charter §2.13; matrix II.5.5) |
| Staff tiers | `support, ops, treasury, superadmin` (05-lld §6.1; initiator ≠ approver) |
| API scopes | `read`, `write:payments`, `write:payouts`, `admin` (03-lld §1.6; CR-10) |
| ChainKey | `ethereum, bsc, polygon, arbitrum, optimism, base, tron` + 7 testnet keys (CR-02a unification; one spelling across API, queues, DB) |
| Dwell | Time in custody, measured `confirmed → settled`; the published SLO is Part I NFR-5 |
| Provisional vs final credit | Provisional basis drives `confirming (n/N)` + `payment.detected`; `confirmed` only at the final basis (finalized/safe/solidified per II.1.3) — the revert frontier |
| Planes | HD derivation subtrees: `evm-deposit`, `tron-deposit`, `evm-operator`, `tron-operator`, reserved `2'`, phase-2 `merchant-xpub` (II.1.4) |
| Watch-set | The active deposit-address set watchers scan; tiers active → grace (72 h) → dormant (cooldown) (CR-19) |
| Outbox | `events` + `webhook_outbox` rows written in the same transaction as the state change; the delivery-reliability hinge (II.3.2) |
| Metering unit | One settled inbound payment, UTC day of `settled_at` (charter §2.12; II.4.6) |
| Hybrid cap | Plan includes N payments/day AND a per-payment USD value ceiling; bp fee above either (charter §2.12) |
| Step-up | TOTP re-entry opening a 10-min `elevated_until` window on the session (05-lld §3.5) |
| View-as | Consented, banner-disclosed, read-only, fully audited support access (05-lld §6.3) |
| Direct sweep (Option B) | Deposit address → merchant payout address in one hop; gas fronted from operator wallets, re-billed at cost (charter §2.1) |
| Dust floor / min-sweep / fee-ratio gate | Per-chain economic gates before a sweep runs (II.1.5); deferral bounded by the 24 h cap |
| Rule 4 | Suspension never blocks sweeps/confirmations/payout of already-received funds (II.4.6) |
| `sweeps.finality` | Queue carrying sweep-leg finality from `sweeper` (its own `getTxStatus` polling) to `confirmator`, the sole `settled` writer; jobId `swp:{sweep_id}:fin` (P-01; II.1.5, II.4.7) |
| `staff_users` / `staff_sessions` | Staff identity + staff session tables (`sta_`/`sts_`), separate from merchant `sessions`; tiers `support/ops/treasury/superadmin` (P-08; DDL in 04) |
| `chain_policy` | Per-chain/asset config table for dust floor, min-sweep, fee-cap ratio, and high-value tier (P-07; DDL in 04, seed values ⚠) |

---

# Appendix A — Conflicts & resolutions

Method: after reading all six documents, every shared vocabulary surface was cross-checked — service/state/event/role names, ID prefixes, table and queue names, scope rules, cooldowns and windows, signer API usage, webhook contract details, SLO figures, and retention schedules. Precedence applied, in order: (1) charter compliance; (2) interface ownership per charter §5.4 (B: signer API + chain events; C: public API + webhooks; D: tables/queues/counters; E: auth/session/RBAC/audit/SLO definitions); (3) the most-detailed design. **21 conflicts were found and resolved (CR-01…CR-21); 6 further apparent mismatches harmonized without a winner (H-1…H-6); everything else checked clean.** No contradictions remain beyond those listed here.

### CR-01 — Sweep-dwell SLO three-way mismatch (the headline conflict)

- **01-hld NFR-5 (A):** p50 ≤15 min / p95 ≤60 min for *all* EVM; TRON p95 ≤90 min incl. `energy_provisioning`; flagged `⚠ tune to observed gas/energy markets`.
- **05-lld §8.2 (E):** p95 ≤10 min BSC/Polygon/Arbitrum/OP/Base; ≤30 min Ethereum L1; ≤20 min TRON; p99 ≤2× target; flagged "ratify with LLD-B".
- **02-lld §6.2/§6.4 (B):** ETH $25 min-sweep + ≤10% fee-ratio gate + 4 batching windows/day + 24 h `sw_deferred` cap; L2 `settled` waits for the collect tx to reach `safe` (L1 batch posting); TRON adds delegation wait + a 120 s timeout → burn-fallback path.
- **Resolution (F):** the chain-tiered table in Part I §1.3 is the canonical NFR. Reasoning: A's single EVM number hides a 100× fee difference between Base and Ethereum; E's targets are falsified by B's mechanics — a sub-$25 ETH payment waits for a batching window by *pinned design* (hours, not 30 min), and L2 `safe`-lag alone can exceed E's 10-min cheap-chain budget on the collect leg. B's economics are the ground truth the published number must survive, and A's own R-3/OD-5 anticipated exactly this L1 carve-out. The table therefore: keeps E's ambition for genuinely fast-final chains (BSC/Polygon p95 ≤10 min), relaxes L2s to p95 ≤25 min for `safe`-lag, sets TRON p95 ≤30 min (between E's 20 — no headroom for the burn-fallback path — and A's over-loose 90), adopts A's p95 ≤60 min as the ETH **immediate lane**, and publishes the ETH **batched lane** (p95 ≤8 h, hard cap 24 h) as an explicit, honest carve-out rather than a quiet exception. A's measurement definition (`confirmed → settled`, TRON incl. `energy_provisioning`) and E's publishing/alerting machinery (per-chain monthly publication, p99 ≤2×, dwell histogram + RB-03) are retained unchanged. Supersedes: 01-hld NFR-5 row, 05-lld §8.2 dwell row. Residual tuning: GD-18.

### CR-02 — `Webhook-Id` semantics (C vs D)

03-lld §6.3/§6.6 pins `Webhook-Id` = the event's `evt_` ULID, stable across every retry and redelivery; 04-lld §2.5 defined a distinct per-(event, endpoint) `webhook_id` with a composite per-pair prefix. **C wins** (webhook contract owner; also matches the charter's "consumer dedupe on `Webhook-Id`" with Stripe-like semantics, and that composite prefix collided with the `wh_` endpoint namespace). `webhook_outbox` drops the `webhook_id` column; the pair identity is the `out_` PK + `UNIQUE (event_id, endpoint_id)`; the header sent is `events.id`.

### CR-02a — Chain-slug divergence (B vs C/D)

02-lld §1.1 froze ChainKey `'eth'`/`'eth-sepolia'`; 03-lld §2 and 04-lld §2.2 use `ethereum` (public slugs and `chains.id` natural keys; all other chains already matched). Two spellings for one chain across queue payloads, FKs, and API responses is precisely the bug class the canonical-vocabulary rule exists to prevent. **C + D win** (public contract + table naturals; 2-of-3 and the externally-visible surfaces): ChainKey becomes `ethereum`/`ethereum-sepolia`; B's doc amends those two literals; nothing else in B's frozen interface changes. Test mode still presents mainnet slugs over the API, resolved to testnet ChainKeys by key environment.

### CR-03 — API-secret storage (D vs C/E)

04-lld §2.4 declared `api_keys.secret_hash` (argon2id); 03-lld §1.5 and 05-lld §2.2 (with an explicit design note) require KMS envelope encryption because HMAC verification needs the raw secret — a hash-only store is cryptographically impossible for this scheme. **C/E win** (auth-scheme owner + secret-handling owner, and technical necessity): `api_keys` stores `secret_enc` + `dek_id`; one-time display remains policy; dashboard re-reveal stays step-up-gated and audited. Hash-only continues to apply to compare-only credentials (passwords, recovery codes, session tokens, undo links).

### CR-04 — Sweep state vocabulary (B vs D)

04-lld §2.3's `sweeps.state` CHECK (`planned, gas_pending, energy_pending, signed, broadcast, confirming, swept, failed`) is a coarse summary that loses `sw_deferred`, the bump/rebuild paths, `sw_undelegate`, and `sw_failed_operator` — all operationally load-bearing. **B wins on semantics** (sweeper designer; most-detailed); **D wins on naming/shape** (table `sweeps`, `swp_` ids, relational FKs). The CHECK is regenerated from 02-lld §6.2 at implementation; D's columns gain B's bookkeeping fields (`attempts`, `bumps`, `last_error`).

### CR-05 — Sweep-row ID prefix (B vs D)

02-lld §6.1/§7.3 used `tx_` for `sweep_id`; the charter pins `tx_` and D assigns it to `chain_txs`, with `swp_` for sweeps. **D wins** (prefix/table owner; also avoids two entity types sharing one prefix): sweep ids are `swp_…`; B's `gas_cost` DTO examples and signer idempotency keys (`swp_…:collect:1`) read accordingly.

### CR-06 — Payout-destination activation delay (B vs E)

02-lld §9.5(a)3 parenthetically said binding mutations are "activation-delayed (15 min)"; 05-lld §3.5 designs the flow B defers to: **24 h** `pending_activation` cooldown, first-binding exception, all-admin notification, 7-day undo. **E wins** (flow owner; B's own text says "per LLD-E §auth" — the 15 min was a stale placeholder). Emergency override = GD-15.

### CR-07 — Destination table name (B vs D)

B references `merchant_payout_addresses`; D's registry names it `payout_destinations`. **D wins** (table-name owner; B's §6 header concedes naming to D). All signer policy reads target `payout_destinations`.

### CR-08 — Chain-event queue topology (B vs D)

02-lld §2.6 named a single `chain.events` queue; 04-lld §5 pins **per-chain** `chain.events.{chain_id}` queues so a halted/reorging chain cannot head-of-line-block the others. **D wins** (queue-topology owner; the sharding also matches A's one-deployment-per-chain isolation). B's message schema rides unchanged on the sharded queues.

### CR-09 — Gas re-billing transport (B vs D; closes D-OD3)

02-lld §7.3 froze a dedicated gas-event queue consumed by `billing`; 04-lld §3.6/§5 posts R3a/R3b through billing's shared posting library inside the money-path transaction, and defines no gas queue. **D's shape wins** (in-transaction atomicity beats eventual consistency for ledger rows; D owns queues and posting rules): no gas queue at MVP; **B's §7.3 schema survives intact as the posting-library `gas_cost` DTO** persisted with the sweep (legs, native totals, USD-at-execution quote, the delegation-bills-at-0 rule, and the no-event-for-operator-overhead rule all unchanged). *2026-10-05 (P-01):* the settlement-leg postings execute in `confirmator`'s single settlement transaction, fed by the `gas_cost` DTO carried on the `sweeps.finality` payload; the DTO contract is unchanged.

### CR-10 — API scope names (C vs E)

03-lld §1.6 pins `read / write:payments / write:payouts / admin`; 05-lld §4.3 used a different projection (`payments:read`, `webhooks:manage`, …). **C wins** (public-API owner). E's mapping is restated onto C's four scopes (II.5.5); every structural rule E encoded survives: payout approval is never an API scope, secret reveal is not API-readable, and no scope reaches destinations/team/KYB/exports/security.

### CR-11 — Who writes `settled` (and meters) (B/C vs D)

02-lld §6.2 note 1 and C's D1 imply the sweeper side flips `settled`; 04-lld §3.6/§4.2 place the settlement transaction (state → `settled`, `settled_at`, metering Lua, events + outbox) in `confirmator`. **D wins** (most-detailed settlement design; it keeps a single metering site anchored under the terminal row lock, and keeps a single writer for post-detection payment states). *2026-10-05 (P-01):* the finality transport is pinned as the `sweeps.finality` queue — `sweeper` tracks its own collect/gas txs via chain-adapter `getTxStatus` polling (watchers never watch merchant payout addresses) and emits the pinned event; `confirmator`, sole `settled` writer, executes the one-transaction settle + post-commit metering on it. Harmonized writer map: `api` writes `created/pending/expired(canceled)`; `sweeper` writes job progress + the `energy_provisioning`/`sweeping` marks as its job advances; `confirmator` writes `detected/confirming/confirmed`, branch classifications, reorg reverts, **and `settled`**, triggered by the `sweeps.finality` event; `sw_swept` remains the job-side record.

### CR-12 — Daily-meter reset display (E vs D)

05-lld §5.1 said the meter "resets at merchant-local midnight ⚠ confirm with LLD-D"; 04-lld §4.6 pins **UTC** day-of-`settled_at`. **D wins** (metering owner; E itself flagged the deferral): dashboard copy reads "resets 00:00 UTC (hh:mm local)".

### CR-13 — Dual-signature delimiter during rotation (E vs C)

05-lld §2.3 wrote `v1=<new>,v1=<old>` (comma); 03-lld §6.3/§6.7 pins **space-separated** `v1=` candidates (and C's verifier splits on spaces). **C wins** (contract owner).

### CR-14 — Webhook ordering promise (A vs C)

01-hld §9.2 described "per-endpoint serialized delivery (ordering)"; 03-lld §6.8 rule 5 pins **no ordering guarantee**. **C wins** contractually: ordering is never promised to consumers; per-endpoint serialization/limiting (D's 10 rps per-endpoint group) remains an internal courtesy only.

### CR-15 — Event and DLQ retention (C vs D)

C proposed 90 d API-hot events and 30 d DLQ, both explicitly deferred to D; 04-lld §7.1 pins **13 months** for `events` (serving `/v1/events`) and **90 d** for `webhook_deliveries` + terminal outbox rows. **D wins** (lifecycle owner); C's figures were placeholders and are superseded.

### CR-16 — Overpayment tolerance default (B vs C)

03-lld §2.1 said 50 bps "either side"; 02-lld §4.3 froze asymmetric defaults: under 50 bps, over `max(100 bps, dust_floor)`. **B wins** (confirmator amount-policy owner; the dust-floor interaction only exists in B's version). C's API docs present the asymmetric defaults; both knobs stay per-app configurable (GD-21).

### CR-17 — Treasury gas-withdrawal path (E vs B)

05-lld (A3, §6.2) assumes gas-wallet *withdrawals* to a treasury allowlist enforced in signer policy; 02-lld's frozen signer API has **no withdrawal operation at all** — guard (b) restricts gas wallets to platform deposit addresses and self/stake ops (invariant I-5). **B wins at MVP** (signer-API owner; the stricter posture also shrinks the threat model: operator float is not externally drainable through the signing plane even by compromised staff flows). Excess-float recovery is deferred to a phase-2 **additive** `SignGasTopup kind: 'treasury_withdrawal'` gated on E's dual-control `approval_ref` + a signer-side treasury allowlist (GD-17). E's treasury screens stand for monitoring, top-ups, and stake ops.

### CR-18 — Address-pool shape (A vs B)

01-hld §9.4/OD-6 framed the pre-derived pool as per-merchant/chain sized to 24 h of creation; 02-lld §5.2 designs a **global pool of ~200 unassigned addresses per plane**, merchant-bound only at assignment. **B wins** (owner; per-merchant pre-binding would contradict B §5.3's index-belongs-to-merchant-forever rule by allocating before any merchant relationship exists). A's outage-tolerance criterion survives as the pool-sizing test.

### CR-19 — Deposit-address lifecycle and the `watch_addresses` table (B vs D)

B modeled two tables (`deposit_addresses` + `watch_addresses` with tiers `active/grace/dormant`, plus a `pooled` status); D's frozen registry has a single `deposit_addresses` with `fresh → assigned → observed → retired → quarantined` and no watch table. **D wins on tables/naming** (one table; `fresh` ≡ B's `pooled`); **B wins on lifecycle semantics**: `deposit_addresses` gains watch-tier columns (`watch_status ∈ active|grace|dormant` + `watch_from_block` per chain) so B's §2.7 sync protocol and §5.4 tiers run unchanged. Relatedly, D's registry lacked several tables other docs require; they are registered in the II.4.1 addendum (`chain_cursors`, `chain_recent_blocks`, `chain_nonces`, `signer_keys`, `signing_audit`, `idempotency_keys`, `payout_approvals`, `dual_control_requests`, `support_grants`, `tos_acceptances`) with D owning final DDL.

### CR-20 — ID-prefix registry consolidation (charter + C + D + E)

Charter §2.11's 14 prefixes + D's 16 additions + E's `aud_` + C's open `request_id` question are consolidated into the single binding registry of Part IV §3, with three F rulings: `request_id` stays a bare ULID (C-OD13); the per-pair outbox composite prefix is retired (CR-02); `swp_` vs `tx_` per CR-05.

### CR-21 — TRX missing from C's asset list (C vs charter/B/D)

03-lld §2 enumerated assets `ETH, BNB, POL, USDT, USDC`, omitting TRX; the charter pins native coin per chain, and B (`AssetRef.code`) and D (`assets.symbol`) both include TRX. **Charter wins** (C's list was an oversight): the asset set includes `TRX`; the `(asset, chain)` validity matrix remains served by `GET /v1/rates` + `payment_methods`.

### Harmonized without a winner (apparent mismatches, consistent on inspection)

- **H-1 API latency:** A's NFR-2 (p95 ≤300/500 ms) vs E's SLO (≤250/400 ms) — an operational target stricter than the contractual floor is margin, not conflict. Both stand, labeled as such (Part I §1.3).
- **H-2 Webhook delivery:** A's ≥99.5% within 24 h (unconditional, healthy endpoints) vs E's ≥99.5% within 5 min when the consumer is up — different conditions; NFR floor + operational SLO respectively.
- **H-3 Detection:** A's NFR-4 (detected within 2 block intervals) vs E's ≤30 s `payment.detected` webhook — different measurement points (state vs webhook-out); both kept.
- **H-4 `payment.detection_reverted`:** B's internal compensation event vs D's closed `events.type` CHECK — clarified: reversions are recorded as `chain_txs.status='orphaned'` + R9 ledger reversals + audit, never as an `events` row; the charter's webhook catalog stays closed (B designed it that way: corrections ride existing vocabulary).
- **H-5 Ledger-entry `type` naming:** C's `/v1/balances/ledger_entries` presentation types (`gas_rebill`, `overage_fee`, …) map 1:1 onto D's internal `event_type` values (`gas_rebill_accrued`, `overage_fee_accrued`, …) at the API serializer; C owns the public field, D the ledger vocabulary.
- **H-6 Sweep uniqueness:** B's per-`(payment_id, asset)` job key vs D's `sweeps.payment_id UNIQUE` — equivalent, since a payment quotes exactly one asset (C §2.1); D's constraint stands.

### Checked clean (no conflict found)

Service names (all five use charter §2.5 verbatim) · payment/payout state names and numeric codes · the webhook event catalog and the `settled`→`payment.completed` asymmetry (reconciled in exactly one place, C's mapping table) · merchant role names and the RBAC/scopes structural rules · session store (Postgres everywhere; Redis holds no auth state) · cookie policy (`__Host-`, HttpOnly, SameSite=Lax) · metering unit and metering point · outbox same-transaction rule (A, C, D identical) · retry ladder and ±5 min windows (API and webhooks) · idempotency window (24 h) · address derivation paths and the deposit/operator plane split · deposit-address reuse policy (charter §2.3 ↔ B's 30-day cooldown ↔ D's `cooldown_until`) · QR-rendered-locally rule · signer op set and caller allow-lists (B's `NonceObservation`/`health` are non-signing additions, consistent with charter §2.6's four signing ops) · KYB-gates-live-keys rule · SSRF egress rules (A/C/E aligned) · quote TTL / payment window / 15-min grace (C ↔ B) · sandbox testnet set and same-code-path principle · dunning Rule 4 (D) vs sweep/confirm independence (B: no billing reads in money-path services).

### Dated note — 2026-10-05: CR back-ports applied in-text

The resolutions above (CR-01…CR-21) were recorded here while the per-role files still carried their pre-resolution text. As of the 2026-10-05 post-review patch wave (`FIX-PLAN.md`, fix agents FX1–FX4), the CR back-ports into `02-lld-chain.md`, `03-lld-api-integrations.md`, `04-lld-data-billing.md`, and `05-lld-security-dashboard-ops.md` have now been applied **in-text** (stale literals replaced, strike-notes kept where useful), and this document was patched in the same wave (P-01…P-14; see the Amendment log and Appendix B). This appendix remains the rationale record.

---

# Appendix B — Patch log (2026-10-05)

One line per pinned patch of `FIX-PLAN.md` (binding), with the motivating build-readiness review (R1 = core money path, R2 = integrator surface, R3 = data/security/plan).

- **P-01** (R1) — `sweeps.finality` queue: `sweeper`'s own `getTxStatus` polling emits the pinned finality event; `confirmator` = sole `settled` writer, one-transaction settle + post-commit metering. Why: the CR-11 seam relied on `confirmator` observing the collect tx through chain events, but watchers never watch merchant payout addresses — the transport did not exist.
- **P-02** (R2) — Error catalog closed at **20** slugs (`daily_limit_reached`, `billing_suspended` 402) + the three-way suspension-distinction table. Why: billing-gate responses referenced slugs that lived outside the "closed" catalog, and the three suspension semantics were conflated.
- **P-03** (R1) — One job-id scheme (`swp:{sweep_id}`, `swp:{sweep_id}:fin`, chain-event ids by kind). Why: variant ids (a payment-keyed sweep job id, et al.) across documents broke the dedupe story.
- **P-04** (R1) — EVM finality conveyance made explicit (no per-tx `transfer_finality_update` on EVM; `confirmator` compares block height to `cursor_advanced` cursors; TRON per-tx unchanged) + `caps.topicChunkMax ≤ vendor topicArrayMax`. Why: the mechanism was implicit and could be mis-built watcher-side.
- **P-05** (R1) — `chain_nonces.max_observed_pending` column (GREATEST()-raised) + NonceObservation response `{"accepted": true, "next_nonce": 7}`. Why: the signer's nonce formula referenced a column no schema defined, and the op had no response shape.
- **P-06** (R1) — Canonical signer refusal-code enum (7 values, extendable ⚠). Why: refusal alerting and audit key on `refusal_code`, which had no canonical vocabulary.
- **P-07** (R1 values, R3 DDL) — `chain_policy` config table for dust/min-sweep/fee-cap/high-value-tier; B's references point here; DDL owned by D. Why: economically load-bearing literals were scattered with no config home.
- **P-08** (R3) — `staff_users` + `staff_sessions` (`sta_`/`sts_`; tiers support/ops/treasury/superadmin), separate from merchant `sessions`; dual-control/support-grant/audit actors reference `sta_`. Why: resolves 05's admin-session open point; staff rows previously had no identity anchor.
- **P-09** (R2) — Pins (all ⚠ verify): invoice `number` = `INV-{YYYY}-{6-digit per-merchant sequence}`; metadata filtering = up to 4 indexed keys per app; `RateLimit-Limit/-Remaining/-Reset` headers. Why: integrator-visible blanks in the public contract.
- **P-10** (R2) — `POST /v1/test/debug/signature` (test keys only; returns canonical string, body hash, expected signature). Why: kills canonicalization drift, the #1 integrator failure mode.
- **P-11** (R2) — Simulate response pinned: 200 `{payment, applied{from_status,to_status,event_emitted}}`; 409 `state_conflict`. Why: the simulator's response was undefined, so harnesses couldn't assert on it.
- **P-12** (R3; GD-57 from R1) — GD-55 (MLRO/SAR owner), GD-56 (seed-DR & KMS regional-outage posture — blocks alpha), GD-57 (AA/contract-mediated native-send measurement feeding GD-08) appended to IV.1. Why: reviews surfaced unowned decisions with real deadlines.
- **P-13** (R3) — Plan amendments: (a) procurement pulled earlier (brand/DMARC Q1; IDV Q2→Q3; pager Q2-exit; pen test booked Q2); (b) ToS/Privacy/AUP drafts Q2-end; (c) Q2-exit alpha gated on counsel's written OK (GD-01 partial); (d) RBAC/`can()` + audit plumbing to Q2, admin MVP trimmed to support + treasury screens; (e) DoD items 21–25 + III.4 load/perf addition. Mirrored in 01-hld §11/§12. Why: Q3 was overloaded and long-lead items started too late.
- **P-14** (R3) — Registry recount owned by 04 (phrased here as "see 04 §registry") + retention rows for all addendum/new tables (signing_audit 7 y financial, tos_acceptances 7 y, idempotency_keys 48 h purge, support_grants 2 y, aligned with CR-15). Why: the stale table count and missing retention classes failed audit review.
- **V-wave** (orchestrator verification pass, 2026-10-05, after FX1–FX4) — residuals no fix agent owned: CR-19 watch-tier columns (`watch_status`, `watch_from_block`) added to 04's `deposit_addresses` DDL; the payer-facing 03-lld §2.1 column set (incl. the `expires_at` hard boundary, `overpay_tolerance_bp`, redirects, resolution fields) added to 04's `payments` DDL, with the expiry-scanner index rekeyed to `expires_at`; the five D-minted prefixes (`ses_`, `tos_`, `grant_`, `dcr_`, `poa_`) registered in IV.3; GD-58 (signer absolute fee-cap semantics, from FX1's report) appended to IV.1; the payment-sequence diagrams here (II.2.5) and in 03-lld D1 now show `confirmator` executing the `detected` write (harmonized writer-map alignment); 05-lld §11.1 marked resolved. Post-edit checks: global retired-literal grep clean across all seven files (historical conflict records excepted by design); Mermaid fences balanced in every file; senior-review fix: expiry_reason literal aligned to 03-lld (`window_elapsed`) — the V-wave's 04-lld `payments` transcription wrote `'timeout'`, corrected 2026-10-05 per charter §5.4 interface ownership.

---

*End of DESIGN.md. Charter remains binding; the per-role files remain authoritative for the deep detail this document references by section. Changes to any frozen interface reproduced here go through the owner column of Part 0 §0.4 and update this document's conflict appendix if they touch a resolution.*
