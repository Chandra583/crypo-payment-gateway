# 01 — High-Level Design (HLD) — "Gateway" (working name)

Agent A (Staff Architect). Date 2026-10-01. Governed by `00-design-charter.md` (binding); grounded in the verified Cryptrum teardown `../cryptrum/synthesis-final.md` (cited as "T §n"). This is a design document: statements marked `⚠ verify at implementation` are to be resolved during build, not asserted now. LLD references: LLD-B (`02-lld-chain.md`), LLD-C (`03-lld-api-integrations.md`), LLD-D (`04-lld-data-billing.md`), LLD-E (`05-lld-security-dashboard-ops.md`).

## Amendment log (2026-10-05)

Post-review patch wave per `FIX-PLAN.md` (binding; reviews R1–R3). Applied here: **P-13** plan amendments mirrored into §11 — procurement pulled earlier (brand/domain/DMARC from Q1; IDV vendor in Q2 for Q3 go-live; on-call pager by Q2-exit; pen test booked in Q2), ToS/Privacy/AUP drafts due Q2-end, the Q2-exit mainnet alpha gated on counsel's explicit written OK (GD-01 partial; = OD-1 here), RBAC/`can()` + audit plumbing pulled to Q2 with the admin MVP trimmed to support + treasury screens — plus a DoD-delta note pointing at `DESIGN.md` Part III.3, and matching R-1/R-9 mitigation updates in §12. Diagrams untouched. (NFR-5 remains superseded by DESIGN.md Part I §1.3 per CR-01, unchanged by this wave.)

---

## 1. Executive summary

Gateway is the operator's own crypto payment gateway: merchants integrate a server-to-server API, payment links, hosted checkout, invoices, and a WooCommerce plugin; payers pay native coin, USDT, or USDC on six EVM chains (Ethereum, BNB Smart Chain, Polygon PoS, Arbitrum One, OP Mainnet, Base) and TRON; the platform detects deposits, applies a per-chain confirmation policy, and sweeps funds **directly to the merchant's registered payout address in one hop**, re-billing gas at cost. Billing is subscription + daily-count metering with a hybrid value cap, collected via Stripe or per-invoice stablecoin addresses — never a pooled custodial balance (T §13.1).

The one architectural idea that matters is **disclosed short-dwell custody with direct sweep**. The teardown's central finding is that Cryptrum markets "non-custodial, no intermediary" while the platform demonstrably generates and holds every key and routes funds through platform wallets (T §5, H1b ~75%; T §13 Avoid: "non-custodial branding over platform-held keys"). We take the opposite posture: we *say* we hold deposit keys, we make the custody window as short and as legible as possible (deposit address → merchant payout address, one hop, published dwell-time SLO), and we structurally prevent the failure modes the teardown evidenced — no private-key export endpoint ever (T §13 Avoid, E5), no pooled fee balance (T §13.1), no secrets in client bundles (T §10, C10), no co-hosted staff panel on the API origin (T §4/§11). Architecture and marketing agree by construction — "the real lesson of this analysis" (T §13.1).

Everything money-moving is an explicit, replayable state machine over PostgreSQL (double-entry ledger, single source of truth); the only service that touches key material is `signer`, a no-egress container whose keys live envelope-encrypted under KMS; and docs, testnet sandbox, status page, and ToS are launch features, because their absence is precisely what makes Cryptrum un-integratable and un-diligence-able today (T §8, §11, §12 cross-cutting).

Target: MVP in ~5–7 months for ~2 engineers (T §12 estimate), 10k payments/day sustained, 99.9% availability on the API/checkout surfaces.

---

## 2. Goals and non-goals

### 2.1 Goals (MVP, charter §1)

1. Accept crypto payments with clean attribution via one fresh deposit address per payment (T §13 Adopt: per-payer addresses).
2. Settle by direct sweep to the merchant's own wallet with a published dwell SLO (T §13 Adopt: direct-to-merchant settlement, made true).
3. Be integratable in an afternoon: OpenAPI-first `/v1`, signed webhooks, testnet sandbox, published WooCommerce plugin source, public docs (T §12 cross-cutting; T §8 — the docs vacuum is the anti-model).
4. Run a merchant dashboard with real RBAC, TOTP 2FA, step-up re-auth, KYB via an IDV vendor, and a consented, audited support "view-as" (T §13 Adopt/Adapt rows; contrast silent `/login-as-user`, E28).
5. Bill by subscription + metered daily count + hybrid value cap, marketed as **commission-capped**, never "zero fees" (T §13.1).
6. Operate honestly: status page, observability, runbooks, admin console on its own origin, ToS/privacy/AUP live before the first merchant (T §10/§11 Avoid list).

### 2.2 Non-goals (interface stubs only, charter §1 "out of scope")

**Swap module — stub.** Gateway will not quote, hold, or execute asset conversions at MVP or Phase 2. The teardown shows why: a swap module implies a liquidity venue, and every venue option except user-keyed DEX execution creates a transient principal book that contradicts a no-intermediary posture and triggers exchange-class licensing (T §6d; T §12 swap row: "a treasury/market-making business, not a feature"). The reserved boundary: if ever built, it is a separate service and ledger behind a partner-executed, quote-then-execute API (`/v1/swap-quotes`, `/v1/swaps` reserved in the OpenAPI namespace, returning RFC 9457 `not_implemented`), with spread disclosed on the quote object — silence on spread is the Cryptrum anti-pattern (T §6d).

**Card program — stub.** No card issuance in any phase of this design. A card program is a separate licensed business run as program manager atop an issuer-processor + BIN sponsor, with network-mandated cardholder KYC and 6–12 months of partner lead time (T §6e; T §12 card row). The stub: the ledger and webhook event namespace reserve a `card.*` topic family and the `mer_` account model does not preclude a future cardholder sub-entity; nothing else is designed.

**Standalone wallet product — stub.** Gateway ships no consumer wallet. If the operator ever wants one, keys are generated and held client-side only, encrypted backups derive from a user passphrase via a real KDF (scrypt/argon2), and the server stores nothing that can spend — explicitly not the Cryptrum pattern of server-registered accounts plus a build-time AES constant in the public bundle (T §12 wallet row; T §10 client-crypto finding, C10). Stub: the `checkout` payer surface links to third-party wallets via standard URI schemes/QR only; no wallet account entity exists in our schema.

Phase-2 items (designed at architecture level, dashed in diagrams, charter §1): mass payouts/batching with maker-checker, POS mode of `checkout`, Shopify app, merchant-xpub watch-only non-custodial tier, additional chains.

---

## 3. Requirements

### 3.1 Functional requirements by module (traceable to charter §1)

**FR-PA — Payment acceptance (charter §1.1)**
- FR-PA-1: Create payment intents via API with fiat-pegged quoting (`pricing`), quote expiry, and a fresh per-payment deposit address (`addr_`, one BIP-32 child per payment, charter §2.3).
- FR-PA-2: Hosted checkout at `pay.<domain>` showing address, exact amount, countdown, locally rendered QR (T §13 Avoid: third-party QR), live status ≤5 s via SSE with polling fallback.
- FR-PA-3: Payment links (`link_`, reusable or single-use) and invoices (`inv_`, line items, due dates, reminders).
- FR-PA-4: Under/over-payment handling as first-class branch states `underpaid`/`overpaid` with a resolution sub-flow (top-up window, refund-to-payer via `payout`, or merchant acceptance policy). Policy knobs per merchant; defaults in LLD-C.
- FR-PA-5: Payment state machine verbatim per charter §2.7: `created → pending → detected → confirming → confirmed → sweeping → settled` (+ `underpaid`, `overpaid`, `expired`, `failed`; TRON inserts `energy_provisioning`). Numeric enum + human label pattern (T §13 Adopt, E1/E2).

**FR-DS — Detection & settlement (charter §1.2)**
- FR-DS-1: `watcher-evm` (one deployment per chain ×6) and `watcher-tron` detect native + token transfers to watched addresses via dual RPC vendors with health-checked failover.
- FR-DS-2: `confirmator` applies per-chain confirmation policy (charter §2.8 defaults) and distinguishes provisional vs final credit; checkout shows `confirming (n/N)`.
- FR-DS-3: `sweeper` performs Option B direct sweep: gas top-up from per-chain operator gas wallets → token sweep deposit → merchant payout address in one hop; gas re-billed at cost to the merchant fee ledger (charter §2.1; T §5.2 falsifier 4 — we build the H1b′ shape deliberately).
- FR-DS-4: TRON energy manager (staked TRX pool + just-in-time delegation, burn fallback) with the explicit `energy_provisioning` state (T §13 Adopt; T §9 TRON row).
- FR-DS-5: Reorg-safe cursors and replay: a reorg past provisional credit rolls a payment back to `confirming`/`detected` with an audit trail; final credit only at policy finality (LLD-B owns mechanics).

**FR-API — API, webhooks, sandbox (charter §1.3)**
- FR-API-1: OpenAPI 3.1 is the source of truth; `api.<domain>/v1`; HMAC-signed requests, `Idempotency-Key` on all POSTs, cursor pagination, RFC 9457 errors, per-key rate limits (charter §2.10).
- FR-API-2: Webhook contract verbatim per charter §2.9 (event list, HMAC-SHA256, `Webhook-Id`/`-Timestamp`/`-Signature`, retry ladder 1m→24h, ~3-day dead-letter, dashboard redelivery, multiple endpoints per app) — designed from scratch because Cryptrum's contract is unknowable (T §8, E26).
- FR-API-3: Sandbox: same API surface; `pk_test_…` keys route to the seven testnets (charter §2.2); faucet guidance in docs. Cryptrum ships none (T §8).

**FR-DB — Merchant dashboard (charter §1.4)**
- FR-DB-1: Onboarding + KYB via IDV vendor (manual-review-only is the Cryptrum inference to avoid, T §10); publishable KYC/AML policy page.
- FR-DB-2: Apps (`app_`) with key pairs, scoped/revocable one-time-shown API tokens, optional IP allowlist (T §13 Adopt, E10).
- FR-DB-3: Payments/payouts views, exports, fee ledger view, gas re-billing transparency.
- FR-DB-4: RBAC roles `owner, admin, finance, developer, viewer` (charter §2.13 — RBAC real, not marketed vaporware, T §10); TOTP 2FA with locally rendered QR; step-up TOTP on payout-address and webhook-secret mutations (T §13 Adopt, E6); append-only audit log; consented banner-disclosed "view-as".

**FR-BL — Billing (charter §1.5)**
- FR-BL-1: Plan catalog; metering unit = one settled inbound payment, published definition (T §13.1 "publish the unit").
- FR-BL-2: Redis atomic daily counters + durable Postgres rollups; hybrid cap (N payments/day AND per-payment value ceiling; above ceiling → small bp fee).
- FR-BL-3: Overage accrues to the double-entry fee ledger; collection via Stripe or a unique stablecoin address per invoice; dunning → suspension; optional prepaid credits. **No pooled custodial fee balance, no fee deduction from the payment flow** (charter §2.12; T §13.1).

**FR-PL — WooCommerce plugin (charter §1.6)**
- FR-PL-1: Reference integration, published source (order → payment intent; webhook → order state), because unpublished plugin code is why Cryptrum's IPN contract is unknowable (T §12 plugins row).

**FR-OPS — Ops (charter §1.7)**
- FR-OPS-1: OpenTelemetry traces/metrics/logs, Sentry; public status page with per-chain detection components; `admin` console on separate origin behind SSO + hardware keys; runbooks for the failure modes in §9 below.

**Phase-2 (architecture level):** FR-P2-1 mass payouts (`payout` batch lane, maker-checker per charter §2.7 payout states); FR-P2-2 POS mode of `checkout`; FR-P2-3 Shopify app; FR-P2-4 xpub watch-only tier (true non-custodial option, charter §2.1); FR-P2-5 additional chains as config.

### 3.2 Non-functional requirements (charter §2.15, made measurable)

| # | NFR | Measurable statement | Notes |
|---|---|---|---|
| NFR-1 | Throughput | 10k settled payments/day sustained (≈0.12/s avg; design for 10× burst, 1.2/s payment creation) without re-architecture; watchers are block-driven so their cost is O(blocks), not O(payments) | Headroom analysis §9.1 |
| NFR-2 | API latency | 20 rps burst per the charter; p95 ≤300 ms reads, p95 ≤500 ms writes (excluding chain operations, which are always async); 429 with `Retry-After` beyond per-key limits | SLI at ALB + OTel |
| NFR-3 | Checkout status latency | Payer-visible state change ≤5 s p95 from the service observing it (SSE push; 5 s polling fallback) | charter §2.15 |
| NFR-4 | Detection latency | 99% of qualifying deposits reach `detected` within 2 block intervals of on-chain inclusion while ≥1 RPC vendor per chain is healthy | Excludes chain halts; §9.4 |
| NFR-5 | Dwell SLO (published) | Time in custody measured `confirmed → settled`: p50 ≤15 min, p95 ≤60 min (EVM); TRON p95 ≤90 min including `energy_provisioning` | Product-published per charter §2.1; `⚠ verify at implementation` (tune to observed gas/energy markets) |
| NFR-6 | Webhook delivery | First attempt ≤10 s p95 after state transition; retry ladder per charter §2.9; ≥99.5% of events delivered within 24 h to healthy endpoints | Consumer failures excluded |
| NFR-7 | Availability | 99.9% monthly on `api` + `checkout` (error budget ≈43.8 min/month); measured as non-5xx rate and p95 latency SLIs at the edge; published status page | Inclusions/exclusions §9.5 |
| NFR-8 | Durability / recovery | RPO ≤5 min (RDS PITR + multi-AZ synchronous standby → ≈0 for AZ loss); RTO ≤1 h for AZ/service failure, runbook-driven; ledger rows and audit rows are append-only, never updated or deleted | Region loss = documented best-effort at MVP, §13 OD-11 |
| NFR-9 | Auditability | Every money-moving action (sweep, payout, refund, fee accrual, billing charge) traceable to: actor (human/service), request id, idempotency key, signer audit row, ledger entry pair, chain tx hash | Double-entry invariant: per-entry debits = credits |
| NFR-10 | Scale-out | Add a chain = deploy one `watcher-evm` + config (policy, assets, gas wallet); add capacity = raise worker concurrency on queue depth; no code change for either | charter §2.15 |
| NFR-11 | Security | No key material outside `signer` (verified by architecture: no other service has KMS decrypt grants on seed material); CI secret-scanning blocks bundle secrets (T §10 C10); session cookies HttpOnly/SameSite | charter §2.13 |
| NFR-12 | Sandbox parity | 100% of `/v1` endpoints and webhook events function identically with `pk_test_…` keys on testnets | T §12 cross-cutting |

---

## 4. Architecture principles

1. **Custody honesty over custody theater.** We hold deposit keys for a short, published window and say so everywhere — docs, ToS, dashboard. Mislabeled custody is worse than disclosed custody (T §13 Avoid E17-vs-§5; T §13.1 closing recommendation).
2. **No key material outside the signer — and no export path, ever.** One service touches seeds; it has no internet egress; every signing is policy-checked and audit-logged. Cryptrum's 2FA-gated plaintext key export proves the server holds spendable keys and then moves them over the wire (T §13 Avoid, E5) — we make that structurally impossible.
3. **Postgres is the source of truth; the chain is the source of events.** Chain facts are ingested, never trusted as live reads in business logic; every balance-affecting fact lands as an immutable event row plus double-entry ledger entries; queues and caches are rebuildable projections (T §12 reference architecture).
4. **One EVM code path + one TRON path; chains are configuration.** Two derivation planes (coin 60 / coin 195), one watcher binary instantiated per chain, per-chain policy in `confirmator` config (T §13 Adopt: chain scoping; charter §2.3/§2.5). Coverage pages generate from the live payment-method table, never hand-maintained (T §13 Avoid: stale chain curation).
5. **Blast-radius isolation by trust zone and origin.** `checkout`, `dashboard`, `api`, and `admin` are separate origins; staff tooling never co-hosts with the public API; money-zone services are unreachable from the edge. Cryptrum runs marketing, API, staff Livewire panel, and debug tooling on one Laravel host (T §4, §10–§11) — that is the anti-pattern.
6. **Docs, sandbox, and status are features, not afterthoughts.** OpenAPI docs, testnet sandbox, and a public status page ship with the MVP; "99.99% uptime" claims without a status page invert trust (T §11; T §13 Avoid; T §12 cross-cutting row).
7. **Async by default on money paths; sync only at the edge.** Every chain interaction is a queued job with an explicit state machine (numeric enum + human label, T §13 Adopt E1/E2); API calls never block on chain I/O.
8. **Fail toward safety and visibility.** On ambiguity — RPC vendor disagreement, reorg, policy mismatch, signer policy rejection — hold the current state, emit an alert, and require explicit (possibly automated, never implicit) resolution. No state advances on partial information.
9. **Two of everything external; trust none singly.** Two RPC vendors per chain with health-scored failover; finality decisions may require vendor agreement for high-value payments (LLD-B); price feed with staleness ceiling; email/PSP degradable (T §12 detection row).
10. **Ship only what is marketed; market only what ships.** Feature flags gate undone work out of marketing and docs. Every claimed-but-absent feature is a diligence landmine (T §13 Avoid: marketing features that don't exist).

---

## 5. System context (C4-L1)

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

Notes (keyed to node IDs; dashed = external partner per charter §3):
1. **PAYER** never authenticates and is never KYC'd (charter §1.1; T §7 — "no payer entity" is correct for a gateway); the payer touches only `checkout` and the chain.
2. **STORE** is both API client and webhook consumer; the plugin's source is published (FR-PL-1).
3. **RPCA/RPCB** — two managed vendors per chain, health-checked failover (charter §2.4); vendor names are an implementation-time procurement choice `⚠ verify at implementation`.
4. **CHAINS** — six EVM + TRON at launch; sandbox testnets per charter §2.2.
5. **PSP** — Stripe for fiat subscription collection only; it is never in the crypto payment path (charter §2.12).
6. **IDV** — Sumsub/Onfido/Veriff-class (T §12 dashboard row); replaces Cryptrum's inferred manual review (T §10).
7. **FEED** — fiat-pegged quoting input with staleness ceiling (see §9.4 failure table).
8. **STATUS** — BetterStack-class hosted page, deliberately outside our infrastructure so it survives our outages (T §11 counter-signal: status.cryptrum.com NXDOMAIN).

---

## 6. Container view (C4-L2)

All canonical service names per charter §2.5, verbatim. Edge legend: `HTTP` = synchronous request/response; `queue` = async via BullMQ on `redis`; `SQL` = reads/writes on `postgres`; `mTLS` = mutual-TLS allow-listed internal call. Dashed = Phase-2 or external partner.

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

Notes (keyed to node IDs):
1. **api** is the single ingress for business logic: public `/v1` (HMAC keys), dashboard BFF endpoints (HttpOnly sessions), and a staff-scoped surface consumed only by `admin` over mTLS. It never performs chain I/O inline; it enqueues.
2. **checkout** renders hosted payment pages and payment links; payment status streams over SSE fed by `redis` pub/sub (polling fallback). No wallet-connect at MVP (T §12 links row).
3. **dashboard** and **admin** are separate deployments and origins; `admin` additionally sits behind SSO + hardware keys and is network-restricted (charter §2.13; contrast T §4: staff Livewire on the API host).
4. **watcher-evm ×6 / watcher-tron** ingest blocks/logs through the RPC abstraction (LLD-B), persist raw chain events + cursors, and enqueue `chain-event` jobs. One deployment per chain isolates lag and failure per chain (charter §2.5).
5. **confirmator** owns every payment-state transition from `detected` through `confirmed` (and reorg rollbacks); it is the only writer of those states (LLD-B owns policy config).
6. **sweeper** plans gas top-ups and the one-hop sweep, requests signatures from `signer` (policy: sweep destination must equal the registered merchant payout address — charter §2.6), broadcasts, and tracks sweep confirmation; TRON adds `energy_provisioning` via its energy manager (LLD-B).
7. **payout** at MVP serves single sends — overpayment refunds and ad-hoc merchant-approved returns; the batch lane with maker-checker approval is Phase-2 (charter §1, §2.7 payout states).
8. **signer** exposes exactly four mTLS operations — `derive-address`, `sign-sweep`, `sign-payout`, `sign-gas-topup` — to an allow-list (`api`→derive only; `sweeper`→sweep/gas; `payout`→payout). Append-only signing audit log; no outbound internet (charter §2.6).
9. **webhook-dispatcher** relays a Postgres outbox (written in the same transaction as state changes) to merchant endpoints with the charter §2.9 contract; egress is SSRF-filtered (no private ranges, DNS pinning — LLD-C/E).
10. **billing** owns plans, the published metering unit, Redis daily counters + Postgres rollups, the double-entry fee ledger (incl. gas re-billing at cost), Stripe and per-invoice stablecoin collection (charter §2.12).
11. **pricing** serves fiat-pegged quotes from a cached feed with staleness ceiling; quotes are persisted with the payment for dispute traceability.
12. **postgres / redis** are shared infra, not business services: `postgres` is the only durable truth; `redis` contents must always be reconstructible from it (§9.4 Redis-loss row).

---

## 7. Trust zones and data classification

Data classes: **KEY** = seed/private key material; **SEC** = operational secrets (API-secret hashes, webhook secrets, TOTP seeds, session keys); **PII** = merchant personal/KYB data; **PAY** = payment/chain data (addresses, amounts, tx hashes); **LED** = ledger/billing records; **TEL** = telemetry (scrubbed).

| Zone | Runs | May touch | Must never touch | Allowed inbound | Allowed outbound |
|---|---|---|---|---|---|
| Public edge | CloudFront + WAF; public faces of `checkout`, `dashboard`, `api` | PAY (display), SEC (session cookies, HMAC verification), PII (dashboard forms), TEL | KEY | Internet (payers, merchants, plugins) | App zone only |
| App zone | `api`, `checkout`/`dashboard` server runtimes, `pricing`, `billing`, `webhook-dispatcher`, `confirmator`, `watcher-evm` ×6, `watcher-tron`, `sweeper`, `payout` | PAY, LED, SEC (hashed/encrypted at rest), PII (api/billing only), TEL | KEY | Edge zone; staff zone (via `api` staff surface) | Data zone; money zone (mTLS allow-list, named ops only); internet egress restricted to: RPC vendors, price feed, Stripe, IDV, email, merchant webhook URLs (SSRF-filtered) |
| Money zone | `signer` (+ KMS via VPC endpoint) | KEY (in-process only, envelope-decrypted), minimal PAY (what it signs), its own audit log | PII, LED, SEC beyond its own mTLS material | mTLS from `api`, `sweeper`, `payout` only | KMS VPC endpoint only — no internet, no NAT (charter §2.14) |
| Data zone | `postgres`, `redis` | All classes except KEY (SEC encrypted/hashed; PII column-encrypted where feasible — LLD-D) | KEY | App zone; money zone writes its audit log via its own DB role `⚠ verify at implementation` (alternative: local append-only log shipped by sidecar) | None (no egress) |
| Staff zone | `admin` | PII (support views), PAY, LED (read-mostly), TEL; actions are step-up-gated and audited | KEY, SEC plaintext | Staff via SSO + hardware keys, network-restricted | App zone (`api` staff surface) only |

Call-direction rules: edges point inward only (edge → app → data/money); the money zone never initiates calls; the staff zone is reachable only by humans and reaches only the staff API. Secrets management: runtime secrets from AWS Secrets Manager injected at task start; nothing secret in images or client bundles, enforced by CI scanning (charter §2.13; T §10 C10 is the cautionary exhibit).

---

## 8. Deployment view (AWS baseline, charter §2.14)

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

Notes (keyed to node IDs):
1. **FGSIG** (`signer`): isolated subnets with **no route to NAT or IGW**; only interface endpoints. KMS key policy grants decrypt on the master-seed CMK exclusively to the signer task role; CloudTrail on every KMS call (charter §2.6/§2.14). ECR/S3/Logs endpoints are required for Fargate task boot and log shipping without NAT `⚠ verify at implementation` (exact endpoint set per Fargate platform version).
2. **CFT**: CloudFront + WAF fronts `checkout`, `dashboard`, `api` (rate rules, bot rules, geo rules as policy requires). `admin` rides a separate distribution/origin with SSO (IdP w/ WebAuthn) and network restriction — never the same origin as `api` (T §4/§11 anti-pattern).
3. **FGWRK**: one ECS service per canonical worker; `watcher-evm` is six ECS services from one image with per-chain config/secrets (principle 4). Workers scale on queue depth (§9.2); watchers run 1 active + 1 standby via leader lease (§9.2).
4. **RDSP**: multi-AZ synchronous standby; PITR ≤5 min RPO; a read replica is a Phase-2 add for dashboard/report queries (dashed intent — see OD-9).
5. **NATG**: all app-zone egress passes NAT with an egress allow-list (domain/prefix filtering for RPC/PSP/IDV/feed/email; webhook egress SSRF-filtered at `webhook-dispatcher` — LLD-E).
6. **CI/CD**: GitHub Actions → OIDC federation (no long-lived AWS keys) → ECR push → ECS rolling deploy; Terraform owns all infra; secret scanning + dependency audit + OpenAPI-breaking-change check gate merges (charter §2.14; contrast T §11 "time()-based cache busters on admin assets" hygiene).
7. **STP/OTL**: status page hosted outside our blast radius; OTel exports to managed Grafana (or CloudWatch — OD-8) + Sentry for exceptions.

---

## 9. Scaling and reliability model

### 9.1 Why 10k/day is comfortable, and where the real ceilings are

10k settled payments/day ≈ 0.12/s average payment creation with ~6 lifecycle webhook events each (~60k deliveries/day ≈ 0.7/s) and roughly 2 outbound chain txs each (gas top-up + sweep; fewer where batched) ≈ 0.25 tx/s across 7 chains. None of this stresses any component class we chose. The true scaling constraints are **block cadence, not payment volume** (watchers must process every block on 7 chains regardless of volume — that cost is fixed), **nonce serialization on gas wallets** (sweep throughput per chain = gas-wallet lanes × chain inclusion rate), and **Postgres write amplification** from chain-event ingestion (bounded by watch-set filtering; high-churn tables partition at Phase-2 — LLD-D).

### 9.2 Hot-path scaling

| Path | Unit of work | Scaling mechanism |
|---|---|---|
| `api` / `checkout` / `dashboard` | HTTP request | Stateless Fargate; target-tracking autoscale on RPS/CPU; per-key rate limits in `redis`; 20 rps burst is ~1 task |
| `watcher-evm` (per chain), `watcher-tron` | Block / log range | 1 active + 1 hot standby per chain behind a leader lease (Postgres advisory lock `⚠ verify at implementation` vs Redis lease); catch-up after downtime parallelizes backfill by block range; watch-set membership checked via Redis set/bloom + authoritative Postgres |
| `confirmator` | `chain-event` job | BullMQ worker pool; autoscale on queue depth; transitions idempotent (state-machine guard + event dedupe key) |
| `sweeper` | sweep/gas job | Concurrency bounded per chain by gas-wallet nonce lanes (MVP: 1 gas wallet/chain = 1 lane; Phase-2: N wallets = N lanes); queue absorbs bursts; EIP-1559 fee bumping + stuck-tx replacement (LLD-B) |
| `payout` | payout job | Same lane model; maker-checker gate before `queued` (Phase-2 batch) |
| `webhook-dispatcher` | delivery attempt | Autoscale on queue depth; per-endpoint serialized delivery (ordering), global parallelism across endpoints; retry ladder per charter §2.9 |
| Checkout status fan-out | SSE connection | `redis` pub/sub → any `api`/`checkout` task can serve any stream (no sticky sessions); peak ≈ low thousands of concurrent payers at 10×, trivially horizontal |
| `billing` counters | counter increment | Redis atomic INCR with daily keys; durable rollup job to Postgres; reconciliation from ledger nightly |
| `postgres` | transaction | Multi-AZ vertical headroom at MVP; read replica for dashboard/report reads at Phase-2; partition `chain_events`/`webhook_attempts` when >50M rows (LLD-D) |

### 9.3 Backpressure strategy

Watchers never shed work — they are cursor-driven and lag instead (lag metric + alert). Downstream, queue-depth watermarks drive worker autoscaling first and alerting second; if `confirmator` backlogs, payments simply remain in `detected`/`confirming` (safe: no money moves late, it just settles later — dwell SLO burn is the pager signal). `api` sheds load per key (429 + `Retry-After`) before any global shedding; WAF rate rules protect `checkout` from scripted abuse. `webhook-dispatcher` applies a per-endpoint circuit breaker (after consecutive connect-class failures, deliveries park on the retry ladder rather than consuming workers). `sweeper` enforces per-chain fee ceilings — when gas spikes past policy, sweeps defer (payments hold in `confirmed` with a visible "sweep deferred: gas" reason), which is the honest trade: dwell SLO burns before operator money does; thresholds in LLD-B.

### 9.4 Failure modes

| Failure | Detection | Degradation behavior | Blast radius |
|---|---|---|---|
| One RPC vendor down (one chain) | Health scores (error rate, head lag) per vendor | Automatic failover to vendor B; single-vendor mode flagged; high-value finality checks that want 2-vendor agreement fall back to policy (LLD-B) | None visible; redundancy lost on that chain |
| Both RPC vendors down / chain halted | Head-lag alarm; status page component auto-degrades | That chain's detection/sweeps pause; payments on it park in current state; checkout can warn on affected chain at creation; other 6 chains unaffected | One chain's latency; no fund loss |
| Deep reorg on one chain | `confirmator` cursor/ancestor mismatch | Provisional states roll back (`confirming → detected`), final credit only at policy finality; sweeps only ever run post-final so swept funds are not at reorg risk (charter §2.8) | One chain; payer-visible status may regress pre-finality (by design) |
| `redis` loss (cache + queues) | Connection errors; queue-depth flatline | Correctness survives: Postgres is truth. Reconciler re-enqueues open work from state tables (outbox relay restarts from unrelayed rows); SSE degrades to polling; rate limiting falls back to conservative in-process limits; daily counters rebuilt from Postgres rollups + ledger | Minutes of added latency platform-wide; no data loss (principle 3) |
| `postgres` failover (AZ) | RDS event + health checks | 1–2 min write unavailability: `api` returns 503 with `Retry-After` on writes, reads may serve from caches; workers pause and resume idempotently; RPO ≈ 0 (sync standby) | Short full-platform write pause; inside 99.9% budget |
| `signer` unavailable | mTLS health checks; signing queue age | Sweeps/payouts queue (money delayed, never misrouted); detection/confirmation unaffected; **address issuance** would block payment creation — mitigated by a pre-derived address pool per merchant/chain kept warm by `api` (size in LLD-B) | Dwell SLO burn; payment creation survives up to pool depth |
| Webhook consumer down (merchant) | Delivery failures per endpoint | Retry ladder 1m→24h, dead-letter ~3 days, dashboard redelivery (charter §2.9); payment flow entirely unaffected | That merchant's notifications only |
| Price feed down/stale | Staleness ceiling breach | Serve last-good quote up to ceiling (e.g. 60 s `⚠ verify at implementation`); past ceiling, new quote creation fails fast with a clear error; in-flight payments keep their locked quotes | New payment creation UX on all chains; no money risk |
| Stripe down | PSP API errors | Billing collection/dunning delayed; crypto payment path has zero Stripe dependency (charter §2.12) | Back-office only |
| TRON energy market stress / stake pool exhausted | Energy manager budget alarms | `energy_provisioning` holds; fallback to burning TRX at policy ceiling; beyond ceiling, TRON sweeps defer | TRON dwell SLO only |

### 9.5 What "99.9%" includes and excludes

**Included:** `api` and `checkout` availability and latency SLIs at the edge (non-5xx on valid requests; p95 latency); webhook dispatch attempting deliveries on schedule; dashboard availability (separate, softer internal SLO acceptable). **Excluded:** time-to-finality on any chain (physics, not availability); detection latency during chain halts or dual-vendor regional failures (covered by the separate NFR-4 detection SLO and shown as status-page components per chain); merchant webhook consumer failures (NFR-6 measures our attempts, not their uptime); scheduled `dashboard`-only maintenance announced ≥72 h ahead. The status page carries per-chain detection components, API, checkout, webhooks, and dashboard as separate components so the published availability claim is auditable — claims without a status page invert trust (T §11, §13 Avoid).

---

## 10. Technology choices — rationale

| Choice | Why | Alternative considered | Teardown contrast |
|---|---|---|---|
| TypeScript monorepo (pnpm + Turborepo), Node 22 LTS | One language across api/workers/web; shared types for state enums, IDs, webhook payloads; right for a ~2-person team (T §12 reference architecture) | Go for watchers/sweeper (better CPU profile) — rejected at MVP for team-splitting cost; revisit per-service if a watcher becomes CPU-bound | Cryptrum: PHP/Laravel backend + Blazor marketing + CRA SPA — three stacks, one agency, visible seams (T §4) |
| NestJS for HTTP services | Structured DI/modules keep `api` maintainable as the largest service; first-class OpenAPI tooling | Fastify bare (lighter) — rejected: convention value exceeds overhead at this scale | Cryptrum's single Laravel app doubles as API + staff panel on one origin (T §4, §11) — we decompose instead |
| PostgreSQL 16, double-entry ledger, single source of truth | Money correctness = transactional integrity + append-only ledger; everything else is a projection | Event-store-first (EventStoreDB/Kafka) — rejected: operational weight without added correctness for this size | Cryptrum DB engine UNKNOWN, fee ledger custodial and opaque (T §4, §3) |
| Redis 7 + BullMQ for queues/counters/cache | Queue semantics fit (delayed jobs, retries, backoff ladders); atomic counters for metering; team-light ops | SQS/Kafka — SQS lacks convenient delayed-ladder ergonomics, Kafka is overkill; **Design note — alternative considered:** if daily volume approaches 100k+, move webhook/chain-event lanes to SQS/Kafka before scaling pain, re-decide at Phase-2 | Cryptrum queue tech UNKNOWN; only "queue-shaped statuses" observed (T §4) — ours is explicit and rebuildable from Postgres |
| viem (EVM) + TronWeb 6 behind `chain-adapter` | Modern typed EVM client; TRON reality; thin adapter keeps one code path per family (principle 4) | ethers v6 (fine, viem's typing/tree-shaking preferred); raw JSON-RPC (needless) | Cryptrum ships ethers v6 + web3.js v4 + two TronWeb copies (4.7.1 bundled + 6.1.0 CDN) in one client bundle (T §4) — dependency hygiene matters |
| Two managed RPC vendors per chain, health-scored failover | Detection is the product; single-vendor is a single point of failure (T §12 detection row) | Self-hosted nodes — rejected at MVP (ops weight ≫ value for 7 chains); revisit for Ethereum if vendor spend grows | Cryptrum server RPC vendor UNKNOWN; client strings were web3.js defaults misread as vendors (T §4) |
| `signer` as isolated service; AWS KMS envelope encryption; allow-listed ops; no egress | Smallest possible key-touching surface; policy checks at the signature boundary (destination = registered payout address) | CloudHSM (cost/complexity now), MPC custody vendor (outsources the crown jewels, adds vendor risk; revisit if institutional merchants demand it — OD-4) | Cryptrum: plaintext private-key export over API behind 2FA (E5), no HSM/MPC/vendor named (T §10) — the defining Avoid |
| Next.js 15 for `checkout` + `dashboard`; server sessions, HttpOnly/SameSite cookies | SSR for checkout speed/SEO-less simplicity; BFF pattern keeps tokens out of JS | SPA + bearer tokens — explicitly rejected | Cryptrum: CRA SPA, JS-readable `authToken` cookie, hardcoded AES "secret" in the public bundle (T §10, C10) |
| OpenAPI 3.1 spec-first; docs + SDK generation from spec | The spec is the contract; docs can never drift from implementation; sandbox parity testable from the spec | Code-first annotation — drifts in practice | Cryptrum: zero public docs, docs hosts NXDOMAIN; integrators cannot even learn the webhook contract (T §8) |
| ULIDs with typed prefixes (charter §2.11) | Sortable, log-greppable, type-safe at a glance across systems | UUIDv7 (equivalent; ULID prefix convention kept per charter) | Cryptrum: opaque `invoice_id`, undefined "transaction" unit (T §7, §3) |
| ECS Fargate + Terraform + GitHub Actions (OIDC) | No cluster to run; per-service scaling; IaC reviewable; no long-lived cloud keys in CI | EKS — rejected: Kubernetes tax unjustified at this team size; **Design note — alternative considered:** revisit only if we need sidecar-heavy service mesh or >30 services | Cryptrum origin hosting UNKNOWN behind Cloudflare; sister Laravel apps and debug endpoints co-resident on the domain (T §1, §11) |
| CloudFront + WAF; `admin` on separate origin + SSO + hardware keys | Edge filtering before app code; staff surface removed from public attack surface | Cloudflare (equivalent; AWS-native keeps one vendor) | Cryptrum: admin.cryptrum.com hosts API + staff Livewire login on one Laravel app; `_ignition` health-check referenced from marketing HTML (T §11) |
| OTel → managed Grafana stack + Sentry; BetterStack-class status page | Traces across queue hops are the debugging backbone of async money flows; public status is a trust feature | CloudWatch-only (cheaper, weaker UX — OD-8) | Cryptrum: no analytics/observability SDK at all in-app; no status page; "99.99%" with nothing behind it (T §4, §11) |
| Stripe for fiat subscription billing; per-invoice stablecoin addresses for crypto billing | Keeps our fee collection out of custody entirely; invoices are auditable objects | Pooled crypto top-up balance — **explicitly rejected** | Cryptrum: custodial USDT-BEP20 fee wallet with "wrong-network deposits forfeited" and no ToS (T §3, §13.1) |
| IDV vendor (Sumsub/Onfido/Veriff class) for KYB | Review quality + sanctions screening + audit trail; manual review does not scale and is indefensible | In-house manual review — rejected | Cryptrum: KYC document upload with no IDV SDK → inferred manual review, while collecting KYC with no ToS/privacy published (T §10) |

**Design note — alternative considered (status transport):** WebSockets instead of SSE for checkout status. Rejected: status is strictly server→client, SSE survives proxies/CDNs better and degrades to polling trivially; charter §2.15 pins SSE + polling fallback.

---

## 11. Phase plan (~2 engineers; effort grounded in T §12 estimates)

T §12 MVP-relevant rows sum to ≈28–44 one-builder engineering weeks (detection 6–9; addresses/signer 2–4; sweep + TRON energy 4–6; checkout/links/invoices 3–5; webhooks 1–2; dashboard/2FA/RBAC 4–6; billing 2–3; WooCommerce 2–3; cross-cutting docs/sandbox/ops 4–6). With 2 engineers, integration overhead, and hardening, that is the T §12 headline: **~2 engineers × 5–7 months to MVP**. Quarters below are from project start.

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

Notes: 1. **F→S→W→CFM→SW** is the pinned dependency spine: signer + addresses before watchers (watchers need a watch-set), watchers before confirmator, confirmator before sweeper (sweeps fire only on final credit). 2. **A1** parallelizes with W on the second engineer after S lands. 3. **SBX** precedes **WOO** — the plugin is developed against sandbox, like any external integrator would (dogfooding the T §8 gap). 4. **P2** dashed per charter §3.

**Quarter 1 (M1–M3) — chain spine on testnets.** Monorepo, Terraform envs (dev/stage/prod), CI/CD with secret scanning; Postgres schema + double-entry ledger core (with LLD-D); `signer` v1 (KMS envelope, derive-address, audit log, mTLS); `chain-adapter` + first two `watcher-evm` deployments (Base + one L1-class chain) on testnets; `confirmator` with config-driven policies; `api` skeleton + OpenAPI pipeline; `pricing` v1; brand/domain + email-provider procurement starts (OD-13 — DMARC enforced from day one; P-13a). **Exit:** a testnet payment goes `created → confirmed` end-to-end on two EVM chains.

**Quarter 2 (M4–M6) — money moves; integrator surface.** `sweeper` with gas fronting + re-billing entries; remaining four `watcher-evm` chains; `watcher-tron` + energy manager; `webhook-dispatcher` + outbox; `checkout` (hosted page, links, invoices, SSE); sandbox public; docs site live; `dashboard` core (onboarding, apps/keys, payments view); RBAC/`can()` + audit plumbing pulled in from Q3 (P-13d, Engineer 2); procurement lands: IDV vendor selected (go-live Q3), on-call pager live by Q2-exit, pen test booked (P-13a); ToS/Privacy/AUP drafts complete by Q2-end — publication remains the pre-signup gate (P-13b). **Exit:** testnet `settled` end-to-end on all 7 chains incl. `energy_provisioning`; design-partner alpha with small mainnet amounts, additionally gated on **counsel's explicit written OK for small-amount mainnet alpha under the disclosed-custody posture (GD-01 partial; = OD-1 below)** (P-13c); dwell SLO measured for the first time.

**Quarter 3 (M7–M9) — productize and launch.** `billing` complete (plans, counters, rollups, hybrid cap, Stripe + per-invoice stablecoin, dunning); KYB/IDV integration (vendor procured in Q2 — P-13a); RBAC + step-up + audit + view-as (core plumbing landed in Q2 — P-13d); `admin` v1 trimmed to support + treasury screens (risk queues → phase-2 — P-13d); WooCommerce plugin published (WP.org submission is a GA DoD item — P-13e); status page + runbooks + on-call rotation (pager live since Q2-exit); external security review/pen test (booked in Q2); ToS/privacy/AUP live (drafts done by Q2-end; before first external merchant — T §13 Avoid); GA at the end of the quarter. The 5–7-month estimate lands GA between late M6 and M9 depending on alpha findings; M9 is the planning commitment. **DoD delta (2026-10-05, P-13e):** GA additionally requires a load/perf test demonstrating NFR-1/NFR-2; the seed ceremony executed + documented with a passed KMS restore drill; per-chain gas floats funded with low-balance alerts live; the WooCommerce plugin submitted to WP.org (or consciously deferred with sign-off); and vendor DPAs collected (IDV, email, RPC, Stripe) — full GA checklist: `DESIGN.md` Part III.3.

**Quarter 4+ — Phase-2.** `payout` batch lane + maker-checker; POS mode of `checkout`; Shopify app (partner review latency starts early — T §12: 3–4 wk + review); xpub watch-only tier (the true non-custodial option, charter §2.1); additional chains by config; `admin` risk queues (deferred from MVP — P-13d); read replica + table partitioning as volume warrants.

---

## 12. Top architectural risks and mitigations

| # | Risk | Why it matters | Mitigation |
|---|---|---|---|
| R-1 | **Custody/regulatory posture.** Even short-dwell platform-keyed custody is custody under control-based tests; jurisdiction determines licensing (the teardown's Malaysian DAC analysis is the worked example — T §10, §12 address row) | Existential: this decides where the operator can lawfully run | Disclosed custody everywhere (ToS, docs, dashboard); dwell SLO minimizes the window; engage counsel on jurisdiction/licensing **before** mainnet GA (OD-1) — and counsel's explicit written OK also gates the Q2-exit small-amount mainnet alpha (P-13c, 2026-10-05); Phase-2 xpub tier offers a genuinely non-custodial path; KYB + screening + AUP from day one (T §13.1 abuse paragraph) |
| R-2 | **TRON energy economics.** USDT-TRC20 transfers need energy; no free quota; costs swing with network conditions (T §9 TRON row) | Sweep cost can exceed margin on small payments; stake float ties up capital | Dedicated energy manager (staked pool + JIT delegation, burn fallback at ceiling); explicit `energy_provisioning` state keeps it observable; per-chain minimum payment amounts; gas re-billed at cost; stake/rent ratio is OD-3 |
| R-3 | **Ethereum L1 sweep economics.** Per-payment sweeps are marginal at L1 fees (T §9 Ethereum note; T §12 sweep row) | Direct-sweep-always could lose money on small ETH-mainnet payments | Policy: per-chain sweep thresholds and batching windows (dwell SLO still published, with an L1 carve-out); steer checkout UX toward L2s/TRON for small amounts; thresholds in LLD-B, economics review OD-5 |
| R-4 | **RPC vendor dependence.** Both detection and broadcast run through two SaaS vendors per chain; correlated vendor failure or divergent views are possible | Detection is the product; wrong finality reads are money bugs | Health-scored dual vendors; finality by chain tags (`finalized`/`safe`/solidified), not raw depth alone; cross-vendor agreement option for high-value payments (LLD-B); per-chain status components make degradation public |
| R-5 | **Key compromise / insider.** A leaked master seed is end-of-company | Crown jewels | Signer isolation (no egress, allow-listed ops, destination policy checks); KMS envelope + CloudTrail; no export path by construction (T §13 Avoid E5); break-glass procedure + key-rotation runbook (new master → derive new addresses → drain old plane — LLD-B/E); hardware-key-gated `admin` |
| R-6 | **Reorg/finality edge cases.** Provisional credit shown to payers can roll back; sweeping before true finality double-spends merchant settlement | Correctness of the core promise | Sweep strictly post-finality (charter §2.8); provisional vs final credit first-class in UI and webhooks (`payment.confirmed` only at final); reorg rollback paths tested with chain-sim fixtures in CI `⚠ verify at implementation` |
| R-7 | **Webhook egress abuse (SSRF) and secret handling.** `callback_url` is attacker-suppliable by a malicious merchant | Our infrastructure as a proxy; internal network exposure | Dispatcher egress filtering (public IPs only, DNS re-resolution pinning, no redirects-to-private), per-endpoint secrets, signatures per charter §2.9; details LLD-C/E |
| R-8 | **Flat-fee abuse / laundering-shaped flow.** Subscription pricing + no payer KYC attracts exactly the flow Cryptrum courts (iGaming, T §2) without controls (T §13.1) | Regulatory and banking-relationship risk | Hybrid cap (count + per-payment value ceiling) per charter §2.12; KYB mandatory; address/destination screening hooks in `confirmator`/`payout` (LLD-E compliance hooks); published AUP + prohibited industries; monitoring on velocity anomalies |
| R-9 | **Two-engineer bus factor / scope creep.** The teardown shows what shipping marketing ahead of software looks like (T §2 marketed-vs-shipped) | Delivery risk | Phase gates with exit criteria (§11); feature flags keep undone features out of docs/marketing (principle 10); runbooks + IaC reduce tribal knowledge; 2026-10-05 re-plan (P-13d) pulls RBAC/audit plumbing into Q2 and trims the admin MVP to support + treasury screens to de-risk Q3 |
| R-10 | **Redis-as-queue durability assumptions.** BullMQ on ElastiCache is best-effort relative to Postgres | Silent job loss would strand payments mid-pipeline | Outbox pattern: every queue job originates from a Postgres row; reconciler continuously re-enqueues aged unprocessed work; `redis` is rebuildable by design (§9.4); AOF/replication on ElastiCache `⚠ verify at implementation` |

---

## 13. Open decisions (for the synthesizer's register)

| ID | Decision needed | Owner input | Default if undecided |
|---|---|---|---|
| OD-1 | Operating jurisdiction + licensing posture for disclosed short-dwell custody (counsel engagement) | Operator + counsel | Block mainnet GA until answered |
| OD-2 | RPC vendor pair per chain (procurement: pricing, SLA, archive access) | LLD-B constraints | Shortlist at implementation `⚠` |
| OD-3 | TRON energy strategy ratio: staked-pool size vs JIT rental vs burn ceiling | LLD-B | Small stake + burn fallback at launch |
| OD-4 | KMS-only vs CloudHSM/MPC vendor for the master seed as volume grows | LLD-B/E | KMS envelope at MVP |
| OD-5 | Ethereum L1 economics: minimum payment + sweep threshold/batching policy (and whether to publish an L1 dwell carve-out) | LLD-B + billing | Launch with conservative minimums |
| OD-6 | Pre-derived address pool depth per merchant/chain (signer-outage tolerance vs address sprawl) | LLD-B | 24 h of that merchant's p95 creation rate |
| OD-7 | Overpaid/underpaid resolution defaults: auto-refund vs merchant-choice windows; refund gas economics | LLD-C + product | Merchant-choice, 72 h window |
| OD-8 | Observability stack: managed Grafana vs CloudWatch-native | LLD-E + cost | Managed Grafana |
| OD-9 | Read replica at GA vs on-demand later | LLD-D | Defer until dashboard p95 regresses |
| OD-10 | Stablecoin billing invoices: which chain(s) to offer per region (fee vs reach) | LLD-D + product | TRON + Base USDT/USDC |
| OD-11 | Multi-region DR posture post-MVP (single region pinned for MVP, charter §2.14) | Operator | Documented best-effort region recovery |
| OD-12 | Asset matrix fine print: canonical USDT/USDC contract addresses per chain, incl. 6- vs 18-decimal USDT variants (the T §7 engineering risk) | LLD-B/D | Resolve at implementation `⚠` (charter §2.2) |
| OD-13 | Brand/domain + email provider selection (DMARC enforced from day one — contrast T §11 three conflicting `p=none` records) | Operator | — |

---

*End of HLD. LLD authors: treat §6–§8 zone/edge definitions and §9 failure semantics as the frame; interface ownership per charter §5.4 (B: signer API + chain events; C: public API + webhooks; D: tables; E: auth/session).*
