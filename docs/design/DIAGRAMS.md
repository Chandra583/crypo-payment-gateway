# GATEWAY — Complete Diagram Atlas

*Compiled 2026-10-07 from the design package and engineering-OS files. Every diagram below is the live version from its source file (cited under each title). Dashed boxes = phase-2 / gated / dormant / unknown.*


## Contents


**PART I — MASTER SYSTEM DESIGN (DESIGN.md)**

- 1. 1.5 System context (C4-L1) — `DESIGN.md`
- 2. 1.6 Container view (C4-L2) with trust zones — `DESIGN.md`
- 3. 1.7 Deployment view (AWS baseline, charter §2.14) — `DESIGN.md`
- 4. II.1.3 `confirmator` — confirmation policy engine — `DESIGN.md`
- 5. II.1.5 `sweeper` — direct sweep, Option B — `DESIGN.md`
- 6. II.1.7 `signer` service (interface owner: B — reproduced verbatim where frozen) — `DESIGN.md`
- 7. II.2.5 End-to-end payment sequence — `DESIGN.md`
- 8. II.3.3 Delivery mechanics — `DESIGN.md`
- 9. II.4.2 Core ERD (money-in + billing; identity/integration ERD: 04-lld §1.1) — `DESIGN.md`
- 10. II.5.2 Key-management zones — `DESIGN.md`
- 11. II.5.4 Step-up ("sudo mode") and the payout-destination flow — the crown-jewel control — `DESIGN.md`
- 12. III.1 Dependency ordering across the five designs — `DESIGN.md`

**PART II — DEEP-DIVE LLD DIAGRAMS**

- 13. 5. System context (C4-L1) — `01-hld.md`
- 14. 6. Container view (C4-L2) — `01-hld.md`
- 15. 8. Deployment view (AWS baseline, charter §2.14) — `01-hld.md`
- 16. 11. Phase plan (~2 engineers; effort grounded in T §12 estimates) — `01-hld.md`
- 17. 2.8 EVM detection sequence (diagram) — `02-lld-chain.md`
- 18. 4.4 Reorg handling LLD — `02-lld-chain.md`
- 19. 6.2 State machine (job-level; mapped to canonical payment states) — `02-lld-chain.md`
- 20. 9.2 Component diagram (trust boundary) — `02-lld-chain.md`
- 21. Diagram D1 — end-to-end payment sequence (MVP, happy path + webhooks) — `03-lld-api-integrations.md`
- 22. Diagram D2 — webhook delivery + retry — `03-lld-api-integrations.md`
- 23. Diagram D3 — WooCommerce order lifecycle mapping — `03-lld-api-integrations.md`
- 24. 1.1 ERD-1: Identity, access & integration — `04-lld-data-billing.md`
- 25. 1.2 ERD-2: Catalog, money-in & treasury — `04-lld-data-billing.md`
- 26. 1.3 ERD-3: Billing, money-out (phase-2) & compliance — `04-lld-data-billing.md`
- 27. 3.6 Ledger-posting flow — "payment settles with overage + gas re-bill" (rewritten 2026-10-05 to the P-01 seam) — `04-lld-data-billing.md`
- 28. 4.5 Plan enforcement read path (`api`, at payment creation — enforcement ≠ metering) — `04-lld-data-billing.md`
- 29. 2.1 Zone diagram — `05-lld-security-dashboard-ops.md`
- 30. 3.1 Signup → verified → KYB → live — `05-lld-security-dashboard-ops.md`
- 31. 3.5 Step-up ("sudo mode") and the payout-destination change flow — `05-lld-security-dashboard-ops.md`
- 32. 8.6 Observability map — `05-lld-security-dashboard-ops.md`

**PART III — DELIVERY PIPELINE, ORG CHART & GRAPH OS**

- 33. B.2 Pipeline flowchart — `bootstrap/01-stack-and-workflow.md`
- 34. PART C — Build-time agent organization (the operator's engineering graph, honored) — `bootstrap/01-stack-and-workflow.md`
- 35. 78. FINAL MODEL — redrawn, canonical names, dashed = gated/dormant/phase-2 — `bootstrap/03-graph-os-core.md`
- 36. 2.4 Graph 04 — payment-creation — `bootstrap/04-graph-catalog-roles.md`
- 37. 2.5 Graph 05 — blockchain-ingestion (EVM + TRON) — `bootstrap/04-graph-catalog-roles.md`
- 38. 2.6 Graph 06 — confirmation-finality (incl. `sweeps.finality` consumption and the `settled` write) — `bootstrap/04-graph-catalog-roles.md`
- 39. 2.9 Graph 09 — reconciliation — `bootstrap/04-graph-catalog-roles.md`
- 40. 2.11 Graph 11 — SWEEP (recast of the paste's "settlement" graph) — `bootstrap/04-graph-catalog-roles.md`

---

# PART I — MASTER SYSTEM DESIGN (DESIGN.md)


## 1. 1.5 System context (C4-L1)
*Source: `DESIGN.md` → "1.5 System context (C4-L1)"*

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


## 2. 1.6 Container view (C4-L2) with trust zones
*Source: `DESIGN.md` → "1.6 Container view (C4-L2) with trust zones"*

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


## 3. 1.7 Deployment view (AWS baseline, charter §2.14)
*Source: `DESIGN.md` → "1.7 Deployment view (AWS baseline, charter §2.14)"*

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


## 4. II.1.3 `confirmator` — confirmation policy engine
*Source: `DESIGN.md` → "II.1.3 `confirmator` — confirmation policy engine"*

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


## 5. II.1.5 `sweeper` — direct sweep, Option B
*Source: `DESIGN.md` → "II.1.5 `sweeper` — direct sweep, Option B"*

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


## 6. II.1.7 `signer` service (interface owner: B — reproduced verbatim where frozen)
*Source: `DESIGN.md` → "II.1.7 `signer` service (interface owner: B — reproduced verbatim where frozen)"*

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


## 7. II.2.5 End-to-end payment sequence
*Source: `DESIGN.md` → "II.2.5 End-to-end payment sequence"*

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


## 8. II.3.3 Delivery mechanics
*Source: `DESIGN.md` → "II.3.3 Delivery mechanics"*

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


## 9. II.4.2 Core ERD (money-in + billing; identity/integration ERD: 04-lld §1.1)
*Source: `DESIGN.md` → "II.4.2 Core ERD (money-in + billing; identity/integration ERD: 04-lld §1.1)"*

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


## 10. II.5.2 Key-management zones
*Source: `DESIGN.md` → "II.5.2 Key-management zones"*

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


## 11. II.5.4 Step-up ("sudo mode") and the payout-destination flow — the crown-jewel control
*Source: `DESIGN.md` → "II.5.4 Step-up ("sudo mode") and the payout-destination flow — the crown-jewel control"*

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


## 12. III.1 Dependency ordering across the five designs
*Source: `DESIGN.md` → "III.1 Dependency ordering across the five designs"*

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


---

# PART II — DEEP-DIVE LLD DIAGRAMS


## 13. 5. System context (C4-L1)
*Source: `01-hld.md` → "5. System context (C4-L1)"*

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


## 14. 6. Container view (C4-L2)
*Source: `01-hld.md` → "6. Container view (C4-L2)"*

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


## 15. 8. Deployment view (AWS baseline, charter §2.14)
*Source: `01-hld.md` → "8. Deployment view (AWS baseline, charter §2.14)"*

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


## 16. 11. Phase plan (~2 engineers; effort grounded in T §12 estimates)
*Source: `01-hld.md` → "11. Phase plan (~2 engineers; effort grounded in T §12 estimates)"*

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


## 17. 2.8 EVM detection sequence (diagram)
*Source: `02-lld-chain.md` → "2.8 EVM detection sequence (diagram)"*

```mermaid
sequenceDiagram
    autonumber
    participant PY as "Payer wallet"
    participant RPC as "RPC pool (pinned vendor)"
    participant W as watcher-evm
    participant PG as "postgres (outbox+cursors)"
    participant Q as "redis: chain.events.{chain_id}"
    participant CF as confirmator

    PY->>RPC: token/native transfer tx (on-chain)
    loop "scan loop"
        W->>RPC: getBlockRef(latest / safe / finalized)
        W->>RPC: "eth_getLogs [range, tokens, topic0, topic2 chunk]"
        RPC-->>W: "Transfer logs"
        W->>RPC: "getBlockWithTxs(n) — only if native quotes active"
        RPC-->>W: "block bodies"
        W->>W: "match against watch-set, build events, dedupe keys"
        W->>PG: "TX: insert outbox events + advance cursor (atomic)"
        PG-->>Q: "outbox relay publishes"
    end
    Q-->>CF: transfer_detected / cursor_advanced
    CF->>PG: "payment: pending → detected; schedule depth checks"
    CF-->>Q: "payment-state events (to LLD-D outbox → LLD-C webhooks)"
```


## 18. 4.4 Reorg handling LLD
*Source: `02-lld-chain.md` → "4.4 Reorg handling LLD"*

```mermaid
flowchart TB
    A["scan block n+1"] --> B{"parentHash == hash(n)?"}
    B -- yes --> C["commit range, advance cursor"]
    B -- no --> D["walk ring buffer to fork point f"]
    D --> E{"f >= finalized_number?"}
    E -- no --> F["CATASTROPHIC: freeze chain, P1 page, manual runbook (LLD-E)"]
    E -- yes --> G["emit reorg_detected(f, affected keys)"]
    G --> H["rewind last_scanned to f; rescan on pinned vendor"]
    H --> I{"per affected tx: re-included?"}
    I -- yes --> J["tombstone old key, credit under new key (amount unchanged)"]
    I -- "no, after 2x provisional depth" --> K["mark dropped; recompute R"]
    K --> L{"payment state ≥ confirmed?"}
    L -- no --> M["revert: confirming/detected → earlier state; internal payment.detection_reverted; ledger compensation (LLD-D)"]
    L -- yes --> N["impossible by construction — confirmed requires final basis; if ever observed → F"]
```


## 19. 6.2 State machine (job-level; mapped to canonical payment states)
*Source: `02-lld-chain.md` → "6.2 State machine (job-level; mapped to canonical payment states)"*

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
    sw_sweep_confirming --> sw_swept : "collect tx final (§4.1 basis)"
    sw_sweep_confirming --> sw_bump_sweep : "stuck > T_stuck (EVM)"
    sw_bump_sweep --> sw_sweep_broadcast : "same nonce, fee × 1.25, ≤ 3 bumps"
    sw_sweep_confirming --> sw_rebuild : "TRON tx expired"
    sw_rebuild --> sw_sweep_signing : "fresh ref block"
    sw_swept --> sw_undelegate : "TRON: release energy"
    sw_undelegate --> [*]
    sw_swept --> [*]
    sw_gas_topup_broadcast --> sw_failed_operator : "max attempts (5) exhausted"
    sw_sweep_broadcast --> sw_failed_operator : "max attempts (5) exhausted"
    sw_failed_operator --> sw_eligible : "operator retry (runbook, LLD-E)"
```


## 20. 9.2 Component diagram (trust boundary)
*Source: `02-lld-chain.md` → "9.2 Component diagram (trust boundary)"*

```mermaid
flowchart LR
    subgraph CALLERS["Internal VPC — calling services"]
        SW[sweeper]
        PO[payout]:::p2
        AS["api (address service)"]
    end
    subgraph TB["signer trust boundary — private subnet, no internet egress"]
        GW["mTLS terminator + CN allow-list"]
        VAL["schema validation (zod) + idempotency cache"]
        POL["policy engine (per-op guards §9.5)"]
        HD["HD module (BIP-32, planes §5.1)"]
        MEM["seed buffer: mlock'd, zeroized on exit"]
        NONCE["nonce allocator (§9.9)"]
        AUD["append-only audit writer (hash-chained)"]
        TRP["TRON raw_data re-validator (§9.8)"]
    end
    subgraph DEPS["Signer-reachable dependencies (no other egress)"]
        KMS["AWS KMS (VPC endpoint): unwrap DEK"]
        PGR["postgres — restricted role: read bindings/addresses/approvals; write nonces+audit ONLY"]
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


## 21. Diagram D1 — end-to-end payment sequence (MVP, happy path + webhooks)
*Source: `03-lld-api-integrations.md` → "Diagram D1 — end-to-end payment sequence (MVP, happy path + webhooks)"*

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
    CK->>API: POST select - quote lock + address bind via signer per LLD-B
    API-->>CK: pending, deposit_address, quote, countdown
    CK-->>PB: local QR + SSE /p/pay_.../stream opens
    PB->>CH: wallet sends USDT to deposit address
    WT->>CH: scan blocks and logs per LLD-B
    WT->>CF: transfer event enqueued
    CF->>API: deposit seen - state detected
    Note over API,WD: every state write commits events + webhook_outbox rows in one Postgres tx
    WD->>MS: POST payment.detected signed per charter 2.9
    CF->>API: n of N reached - confirming then confirmed
    WD->>MS: POST payment.confirmed
    MS-->>WD: 200 within 10s
    SW->>CH: direct sweep to merchant payout address per charter 2.1
    SW->>CF: sweep tx final - sweeps.finality event per CR-11 and P-01
    CF->>API: settled transition commits - state settled
    WD->>MS: POST payment.completed
    CK-->>PB: SSE pushes settled - success page, then success_url
```


## 22. Diagram D2 — webhook delivery + retry
*Source: `03-lld-api-integrations.md` → "Diagram D2 — webhook delivery + retry"*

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
    DL --> RD["dashboard redelivery (LLD-E) - same Webhook-Id, fresh signature"]
    RD --> AT
    OK -.-> RC["consumer: verify sig, check timestamp, dedupe Webhook-Id, 2xx fast"]
```


## 23. Diagram D3 — WooCommerce order lifecycle mapping
*Source: `03-lld-api-integrations.md` → "Diagram D3 — WooCommerce order lifecycle mapping"*

```mermaid
flowchart LR
    subgraph GW["Gateway payment states (charter 2.7)"]
        g0["created / pending"] --> g2["detected"] --> g3["confirming n/N"] --> g4["confirmed"] --> g6["sweeping"] --> g7["settled"]
        g3 -.-> gu["underpaid"]
        gu -.->|"top-up confirms"| g4
        g4 -.-> go["overpaid"]
        g0 -.-> ge["expired / canceled"]
        g6 -.-> gf["failed"]
    end
    subgraph WC["WooCommerce order statuses"]
        w1["wc-pending"]
        w2["wc-on-hold"]
        w3["wc-processing or wc-completed"]
        w4["wc-failed"]
        w5["wc-cancelled"]
    end
    g0 ==> w1
    g2 ==>|"payment.detected"| w2
    gu -.->|"payment.underpaid + top-up note"| w2
    g4 ==>|"payment.confirmed (default order_complete_on)"| w3
    g7 ==>|"payment.completed (conservative option)"| w3
    go -.->|"payment.overpaid - surplus note"| w3
    ge ==>|"payment.expired"| w4
    ge -.->|"expiry_reason canceled"| w5
    gf ==>|"payment.failed"| w4
```


## 24. 1.1 ERD-1: Identity, access & integration
*Source: `04-lld-data-billing.md` → "1.1 ERD-1: Identity, access & integration"*

```mermaid
erDiagram
    merchants ||--o{ merchant_members : "has"
    users ||--o{ merchant_members : "joins via"
    users ||--o{ sessions : "holds"
    users ||--o| totp_credentials : "enrolls"
    users ||--o{ recovery_codes : "holds"
    merchants ||--o{ audit_log : "scopes"
    users ||--o{ audit_log : "acts in"
    merchants ||--o{ apps : "owns"
    apps ||--o{ api_keys : "authenticates via"
    apps ||--o{ webhook_endpoints : "notifies via"
    apps ||--o{ events : "emits"
    events ||--o{ webhook_outbox : "fans out to"
    webhook_endpoints ||--o{ webhook_outbox : "targets"
    webhook_outbox ||--o{ webhook_deliveries : "attempts"
```


## 25. 1.2 ERD-2: Catalog, money-in & treasury
*Source: `04-lld-data-billing.md` → "1.2 ERD-2: Catalog, money-in & treasury"*

```mermaid
erDiagram
    chains ||--o{ assets : "hosts"
    chains ||--o| chains : "testnet_of"
    assets ||--o{ payment_methods : "offered as"
    merchants ||--o{ payment_links : "creates"
    merchants ||--o{ invoices : "issues"
    invoices ||--o{ invoice_line_items : "itemizes"
    apps ||--o{ payments : "creates"
    payment_links ||--o{ payments : "spawns"
    invoices ||--o{ payments : "collected by"
    payments ||--o| deposit_addresses : "assigned"
    deposit_addresses ||--o{ chain_txs : "receives"
    payments ||--o{ chain_txs : "credited by"
    payments ||--o| sweeps : "settled by"
    sweeps ||--o| gas_topups : "preceded by"
    sweeps ||--o| energy_operations : "preceded by (TRON)"
    chains ||--o{ gas_wallets : "funds via"
    gas_wallets ||--o{ gas_topups : "sends"
    gas_wallets ||--o{ energy_operations : "stakes/delegates"
```


## 26. 1.3 ERD-3: Billing, money-out (phase-2) & compliance
*Source: `04-lld-data-billing.md` → "1.3 ERD-3: Billing, money-out (phase-2) & compliance"*

```mermaid
erDiagram
    plans ||--o{ subscriptions : "priced by"
    merchants ||--o| subscriptions : "subscribes"
    merchants ||--o{ usage_rollups : "metered into"
    merchants ||--o{ fee_invoices : "billed via"
    fee_invoices ||--o{ fee_invoice_items : "itemizes"
    fee_invoice_items }o--o| ledger_entries : "claims"
    merchants ||--o{ credits : "prepays"
    ledger_accounts ||--o{ ledger_entries : "posts to"
    merchants ||--o{ ledger_accounts : "party to"
    fee_invoices ||--o| deposit_addresses : "stablecoin pay-to"
    merchants ||--o{ payout_destinations : "registers"
    merchants ||--o{ payouts : "sends"
    payout_batches ||--o{ payout_batch_items : "contains"
    payout_batch_items ||--o| payouts : "executes as"
    payout_destinations ||--o{ payouts : "receives"
    merchants ||--o| kyb_records : "verified by"
    merchants ||--o{ screening_results : "screened by"
    payout_destinations ||--o{ screening_results : "screened by"
```


## 27. 3.6 Ledger-posting flow — "payment settles with overage + gas re-bill" (rewritten 2026-10-05 to the P-01 seam)
*Source: `04-lld-data-billing.md` → "3.6 Ledger-posting flow — "payment settles with overage + gas re-bill" (rewritten 2026-10-05 to the P-01 seam)"*

```mermaid
sequenceDiagram
    participant SW as sweeper
    participant Q as sweeps.finality queue
    participant CF as confirmator
    participant PG as postgres
    participant RD as redis
    Note over SW: polls its own collect/gas txs via getTxStatus (02-lld §6.7)
    SW->>PG: TX1: sweeps.state='sw_swept', gas_cost_native, gas_cost_usd_minor (job-side terminal write)
    SW->>Q: emit payload v1, jobId swp:{sweep_id}:fin
    Q->>CF: consume (at-least-once)
    CF->>PG: TX2 (ONE tx, P-01): payments.state -> 'settled', settled_at=now(), usd_value_minor frozen
    CF->>PG: TX2: events('payment.completed') + webhook_outbox rows (§2.5 rule 1)
    CF->>PG: TX2: posting library: R3a gas_spent + R3b gas_rebill_accrued (gas_cost DTO, one txn_group)
    CF->>PG: TX2: posting library: position>N -> R2 overage_fee_accrued, usd_value>value_cap -> R2b
    CF->>PG: TX2 commit (unique index §2.7 makes re-delivery a no-op)
    CF->>RD: after commit: EVAL meter Lua (§4.3) -> counter in sync for §4.5 enforcement reads
```


## 28. 4.5 Plan enforcement read path (`api`, at payment creation — enforcement ≠ metering)
*Source: `04-lld-data-billing.md` → "4.5 Plan enforcement read path (`api`, at payment creation — enforcement ≠ metering)"*

```mermaid
flowchart TB
    A["api: POST /v1/payments"] --> B{"subscription status?"}
    B -->|"suspended (dunning §4.7)"| X["402 problem+json: billing_suspended - no new payments"]
    B -->|"active / past_due"| C["read plan (Redis cache, 5m TTL §6)"]
    C --> D["GET meter:{mer}:{today}"]
    D -->|"Redis miss/down"| D2["COUNT(payments settled today) from usage_rollups + live tail - never fail open silently"]
    D --> E{"count vs plan N"}
    D2 --> E
    E -->|"count < N"| F["allow - create payment"]
    E -->|"count >= N, hard_limit=false"| G["allow + overage_expected flag in API response - fee will accrue at settlement (R2)"]
    E -->|"count >= N, hard_limit=true"| H["soft-block: 402 daily_limit_reached - existing in-flight payments unaffected"]
    F & G --> I["settlement later: confirmator posts R2/R2b inside the P-01 settle tx (position from §4.4 truth) - post-commit Lua §4.3 keeps this counter fresh"]
```


## 29. 2.1 Zone diagram
*Source: `05-lld-security-dashboard-ops.md` → "2.1 Zone diagram"*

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


## 30. 3.1 Signup → verified → KYB → live
*Source: `05-lld-security-dashboard-ops.md` → "3.1 Signup → verified → KYB → live"*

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


## 31. 3.5 Step-up ("sudo mode") and the payout-destination change flow
*Source: `05-lld-security-dashboard-ops.md` → "3.5 Step-up ("sudo mode") and the payout-destination change flow"*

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


## 32. 8.6 Observability map
*Source: `05-lld-security-dashboard-ops.md` → "8.6 Observability map"*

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


---

# PART III — DELIVERY PIPELINE, ORG CHART & GRAPH OS


## 33. B.2 Pipeline flowchart
*Source: `bootstrap/01-stack-and-workflow.md` → "B.2 Pipeline flowchart"*

```mermaid
flowchart TD
    PKG["Design package DONE: charter + FIX-PLAN + DESIGN.md + 5 LLDs"] --> ENTRY["Feature intake — B.5 loop steps 1–7 (III.1 ordering, III.2 quarter)"]
    ENTRY --> TDD["Tests first (III.4 layer 1: state-machine property tests, posting rules, golden vectors)"]
    TDD --> IMPL["Implement smallest safe change"]
    IMPL --> TYPR["Type review (tsc + generated OpenAPI types in sync, II.2.1)"]
    TYPR --> DBR["DB review (node-pg-migrate, expand/contract, II.4.9; posting rules R1–R9)"]
    DBR --> CIL1["CI lane: unit + integration incl. webhook / ledger / reconciliation classes (draft §27 merged into III.4 L1) + blocking gates (secret, bundle, SAST, CSP, OpenAPI-diff, changelog — DoD 16)"]
    CIL1 --> SECR["Security review: built-in /security-review + /code-review (+ payment-risk review, B.5 step 17)"]
    SECR -.-> SLITH["Slither / contract analysis — only if contracts ever enter scope (phase-2, GD-12)"]
    SECR --> SHIP["Ship lane: branch + PR + GitHub Actions CI; gstack instead IF adopted at bootstrap"]
    SHIP -.-> GSTK["gstack stacked-PR mode (pending A.1 research verdict)"]
    SHIP --> EVML["EVM testnet lane: 6 chains, nightly + pre-release (III.4 L2)"]
    SHIP --> TRONL["TRON testnet lane: Nile — energy_provisioning, delegation, forced burn-fallback (III.4 L2; absent from the paste)"]
    EVML --> E2EP["Playwright E2E: checkout payer flow + dashboard crown-jewel flows (II.5.4 step-up destination change, apps/keys, webhook redelivery)"]
    TRONL --> E2EP
    E2EP --> DRILL["Reconciliation + chaos drills (III.4 L3): ledger recon (a)–(d) zero-drift, reorg drill, RDS failover, Redis flush, RPC kill, signer outage, webhook blackhole"]
    DRILL --> RELCUT["Release cut rule (III.4): L1 green + L2 green on all 7 chains + latest L3 drill passed"]
    RELCUT --> ALPHA["Alpha gate (Q2-exit): counsel written OK for small-amount mainnet alpha (GD-01 partial, P-13c) + GD-56 seed-DR sign-off (blocks alpha)"]
    ALPHA --> PROD["Production gate = DESIGN III.3 DoD, all 25 items + GD-01 counsel sign-off (blocks GA) + GD-56 seed-DR sign-off + load/perf run (DoD 21)"]
    PROD --> DEP["Deploy: GitHub Actions OIDC → ECS Fargate; canary/controlled rollout, health checks, rollback (charter §2.14, draft §35)"]
    PROD -.-> P2["Phase-2 lanes: batch payouts + maker-checker, POS, Shopify, xpub watch-only tier, more chains"]

    style SLITH stroke-dasharray: 5 5
    style GSTK stroke-dasharray: 5 5
    style P2 stroke-dasharray: 5 5
```


## 34. PART C — Build-time agent organization (the operator's engineering graph, honored)
*Source: `bootstrap/01-stack-and-workflow.md` → "PART C — Build-time agent organization (the operator's engineering graph, honored)"*

```mermaid
flowchart TD
    ROOT["CLAUDE CODE (orchestrator + role agents)"]
    ROOT --> ENG["ENGINEERING"]
    ROOT --> BC["BLOCKCHAIN"]
    ROOT --> SEC["SECURITY"]
    ROOT --> PAY["PAYMENT DOMAIN"]
    ROOT --> QA["QA / RELEASE"]
    ROOT --> FE["FRONTEND"]

    ENG --> LOOP["Per-feature loop (B.4, 19 steps): Planning - TDD - Architecture - TS Review - DB Review - Verification - E2E"]
    ENG -.-> ECC["ECC bundle (A.0-2 gate, Q1 wk 2; loop runs without it)"]

    BC --> EVM["EVM lane: viem + GD-05 vendor pair; Alchemy MCP = dev investigation only"]
    BC --> TRON["TRON lane: TronWeb v6 + TronGrid/TronStack; energy manager (02-lld section 8)"]
    BC -.-> SCS["Contracts shelf: OpenZeppelin - Slither - Foundry - ToB contract skills (dormant; only if contracts ever enter scope, GD-12)"]

    SEC --> SR["/security-review (built-in) + /code-review on every diff"]
    SEC --> GATES["CI gate set: secret scan - bundle scan - dep audit - SAST (05-lld section 2.4)"]
    SEC -.-> TOB["ToB general (non-contract) skills (A.0-2 gate)"]

    PAY --> PKG["Design package IS the domain authority: charter + DESIGN + 01-05 LLDs (not a plugin)"]
    PKG --> PMAP["idempotency II.2.4 - state machine charter 2.7 - under/overpayment CR-16 - reconciliation 04 3.5 - settlement P-01 - rate locking II.2.6/GD-59 - webhooks charter 2.9 - refunds = overpaid-resolution + single-send payout - confirmations 02-lld 4.1"]
    PAY -.-> CPS["crypto-payments skill (C5: subordinate to the package or rejected)"]

    QA --> SHIP["Default ship lane: branch flow + GitHub Actions CI + DoD-25 production gate (+ GD-01/GD-56 sign-offs)"]
    QA --> PW["Playwright: checkout + dashboard crown-jewel flows (payment arrival via the simulate endpoint)"]
    QA -.-> GST["gstack (opt-in upgrade after its A.0-2 gate; namespaced)"]

    FE --> NEXT["Next.js 15: dashboard (05-lld section 5 IA) + checkout (II.2.6)"]
    FE -.-> UIPM["UI/UX Pro Max (A.0-2 gate)"]

    style ECC stroke-dasharray: 5 5
    style SCS stroke-dasharray: 5 5
    style TOB stroke-dasharray: 5 5
    style CPS stroke-dasharray: 5 5
    style GST stroke-dasharray: 5 5
    style UIPM stroke-dasharray: 5 5
```


## 35. 78. FINAL MODEL — redrawn, canonical names, dashed = gated/dormant/phase-2
*Source: `bootstrap/03-graph-os-core.md` → "78. FINAL MODEL — redrawn, canonical names, dashed = gated/dormant/phase-2"*

```mermaid
flowchart TD
    PKG["Design package (charter + FIX-PLAN + DESIGN + 5 LLDs) - G1/G2/G5 approved 2026-10-05"] --> BOOT["Unified bootstrap steps 1-18 (section 73) - STOP at report"]
    BOOT --> MG["Master goal graph M0-M18 mapped onto DESIGN III.1 spine + III.2 quarters"]
    MG --> INTAKE["Feature intake (B.5 steps 1-7, spine-ordered)"]
    INTAKE --> SPEC["Specialist analysis: chain hat (02-lld) / API hat (03-lld) / data-billing hat (04-lld) / security-ops hat (05-lld)"]
    SPEC --> TDD["TDD: tests first (III.4 L1 - property tests, posting rules, golden vectors)"]
    TDD --> IMPL["Implement smallest safe change (type review + DB review)"]
    IMPL --> CI["CI lane: unit + integration + 6 blocking gates (secret, bundle, SAST, CSP, OpenAPI-diff, IaC)"]
    CI --> SECR["/security-review + /code-review + payment-risk review (invariant graphs 43-45)"]
    SECR -.-> SLITH["Slither / contract chain (DORMANT - only if contracts enter scope, GD-12)"]
    SECR --> IV["Independent verification (non-author verifier node, section 8)"]
    IV --> SHIP["Ship: branch + PR + GitHub Actions"]
    SHIP -.-> GSTK["gstack stacked-PR mode (gated - A.0-2 verdict)"]
    SHIP --> TNET["Testnet lanes: EVM x6 + TRON Nile (energy_provisioning, burn-fallback)"]
    TNET --> PW["Playwright: checkout + dashboard crown jewels (payment arrival via simulate)"]
    PW --> DRILL["Reconciliation (a)-(d) + chaos drills (III.4 L3)"]
    DRILL --> RELCUT["Release cut: L1 green + L2 green on 7 chains + latest L3 drill passed"]
    RELCUT --> ALPHA["AWAITING_HUMAN - alpha gate: GD-56 closed + counsel written OK (GD-01 partial) + dwell measured"]
    ALPHA --> PRODG["AWAITING_HUMAN - production gate: DoD 1-25 + GD-01 sign-off + GD-56"]
    PRODG --> DEP["Deploy: OIDC to ECS Fargate, canary + rollback"]
    DEP --> POST["Post-deploy verify: smoke, SLO monitors, reconciliation watch, dwell histograms"]
    POST --> MG
    PRODG -.-> P2["Phase-2 lanes: batch payouts + maker-checker, POS, Shopify, xpub watch-only tier, more chains"]

    style SLITH stroke-dasharray: 5 5
    style GSTK stroke-dasharray: 5 5
    style P2 stroke-dasharray: 5 5
```


## 36. 2.4 Graph 04 — payment-creation
*Source: `bootstrap/04-graph-catalog-roles.md` → "2.4 Graph 04 — payment-creation"*

```mermaid
flowchart TD
    RQ["Merchant request: POST /v1/payments + Idempotency-Key"] --> AU["Authenticate: HMAC canonical string (II.2.2), ts window 300s"]
    AU --> AZ["Authorize: scope write:payments (CR-10); IP allowlist"]
    AZ --> VA["Validate: closed slugs, fiat minor units, chain/asset matrix (CR-21)"]
    VA --> ID["Idempotency store check (II.2.4): replay / conflict / in-flight"]
    ID --> BE["Billing enforcement (04-lld 4.5): billing_suspended / daily_limit_reached / account_suspended (P-02 three-way)"]
    BE --> RR["Rail resolution: asset+chain pinned now, or payer picks at checkout (03-lld 2.1)"]
    RR --> QL["Quote lock via pricing: record never calculator (II.2.6; vendor = GD-59)"]
    RR --> AB["Address bind from pre-derived pool (CR-18/CR-19); signer DeriveAddress only on pool refill (guard d)"]
    QL --> TX["ONE Postgres tx: payments row + events + webhook_outbox (II.3.2)"]
    AB --> TX
    TX --> RS["201: pay_ id, status created or pending, checkout_url"]
    TX --> PV["Parallel verification: financial / security / idempotency checks"]
    PV --> FG["Final gate: PASS or finding"]
```


## 37. 2.5 Graph 05 — blockchain-ingestion (EVM + TRON)
*Source: `bootstrap/04-graph-catalog-roles.md` → "2.5 Graph 05 — blockchain-ingestion (EVM + TRON)"*

```mermaid
flowchart TD
    subgraph EVM["watcher-evm (one per chain)"]
        EC["Cursor scan: finalized <= safe <= last_scanned <= head (02-lld 2.3)"]
        EC --> ET["Token lane: ranged eth_getLogs, topic chunks <= vendor cap (P-04); local membership re-check"]
        EC --> EN["Native lane: full-tx scan while native quote active + balance backstop"]
        EN -. "balance hit, no tx" .-> MM["manual-match queue - heuristics never move money (II.1.2)"]
    end
    subgraph TRON["watcher-tron"]
        TH["Head loop: provisional detection"]
        TS["Solidified loop: per-block TRC-20 logs + native TransferContract; per-tx finality events"]
    end
    ET --> DK["Dedupe keys (frozen 02-lld 2.5): token (chain,tx,log_index); native (chain,tx,'native',to); balance (chain,addr,'balance',epoch)"]
    EN --> DK
    TH --> DK
    TS --> DK
    DK --> CO["Correlate to watch-set (deposit_addresses watch columns; pub/sub deltas + 60s full reconcile)"]
    CO --> OX["Commit chain events + cursor advance in ONE Postgres tx"]
    OX --> Q["chain.events.{chain_id} queues (CR-08) with P-03 job ids"]
    Q --> IV["Independent verification node"]
    EC -- "parent-hash mismatch" --> RG["reorg procedure (graph 06)"]
    EC -- "finalized-hash vendor divergence" --> FZ["FREEZE chain + P1 (RB-02/RB-08)"]
```


## 38. 2.6 Graph 06 — confirmation-finality (incl. `sweeps.finality` consumption and the `settled` write)
*Source: `bootstrap/04-graph-catalog-roles.md` → "2.6 Graph 06 — confirmation-finality (incl. `sweeps.finality` consumption and the `settled` write)"*

```mermaid
flowchart TD
    CE["Consume chain.events.{chain} + cursor_advanced ticks"] --> PE["Policy evaluation per chain (II.1.3 table): provisional basis -> confirming (n/N); FINAL basis only -> confirmed"]
    PE --> VT["Value-tier escalation >= $50k: finalized(+32) per chain_policy (P-07)"]
    PE --> AMT["Amount policy (CR-16): under 50bps / over max(100bps, dust_floor); multi-tx accumulation to expires_at + 15min"]
    AMT -- "below at expiry" --> UP["underpaid -> resolution sub-flow (graph 10)"]
    AMT -- "above tolerance" --> OP["overpaid -> full amount continues; surplus recorded"]
    PE -- "reorg_detected" --> RV["Revert frontier: detected->pending, confirming->detected or pending ONLY; tombstone + re-credit under new keys; ledger R9 compensation"]
    VT --> CF["confirmed (irreversible by construction, I-3)"]
    OP --> CF
    CF --> SJ["Create sweep job swp:{sweep_id} (graph 11); TRON enters energy_provisioning"]
    CF -.-> XP["phase-2 xpub tier: short-circuit confirmed -> settled, no sweep leg (I-1 exempt, II.1.4)"]
    style XP stroke-dasharray: 5 5
    SF["Consume sweeps.finality (P-01): status final or failed, plus the gas_cost DTO"] --> ST{"status?"}
    ST -- "final" --> SETTLE["ONE Postgres tx: payment->settled + events/webhook_outbox (payment.completed) + postings R2/R2b/R3a/R3b; metering Lua post-commit"]
    ST -- "failed" --> RT["no action here: payment stays pre-settled; retry / sw_failed_operator mechanics owned by graph 11 (02-lld 6)"]
    SETTLE --> IV["Independent verify"]
```


## 39. 2.9 Graph 09 — reconciliation
*Source: `bootstrap/04-graph-catalog-roles.md` → "2.9 Graph 09 — reconciliation"*

```mermaid
flowchart TD
    ST["Daily run inside billing.rollup + scheduled chain-side checks"] --> SRC1["Internal truth: Postgres (payments, ledger_entries, usage_rollups)"]
    ST --> SRC2["Chain truth: RPC pool DIRECT reads (balances, receipts) - NOT the chain.events pipeline"]
    ST --> SRC3["Projections: Redis meters (rebuildable, never authoritative)"]
    SRC1 --> CMP["Comparison engine: queries (a)-(d) (04-lld 3.5)"]
    SRC2 --> CMP
    SRC3 --> CMP
    CMP --> QA2["(a) AR balances vs dashboard figures"]
    CMP --> QB["(b) gas_wallet:{chain} ledger vs on-chain balance +/- in-flight"]
    CMP --> QC["(c) exactly one R2 overage entry per over-N settled payment"]
    CMP --> QD["(d) usage_rollups vs payments recount"]
    QA2 --> CLS{"classify"}
    QB --> CLS
    QC --> CLS
    QD --> CLS
    CLS -- "MATCH" --> OK["zero-drift day recorded (14 consecutive gate GA, DoD 8)"]
    CLS -- "MISMATCH" --> INV["graph 26 investigation; classes: MISSING_INTERNAL / MISSING_ONCHAIN / AMOUNT / ASSET / CHAIN / RECIPIENT / STATE / DUPLICATE"]
    CLS -- "UNKNOWN" --> INV
    INV --> HG["HUMAN GATE: corrective action only as R8/R9 postings via dual control - never rewrite history"]
```


## 40. 2.11 Graph 11 — SWEEP (recast of the paste's "settlement" graph)
*Source: `bootstrap/04-graph-catalog-roles.md` → "2.11 Graph 11 — SWEEP (recast of the paste's "settlement" graph)"*

```mermaid
flowchart TD
    CJ["Job created at confirmed (EVM) / energy_provisioning (TRON); BullMQ id swp:{sweep_id} (P-03); destination SNAPSHOT taken"] --> EL["sw_eligible"]
    EL -- "below min-sweep / ETH batching window (II.1.5 table)" --> DF["sw_deferred (payment stays confirmed; dwell clock runs; max 24h - SLO outranks gas thrift)"]
    DF --> EL
    EL --> FK{"funding fork"}
    FK -- "TRON: pool has energy" --> ED["DelegateResource JIT at estEnergy x1.3; 120s timeout -> burn fallback"]
    FK -- "EVM token / TRON fallback" --> GT["SignGasTopup (guard b: to = OUR deposit address only, I-5)"]
    FK -- "native sufficient" --> SS["SignSweep"]
    ED --> SS
    GT --> GC["top-up broadcast + provisional confirm; stuck -> bump x1.25, <=3"]
    GC --> SS
    SS --> POL["signer guard (a): from re-derives; live binding == snapshot == to; amount <= confirmed deposit; state in (confirmed, energy_provisioning, sweeping); REFUSAL PAGES"]
    POL --> BC["broadcast collect tx"]
    BC --> SC["sw_sweep_confirming: sweeper polls getTxStatus itself (watchers never watch payout addresses)"]
    SC -- "EVM stuck" --> BP["bump same nonce x1.25 <=3"] --> BC
    SC -- "TRON expired" --> RB["rebuild raw_data, fresh ref block"] --> SS
    SC -- "final (policy basis)" --> SWPT["sw_swept -> emit sweeps.finality (status final + gas_cost DTO) -> graph 06 settles"]
    SWPT --> UD["TRON: undelegate energy"]
    BC -- "5 attempts exhausted" --> FO["sw_failed_operator: funds parked on platform deposit address; ops queue RB-03 - never auto-abandon"]
```
