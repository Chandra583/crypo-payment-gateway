# Cryptrum — Public-Evidence Competitive Analysis & Build-Equivalent Specification (Final — Verified)

Agent 7 synthesis, run date 2026-09-29. Inputs: `00-brief.md` (governing spec) and agent deliverables `01`–`06` in this directory. Labels per brief: **FACT / DOCUMENTED BEHAVIOR / OBSERVED / INFERRED / MARKETING CLAIM / UNKNOWN**. Unless otherwise noted, **every URL cited was accessed 2026-09-29** by the agent whose file is cited; "Bundle" = the public, unauthenticated merchant-app JS at `https://app.cryptrum.com/static/js/main.568ab1c0.js` (2,144,184 B, fetched independently by Agents 1–6 with identical size). Cross-agent contradictions C1–C7 were adjudicated in Agent 4 §8 and are adopted here unchanged (Appendix A). Sections 12–14 contain Agent 7's engineering recommendations, explicitly flagged as estimates, not evidence. **Agent 8 (verifier — this document is the corrected final):** every load-bearing source was independently re-fetched on 2026-09-29 (bundle strings, plan numbers, custody quotes, legal soft-404s, regulator lists, archives, DNS/whois/CT logs); corrections were applied in place and are listed as addenda V1–V6 in Appendix A, with the finding-by-finding audit in `verification-report.md`.

**One-paragraph verdict.** Cryptrum markets a "commission-free, non-custodial, decentralized" crypto payment gateway; the public evidence shows a ~14-month-old, cloud-hosted rebrand of a self-hosted PHP script ("Crypto SafeLock", by Kolkata agency ITSpectrum Solutions) in which the **platform generates and holds the keys** for per-payer deposit addresses and per-merchant "operational wallets", sweeps deposits via a gas-then-collect pipeline, pays out server-side to a merchant-typed address, and accrues/settles its fees on a custodial USDT-BEP20 balance (how the subscription purchase itself is funded: UNKNOWN, C7) — best-fit custody model **H1b, ~75% confidence** (§5). Marketed features (payment links, POS, mass payouts, swap, card, plugins) are largely absent from the shipped app; there are no public API docs, no SDKs, no plugins on any registry, no ToS/privacy pages, and no Malaysian registration signals. The valuable, adoptable patterns are the per-payer address model, direct-to-merchant settlement promise, scoped API tokens, and the subscription pricing experiment — each analyzed in §12–§13.

---

## 1. Company snapshot

(Condensed from Agent 1 §1; all rows cite Agent 1's fetches of 2026-09-29.)

| Item | Finding | Label / source |
|---|---|---|
| Trade name / product | "Cryptrum", app at app.cryptrum.com; gateway product launched ~July 2025 (PR 2025-07-03; first Wayback captures of the app host 2025-07-13 /login + /register, root 2025-08-04 — corrected, V1; footer "© 2025") | FACT + OBSERVED — cryptrum.com; issuewire.com PR 1836613044216130; Wayback CDX |
| Legal entity | **None stated anywhere on site**; footer ToS/privacy links render "Page not found" | OBSERVED (absence) — cryptrum.com/privacy-policy.html, /terms-and-conditions.html |
| Operator link | Cryptrum announced as a product of **ITSpectrum Solution Pvt Ltd (Kolkata, India)**; directors Rohan Jha, Prosenjit Mondal | FACT (company-issued PR) — issuewire.com, PR dated 2025-07-03 |
| Corroboration | rDNS of Cryptrum's mail IP 173.248.136.99 = `se50accu12006.itspectrumsolutions.in`; `design.cryptrum.com` open directory holds `ITS-Product/`, `VastCRM/`, `Schoolsoft/` + ~19 forex/crypto-broker mockups; Crunchbase lists Cryptrum under ITSpectrum (snippet; page 403) | OBSERVED + third-party — whois/dig; design.cryptrum.com |
| Address / phones | No.233-1A, Jalan Haruan 5/6, Pusat Komersial Oakland II, 70300 Seremban, Negeri Sembilan, MY; +60 19-320 9176; +1 (332) 270-1535 | FACT — cryptrum.com/company/about-us |
| Malaysian registration | No SSM record surfaced (paid lookup not performed); **not** on SC Malaysia's registered-DAX list (5 operators, list dated 2026-07-20); no hit on SC Investor Alert List page (2.46 MB fetched, 0 matches) or BNM FCA searches | UNKNOWN (SSM) + FACT (absence on fetched regulator pages) — sc.com.my DAX list; sc.com.my/investor-alert-list (per Agents 1, 6) |
| Team size | No Cryptrum-branded staff/LinkedIn/jobs found; ITSpectrum: 11–50 (LinkedIn), 10–49, founded 2015 (Clutch) | UNKNOWN / third-party — LinkedIn search; clutch.co |
| Domain | Registered 2017-11-01 (GoDaddy, privacy-proxied), "Coming Soon" as late as Dec 2021; **expiry 2026-11-01** (single-year renewal, ~1 month out) | OBSERVED — whois; Wayback snapshot 20211227104545 |
| Footprint history | cryptrum.com long served as ITSpectrum's demo/staging domain (p1…p19, mt5, vertexfx, copytrade, p2p, a 2020 `mixer.` cert); today p1/mt5 serve Indonesian togel-gambling spam pages; design./p2. are open directories | OBSERVED; interpretation INFERRED (not publicly disclosed — inferred from CT census + folder names) — crt.sh (431 entries); subdomain GETs |
| Predecessor product | `cryptosafelock.com` (now "Account Suspended") sold the same software as a **self-hosted** gateway; its archived homepage footer links itspectrumsolutions.com | FACT (archived page) — web.archive.org/web/20250815003545 (fetched by Agents 3, 4) |
| Jurisdictions | "Supported 100+ Countries" | MARKETING CLAIM — /company/about-us |

## 2. Product surface

(Condensed from Agent 2 §2; sources are cryptrum.com pages, accessed 2026-09-29. "FACT" = published claim, not verified capability.)

| Product / page | One-line positioning | Label |
|---|---|---|
| Crypto Payment Gateway (/product/crypto-payment-gateway) | Commission-free, cloud-hosted acceptance; direct settlement; plugins + API; 2FA onboarding; no payer KYC | FACT (claims) |
| Accept Payments (/product/accept-payment) | API suite; plugins; **"UPCOMING PAYMENT TOOLS"** header sits above the invoice + payment-URL sections | FACT — links/invoices flagged upcoming |
| Manage Funds (/product/manage-funds) | Mass payouts ("upload a list… single API call", "more than a thousand"), multi-account/RBAC, recurring transactions | FACT (claims; scale = MARKETING CLAIM) |
| Crypto Wallet (/product/crypto-wallet) | "multi-chain, non-custodial wallet"; "Encrypted key storage"; batch transfers; wallet API | FACT (claims; custody tension → §5) |
| Crypto Card (/product/crypto-card) | Virtual + physical cards; per-cardholder deposit address; spend controls; no issuer/network named | FACT (claims); issuer UNKNOWN |
| Crypto Exchange (/product/crypto-exchange) | In-account swaps, rates shown pre-confirm, "no commission"; liquidity venue never named | FACT (claims); venue UNKNOWN |
| Blockchain Solution (/product/blockchain-solution) | Services line: contract design/audit/deploy, TGE, custom integrations | FACT |
| Features (/features) | Core grid + "GET READY TO UPGRADE": payment links, POS, invoices | FACT (upgrade set = not yet live) |
| Merchant app (app.cryptrum.com) | React SPA: register/login, KYC, apps/API keys, wallet, subscriptions | OBSERVED |

**Marketed vs shipped (the maturity gap; OBSERVED in Bundle, per Agent 2 §2.8, re-verified Agent 4 E14):** live surface = registration, merchant KYC, "apps" (API key/secret + webhook URL + payout address), operational/fee wallet, subscription purchase, deposit/send transaction tables. **No strings ship for:** payment links, POS, customer invoices, mass payouts, swap, card, sandbox/testnet. INFERRED not yet live (code-splitting caveat: absence in one bundle is strong but not conclusive). Industries marketed include **iGaming/online casinos** explicitly (blog "Ideal for: iGaming … Online Casinos" — FACT, /top-industries-adopting-crypto-payments-in-2025), with no AUP/prohibited-industries list anywhere (OBSERVED absence).

## 3. Pricing & business model

(Condensed from Agent 2 §3. Source: https://cryptrum.com/company/plans + Bundle.)

Published plans (FACT, reproduced exactly; currency symbol "$" only — currency designation UNKNOWN):

| Tier | Price ("Start at") | Struck price | Period | **Daily** tx limit | Integrations | Overage |
|---|---|---|---|---|---|---|
| Basic | $499 | ~~$999~~ | /year | 20 | 02 | 1% per extra tx |
| Advance | $999 | ~~$1999~~ | /year | 50 | 02 | 0.75% |
| Business | $1999 | ~~$3999~~ | /year | 100 | 03 | 0.5% |
| Business Plus | $2999 | ~~$5999~~ | /year | 150 | 05 | 0.5% |

Plus: pay-as-you-go "at only 2% transaction charges — no subscriptions" (FACT, same page). A commented-out legacy card ($49/mo, 500 tx/month, 1 integration) shows a model pivot (OBSERVED, page source). All four "Get Started" buttons link `href="#"` (OBSERVED — dead).

**What the tiers meter (OBSERVED, Bundle plan schema, Agent 2 §3.2 / Agent 4 E25):** `duration_days`, `fees` (% per tx), `tnx_limit` ("Transaction Credits"), `daily_tnx_limit` (+ note "Fee applies on transactions beyond this daily limit"), `app_count` ("App Integrations"). "Integration" is best evidenced as **one API-credentialed app** (name + webhook URL + API key/secret + payout config) — OBSERVED; the marketing term is formally undefined (UNKNOWN).

**Fee mechanics (OBSERVED):** fees accrue as daily debt (`fees-overview` → `total_unpaid_fees`) and are settled via `pay-fees` from the merchant's **in-app custodial balance** ("Wallet balance is less than the outstanding fees."), which is topped up **USDT-BEP20 only**, wrong-network deposits "will not be credited or refunded" (Bundle). Whether the ledger recovers gas, overage %, or both: UNKNOWN. How the subscription purchase itself is funded: UNKNOWN (adjudication C7).

**Contradictions (FACT-level, Agent 2 §3.6):** "Commission-Free" headline vs 2% PAYG + 0.5–1% overage on the same page; "Daily" limits (plans page + app) vs "monthly transaction limits" (homepage/gateway page — stale copy); "zero transaction fees" vs "very low transaction fees" across blog posts; "300+ cryptocurrencies" vs 10 published assets.

**Business-model read (INFERRED, Agent 2 §3.7):** tiers undercut a 1%-commission competitor above ~$50k/yr volume (Basic) to ~$300–600k/yr (Business Plus); the daily-count cap + overage means high-volume merchants pay a commission again — "commission-capped", not commission-free. Count-based daily metering is volatility-proof and cheap to meter but blind to ticket size. Prepaid annual cash + 50%-off strikethroughs = early-stage demand generation.

## 4. Tech stack table

(Merged from Agent 1 §4 + Agent 5 §5; all OBSERVED items re-cite the primary surface.)

| Layer | Technology | Evidence | Label | Source (2026-09-29) |
|---|---|---|---|---|
| Marketing-site frontend | ASP.NET Core **Blazor** (server+WASM assets), Bootstrap 5, jQuery, Owl Carousel; repurposed **"SchoolCMS.Web"** template (school meta description, `info@school.local`, dead /notices /events /gallery routes) | Import map `_framework/blazor.*`, asset names, sitemap | OBSERVED | cryptrum.com HTML/headers, /sitemap.xml |
| Marketing-site backend | ASP.NET Core (+ Identity; robots.txt disallows /admin/, /Account/); PasskeySubmit.razor.js implies .NET 10 Identity template | Headers, robots.txt, import map | OBSERVED (.NET 10 INFERRED) | cryptrum.com; /Account/Login |
| Merchant app frontend | **React SPA (create-react-app)**, MUI, react-router, zustand, js-cookie, crypto-js; default CRA meta still present | Shell + Bundle | OBSERVED | app.cryptrum.com |
| App blockchain libs | **ethers v6** (keystore aes-128-ctr/scrypt, path `m/44'/60'/0'/0/0`), **web3.js v4** (incl. library-default PublicNode/QuickNode host maps), **TronWeb 6.1.0 via jsDelivr + a bundled TronWeb copy** (4.7.1 — `const C2="4.7.1"`, re-verified in the bundle by Agent 8), TRON path `m/44'/195'/0'/0/0` | Bundle strings | OBSERVED | Bundle; app shell |
| Backend / API | **Laravel on PHP 8.4.14** at `admin.cryptrum.com` (`x-powered-by`, `XSRF-TOKEN` + `cryptrum_session` cookies); staff back-office = **Livewire** on a Phoenixcoded Bootstrap template; SPA API base `https://admin.cryptrum.com/api` (only backend host in Bundle) | Headers, login HTML, `REACT_APP_BASE_URL` | OBSERVED | admin.cryptrum.com; Bundle |
| Hosting / origin | Behind Cloudflare — origin **UNKNOWN**; "cloud-hosted" is marketing; mail host = AccuWebHosting/Handy Networks US IP with ITSpectrum rDNS | whois IP; headers | OBSERVED (mail) + UNKNOWN (origin) + MARKETING CLAIM | dig/whois |
| CDN / WAF | **Cloudflare** (NS bart/mia.ns.cloudflare.com; proxied A 104.21.9.193 / 172.67.189.136; strict CSP on marketing site) | DNS + headers | OBSERVED | dig; curl |
| DNS / email | Cloudflare DNS; MX → **Zoho Mail (India DC)** + self-hosted mail; SPF incl. **ElasticEmail** (+ `tracking.` CNAME → api.elasticemail.com); **Brevo** in DMARC rua; **three conflicting DMARC records, all p=none** (invalid per RFC 7489) | dig TXT/MX; crt.sh | OBSERVED | DNS records |
| TLS | Google Trust Services WE1 wildcard (Cloudflare-managed, 2026-09-25 → 2026-12-24); 431 CT entries since 2017 (incl. cPanel era) | openssl; crt.sh | OBSERVED | crt.sh |
| Database | **UNKNOWN** (nothing observable; Laravel pairings are background knowledge, not evidence) | — | UNKNOWN | — |
| Queues / workers | **UNKNOWN** tech; queue-shaped behavior OBSERVED ("Queued for Verification", async wallet provisioning, `process_datetime`) | Bundle statuses | UNKNOWN (tech) + OBSERVED (behavior) | Bundle |
| Blockchain RPC (server) | **UNKNOWN** vendor — client-side PublicNode/QuickNode strings are web3.js library defaults (verbatim match with web3.js source incl. its "avalible" typo) | Bundle + github source compare | UNKNOWN (attribution verified) | raw.githubusercontent.com (web3.js) per Agent 5 |
| Wallet / signing | Platform-side wallet provisioning + key export over API (→ §5); client HD machinery present for the wallet product | Bundle | OBSERVED | Bundle |
| Mobile apps | None on App Store / Google Play | OBSERVED absence | UNKNOWN/absent | store searches per Agents 1, 3 |
| Analytics / observability | App: none detected (no Sentry/GA/Mixpanel keys). Marketing: Zoho SalesIQ snippet (India DC) that the site's own CSP does not whitelist (INFERRED blocked); Cloudflare NEL | Bundle greps; homepage; CSP | OBSERVED (+1 INFERRED) | Bundle; cryptrum.com |
| QR generation | 2FA TOTP QR via **quickchart.io** (`REACT_APP_2FA`) — secret leaves Cryptrum's domain; deposit-address QRs render **locally** (adjudication C1) | Bundle env + components | OBSERVED | Bundle |
| Client-side secret | `REACT_APP_SECRET_KEY:"21rwf8!…"` hardcoded in the public bundle, used with CryptoJS AES helpers | Bundle | OBSERVED | Bundle |
| KYC vendor | `/app/kyc` + doc upload exists; **no IDV vendor SDK** in bundle → manual review | Bundle | OBSERVED + INFERRED (manual) | Bundle |
| Card issuer / swap liquidity | Never named anywhere | — | UNKNOWN | — |
| Explorer deep-links | tronscan.io, bscscan.com, polygonscan.com, optimistic.etherscan.io, arbiscan.io, explorer.fantom.network, etherscan.io (`http://` — mixed-content typo) | Bundle maps | OBSERVED | Bundle (Agent 5 verbatim map; Appendix A N1) |
| Sister apps on domain | p11.cryptrum.com Laravel "prediction games" admin; homepage links its `_ignition/health-check` as a stylesheet; vertexfx/serverless show default Laravel pages | curls | OBSERVED | Agent 1 §4 |

## 5. Custody & address model — hypothesis analysis (core section)

(Adopted whole from Agent 4 §5; confidence figures unchanged. Evidence register E1–E30 lives in Agent 4's file; the load-bearing items are recapped inline.)

**Load-bearing bundle evidence (all OBSERVED, Bundle, verified by Agent 4 2026-09-29):**
- **E1** Deposit status enum: `0` Pending → `2` Queued for Verification → `3` "Hash Verified (Awaiting Gas)" → `4` "Gas Transferred (Awaiting Collect)" → `1` Completed; `5` Failed; record fields `created_at`, `process_datetime`, `collect_txid`.
- **E2** Outbound "Send Transactions" enum: 0 Pending, 2 Queued for Verification, 3 Processing Transfer, 4 **"Energy Transferred"** (TRON), 5 Awaiting Blockchain Confirmation, 1 Completed, 6 Unsuccessful, 7 Cancelled.
- **E3** Per-method server-provisioned **Operational Wallet** `gas_address` ("Oprational Wallet is not Ready Yet,Please try After sometime", sic); balance API returns `{nativeAmount, tokenAmount}`.
- **E5** `POST cryptosafelock/export-operation-wallet` behind MPIN/OTP/TOTP → **API response rendered as "Private Key:"** with copy button.
- **E6** Merchant-typed per-asset `collect_address` (EVM `/^(0x)?[0-9a-fA-F]{40}$/`, TRON `/^T[1-9A-HJ-NP-Za-km-z]{33}$/` — only two families), required to enable a method, changes re-authenticated.
- **E9** Custodial internal wallet: USDT-BEP20 top-ups "credited"; wrong-network deposits "will not be credited or refunded".
- **E14** Absences: no xpub input, no CREATE2/forwarder vocabulary, no client key entry in the gateway plane, no mass-payout/link/POS/swap/card strings.
- **E15/E17** Site says "Funds move straight to your own wallet without an intermediary holding them" (FACT as statement) and "non-custodial… Your keys, your assets… Encrypted key storage" (MARKETING CLAIM).
- **E20/E21/E27** All gateway endpoints namespaced `cryptosafelock/`; the archived Crypto SafeLock homepage sold the same software self-hosted with "complete access to private keys"; → Cryptrum = hosted rebrand (INFERRED).

### 5.1 Hypothesis table (verdicts and confidence — do not soften)

| H | One-line description | Key evidence | Verdict | Confidence |
|---|---|---|---|---|
| H1 | Platform HD wallet per payer; platform sweeps to merchant; custodial in practice | E1, E3, E5 for; "HD" unproven | Base model — superseded by H1b | High that platform-keyed sweep is right; "HD" UNKNOWN |
| H2 | Merchant supplies xpub; platform watch-only (truly non-custodial) | E14 (no xpub anywhere); E5/E1/E2 against | **Rejected** | High |
| H3 | CREATE2 forwarder contracts per payer | E14 (no traces); E1's "gas **to** the deposit address" is the EOA signature — forwarders don't need it | **Rejected** | Moderate-high (on-chain falsifier pending) |
| H4 | Omnibus custodial wallet + payout-on-request | True for the **fee/subscription wallet** (E8/E9); contradicted for payments by per-payer addresses, per-app wallets, per-deposit `collect_txid` | **Rejected for payment rail; accepted for fee/subscription sub-flow** | High (split verdict) |
| H5 | Hybrid custody by chain | TRON differs only in resource provisioning ("Energy Transferred"), not custody shape | **Rejected** (implementation footnote only) | High |
| **H1b** | **Per-merchant-app platform-keyed deposit + operational wallets; merchant-funded gas; server-signed collect & payout to merchant `collect_address`; 2FA-gated private-key export (shared-key custodial); custodial BEP20 fee ledger** | E1–E9, E14, E18–E23, E27 | **Best fit** | **Moderate-high (~75%)** — platform key custody **~85–90%**; two-hop routing (deposit → operational wallet → collect_address) **~65%** vs direct sweep |

**Confidence-pricing note (Agent 8, V2).** Read the ~75% as confidence in H1b's custody-defining clauses — platform-keyed wallets, merchant-funded gas, server-signed payout to `collect_address` — with two-hop routing as the best-evidenced sub-reading. A strict conjunction that also commits to the two-hop clause prices at ~55–60% (≈0.85–0.90 × ≈0.65). The destination clause is severable by design: falsifier 4 demotes it to direct-sweep H1b′ with the custody verdict unchanged, so the figures are decomposed rather than blended.

### 5.2 H1b, stated precisely (Agent 4 §5.3)

The platform generates and operates, per merchant app: (i) payer-facing deposit addresses (EVM + TRON only) and (ii) a per-payment-method Operational Wallet (`gas_address`) the merchant must fund with native coin. Deposits are detected/verified server-side, topped up with gas (TRON: energy) from the operational wallet, then swept ("collected", `collect_txid`) — best-evidenced destination is the operational wallet itself, with a separately queued, server-signed payout leg to the merchant's `collect_address` (toggleable `withdraw_status`). The merchant's only self-custodied element is the external `collect_address`; the merchant may export the operational wallet's private key after 2FA — a **copy**, transiting the API in plaintext, with nothing observed rotating the platform's key afterward: **shared key ≠ non-custodial**. Fees accrue and are settled on a separate, fully custodial USDT-BEP20 ledger wallet; whether the subscription purchase itself debits that same balance is UNKNOWN (C7). Detection method, confirmation depth, derivation scheme (HD vs per-address DB keys), and the webhook contract remain UNKNOWN.

**Why the marketing conflicts (INFERRED, Agent 4 §5.2):** the codebase was sold as *self-hosted* software (Crypto SafeLock) where the deploying merchant genuinely held every key; re-hosted multi-tenant, the deployer holding the keys is now Cryptrum. The self-custody language survived the rebrand; "Export Private Key" is the vestige.

**Falsifiers (operator follow-ups, verbatim from Agent 4):** (1) signup asks for an xpub / client-side master-key generation → H2, H1b dead; (2) a real deposit address shows contract code → H3; (3) on-chain tracing shows sweeps landing in one shared omnibus across merchants → H4; (4) tracing shows deposit→`collect_address` in a single hop with no token balance at `gas_address` → direct-sweep variant H1b′ (custody verdict unchanged); (5) export provably returns a key the server cannot use *and* sends are client-signed → custody verdict rewritten (currently contradicted by E2/E5); (6) a published ToS with custody disclaimer would change the legal, not technical, picture.

**Who holds keys / who pays gas / where funds dwell (Agent 4 §5.4):** payer → platform-held deposit address (dwell through Pending→…→Gas Transferred; duration UNKNOWN, 10 s UI polling is the only cadence signal) → platform-held operational wallet (per the ~65% two-hop reading) → merchant's `collect_address`. Gas: merchant-funded by policy ("Pay only gas fees and subscription fees." — FACT as statement) via the operational wallet float; TRON via an explicit energy step. Mass payouts would be server-signed (INFERRED from E2+E5+E14; no batch UI ships).

## 6. Reconstructed system design (5 diagrams)

Conventions: solid box = existence directly evidenced; **dashed box = UNKNOWN/unevidenced** (`stroke-dasharray: 5 5`); dotted arrow = INFERRED linkage. Every node carries an evidence-note reference (En/Cn/Kn per the registers in §5 / Agent 6).

### 6(a) High-level components (adapted from Agent 4)

```mermaid
flowchart TB
    subgraph PUBLIC["Public surfaces"]
        MKT["cryptrum.com marketing site - Blazor/ASP.NET (note 1)"]
        SPA["app.cryptrum.com merchant SPA - React CRA + MUI (note 2)"]
        CHK["Payer checkout surface - hosted payment URL / plugin (note 3)"]
    end
    subgraph EDGE["Edge"]
        CF["Cloudflare CDN/WAF (note 4)"]
    end
    subgraph CORE["Backend: admin.cryptrum.com"]
        API["Laravel API, PHP 8.4.14 - /api, cryptosafelock/* namespace (note 5)"]
        STF["Staff back-office - Livewire, incl. login-as-user (note 5)"]
        DB[("Database (note 6)")]
        JOB["Deposit watcher / gas+sweep / payout workers (note 7)"]
        LGR["Subscription + fee ledger (note 8)"]
    end
    subgraph KEYS["Wallet / key plane (platform-side)"]
        DEP["Per-payer deposit addresses, EVM + TRON (note 9)"]
        OPW["Per-app Operational Wallet gas_address - key exportable via 2FA (note 10)"]
        FEEW["Internal USDT-BEP20 top-up wallet - custodial ledger (note 11)"]
        WPR["Wallet-product accounts - cryptosafelockwallet/accounts (note 12)"]
    end
    subgraph EXT["External"]
        RPC["Blockchain RPC / node providers (note 13)"]
        CH["7 chains: ETH, BSC, Polygon, Arbitrum, OP, Fantom, TRON (note 14)"]
        COL["Merchant collect_address - merchant's own wallet (note 15)"]
        WHK["Merchant webhook consumer - callback_url (note 16)"]
        QC["quickchart.io - 2FA QR only (note 17)"]
        XPL["Block explorers - deep links (note 18)"]
    end

    MKT --> CF
    SPA --> CF --> API
    CHK -.-> API
    API --> DB
    API --> LGR
    API -.-> JOB
    STF --> API
    JOB -.-> RPC -.-> CH
    JOB -.->|"signs with platform keys"| DEP
    JOB -.-> OPW
    OPW -->|"gas / energy top-up"| DEP
    DEP -->|"collect sweep (collect_txid)"| OPW
    OPW -.->|"queued send / payout"| COL
    FEEW --- LGR
    WPR --- API
    API -.->|"events? contract UNKNOWN"| WHK
    SPA --> QC
    SPA --> XPL

    style CHK stroke-dasharray: 5 5
    style DB stroke-dasharray: 5 5
    style JOB stroke-dasharray: 5 5
    style RPC stroke-dasharray: 5 5
    style WHK stroke-dasharray: 5 5
```

Evidence notes (6a): **1** OBSERVED Blazor site (Agent 1 §4, cryptrum.com HTML/headers). **2** OBSERVED CRA shell + Bundle. **3** UNKNOWN — hosted payment URL marketed (/product/crypto-payment-gateway) but no checkout surface ever observed; "Payment Link" 0 hits in Bundle (E14). **4** OBSERVED (dig/curl). **5** OBSERVED — `REACT_APP_BASE_URL` (E13); PHP 8.4.14 headers; Livewire login; `/login-as-user` (E28). **6** UNKNOWN engine. **7** INFERRED from queue-shaped statuses + async provisioning (E1–E3); tech UNKNOWN. **8** OBSERVED (E8, E25). **9** OBSERVED pipeline + `fetch-address` (E1, E9); per-payer cardinality FACT-as-statement (E16); platform key custody INFERRED-strong (§5.4). **10** OBSERVED (E3–E5). **11** OBSERVED (E9). **12** OBSERVED endpoint; key custody UNKNOWN (E12). **13** UNKNOWN vendor (Agent 5 §5 — client PublicNode/QuickNode strings are web3.js defaults). **14** OBSERVED chain maps (E11). **15** OBSERVED (E6). **16** OBSERVED `callback_url` required (E10); contract UNKNOWN (E26). **17** OBSERVED (E13; adjudication C1: address QRs render locally). **18** OBSERVED (E4, E11).

### 6(b) Payment flow — creation → detection → gas → collect → payout → status/webhook (adapted from Agent 4)

```mermaid
flowchart TB
    subgraph SETUP["One-time setup (merchant) - OBSERVED"]
        S1["Create app: app_name, project_url, callback_url required, whitelist_ip (E10)"]
        S2["Receive public_key + app_secret; mint scoped API tokens abilities[] (E10)"]
        S3["Enable method per asset+network; enter collect_address - EVM 0x40hex / TRON T33base58; MPIN/OTP re-auth (E6, E7)"]
        S4["Platform provisions Operational Wallet gas_address, async (E3)"]
        S5["Merchant funds gas_address with native coin (INFERRED from E3+E18)"]
    end
    subgraph PAY["Per payment"]
        P1["Payment created via server-to-server API - endpoint & payload UNKNOWN (E26)"]
        P2["Per-payer deposit address issued server-side - generation scheme UNKNOWN (E16, E9)"]
        P3["Payer sends token/coin to deposit address - payer-side chain step implied by pipeline E1"]
        P4["Detection: 0 Pending -> 2 Queued for Verification -> 3 Hash Verified / Awaiting Gas (E1)"]
        P5["Gas leg: native coin - TRON energy - from gas_address to deposit address -> 4 Gas Transferred / Awaiting Collect (E1, E2)"]
        P6["Collect leg: token swept, collect_txid recorded -> 1 Completed; destination = Operational Wallet ~65% or collect_address direct (E1, E4)"]
        P7["Payout leg, queued send: 2 Queued -> 3 Processing -> TRON 4 Energy Transferred -> 5 Awaiting Confirmation -> 1 Completed; to collect_address (E2)"]
    end
    subgraph NOTIFY["Status & notification"]
        N1["Dashboard: app-details deposit/send tables; 10s polling; daily-transactions (E22, E8)"]
        N2["Webhook POST to callback_url - events, signature, retries UNKNOWN (E10, E26)"]
        N3["Fee accrual: daily records -> total_unpaid_fees; Pay Fees debits internal balance (E8)"]
    end

    S1 --> S2 --> S3 --> S4 --> S5
    S5 --> P1
    P1 --> P2 --> P3 --> P4 --> P5 --> P6
    P6 -.-> P7
    P4 -->|"failure"| PF["5 Failed (E1)"]
    P6 --> N1
    P7 --> N1
    N1 -.-> N2
    P6 --> N3

    style P1 stroke-dasharray: 5 5
    style P2 stroke-dasharray: 5 5
    style N2 stroke-dasharray: 5 5
```

Evidence notes (6b): status strings and their numeric codes are OBSERVED verbatim (E1/E2); transition *order* is INFERRED from code numbering + badge semantics; the gas leg's *source* being the `gas_address` operational wallet is INFERRED from E3/E4 — the status strings alone do not name the source; detection method ("Hash Verified" admits block-scan or payer-submitted hash) UNKNOWN; whether the payout leg fires automatically or on merchant trigger UNKNOWN (`withdraw_status` toggle suggests a gate, E7).

### 6(c) Mass-payout / batch lane — AS MARKETED, not shipped (adapted from Agent 4)

```mermaid
flowchart TB
    subgraph MARKETED["Mass payout as marketed - no implementation evidence (E29, E14)"]
        M1["Upload list: wallet addresses, cryptocurrencies, amounts (E29 FACT-as-statement)"]
        M2["Single API call triggers the batch (E29)"]
        M3["Platform validates & queues 1000+ payouts (scale = MARKETING CLAIM)"]
        M4["Server-side signing from platform-held wallets (INFERRED, E2+E5+E14)"]
        M5["Real-time status tracking per payout (E29)"]
    end
    subgraph SHIPPED["Closest shipped machinery - OBSERVED (E2, E23)"]
        T1["Per-app Send Transactions pipeline: Pending -> Queued -> Processing -> Energy Transferred (TRON) -> Awaiting Confirmation -> Completed / Unsuccessful / Cancelled (E2, E23)"]
        T2["Row fields: Tx Hash, Network, Amount, Recipient (E2)"]
    end

    M1 --> M2 --> M3 --> M4 --> M5
    M4 -.->|"would reuse"| T1
    T1 --- T2

    style M1 stroke-dasharray: 5 5
    style M2 stroke-dasharray: 5 5
    style M3 stroke-dasharray: 5 5
    style M4 stroke-dasharray: 5 5
    style M5 stroke-dasharray: 5 5
```

Note: batch-withdrawal heritage exists in the predecessor product ("Batch withdrawal" on the archived CSL homepage, E20), so a server-side capability may exist unshipped — INFERRED provenance, not observation.

### 6(d) Swap / exchange flow (adapted from Agent 6; module not present in shipped app)

```mermaid
flowchart LR
    M["Merchant user on app.cryptrum.com (OBSERVED: app exists)"] -->|"requests quote (FACT E3-swap wording)"| UI["Swap UI (E9-swap: absent from current bundle)"]
    UI --> API["Backend API admin.cryptrum.com/api (OBSERVED base URL)"]
    API --> RS["Rate source (UNKNOWN: no vendor/feed found, E8-swap)"]
    RS -->|"quote shown before confirm (FACT)"| API
    M -->|"confirms swap"| API
    API --> EX["Execution venue (UNKNOWN: internal book L1 / external API L2 / DEX L3)"]
    EX --> LEDG["Transient holding of a leg (INFERRED: required by any venue except L3; contradicts no-intermediary claim E5-swap)"]
    LEDG -->|"settles straight into your own wallet (MARKETING CLAIM)"| W["Merchant's own wallet (claimed destination)"]
    API --> MP["Optional: mass payout of converted funds (FACT wording E6-swap)"]
    MP --> W2["Up to 1000s of recipient wallets (MARKETING CLAIM scale)"]

    style UI stroke-dasharray: 5 5
    style RS stroke-dasharray: 5 5
    style EX stroke-dasharray: 5 5
    style LEDG stroke-dasharray: 5 5
    style MP stroke-dasharray: 5 5
    style W2 stroke-dasharray: 5 5
```

Liquidity-model weighing (Agent 6, all INFERRED): **L1 internal principal book** best fit at moderate-low confidence (zero-commission economics require spread capture; batching favors internal netting; no external partner detectable) — but the module may simply not exist yet (no swap strings ship). L2 external aggregator: no positive evidence. L3 DEX-from-user-keys (the only reading making "no intermediary" literally true): least evidenced.

### 6(e) Card flow — implied external issuer/processor (adapted from Agent 6; module not present in shipped app)

```mermaid
flowchart LR
    subgraph TOPUP["Top-up leg"]
        CH2["Cardholder - external actor"] -->|"sends crypto (FACT K3)"| DEP2["Per-cardholder deposit address (FACT K3; controller UNKNOWN)"]
        DEP2 --> BAL["Cryptrum card balance / ledger (INFERRED from load-funds wording)"]
    end
    subgraph SPEND["Spend leg"]
        CH2 -->|"pays at POS/online (FACT K1)"| MER["POS merchant - external actor"]
        MER --> NET["Card network (UNKNOWN: no Visa/MC named, K2)"]
        NET --> ISS["Issuer of record / BIN sponsor (UNKNOWN K2)"]
        ISS --> PROC["Issuer-processor / BaaS (UNKNOWN)"]
        PROC -->|"authorization request"| PM["Cryptrum as program manager (INFERRED from K5 controls)"]
        PM --> CONV["Crypto-to-fiat conversion, JIT (INFERRED from K4; executor UNKNOWN)"]
        CONV --> BAL
        BAL -->|"approve/decline within limits (FACT K5)"| PROC
        PROC --> ISS --> NET -->|"fiat settlement"| MER
    end
    PM -.->|"2FA on every card action (FACT K5)"| CH2

    style DEP2 stroke-dasharray: 5 5
    style BAL stroke-dasharray: 5 5
    style NET stroke-dasharray: 5 5
    style ISS stroke-dasharray: 5 5
    style PROC stroke-dasharray: 5 5
    style CONV stroke-dasharray: 5 5
    style PM stroke-dasharray: 5 5
```

Card notes (Agent 6 K1–K9): virtual + physical claimed; **no network, issuer, processor, cardholder fee schedule, or cardholder terms exist anywhere public**; no card code in the Bundle → program likely not operating yet (INFERRED). A Malaysian crypto company cannot self-issue network cards; the only realistic reading is a white-label program (Cryptrum as program manager; issuer-processor + BIN sponsor UNKNOWN).

## 7. Data flow & data model (inferred from observed surface)

(Condensed from Agent 4 §7; all field names OBSERVED in the Bundle unless labeled.)

| Entity | Observed fields (selection) | Status |
|---|---|---|
| Merchant user | email, password, username, country, picture, MPIN (4-digit), 2FA mode, `status_kyc` (1 Verified / 2 Rejected / 3 Pending / else Unverified), `authToken` bearer | OBSERVED; **no roles/sub-accounts observed** (marketed RBAC unevidenced) |
| App (integration) | id, `app_name`, `project_url`, `whitelist_ip`, `callback_url` (required), `info`, `public_key`, `app_secret`, `api_logs` collection | OBSERVED |
| API token | `token_name`, `app_id`, `abilities[]` (scopes from `available-token-permission`), one-time display, revocable | OBSERVED; server-API header/signing scheme UNKNOWN |
| Payment method (catalog) | id, `name`, `network_name`, `network_type` ("EVM" vs other), `logo`, `chain_id`, `token_contract_address` | OBSERVED (matrix served at runtime → true token list UNKNOWN) |
| App-payment-method | `payment_method_id`, `user_app_id`, `collect_address`, `gas_address`, `deposit_status` toggle, `withdraw_status` toggle | OBSERVED |
| Deposit (inbound tx) | `deposit_status` enum 0–5, `created_at`, `process_datetime`, `collect_txid` | OBSERVED; per-record deposit-address field INFERRED |
| Send (outbound tx) | status enum 0–7, Tx Hash, Network, Amount, Recipient | OBSERVED |
| Operational wallet | `gas_address`, `nativeAmount`, `tokenAmount`, exportable private key | OBSERVED; server-side key storage format UNKNOWN |
| Internal wallet / fee ledger | balance, USDT-BEP20 deposit address, `total_unpaid_fees`, `total_paid_fees`, `pay-fees`; adjacent enum PENDING/DISAPPROVED/APPROVED/CANCELED | OBSERVED; fee composition UNKNOWN |
| Package / subscription | `duration_days`, `fees` %, `tnx_limit`, `daily_tnx_limit`, `app_count`; `transaction_used` / `transaction_limit`, `expiry`; purchase rows with `invoice_id` (monospace), status 0 Expired / 1 Active / 2 Canceled | OBSERVED; "transaction" unit UNKNOWN |
| KYC record | step statuses, document types, DataURL uploads | OBSERVED; vendor absent → manual review INFERRED |
| Webhook config | one `callback_url` per app | OBSERVED; events/signing/retries UNKNOWN |
| Wallet-product account | server list `cryptosafelockwallet/accounts`; client HD paths `m/44'/60'/0'/0/0`, `m/44'/195'/0'/0/0` | OBSERVED machinery; key custody UNKNOWN |
| Payer / customer | — nothing; no payer entity or KYC anywhere in the dashboard | Absent by design (FACT-as-statement "no KYC friction at checkout") |

State machines (statuses OBSERVED; transitions INFERRED from code order; dotted = uncertain):

```mermaid
flowchart LR
    D0["0 Pending (E1)"] --> D2["2 Queued for Verification (E1)"]
    D2 --> D3["3 Hash Verified - Awaiting Gas (E1)"]
    D3 --> D4["4 Gas Transferred - Awaiting Collect (E1)"]
    D4 --> D1["1 Completed (E1)"]
    D2 -.-> D5["5 Failed (E1)"]
    D3 -.-> D5
    D4 -.-> D5
```

```mermaid
flowchart LR
    T0["0 Pending (E2)"] --> TQ["2 Queued for Verification (E2)"]
    TQ --> TP["3 Processing Transfer (E2)"]
    TP -.->|"TRON only"| TE["4 Energy Transferred (E2)"]
    TE -.-> TA["5 Awaiting Blockchain Confirmation (E2)"]
    TP --> TA
    TA --> TC["1 Completed (E2)"]
    TQ -.-> TU["6 Unsuccessful (E2)"]
    TP -.-> TU
    TA -.-> TU
    T0 -.-> TX["7 Cancelled (E2)"]
    TQ -.-> TX
```

The "Queued for Verification" state on **outbound** sends means the platform can hold or decline transfers — custody-relevant (Agent 4 §7.2). IDs/precision: `invoice_id` opaque; display precision 2 dp (prices/fee-%), 4 dp (fees/balances), 6 dp (operational-wallet balances); token-decimal handling (6- vs 18-decimal USDT variants) UNKNOWN — engineering risk flagged by Agent 5.

## 8. API & integration surface

(Condensed from Agent 3.)

- **Docs: none exist publicly.** docs./api./developer(s).cryptrum.com = NXDOMAIN; /docs, /api, /developers = soft-404; zero docs/swagger/postman/openapi strings in the Bundle; no docs URL in the dashboard code itself → docs are delivered out-of-band after signup **or do not exist** (OBSERVED + UNKNOWN). The predecessor CSL PDF advertised "complete documentation and API support" (per Agent 3, citing the Wayback PDF; adjudication C6 — PDF quotes carried on Agent 3's authority, corroborated in substance by the archived CSL homepage).
- **Dashboard API (OBSERVED, Bundle):** base `https://admin.cryptrum.com/api`; Bearer `authToken`; two-step `/pre-login` → `/login`; re-auth enum mpin (4-digit), otp (6-digit), authenticator (TOTP); staff `POST /login-as-user` (impersonation). Endpoint namespaces: account/auth (register, verify-email, resendotp, forget-password, change-2fa/-password/-mpin, upload-kyc, dashboard, balance…), **`cryptosafelock/`** (get-apps, create-app, update-app, app-details, generate-apikey, regenerate-secret, token-list, revoke-token, update-permissions, available-token-permission, available-payment-methods, use-payment-method, update-payment-method, fetch-balance, fees-overview, pay-fees, daily-transactions, packages, purchase, subscription-list, cancel-subscription, **export-operation-wallet**), `cryptosafelockwallet/accounts`.
- **Credentials (OBSERVED):** per-app `public_key` + regenerable `app_secret`; separate one-time-shown API keys with revocable permission scopes; optional IP allowlist. Server-to-server auth headers/signing: UNKNOWN.
- **Webhooks:** exactly one required `callback_url` per app (placeholder `https://yourproject.com/webhook`); **events, signature, retries, payload: UNKNOWN** — no docs and no plugin source anywhere to read an IPN handler from.
- **SDKs/plugins/apps: complete zero (OBSERVED absence)** across WordPress.org, npm, PyPI, Packagist, RubyGems, NuGet, Docker Hub, GitHub, Postman, Shopify App Store, OpenCart, PrestaShop (403 → search fallback), WHMCS, Adobe/Magento (406 → fallback), CS-Cart, Ecwid, Apple App Store, Google Play — despite the site claiming "drop in a plugin for WordPress, WooCommerce, Shopify" (MARKETING CLAIM, contradicted by marketplace zeros).
- **No sandbox/test mode** in the dashboard code (only library-internal testnet tables) — OBSERVED absence.
- **`cryptosafelock` finding:** every gateway endpoint namespaced after cryptosafelock.com (now "Account Suspended"), whose archived materials describe the identical feature set sold as **self-hosted software with merchant-held keys** → Cryptrum = hosted deployment/rebrand (INFERRED; §5.2). Single-tenant-per-merchant vs multi-tenant deployment: UNKNOWN.

## 9. Blockchain coverage & confirmation policy

(Condensed from Agent 5.)

**Marketed vs wired:** site lists 10 currencies ("Network : Mainnet" on every card) and "10+ blockchains"; the Bundle hardcodes exactly **7 networks**. Per-chain token lists are served at runtime (`available-payment-methods`) → true matrix UNKNOWN. No confirmation counts, payment windows, expiry, or under/over-payment rules are published anywhere (OBSERVED absence; "real time" wording = MARKETING CLAIM).

| Chain (wired in app) | chainId → gas symbol (Bundle, OBSERVED) | Explorer (Bundle) | Confirmation policy | Freshness / notes |
|---|---|---|---|---|
| Ethereum | 1 → ETH | etherscan.io (`http://` typo) | **UNKNOWN** (Cryptrum); chain finality ~2 epochs ≈ 13 min (ethereum.org, per Agent 5) | Sweep-per-payment marginal at L1 fees (INFERRED §12) |
| BNB Smart Chain | 56 → BNB | bscscan.com | UNKNOWN; ~0.45 s blocks (docs.bnbchain.org) | Cryptrum's own fee rail is USDT-**BEP20** (OBSERVED); site still says "Binance Coin" (stale branding) |
| Polygon PoS | 137 → **POL** | polygonscan.com | UNKNOWN; milestones give 2–5 s finality (docs.polygon.technology) | **POL naming current — the one freshness pass** |
| Arbitrum One | 42161 → ETH | arbiscan.io | UNKNOWN; sequencer soft-conf → L1 finality ~13 min + batch (docs.arbitrum.io) | — |
| OP Mainnet | 10 → ETH | optimistic.etherscan.io | UNKNOWN; unsafe/safe/finalized ≈ 15–30 min (docs.optimism.io) | Same OP-stack path as Arbitrum |
| Fantom Opera | 250 → FTM | explorer.fantom.network (alive) | UNKNOWN; aBFT seconds | **~21 months stale**: Sonic launched 2024-12-18, zero "Sonic" mentions anywhere (docs.soniclabs.com) |
| TRON | 728126428 → TRX | tronscan.io | UNKNOWN; solidified ≈ 19/27 SRs ≈ ~54–57 s (tronprotocol docs) | Explicit **"Energy Transferred"** pipeline state (OBSERVED); energy has no free quota — stake/delegate or burn TRX (developers.tron.network) |
| Avalanche | — **not in Bundle** | none | — | Marketed (AVAX card) but not wired (OBSERVED mismatch) |
| Core | — not in Bundle | none | — | Marketed with **wrong ticker "COR"** (Core docs: CORE) |
| BTC / USDC | — prose mentions only | none | — | "Bitcoin, Ethereum and more" / "From USDT and USDC to… BTC" — aspirational copy, no support observed |

**Address families:** only EVM (`0x`+40hex) and TRON (`T`+33base58) regexes exist in the app (OBSERVED, E6) — coverage is one EVM code path + one TRON path. Derivation planes shipped client-side (wallet product): `m/44'/60'` and `m/44'/195'` (OBSERVED); server-side scheme UNKNOWN. Gas floats implied per chain: ETH ×3 (L1/Arb/OP), BNB, POL, FTM, TRX (+staking for energy) — merchant-funded via `gas_address` (INFERRED from E3+E18).

## 10. Security & compliance posture

(Condensed from Agent 6.)

| Area | Finding | Label / source |
|---|---|---|
| ToS / Privacy | **Neither exists** — footer links soft-404; no Wayback capture ever; registration checkbox "I accept the Terms & Conditions" links to nothing → users accept unpublished terms while the app collects KYC documents | FACT + OBSERVED — cryptrum.com legal URLs; Bundle |
| AML / sanctions / CTF | No statement, program, screening vendor, or sanctioned-jurisdiction language anywhere (site or Bundle) | OBSERVED (absence) |
| Payer KYC | "no KYC friction at checkout" (FACT-as-statement); testimonial "customers don't need to go through KYC" (MARKETING CLAIM) | /product/crypto-payment-gateway; homepage |
| Merchant KYC | In-app module: multi-step personal info + document upload, status flags; **no IDV vendor SDK** → manual in-house review | OBSERVED + INFERRED — Bundle |
| 2FA | Email OTP + authenticator TOTP implemented; MPIN step-up on sensitive actions | OBSERVED — Bundle |
| 2FA QR | TOTP provisioning QR via **quickchart.io** — enrollment secret leaves Cryptrum's domain in a URL | OBSERVED — Bundle env |
| Session | `authToken` in a JS-readable cookie (not HttpOnly-only) | OBSERVED — Bundle |
| Client crypto | Hardcoded static "secret" constant shipped in the public bundle **directly keys the app's AES encrypt/decrypt helpers** (`AES.encrypt(e, <constant>)`, crypto-js) — anything it protects is decryptable by anyone | OBSERVED — Bundle (C10; helper linkage re-verified by Agent 8, V6) |
| RBAC | Marketed ("multiple account access") but **no team/role UI exists**; only per-app API-token permission scopes | MARKETING CLAIM + OBSERVED — Bundle |
| Key management | No HSM/MPC/multisig/vendor named anywhere; only "Encrypted key storage" marketing | OBSERVED (absence) |
| Audits / bug bounty | No SOC 2 / ISO 27001 / PCI / pentest claim; no security page; no security.txt (app shell returned) | OBSERVED (absence) |
| Fraud prevention | Defined on-site as 2FA + multiple addresses + "defense-grade encryption" — i.e., account security, no risk engine; no screening vendor in Bundle | MARKETING CLAIM + OBSERVED (absence) |
| Staff impersonation | `POST /login-as-user` ships in the app; no disclosure/consent language anywhere | OBSERVED — Bundle |
| Ops hygiene | Marketing pages embed `p11.cryptrum.com/_ignition/health-check` (Laravel debug tooling on a sister app) as a stylesheet; admin surface co-hosted; togel-spam on p1/mt5; 3× DMARC p=none | OBSERVED — Agent 1 §11 / Agent 6 §10.4 |

**Malaysian classification questions (Agent 6 §10.6 — classification questions, not legal conclusions):** (a) gateway — whether platform-keyed routing of payer funds amounts to SC-regulated *safekeeping* (DAC category) or unregulated conveyance; (b) wallet — "non-custodial" marketing vs cloud "Encrypted key storage": if platform-held, DAC registration is exactly the category in question (SC digital-assets framework, Prescription Order 2019); DAC-list membership UNKNOWN (list fetch failed); (c) swap — hosted BNB/ETH/USDT/POL/TRX conversion prima facie resembles RMO-DAX-regulated activity; SC publishes a closed list of 5 registered operators, Cryptrum not among them (FACT); (d) card — payment instrument = BNM domain; issuer of record and jurisdiction UNKNOWN; Labuan structures are a known alternative route (whether used: UNKNOWN). Cross-cutting: no AML/CFT program statement anywhere while marketing payer anonymity and iGaming verticals.

## 11. Reliability & scale signals

(Condensed from Agent 1 §11.)

- Claims: "99.99% historical uptime", "zero downtime", "100+ countries", "99.99% satisfaction" — all MARKETING CLAIM, none evidenced.
- Counter-signals (OBSERVED): **no status page** (status.cryptrum.com NXDOMAIN, no SLA link); **no merchant count, volume figure, or named customer anywhere**; testimonials unattributed; no third-party reviews found (Trustpilot/G2/Reddit zero); product ~14 months old (first app-host Wayback captures 2025-07-13 /login+/register and 2025-08-04 root; /register re-captured 2026-01-25 and 2026-04-22 with differing digests — V1); SPA shell last built 2026-05-21; legal pages 404; sitemap advertises dead routes; togel-spam on two subdomains; 3 conflicting DMARC records (p=none); time()-based cache busters on admin assets; domain renewed year-to-year, **expiring 2026-11-01**.
- Net assessment (INFERRED, Agent 1): template marketing without measurable backing; scale signals consistent with a very early-stage product with few or no significant production merchants.

---

## 12. Build-equivalent specification

**Framing.** Everything below is Agent 7's engineering synthesis for the operator's own gateway. "Cryptrum does X per §N" statements carry the labels established above; **all effort figures are Agent 7's estimates for a competent 1–3 person team (elapsed engineering weeks for one primary builder per row, MVP quality with tests), not evidence**. Regulatory notes are triggers to check with counsel, not advice.

| Capability | Components required | Stack options | Third-party dependencies | Effort (est.) | Regulatory trigger |
|---|---|---|---|---|---|
| **Multi-EVM + TRON payment detection** (Cryptrum: server-side, method UNKNOWN; statuses E1; 7 chains §9) | Per-family watcher services (one EVM path via `eth_getLogs` on Transfer topics + native-coin scan; one TRON path via block/event polling and solidified reads); reorg-safe cursors (`safe`/`finalized` tags); address watch-set; per-chain confirmation policy engine (provisional vs final credit); dual-provider failover | TypeScript/Node (viem or ethers v6) or Go (go-ethereum); tronweb/TronGrid SDK; Postgres for cursors/events; Redis + BullMQ (Node) or asynq (Go) | 2 managed RPC vendors per chain (QuickNode/Alchemy/Ankr/dRPC/PublicNode); TronGrid API key | 6–9 wk (4–6 EVM incl. reorg handling + 2–3 TRON) | None by itself |
| **Per-payer deposit address generation** (Cryptrum: server-side issuance, scheme UNKNOWN; per-payer contract E16) | Key service issuing BIP-32/44 children on two planes (coin 60 → same address on all EVM chains; coin 195 → TRON); address↔payment binding with expiry + reuse policy; **key vault** (envelope-encrypted under KMS, or derive-on-HSM); alternative mode: merchant-supplied **xpub, watch-only** (H2 — the design Cryptrum rejected) | ethers/viem HDNode or Go BIP-32 lib; isolated signer microservice with allow-listed operations; audit log | AWS KMS/CloudHSM, GCP KMS, or HashiCorp Vault | 2–4 wk (+1 wk xpub mode) | Platform-held keys = custody/safekeeping (e.g., SC Malaysia DAC category per §10); xpub watch-only mode largely avoids it |
| **Sweep / forwarding with merchant-paid gas** (Cryptrum H1b: gas-then-collect two-wallet design, E1/E3; direct-sweep alternative open, §5.3) | Gas top-up worker (fund deposit address from a gas wallet; EIP-1559 estimation; nonce manager); sweep worker (token transfer out; `collect_txid` bookkeeping); TRON **energy manager** (staked TRX pool + just-in-time delegation, fallback burn); stuck-tx/retry/bump logic; per-merchant gas-float accounting with low-balance alerts; L1 policy: sweep thresholds/batching. **Option A (H1b two-wallet):** per-merchant operational wallet the merchant funds — observed at Cryptrum; isolates float per merchant, but adds a custody dwell and a second hop. **Option B (direct sweep):** deposit → merchant `collect_address` in one hop, gas fronted by an operator wallet and re-billed — fewer hops, shorter dwell, closer to the "direct settlement" promise; recommended | Same worker stack as detection; deterministic state machine mirroring E1/E2-style enums (they are a sound design worth adapting) | RPC vendors; optional TRON energy-rental markets | 4–6 wk incl. TRON energy + nonce management | Transient control of funds = custodial moment under control-based tests, whichever option; document it honestly |
| **Payment links / invoices / POS** (Cryptrum: marketed, "UPCOMING", no checkout surface observed §2) | Payment-intent API; hosted checkout page (payer-facing, per-payment address + amount + countdown); fiat→crypto quoting with quote validity + under/over-payment rules; invoice objects (line items, due dates, reminders); POS = mobile-friendly checkout + **locally rendered** QR | Next.js/Remix checkout on its own host (pay.example.com); server-driven state; no wallet-connect needed for MVP | Price feed (CoinGecko/exchange API) | 3–5 wk | None extra |
| **Mass payouts / batching** (Cryptrum: marketed 1000+, not shipped §6c) | CSV/API batch intake + validation (address checksums per family); batch + per-item state machines; maker-checker approval; server-side signer w/ rate limiting; TRON energy budgeting; per-item webhooks + exportable reports | Reuse send pipeline from sweeps; idempotent batch items keyed by client reference | — | 3–4 wk | Payouts from platform-held wallets deepen the custody/money-transmission analysis |
| **Webhooks** (Cryptrum: one `callback_url`, contract UNKNOWN E26 — design ours from scratch) | Event catalog: `payment.created`, `payment.detected`, `payment.confirmed`, `payment.completed`, `payment.underpaid`, `payment.overpaid`, `payment.expired`, `payment.failed`, `payout.created/sent/confirmed/failed`, `batch.completed`. Delivery: HMAC-SHA256 over raw body with per-endpoint secret; headers `Webhook-Id` (ULID), `Webhook-Timestamp`, `Webhook-Signature: v1=<hex>`; ±5 min replay tolerance; retries with exponential backoff + jitter (1m, 5m, 30m, 2h, 6h, 24h → dead-letter ~3 days) and dashboard redelivery; consumer dedupe on event id; multiple endpoints per app (vs Cryptrum's single URL); `Idempotency-Key` support on inbound API | Outbox pattern (Postgres) + queue worker; signed-secret rotation | — | 1–2 wk | None |
| **Merchant dashboard, roles + 2FA** (Cryptrum: TOTP/OTP/MPIN OBSERVED; RBAC marketed, absent §10) | AuthN: TOTP + email OTP (+ passkeys); **HttpOnly, SameSite session cookies** (not JS-readable tokens); real RBAC (owner/admin/finance/developer/viewer); audit log; support "view-as" that is consented, banner-disclosed, and logged (vs silent `/login-as-user`); step-up re-auth on payout-address changes (adopt Cryptrum's MPIN pattern, E6) | Next.js + server sessions; or Laravel/Rails if team prefers; local QR for TOTP enrollment | IDV vendor for merchant KYB/KYC (Sumsub/Onfido/Veriff class) instead of manual review | 4–6 wk | Merchant KYB obligations follow from licensing posture |
| **Subscription billing + transaction-limit metering** (Cryptrum: `duration_days`/`daily_tnx_limit`/`tnx_limit`/`fees`%/`app_count`, overage 0.5–1%, 2% PAYG, fee debt debited from custodial balance §3) | Plan catalog; **defined metering unit** (recommend: one settled inbound payment; publish the definition — Cryptrum's is UNKNOWN); atomic daily counters (Redis + durable rollup); overage accrual ledger; collection: invoice (fiat/stablecoin) or prepaid credits — avoid holding a custodial balance if non-custody is the brand; dunning + suspension; proration | Postgres ledger tables (double-entry for fees); Stripe Billing if fiat subscriptions acceptable | Optional PSP (Stripe) or stablecoin invoicing | 2–3 wk | Collecting fees **in crypto into a pooled wallet** recreates a custodial ledger — exactly where Cryptrum's non-custody story breaks (§13.1) |
| **E-commerce plugins** (Cryptrum: claimed for WordPress/WooCommerce/Shopify; zero exist on any registry §8) | WooCommerce payment-gateway plugin (PHP: settings, order → payment intent, webhook → order status); Shopify: hosted-payments app (OAuth app + payments-app API, store review); publish source (the absence of published plugin code is why Cryptrum's IPN contract is unknowable — being open here is a trust asset) | PHP for Woo; Node/Remix for Shopify app | WordPress.org + Shopify partner accounts | Woo 2–3 wk; Shopify 3–4 wk + review latency | Marketplace terms |
| **Swap module** (Cryptrum: marketed, not shipped; venue UNKNOWN; L1 internal-book best fit at moderate-low confidence §6d) | Quote engine (rate source + explicit spread/slippage display); execution via **external licensed venue/aggregator API** for MVP (quote-then-execute); settlement to merchant wallet; reconciliation; disclose spread — silence is the Cryptrum anti-pattern (E4-swap) | Integrate an instant-exchange/aggregator API; defer any internal principal book (it is a treasury/market-making business, not a feature) | Swap API partner; price feeds | 3–6 wk integration | Operating swaps as principal/broker = exchange activity (SC RMO-DAX class in MY; VASP elsewhere). Partner-executed + disclosed reduces, does not remove, the question |
| **Card module** (Cryptrum: marketed, no issuer/network named, no code shipped §6e) | **Flag: a separate licensed business, not a gateway feature.** Program manager role only: issuer-processor/BaaS partner + BIN sponsor bank; cardholder KYC (network-mandated — contradicts any "no KYC" pitch); JIT crypto→fiat funding leg via licensed liquidity partner; PCI scope minimized via processor-hosted PAN | Issuer-processor APIs (Marqeta/Lithic/Stripe Issuing class, region-dependent) | Issuer-processor, BIN sponsor, FX/liquidity partner | 8–12 wk integration **after** contracts; partner + compliance lead time realistically 6–12 months | Card issuance = regulated payment instrument (BNM domain in MY); program jurisdiction set by issuer of record |
| **Non-custodial wallet product** (Cryptrum: client HD machinery shipped but server-registered accounts + static AES constant; custody UNKNOWN-to-doubtful §5/§10) | If offered at all: keys generated and held **client-side only**; encrypted backup under a user passphrase with a real KDF (scrypt/argon2), never a build-time constant; server stores nothing that can spend; WalletConnect for dapp use; clearly separate from gateway custody plane | ethers/viem + tronweb in-app; platform-free signing | — | 6–10 wk | Genuinely non-custodial software generally avoids custody registration (jurisdiction-dependent); the moment a server can reconstruct keys, see DAC trigger above |
| **Cross-cutting platform** (docs, sandbox, ops — all absent at Cryptrum §8/§11) | Public OpenAPI docs from day one; **sandbox mode on testnets** (Sepolia, BSC testnet, Amoy, TRON Nile) — Cryptrum ships none; status page; structured logging + Sentry; ToS/privacy/AUP published **before** onboarding anyone (Cryptrum's gap §10) | Mintlify/Redocly docs; Instatus/BetterStack status page | — | 4–6 wk spread across build | ToS/privacy are table stakes once KYC data is collected (PDPA/GDPR exposure) |

**Reference architecture (Agent 7 recommendation).** For a 1–3 person team: a **TypeScript monorepo** — Postgres (single source of truth, double-entry ledger tables for fees/balances), Redis + BullMQ workers for watchers/sweeps/webhooks, viem + tronweb behind a thin chain-abstraction layer with two managed RPC vendors per chain, an **isolated signer service** holding envelope-encrypted keys in KMS (only pre-authorized operation types; no "export private key over the API" endpoint, ever — offer merchant-xpub watch-only mode as the non-custodial tier instead), a Next.js merchant dashboard with HttpOnly sessions + TOTP, a separate payer-facing checkout host, OpenAPI-first server-to-server API (`api.` host, versioned, idempotency keys), and testnet sandbox from day one. Deviate from Cryptrum's observed choices deliberately: **no PHP/Laravel monolith doubling as staff panel + API origin on one host** (blast-radius and observed hygiene issues §10–§11); **no CRA SPA with baked-in secrets** (build-time constants shipped publicly, E13); **no gated/absent docs** (their docs vacuum is why integrators can't trust the claimed plugin story); **no third-party QR for TOTP secrets**; **local QR everywhere**; publish plugin source. Keep from Cryptrum what §13 says to adopt. Indicative MVP (detection + addresses + direct sweep + checkout/links + webhooks + dashboard + billing + WooCommerce + docs/sandbox): **~2 engineers × 5–7 months** (Agent 7 estimate).

## 13. Adopt / Adapt / Avoid

| Verdict | Pattern (evidence) | Reason |
|---|---|---|
| **Adopt** | Per-payer deposit addresses (E16; predecessor E20) | Clean payment attribution without payer KYC friction; industry-standard; works on EVM+TRON with two derivation planes |
| **Adopt** | Direct-to-merchant settlement as the product promise (E15), implemented as short-dwell direct sweep | The pitch is genuinely differentiating vs omnibus custodians; build it so the promise is *true* (minimize dwell, publish the flow) |
| **Adopt** | Permission-scoped, revocable, one-time-shown API tokens + optional IP allowlist (E10) | Better than single-secret designs; cheap to build; real security value |
| **Adopt** | Step-up re-auth (MPIN/OTP/TOTP) on payout-address changes (E6) | Precisely the right control on the highest-value mutation |
| **Adopt** | Explicit pipeline state machines with numeric enums + human labels (E1/E2), incl. an explicit TRON energy-provisioning state | Operationally honest design; makes support and reconciliation tractable; TRON's resource model deserves a first-class state |
| **Adopt** | Chain scoping: one EVM code path + TRON, cheap rails first (§9) | Matches small-team capacity; Cryptrum's set minus Fantom, plus chains your merchants ask for |
| **Adapt** | Subscription pricing (§3) | See §13.1 — keep the idea, fix the honesty and the metering unit |
| **Adapt** | Daily count-based metering (`daily_tnx_limit`, E25) | Volatility-proof and simple, but define the unit publicly, add per-tx value context for abuse control, and state rollover/proration rules (all UNKNOWN at Cryptrum) |
| **Adapt** | Fee accrual + "pay fees" (E8) | Accrual ledger is right; collection from a **custodial pooled crypto balance** is not — invoice in fiat/stablecoin or use prepaid credits |
| **Adapt** | Merchant-funded gas via visible per-merchant float (E3) | Keeping gas volatility off the operator's book is smart; make funding UX explicit with alerts, or front gas and re-bill at cost |
| **Adapt** | In-app merchant KYC (§10) | Keep in-app flow; replace inferred-manual review with an IDV vendor + screening; publish the policy |
| **Adapt** | Single webhook URL per app (E10) | Upgrade to multiple endpoints, signed events, retries, redelivery (§12 contract) |
| **Adapt** | Support impersonation (`/login-as-user`, E28) | Legitimate support need; ship it as consented, disclosed, audited "view-as" — never silent takeover |
| **Avoid** | Shipping secrets in bundles (`REACT_APP_SECRET_KEY`, E13/C10) | Client-held constants are public; anything they encrypt is plaintext; signals broader key-management immaturity |
| **Avoid** | Third-party QR for TOTP secrets (quickchart.io, E13) | Sends 2FA enrollment secrets to an external service via URL; QR is trivially rendered locally |
| **Avoid** | Plaintext private-key export over the API (E5) | Even 2FA-gated, the server proves it holds spendable keys and moves them over the wire; if you must offer key hand-off, do client-side derivation or encrypted export under a merchant-held passphrase, with rotation |
| **Avoid** | Collecting KYC with no ToS/privacy policy (§10) | Contractual and PDPA/GDPR exposure; also a trust-killer any diligent merchant will spot in minutes |
| **Avoid** | Marketing features that don't exist (plugins/links/POS/payouts/swap/card, §2/§8) | Every claimed-but-absent feature is a diligence landmine; the plugin claim is directly falsifiable on public registries |
| **Avoid** | **"Non-custodial" branding over platform-held keys (E17 vs §5)** | Dual liability: (a) trust — the bundle publicly contradicts the branding; (b) regulatory — control-based custody tests and, in Malaysia, the SC's DAC/safekeeping category attach to *what you do*, not what you market; mislabeled custody is worse than disclosed custody |
| **Avoid** | JS-readable auth-token cookies; API + staff panel + marketing co-hosted; debug endpoints referenced in production HTML; 3× DMARC p=none (§10–§11) | Basic hardening hygiene; each observed at Cryptrum |
| **Avoid** | No sandbox, no status page, 99.99% claims with no SLA (§8/§11) | Integrators need test mode; uptime claims without a status page invert trust |
| **Avoid** | Stale chain curation (COR ticker, Fantom sans Sonic, marketed-but-unwired AVAX/Core, §9) | Coverage pages must be generated from the live payment-method table, not hand-maintained marketing |

### 13.1 Subscription-instead-of-commission — honest assessment (required subsection)

**The economics (from published numbers, §3).** Against a 1% commission competitor, Basic ($499/yr, 20 tx/day) wins above ~$50k/yr of volume; Business Plus ($2999/yr) wins above ~$300k (vs 1%) to ~$600k (vs 0.5%). But Cryptrum is **not commission-free in practice**: the no-subscription entry is **2% per transaction**, every tier carries **0.5–1% overage** beyond a *daily count* cap (150/day max published), and each package embeds a `fees` percentage field in the app schema (E25). The honest description is **commission-capped**: merchants prepay a floor and revert to percentage pricing exactly when they grow. That is still a sellable proposition (predictable costs for mid-size merchants; the operator gets prepaid annual cash and volatility-free revenue) — but market it as a cap, not as "zero".

**Metering design options (Agent 7 recommendation).** (a) *Count-based daily* (Cryptrum): trivial to meter, immune to token prices, blind to ticket size — a 20/day cap is generous for real estate, useless for F&B; (b) *value-based*: fairer but reintroduces fiat-conversion disputes and volatility; (c) *hybrid*: count-based tiers with a per-transaction value ceiling (e.g., ≤$5k/tx inside the plan; above → small bp fee). Whatever the choice, **publish the unit** (per settled inbound payment? per payout leg? do swaps count?) — Cryptrum leaves this UNKNOWN, which invites disputes.

**Abuse risk of flat tiers.** A fixed yearly fee with unmetered *value* makes the gateway attractive precisely to flow that wants volume without percentage friction — high-risk verticals Cryptrum openly courts (iGaming, §2) — and a no-payer-KYC, flat-cost pipe with mass payouts is a laundering-shaped product absent controls. Mitigations: per-tx and rolling value caps per tier, mandatory KYB, screening on deposit addresses and payout destinations, and an AUP (all absent from Cryptrum's public surface, §10).

**The key tension with non-custody.** A subscription/fee model requires the platform to *collect* money. A truly non-custodial gateway never touches the flow, so it cannot deduct at source — it must invoice (fiat/PSP), require prepaid credits, or skim on-chain (fee-splitter contracts). Cryptrum's solution is a **custodial USDT-BEP20 ledger wallet** that credits top-ups and debits accrued fees (E8/E9) — the platform that markets "no intermediary holding your funds" operates an intermediary balance for its own fees, complete with a "mis-sent funds are forfeited" disclaimer and no ToS. **Recommendation:** if non-custody is the brand, collect subscriptions via fiat PSP or stablecoin invoices to an address per invoice (not a pooled credited balance); if a balance is operationally necessary, disclose it as custodial and scope it to fees only. Alternatively, drop the purity claim and run disclosed short-dwell custody with a subscription cap — architecture and marketing then agree, which is the real lesson of this analysis.

## 14. Unknowns & follow-ups

**Consolidated UNKNOWNs (every open question from Agents 1–6):**

1. Server-to-server payment API: endpoints, payloads, auth headers/signing, idempotency, rate limits, pagination, error catalog (E26).
2. Webhook contract: events, signature scheme, retry policy, payload shape (E26).
3. Per-chain confirmation depths; payment expiry window; under/over-payment and refund handling; reorg policy (§9).
4. Server-side RPC/node vendor(s) (§4).
5. Deposit-address derivation scheme (HD vs per-address DB keys); address reuse policy; operation-wallet key storage format (§5.4).
6. Two-hop vs direct sweep destination (H1b's ~65% clause — resolvable only by on-chain tracing of a live payment).
7. Payer-facing checkout host ("hosted payment URL" marketed; never observed).
8. Card program: issuer of record, BIN sponsor, network, processor, cardholder KYC, fee schedule (§6e).
9. Swap module: liquidity venue, rate source, spread (§6d).
10. Legal entity: SSM record for any Malaysian "Cryptrum" entity; relationship contract between Cryptrum and ITSpectrum; Malaysian DAC-list membership (list fetch failed — UNKNOWN, not confirmed-absent).
11. Subscription purchase funding path (adjudication C7: custodial-balance debit plausible, not string-evidenced); whether the fee ledger recovers gas, overage %, or both; currency of plan prices; metering unit; rollover/proration; gas at cost vs marked up.
12. Whether AVAX/CORE (and any assets beyond the wired 7 chains) exist server-side in `available-payment-methods`.
13. Single-tenant-per-merchant vs multi-tenant deployment of the CSL codebase (§8).
14. Database engine; queue technology; origin hosting behind Cloudflare.
15. RBAC/sub-accounts server-side (marketed, absent from app); mobile/POS apps (none found); sandbox (none found); purpose of the 2025 `ws.cryptrum.com` cert (host has no DNS today); whether the wallet-product keys stay client-side; KYC review process (manual INFERRED); whether payout leg is automatic or merchant-triggered.

**Operator actions (concrete, ordered):**

1. **Register a merchant account** (human decision, per brief §A3.3) and export everything post-signup: API docs (if any), webhook contract via a request-bin endpoint, deposit-address format across payments (HD pattern test), sandbox existence, ToS text presented in-app.
2. **Run one small live payment per chain and trace it on-chain** — this single test resolves falsifiers 1–4 (§5.2): H1b two-hop vs direct sweep, omnibus vs per-merchant, forwarder vs EOA.
3. **Request a demo** through the site's contact channels; ask directly for issuer/liquidity/RPC partners and the webhook spec.
4. **Paid SSM e-Info lookup** on the Seremban address / "Cryptrum" name to resolve the entity question.
5. **Monitor domain expiry 2026-11-01** (whois re-check early November — a lapse would be a strong operational signal).
6. **Re-run the bundle diff** after the next app deploy (watch `last-modified` on app.cryptrum.com; current shell 2026-05-21) — new routes would reveal payment links/POS/swap/card going live.
7. Re-attempt the SC **DAC list** fetch; check BNM/SC alert lists interactively.
8. Monitor cryptosafelock.com (currently "Account Suspended") and the Justia "Acosta, Steve" trademark lead (Agent 3, unverified) for provenance clarity.
9. **Deferred: OxaPay/Razorpay three-way comparison.** No OxaPay or Razorpay research documents were attached to this run (per the orchestrator's run notes in `00-brief.md`), so the comparison table is deferred to a follow-up run with those inputs.

## 15. Sources

All accessed 2026-09-29 by the citing agent unless a snapshot date is shown. Deduplicated across Agents 1–6; each agent file carries its full per-URL fetch log.

**Official site (cryptrum.com):** `/` (homepage; also `/home` duplicate); `/product/crypto-payment-gateway`; `/product/accept-payment`; `/product/manage-funds`; `/product/crypto-wallet`; `/product/crypto-card`; `/product/crypto-exchange`; `/product/blockchain-solution`; `/features`; `/industry-solution`; `/supported-currencies`; `/company/plans`; `/company/about-us`; `/company/contact-us`; `/blog` + 5 posts (`/ultimate-guide-to-understand-crypto-payment-gateways`, `/top-industries-adopting-crypto-payments-in-2025`, `/evolution-of-payment-gateways-from-traditional-to-crypto`, `/cryptrum-revolutionizing-crypto-transactions-in-2025`, `/how-crypto-payment-gateways-are-transforming-world-s-digital-economy`); `/robots.txt`; `/sitemap.xml`; soft-404s: `/privacy-policy.html`, `/terms-and-conditions.html`, `/terms`, `/privacy`, `/docs`, `/api`, `/developers`, `/notices`, `/events`, `/gallery`, `/blogs`; `/Account/Login`; `/.well-known/security.txt` (app shell).

**Docs:** none exist — `docs.cryptrum.com`, `api.cryptrum.com`, `developer(s).cryptrum.com` NXDOMAIN (Agents 3, 5); no docs path ever archived (Wayback CDX).

**Plugins & code:** zero-result registry checks at api.wordpress.org, registry.npmjs.org, pypi.org, packagist.org, rubygems.org, azuresearch-usnc.nuget.org (NuGet), hub.docker.com, api.github.com, apps.shopify.com, opencart.com, addons.prestashop.com (403), marketplace.whmcs.com, commercemarketplace.adobe.com (406), marketplace.cs-cart.com, ecwid.com, itunes.apple.com, play.google.com (Agent 3). Predecessor code/brand: https://cryptosafelock.com/ (302 → cgi-sys/suspendedpage.cgi, "Account Suspended" — re-verified 2026-09-29); archived homepage https://web.archive.org/web/20250815003545if_/https://cryptosafelock.com/index.html and product PDF …/20250815003439if_/…/Crypto%20SafeLock_V1.0.pdf (snapshot 2025-08-15; PDF text per Agent 3, image-based per Agent 4/C6). Library attribution: https://raw.githubusercontent.com/web3/web3.js/4.x/packages/web3-rpc-providers/src/web3_provider_quicknode.ts (Agent 5).

**Observed (passive infrastructure + public app surfaces):** https://app.cryptrum.com/ (+ /login, /register) and `/static/js/main.568ab1c0.js` (+ `/static/css/main.65cd2168.css`; `.js.map` = SPA fallback, no sourcemap); https://admin.cryptrum.com/ and /api (404); dig A/AAAA/NS/MX/TXT/DMARC for cryptrum.com and subdomains; whois cryptrum.com and 173.248.136.99; openssl s_client (GTS WE1 wildcard); https://crt.sh/?q=%25.cryptrum.com (431 entries; Agent 1 — Agent 6's later attempt rate-limited); dns.google/resolve (NXDOMAIN checks); subdomain GETs (p11 incl. `_ignition/health-check`, design, p1, p2, mt5, vertexfx, p2p, meta, serverless, p12, tracking); Wayback CDX + snapshots for cryptrum.com (incl. 20211227104545 "Coming Soon"), app.cryptrum.com (captures 2025-07-13 → 2026-04-22; the 2025-08-04 root shell used `main.1a017adf.js`), admin (never archived); https://explorer.fantom.network/ liveness.

**Third-party:** https://builtwith.com/cryptrum.com (profile updated 2026-09-26); crunchbase.com/organization/itspectrum-solutions (403; search snippet); in.linkedin.com/company/itspectrum (snippet); https://clutch.co/profile/itspectrum-solutions-private; Naukri/Indeed ITSpectrum listings (snippets); hybridsolutions.com Vast CRM partner page (search result); https://www.issuewire.com/itspectrum-solutions-leads-the-blockchain-revolution-with-innovative-decentralized-solutions-1836613044216130 (PR 2025-07-03); itspectrumsolutions.com/press-release/ (now 404); StreetInsider "Crypto SafeLock Exchange" PR (search-surfaced, not fetched). *Chain-authoritative documentation (Agent 5):* docs.polygon.technology (POL token; milestones), docs.soniclabs.com (migration), docs.coredao.org (CORE token), docs.bnbchain.org (block time), ethereum.org (PoS finality), docs.arbitrum.io (finality-and-reorgs), docs.optimism.io (transaction-finality), tronprotocol.github.io (DPoS solidity), developers.tron.network (resource-model; set-feelimit), avalanche.com.

**Regulatory:** https://www.sc.com.my/regulation/guidelines/recognizedmarkets/list-of-registered-digital-asset-exchanges (list dated 2026-07-20); https://www.sc.com.my/investor-alert-list; https://www.sc.com.my/digital-assets; SC DAC list URL (fetch failed → UNKNOWN); https://www.bnm.gov.my/-/bnm-and-sc-s-joint-response-on-policy-confusion-over-cryptocurrencies-; https://www.labuanfsa.gov.my/areas-of-business/financial-services/digital-financial-services.

---

## Appendix A — Contradictions & resolutions

**Adopted unchanged from Agent 4 §8 (adjudicated there; not re-litigated):**
- **C1** quickchart.io scope: only the **2FA TOTP QR** transits quickchart.io; deposit-address QRs render locally (Agent 5/4 correct; Agent 1's broader reading superseded).
- **C2** `/websocket` is web3.js library code (PublicNode URL builder), **not** a Cryptrum endpoint; the app's only realtime mechanism is 10 s polling.
- **C3** Deposit enum is complete at 0–5 (Agent 5's 2–5 listing extended by Agent 4's full-switch extraction); sends 0–7.
- **C4** Single-send pipeline ships; mass/batch does not — both agents right about different objects.
- **C5** bip39/privateKey string-count deltas were grep case-sensitivity artifacts; presence of the HD machinery stands; no count is load-bearing.
- **C6** CSL PDF text not independently reproducible (image-based PDF); PDF-only quotes carried strictly "per Agent 3"; substance corroborated by the archived CSL homepage.
- **C7** Subscription purchase funding stays **UNKNOWN** (custodial-balance debit plausible; "Confirm Purchase" shows no payment-source string).

**New items found during synthesis (Agent 7):**
- **N1** Explorer lists: Agent 1 §4 lists six explorer hosts (omits arbiscan.io); Agent 5's verbatim `cf` map has seven (incl. arbiscan.io). **Resolution: Agent 5 wins** — it is a verbatim extraction of the bundle's map; Agent 1's row was a non-exhaustive enumeration, not a conflicting claim. §4 uses the 7-host list.
- **N2** Bundled TronWeb version: only Agent 1 gave "4.7.1" (`const C2="4.7.1"` beside the TronWeb class); Agents 4/5 note a bundled copy without version. No conflict; Agent 8 re-verified the `const C2="4.7.1"` string in the bundle this run (V6).
- **N3** Card types: homepage teaser says "Instant virtual cards" (Agent 2) while the card page claims "virtual and physical" (Agent 6 K1). Not an inter-agent conflict — a **site self-contradiction** between pages; recorded as such (both FACT-as-statement; card page is the product page of record).
- **N4** SC Investor Alert List strength: Agent 1 labeled it "absence in search" (interactive DB caveat); Agent 6 fetched the page itself (2.46 MB, zero "cryptrum" matches). **Resolution: Agent 6's stronger observation stands**, retaining SC's own caveat that the list is not exhaustive. Agent 8 replicated the fetch (2,465,607 B, 0 matches).

**Agent 8 verification addenda (2026-09-29; full audit in `verification-report.md`):**
- **V1** Wayback first-capture correction: the app host was first captured **2025-07-13** (/login, /register), not 2025-08-04 — that date is the root URL's single capture; /register was re-captured 2026-01-25 and 2026-04-22 with differing digests (consistent with redeploys). §1/§11/§15 corrected; the ~14-month product-age framing is unchanged.
- **V2** Confidence pricing: a strict-conjunction caveat (~55–60% if the two-hop clause is made non-severable) added under the §5.1 table; headline figures unchanged.
- **V3** C7 applied consistently: two sentences (verdict ¶, §5.2) that said "subscriptions/fees run on the custodial ledger" now say the *fee* settlement is observed there while subscription-purchase funding stays UNKNOWN.
- **V4** Diagram hygiene: evidence tags added to 6(b) P3 and 6(c) T1/T2; marketed-only boxes MP/W2 in 6(d) and the INFERRED program-manager box PM in 6(e) are now dashed; the 6(b) caption flags the gas-leg *source* as INFERRED (E3/E4).
- **V5** cryptosafelock.com now answers 302 → `/cgi-sys/suspendedpage.cgi` ("Account Suspended", 7,789 B — the same page Agent 3 logged as a direct 200); substance unchanged.
- **V6** Bundle re-verification upgraded N2 (TronWeb "4.7.1") and established that the shipped `REACT_APP_SECRET_KEY` constant **directly keys** the app's AES helpers (`const nf="21rwf8!…"; rf=e=>AES.encrypt(e,nf)…`) — §10's client-crypto row strengthened from "used with" to "keys".

## Appendix B — KNOWN / INFERRED / MARKETING CLAIM / UNKNOWN summary

**Strongest KNOWN (FACT/OBSERVED):** the merchant app's public bundle leaks the whole operating design — per-app platform-provisioned operational wallets whose **private key the server returns over the API** after 2FA; a deposit pipeline literally staged "Awaiting Gas" → "Awaiting Collect" with `collect_txid`; server-queued outbound sends with a TRON "Energy Transferred" state; merchant-typed EVM/TRON payout addresses; a custodial USDT-BEP20 fee wallet ("will not be credited or refunded"); 7 wired chains; endpoints namespaced `cryptosafelock/` after a suspended self-hosted product by ITSpectrum (Kolkata), which a company PR confirms as Cryptrum's maker; **no ToS/privacy exist**; **no public docs, SDKs, plugins, or mobile apps exist anywhere**; plans are $499–$2999/yr with 20–150/day limits, 0.5–1% overage, 2% PAYG.

**Strongest INFERRED:** custody model **H1b** (~75%; platform key custody ~85–90%; two-hop routing ~65%); Cryptrum = hosted rebrand of Crypto SafeLock; mass payouts would be server-signed; merchant KYC review is manual; the supported-currencies page is static marketing, not generated from the live method table.

**Strongest MARKETING CLAIM (recorded, never promoted):** "non-custodial… Your keys, your assets"; "commission-free"; "decentralized"; "99.99% uptime"; "10+ blockchains"/"300+ cryptocurrencies"; "defense-grade security"; plugins for WordPress/WooCommerce/Shopify; "1000+ payouts at once".

**Strongest UNKNOWN:** the server-to-server payment API and webhook contract; confirmation depths and expiry/refund policy; RPC vendor; derivation scheme; sweep destination (two-hop vs direct); checkout host; card issuer; swap venue/spread; the legal entity and its Malaysian status; how subscriptions are paid; database/queue/hosting internals.

## Appendix C — Success criteria check (Part D)

- **(a) How a payment most likely moves, and who holds keys:** stated with evidence and confidence figures in §5 (H1b), step-by-step in §6(b), keys-per-step in §5.4/§6(a) — payer → platform-keyed deposit address → (≈65%) platform-keyed operational wallet → merchant's own `collect_address`; platform holds keys at every step before the last; falsifiers enumerated. **Met.**
- **(b) Every technology and third-party dependency for an equivalent:** §12's table enumerates components, stack options, and third-party dependencies per capability (RPC vendors, KMS/HSM, TronGrid, IDV, PSP, swap API, issuer-processor/BIN sponsor), plus a concrete reference architecture and effort envelope. **Met** (effort figures flagged as estimates).
- **(c) Which patterns to adopt and why — especially subscription pricing and direct-to-merchant settlement:** §13 table with reasons; §13.1 gives the subscription-vs-commission economics, metering options, abuse risk, and the custody-fee tension, with an explicit recommendation; direct-to-merchant settlement is Adopt-with-conditions (make it true via short-dwell direct sweep). **Met.**
