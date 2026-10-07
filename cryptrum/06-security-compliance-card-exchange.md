# Agent 6 — Security & Compliance Posture (Section 10) + Exchange Module 6(d) + Card Module 6(e)

Run date: 2026-09-29. All Cryptrum pages, the app.cryptrum.com JS bundle, and regulator pages cited below were fetched by this agent during this run (see Fetch Log). Evidence labels per `00-brief.md`. Quotes are ≤15 words each.

---

## SECTION 10 — SECURITY & COMPLIANCE POSTURE

### 10.1 Headline findings

1. **Cryptrum has no publicly accessible Terms of Service and no Privacy Policy.** The site footer links to `/privacy-policy.html` and `/terms-and-conditions.html`; both render a soft-404 — "No content exists at /terms-and-conditions.html" — served with HTTP 200 inside the site's app shell. **FACT** (https://cryptrum.com/terms-and-conditions.html, https://cryptrum.com/privacy-policy.html, 2026-09-29).
2. Obvious variants (`/terms`, `/privacy`, `/terms-and-conditions`, `/privacy-policy`) all return the same soft-404 marker; the sitemap contains **no legal-page URLs**; the Wayback Machine CDX index has **no capture of any terms/privacy URL ever existing** on cryptrum.com. **OBSERVED** (cryptrum.com/sitemap.xml; web.archive.org CDX, 2026-09-29).
3. The registration flow nonetheless requires accepting them: the app bundle contains a checkbox labeled "I accept the Terms & Conditions" **with no hyperlink to any document**. Users contractually accept terms that are not published anywhere. **OBSERVED** (app.cryptrum.com `/static/js/main.568ab1c0.js`, 2026-09-29).
4. **No AML / sanctions / CTF / KYB statement exists anywhere on the fetched public surface** (homepage, 7 product/feature pages, industry page, 5 blog posts, app shell, app bundle). The only compliance-adjacent artifact is an in-app KYC module (see 10.4). **OBSERVED (absence)**.
5. **No security page, no audit/certification claim (no SOC 2 / ISO 27001 / PCI / pentest), no bug bounty, no responsible-disclosure channel, no `/.well-known/security.txt`** (that path returns the generic HTML app shell, not a security.txt). **OBSERVED (absence)** (2026-09-29).
6. Marketing courts high-risk verticals — the official blog says "Ideal for: iGaming, eSports Platforms, Online Casinos, Blockchain Games" and also targets trading exchanges and ICO/IDO launchpads — while publishing **no prohibited-industries list, AUP, or terms** that would govern them. **FACT** (https://cryptrum.com/top-industries-adopting-crypto-payments-in-2025, 2026-09-29).
7. Cryptrum does **not** appear on the SC Malaysia list of Registered Digital Asset Exchanges (list updated 20 July 2026) and produced **no match** on the SC Investor Alert List page fetched this run. **FACT (absence on both regulator pages as fetched 2026-09-29)** — see 10.6 for the classification questions this raises.
8. Client-side security hygiene issues observed in the public app bundle: a hardcoded static key constant (named as a secret; value redacted here) used with CryptoJS AES helpers; 2FA QR provisioning built on a third-party QR-image service; the session auth token read from a JavaScript-accessible cookie. **OBSERVED** (main.568ab1c0.js, 2026-09-29; detail in 10.4).

### 10.2 ToS / Privacy findings table

Because both documents are absent, most contractual topics resolve to UNKNOWN. That absence is itself the finding.

| Topic | What the public record shows (quote) | Label | Source URL | Date |
|---|---|---|---|---|
| ToS existence | Footer link target renders "No content exists at /terms-and-conditions.html"; HTTP 200 soft-404 | FACT | https://cryptrum.com/terms-and-conditions.html | 2026-09-29 |
| Privacy Policy existence | Same soft-404: "No content exists at /privacy-policy.html" | FACT | https://cryptrum.com/privacy-policy.html | 2026-09-29 |
| Alternate paths | `/terms`, `/privacy`, `/terms-and-conditions`, `/privacy-policy` all show the same soft-404 marker | OBSERVED | https://cryptrum.com/terms etc. | 2026-09-29 |
| Ever published? | No terms/privacy URL in sitemap.xml; no Wayback capture of any such URL | OBSERVED | https://cryptrum.com/sitemap.xml; web.archive.org/cdx | 2026-09-29 |
| Acceptance at signup | Register step: "I accept the Terms & Conditions" — checkbox label only, no link | OBSERVED | app.cryptrum.com/static/js/main.568ab1c0.js | 2026-09-29 |
| Custody language | UNKNOWN — no ToS. Closest public language is marketing (see 10.3) | UNKNOWN | — | 2026-09-29 |
| Liability caps / disclaimers | UNKNOWN — no ToS. Only found: in-app deposit popover, wrong-network deposits "will not be credited or refunded" | OBSERVED (app bundle) / else UNKNOWN | main.568ab1c0.js | 2026-09-29 |
| Prohibited industries / uses | UNKNOWN — no ToS/AUP. Contrast: blog courts "iGaming, eSports Platforms, Online Casinos, Blockchain Games" | UNKNOWN + FACT (blog) | /top-industries-adopting-crypto-payments-in-2025 | 2026-09-29 |
| Governing law / jurisdiction / arbitration | UNKNOWN — no ToS. Only signals: Seremban (Malaysia) address + MY/US phone numbers in footer | UNKNOWN | https://cryptrum.com/ | 2026-09-29 |
| Merchant KYC/KYB obligation | No document states one. Gateway page: "Register as a merchant and complete two-factor verification" (2FA framed as the onboarding gate). App bundle contains a KYC module (`/app/kyc`, `status_kyc`, document upload) | FACT (page) + OBSERVED (bundle) | /product/crypto-payment-gateway; main.568ab1c0.js | 2026-09-29 |
| Payer KYC | Gateway page: customers pay "with no KYC friction at checkout" | FACT (site statement) | /product/crypto-payment-gateway | 2026-09-29 |
| AML / sanctions / CTF statements | ABSENT on every fetched page and in the app bundle (no policy, no screening vendor, no sanctioned-jurisdiction language) | OBSERVED (absence) | all fetched pages | 2026-09-29 |
| Data protection (PDPA MY / GDPR) | ABSENT — no privacy policy; no PDPA/GDPR/"personal data" policy text anywhere fetched, while the app collects email, password, profile and KYC documents | OBSERVED (absence) | all fetched pages + bundle | 2026-09-29 |
| Refunds / chargebacks | No policy anywhere. Only the in-app disclaimer: "Deposits sent through other networks (e.g., ERC20, TRC20) will not be credited or refunded" (BEP20-only deposit screen) | OBSERVED | main.568ab1c0.js | 2026-09-29 |
| Account termination / fund freezing powers | UNKNOWN — no ToS to grant or disclaim such powers. (Card page's "freeze and unfreeze cards instantly" is a cardholder spending control, not a platform fund-freeze clause.) | UNKNOWN | /product/crypto-card | 2026-09-29 |

**Compliance read:** a payments platform whose registration flow binds users to unpublished terms, with no privacy policy while collecting KYC documents, is a material governance gap on its own — independent of any regulatory-status question. For the operator's build-equivalent spec: publish ToS/AUP/privacy before onboarding anyone.

### 10.3 Custody-relevant public language (subsection for Agent 4)

No ToS exists, so **there is no contractual custody disclaimer, no "we do not hold funds" clause, and no fund-freeze/termination clause anywhere in public**. The custody question must be answered from marketing wording + app-bundle behavior:

| # | Wording (quote) | Where | Label | Custody implication |
|---|---|---|---|---|
| C1 | "A multi-chain, non-custodial wallet built for businesses" | /product/crypto-wallet | MARKETING CLAIM | Explicit non-custody claim for the wallet product |
| C2 | "Your keys, your assets." | /product/crypto-wallet | MARKETING CLAIM | Same |
| C3 | Heading "Encrypted key storage": "Private keys stay under strong encryption and multi-layered authentication, never exposed to third parties" | /product/crypto-wallet | MARKETING CLAIM | Implies the **platform stores (encrypted) private keys** — in tension with C1/C2. "Never exposed to third parties" reads as platform-side storage, not user-side |
| C4 | Wallet is reachable "24/7 from anywhere through a cloud-hosted architecture" | /product/crypto-wallet | MARKETING CLAIM | Cloud-resident keys/accounts, reinforcing platform-side key storage |
| C5 | "Generate your wallet and lock it down with two-factor authentication" | /product/crypto-wallet | MARKETING CLAIM | 2FA gates *platform access* to the wallet — meaningless for a purely client-held key, meaningful if the platform holds/co-holds keys |
| C6 | "every swap settles straight into your own wallet with no intermediary holding your balance" | /product/crypto-exchange | MARKETING CLAIM | Non-custody claim for the swap leg; but a swap mechanically requires an execution venue holding at least one leg transiently (see 6(d)) |
| C7 | "assign a separate deposit address to each cardholder" | /product/crypto-card | FACT (site statement) | Same per-payer address model as the gateway, extended to cardholders; who controls those addresses is not stated |
| C8 | In-app deposit disclaimer: BEP20-only; wrong-network deposits "will not be credited or refunded" | main.568ab1c0.js | OBSERVED | "Credited" implies a **platform-maintained balance/ledger** for (at minimum) subscription deposits — custodial in practice for that flow, and platform keeps mis-sent funds |
| C9 | App bundle includes ethers.js HD-wallet code paths (`createRandom`/`fromMnemonic`, BIP39 wordlists) and the TRON derivation path `m/44'/195'`; TronWeb 6.1.0 is loaded globally from cdn.jsdelivr.net in the app shell | app.cryptrum.com shell + main.568ab1c0.js | OBSERVED | Client-side wallet **generation** capability exists in the browser app (EVM + TRON). Whether generated keys stay client-side, or are sent/stored server-side "encrypted", is not determinable without login |
| C10 | AES encrypt/decrypt helper functions in the bundle are keyed with a **static constant shipped in the public bundle** (exposed under a "secret key"-named build variable; value redacted here) | main.568ab1c0.js | OBSERVED | If this is (part of) the "encrypted key storage" story, the encryption is obfuscation, not custody protection: every visitor receives the key constant. At minimum it shows weak key-management practice in the client tier |

**Net for Agent 4:** the wallet marketing claims non-custody (C1–C2) while simultaneously describing platform-side encrypted key storage with cloud 24/7 access (C3–C5), the app maintains a credited balance for at least deposit/subscription flows (C8), and the client bundle contains both wallet-generation code (C9) and a hardcoded static encryption key (C10). Public evidence therefore leans toward **platform-managed keys (custodial in practice) presented with non-custodial branding**, with the client-side generation path (C9) as the main countervailing signal. A freezing-powers clause — which would confirm custody — cannot exist publicly because there is no ToS (Section 10.2).

### 10.4 Security posture — claims vs. evidence

| Area | Claim / observation | Label | Source | Date |
|---|---|---|---|---|
| 2FA (claims) | Site-wide: "Cryptrum implements two-factor authentication, multiple deposit addresses, direct client wallet withdrawals" plus "defense-grade security" (FAQ on every page); gateway onboarding requires "two-factor verification"; card: "Every card action is guarded by two-factor authentication" | MARKETING CLAIM / FACT (site statements) | any cryptrum.com page FAQ; /product/crypto-payment-gateway; /product/crypto-card | 2026-09-29 |
| 2FA (evidence) | Bundle implements email OTP ("Enter the OTP sent to your email", 6-digit, 60s resend) and authenticator TOTP ("Enter the Authenticator code"); routes `/app/authentication`, `/app/changepassword`, `/verify-email` | OBSERVED | main.568ab1c0.js | 2026-09-29 |
| 2FA QR provisioning | Build config sets the 2FA QR endpoint to `https://quickchart.io/qr?text=` — TOTP enrollment QR images are generated by a third-party service, i.e. enrollment payload leaves Cryptrum's domain to render the QR | OBSERVED | main.568ab1c0.js (build env block) | 2026-09-29 |
| Session handling | Auth token is read from a cookie via JavaScript (`get("authToken")` with cookie helpers) — i.e. not an HttpOnly-only session model | OBSERVED | main.568ab1c0.js | 2026-09-29 |
| Client-side crypto | Static key constant embedded in the public bundle, used with CryptoJS `AES.encrypt`/`AES.decrypt` helpers (value redacted; named as a secret in build config). Any data protected with it is decryptable by anyone with the bundle | OBSERVED | main.568ab1c0.js | 2026-09-29 |
| RBAC / roles | No team/role/sub-account UI strings found. Only "Edit Permissions" / "Min one permission is required" — consistent with **per-API-app permission scopes** in the create-app flow, not staff RBAC. Marketing mentions "multiple account access" (real-estate blurb) with no mechanism | OBSERVED (bundle) + MARKETING CLAIM | main.568ab1c0.js; /industry-solution | 2026-09-29 |
| Key management (HSM/MPC) | No HSM, MPC, TSS, multisig, or key-management vendor named anywhere. Only "Encrypted key storage" marketing (10.3 C3) | OBSERVED (absence) | all fetched pages | 2026-09-29 |
| Audits / certifications | None claimed anywhere (no SOC 2, ISO 27001, PCI DSS, pentest attestation). Blog "audit" mentions are generic how-to copy, not claims about Cryptrum | OBSERVED (absence) | all fetched pages | 2026-09-29 |
| Bug bounty / disclosure | No bug bounty, no security page, no disclosure policy; `/.well-known/security.txt` returns the HTML app shell (HTTP 200 catch-all), i.e. absent | OBSERVED (absence) | https://cryptrum.com/.well-known/security.txt | 2026-09-29 |
| KYC tooling | In-app KYC: multi-step "Personal Information — Name, address & contact" plus image/document upload (file-picker reading DataURL), `status_kyc` flag, progress ring UI. **No IDV vendor** (Sumsub/Onfido/Veriff/Jumio etc. absent from bundle) → manual, in-house review implied | OBSERVED + INFERRED (manual review — not publicly disclosed; inferred from absence of any IDV vendor SDK/endpoint in the public bundle) | main.568ab1c0.js | 2026-09-29 |
| Screening / monitoring | No blockchain-analytics or sanctions-screening vendor (Chainalysis, TRM, Elliptic-the-vendor, Scorechain…) in bundle or on site ("elliptic" hits are the crypto library) | OBSERVED (absence) | main.568ab1c0.js + site | 2026-09-29 |
| Marketing-site platform hygiene | Marketing site is a Blazor/.NET app ("SchoolCMS.Web" asset names, `blazor.server.js`, Passkey component); robots.txt disallows `/admin/` and `/Account/` on the same host — an admin surface co-hosted with the marketing site. Every page also embeds a stylesheet reference to `https://p11.cryptrum.com/_ignition/health-check` (a Laravel Ignition debug-tooling health endpoint; returns HTTP 200 `application/json`, 29 B — fetched once, as any visiting browser does). Exposed debug-tool endpoints and co-hosted admin areas are hygiene flags; no probing was performed and exploitability is UNKNOWN | OBSERVED | https://cryptrum.com/ (HTML source); /robots.txt | 2026-09-29 |
| Backend surface (for context) | Merchant app (create-react-app; default CRA meta description still present) talks to `https://admin.cryptrum.com/api`; images at `admin.cryptrum.com/api/images`; app, admin and p11 subdomains all resolve to the same Cloudflare-proxied IP pair (104.21.9.193 / 172.67.189.136) | OBSERVED | app shell; main.568ab1c0.js; DNS `dig` | 2026-09-29 |
| Uptime / reliability | "99.99% historical uptime", "Zero downtime", "no scheduled interruptions" — no status page, no SLA document found | MARKETING CLAIM | site FAQ; /product/crypto-exchange | 2026-09-29 |

### 10.5 Fraud-prevention claims (exact wording inventory)

All of the following are **MARKETING CLAIM** — no mechanism, model, vendor, or rule-set is disclosed anywhere; no risk-scoring or address-screening capability appears in the public bundle:

- Homepage feature tile: "Fraud Prevention — Experience advanced & robust security and reduce fraud risk." (https://cryptrum.com/, 2026-09-29)
- Gateway page, under "Fraud prevention": "Two-factor authentication, multiple deposit addresses, and defense-grade encryption" are the *entire* stated mechanism — i.e. fraud prevention is defined as auth + address separation + encryption, not transaction risk analysis. (/product/crypto-payment-gateway, 2026-09-29)
- Exchange page: "advanced fraud detection" as part of "Top-tier security". (/product/crypto-exchange, 2026-09-29)
- Industry page, gaming blurb: "robust security, fraud detection, and 24/7 uninterrupted gaming experience". (/industry-solution, 2026-09-29)
- Blog: "Advanced fraud prevention and data protection". (/cryptrum-revolutionizing-crypto-transactions-in-2025, 2026-09-29)
- Site-wide FAQ: "defense-grade security" "to safeguard assets and information and prevent fraud". (every page, 2026-09-29)

**Assessment:** for a crypto gateway, "fraud prevention" without payer KYC, without address screening, and without any scoring engine reduces to account security. UNKNOWN whether anything beyond 2FA exists server-side.

### 10.6 Malaysian regulatory classification (classification questions only — not legal advice, not an accusation)

**Regulator-page facts established this run:**
- SC's registered DAX list (updated "20 July 2026") names five operators — HATA Digital, Luno Malaysia, MX Global, SINEGY DAX, Kinetic DAX. **Cryptrum is not on it.** FACT (https://www.sc.com.my/regulation/guidelines/recognizedmarkets/list-of-registered-digital-asset-exchanges, 2026-09-29).
- The SC Investor Alert List page (2.46 MB fetched) contains **no "Cryptrum" match**; the SC notes the list is not exhaustive. FACT (absence in fetched content) (https://www.sc.com.my/investor-alert-list, 2026-09-29).
- SC framework page: digital assets are regulated under the Capital Markets and Services (Prescription of Securities) (Digital Currency and Digital Token) Order 2019; registration categories are RMO-DAX (exchanges), Digital Asset Custodians (DAC), and IEO operators; the SC states "trading, issuance and safekeeping of Digital Assets" in Malaysia are SC-regulated. FACT (https://www.sc.com.my/digital-assets, 2026-09-29).
- BNM/SC joint statement: digital assets "do not constitute money that is legally accepted", are not legal tender; BNM oversees payment systems/instruments, SC regulates digital-asset trading as securities. FACT (https://www.bnm.gov.my/-/bnm-and-sc-s-joint-response-on-policy-confusion-over-cryptocurrencies-, 2026-09-29).
- Labuan FSA operates a separate offshore regime whose licensable businesses include money broking and credit-token companies (a route some crypto firms use). FACT (https://www.labuanfsa.gov.my/areas-of-business/financial-services/digital-financial-services, 2026-09-29).
- Company signal: the only address published is No.233-1A, Jalan Haruan 5/6, Seremban, Negeri Sembilan, Malaysia. FACT (site footer, 2026-09-29). Corporate identity/SSM status is Agent 1's scope.

**Per-product classification questions:**

**(a) Payment gateway.** Pure crypto-in/crypto-out merchant payments sit in a gap the joint BNM/SC statement frames: digital assets are not payment instruments BNM recognizes, while the SC regulates their "trading, issuance and safekeeping". The open question is whether routing payer funds through platform-derived deposit addresses to merchants amounts to *safekeeping/custody* (an SC DAC registration question under the Guidelines on Digital Assets) or remains unregulated conveyance. If any fiat leg or e-money-like stored value were added, BNM's payment-instrument perimeter (per the joint statement's division of labor) would prima facie be engaged. Cryptrum appears on neither SC register fetched this run; whether it needs to is precisely the classification question a Malaysian counsel would have to answer. Absence from a register plus existence of a framework is an open compliance question, not evidence of wrongdoing.

**(b) Wallet product.** The wallet is marketed "non-custodial" (C1) yet described as cloud-hosted "Encrypted key storage" (C3–C4). If keys are in fact platform-held, providing "safekeeping" of digital assets for others is the activity the SC's DAC registration category exists for (Guidelines on Digital Assets, per the SC framework page). If keys are genuinely client-held, the DAC question likely falls away. The public record cannot resolve which is true (10.3), so the wallet's Malaysian classification is unresolved in both directions. No Cryptrum entity appears on the DAX list; the DAC list page could not be retrieved this run (fetch failed — see Fetch Log), so DAC-list membership is UNKNOWN rather than confirmed-absent.

**(c) Exchange/swap module.** The SC's RMO-DAX category covers electronic platforms facilitating digital-asset trading, including broker-model platforms (SC framework page). A hosted service that quotes rates and executes BNB/ETH/USDT/POL/TRX conversions for Malaysian-served business customers prima facie *looks like* the activity that category regulates — that is the classification question, and it is the sharpest of the four because the SC publishes a closed list of five registered operators and Cryptrum is not among them (FACT, 2026-09-29). If the swap were executed purely peer-to-contract from the customer's own keys (true self-custody DEX routing), the analysis could differ. Cryptrum's own "no intermediary holding your balance" wording (C6) reads as an attempt to occupy that second position; the mechanics that would substantiate it are not disclosed (see 6(d)). Again: framework + list absence = open question for counsel, not an allegation.

**(d) Card module.** A spending card is a payment instrument, which the joint statement places in BNM's domain, and card issuance in Malaysia conventionally runs through an approved issuer under BNM's payments framework with a card-network BIN sponsor (generic structure; see 6(e) inference). The classification questions: who is the issuer of record (Cryptrum names none — UNKNOWN); in which jurisdiction is the program issued (a non-Malaysian issuer/BIN sponsor would shift most obligations offshore); and where does the crypto→fiat conversion leg sit (that leg reintroduces the SC digital-asset perimeter and AML obligations of whichever regulated entity performs it). A Labuan-licensed structure (money-broking/credit-token) is a known alternative route for Malaysian-based crypto firms — whether Cryptrum uses any such structure is UNKNOWN. No cardholder terms, fee schedule, or issuer disclosure exists on the site to answer any of this (6(e)).

**Cross-cutting AML/CFT note.** Whichever classification applies, Malaysia's AML/CFT regime attaches obligations through regulated status (SC-registered operators; BNM-supervised institutions). Cryptrum's public surface contains no AML/CFT program statement, no sanctions language, and a "no KYC friction at checkout" payer promise (10.2) — while the in-app KYC module (10.4) shows account-holder identification exists in some form. The gap between marketed payer anonymity and undisclosed compliance machinery is an open question the operator's own build should answer explicitly rather than imitate.

---

## SECTION 6(d) — EXCHANGE / SWAP MODULE

### Findings

| # | Finding | Label | Source | Date |
|---|---|---|---|---|
| E1 | Product: business-facing swaps "at transparent rates, directly inside the Cryptrum ecosystem"; "Convert between supported assets without leaving your Cryptrum account" | FACT | https://cryptrum.com/product/crypto-exchange | 2026-09-29 |
| E2 | Assets shown: BNB, ETH, USDT, POL (POL ticker, post-MATIC rename), TRX — each tagged "Network : Mainnet" — plus "+10 More blockchains" | FACT | same | 2026-09-29 |
| E3 | Rate model wording: "Rates are shown before you confirm"; "See the rate and the gas fee up front". No "best rate", no fixed-vs-floating terminology, no slippage or quote-validity language | FACT (+ absence noted) | same | 2026-09-29 |
| E4 | Fee wording: "Nothing is deducted from your conversion as commission"; costs = subscription + "transparent network gas fees". **No statement about spread** — the only place a zero-commission swap can earn is the rate itself; silence on spread is the key omission | FACT (+ absence noted) | same | 2026-09-29 |
| E5 | Settlement wording: "every swap settles straight into your own wallet with no intermediary holding your balance"; "Once a swap completes, funds are yours immediately" | MARKETING CLAIM (custody-relevant, see 10.3 C6) | same | 2026-09-29 |
| E6 | Batch + payout coupling: "Handle bulk conversions in a single operation"; "Combine the exchange with mass payouts" | FACT (site statement) | same | 2026-09-29 |
| E7 | API: "Trigger swaps, read rates, and reconcile settlements programmatically" | FACT (site statement) | same | 2026-09-29 |
| E8 | **No liquidity partner, venue, or aggregator is named anywhere** (site + bundle greps for Changelly/ChangeNOW/1inch/0x/Li.Fi/Paraswap/CEX APIs: zero product-level hits; Exchange* strings in the bundle are TronWeb library internals; no price-API vendor — CoinGecko/CMC/Binance API — found) | OBSERVED (absence) | site + main.568ab1c0.js | 2026-09-29 |
| E9 | **The current merchant-app bundle contains no swap/exchange route or UI string** (routes observed: dashboard, subscriptions, kyc, create-app, all-app, my-app, consumptions, usages, wallet, profile, support, authentication, changepassword; no `swap`/`exchange` screens) | OBSERVED | main.568ab1c0.js | 2026-09-29 |
| E10 | Given E9: the exchange module is marketing-live but **not visible in the shipped app** — either unlaunched, admin-gated, or served from a different surface | INFERRED — not publicly disclosed; inferred from absence of swap routes/strings in the public bundle vs. a full product page | — | 2026-09-29 |

### Liquidity model — hypothesis analysis (all INFERRED; not publicly disclosed)

Not publicly disclosed — inferred from E1–E9 and standard industry structures. Options, with fit:

- **L1 — Internal principal book / manual treasury.** Cryptrum holds inventory of BNB/ETH/USDT/POL/TRX and fills swaps at a marked rate (spread = revenue, consistent with E4's spread silence; "zero commission" stays literally true). Small asset list (E2) and thin engineering footprint favor this. Requires the platform to transiently hold at least one leg → directly contradicts E5's "no intermediary" claim.
- **L2 — External aggregator/instant-exchange API** (generic roles: rate source + execution venue; e.g. an instant-swap API or CEX account used as venue). Fits "Rates are shown before you confirm" (quote-then-execute is the native pattern of such APIs). No such partner is named or present in the bundle (E8) — no positive evidence.
- **L3 — On-chain DEX routing from user-controlled keys.** The only architecture that could make E5 literally true. Nothing in the bundle (no router addresses, no DEX SDK usage at product level) supports it, and TRON's TRX/USDT leg would still need its own venue. Least evidenced.
- **Best fit: L1 (internal book), moderate-low confidence,** chosen mainly because zero-commission economics require spread capture, batching (E6) favors netting on an internal ledger, and no external partner is detectable (E8). The swap module being absent from the shipped app (E9) means the "book" may simply not exist yet.

### Swap flow diagram (Mermaid)

```mermaid
flowchart LR
    M["Merchant user<br/>(app.cryptrum.com)<br/>FACT: app exists"] -->|"requests quote<br/>FACT wording E3"| UI["Swap UI<br/>OBSERVED: absent from current bundle (E9)"]
    UI --> API["Backend API<br/>admin.cryptrum.com/api<br/>OBSERVED: app's API base"]
    API --> RS["Rate source<br/>UNKNOWN: no vendor/feed found (E8)"]
    RS -->|"quote shown before confirm<br/>FACT E3"| API
    M -->|"confirms swap"| API
    API --> EX["Execution venue<br/>UNKNOWN: internal book (L1) /<br/>external API (L2) / DEX (L3)"]
    EX --> LEDG["Transient holding of a leg<br/>INFERRED: required by any venue except L3<br/>(contradicts 'no intermediary' claim E5)"]
    LEDG -->|"settles 'straight into your own wallet'<br/>MARKETING CLAIM E5"| W["Merchant's own wallet<br/>(claimed destination)"]
    API --> MP["Optional: mass payout of converted funds<br/>FACT wording E6"]
    MP --> W2["Up to 1000s of recipient wallets<br/>FACT wording E6"]

    style UI stroke-dasharray: 5 5
    style RS stroke-dasharray: 5 5
    style EX stroke-dasharray: 5 5
    style LEDG stroke-dasharray: 5 5
```

---

## SECTION 6(e) — CARD MODULE

### Findings

| # | Finding | Label | Source | Date |
|---|---|---|---|---|
| K1 | Card types: "Issue virtual and physical cards for your team, your merchants, or your customers" — i.e. both virtual AND physical claimed (marketing had earlier been read as virtual-only), and issuance is pitched B2B2C (to a business's own customers) | FACT (site statement) | https://cryptrum.com/product/crypto-card | 2026-09-29 |
| K2 | **No card network is named** — no Visa, no Mastercard anywhere on the page or site; acceptance is "through a globally reachable network" (unnamed). (Card-brand regexes in the app bundle are a generic validation library, not program evidence) | OBSERVED (absence) | same + main.568ab1c0.js | 2026-09-29 |
| K3 | Top-up model: "Load funds from multiple cryptocurrencies"; "assign a separate deposit address to each cardholder" — per-cardholder crypto deposit addresses feed the card balance | FACT (site statement) | /product/crypto-card | 2026-09-29 |
| K4 | Spend model: "Multi-currency balance" spendable "without converting manually before every purchase" — implies automatic crypto→fiat conversion at authorization time (a conversion leg must exist for any real-world card network) | FACT (wording) + INFERRED (conversion at auth — not publicly disclosed; inferred from the impossibility of settling POS transactions in crypto on card rails) | same | 2026-09-29 |
| K5 | Controls: "Set daily limits, freeze and unfreeze cards instantly"; "Every card action is guarded by two-factor authentication" | FACT (site statement) | same | 2026-09-29 |
| K6 | Fees: "There is no commission on your spending" — only gas + subscription. **No issuance fee, FX fee, top-up spread, ATM fee, or cardholder fee schedule exists anywhere**; no cardholder terms page exists (site has no legal pages at all, 10.1) | FACT (claim) + OBSERVED (absence of any fee schedule / cardholder T&Cs) | same | 2026-09-29 |
| K7 | Cardholder KYC: **not mentioned on the card page at all**. Site-wide payer promise is "no KYC friction at checkout" (gateway context); the app has an in-house KYC module (10.4). Whether cardholders must KYC is UNKNOWN publicly — though any network-branded program would require it | OBSERVED (absence) + UNKNOWN | /product/crypto-card; main.568ab1c0.js | 2026-09-29 |
| K8 | **The current merchant-app bundle contains no card route, screen, or UI string** (no card issuance/top-up/freeze UI in main.568ab1c0.js) | OBSERVED | main.568ab1c0.js | 2026-09-29 |
| K9 | Given K8: card module is marketing-live but not visible in the shipped app — unlaunched, waitlisted, or on a separate surface | INFERRED — not publicly disclosed; inferred from K8 vs. a full product page | — | 2026-09-29 |

### Implied operating model (INFERRED — not publicly disclosed; inferred from K1–K8 + standard card-industry structure)

A Malaysian crypto company cannot self-issue network cards; the standard route — and the only realistic reading of this page — is a **white-label card program**:

- **Program manager:** Cryptrum (brands the card, runs the app/limits/freeze UX — matches K5).
- **Issuer-processor (BaaS):** an external platform providing card creation, authorization webhooks, and ledger hooks. **UNKNOWN — no processor named** (K2); nothing in the public bundle identifies one (K8 — no card code shipped at all).
- **BIN sponsor / issuer of record:** a licensed bank or e-money institution in some jurisdiction holding the network membership. **UNKNOWN** — no issuer statement anywhere; its jurisdiction determines the regulatory home of the program (see 10.6(d)).
- **Crypto→fiat conversion leg:** at top-up (prefund fiat when crypto arrives at the per-cardholder address, K3) or just-in-time at authorization (K4 wording favors JIT: "without converting manually before every purchase"). Whoever performs this leg needs its own licensing/AML posture. **UNKNOWN.**
- **Settlement:** network settles fiat with the issuer; issuer/processor draws down the program float. Cryptrum's "no commission" (K6) is compatible with earning on the conversion spread — the same silent-spread pattern as the exchange module (E4).

**Evidence that would distinguish self-issued vs. partner program (for the follow-ups list):** cardholder terms naming the issuer of record ("This card is issued by X pursuant to license from Y network") — such terms do not exist on the site; card-network BIN databases once a card is seen; issuer/processor logos in app screenshots; app-store listings; a Cryptrum entity appearing in a network's licensee disclosures or BNM's regulatee lists. None of these surfaces exists publicly today (K2, K6, K8), which is itself strong evidence the program is **not yet operating** or operates entirely behind signup.

### Card top-up + spend flow diagram (Mermaid)

```mermaid
flowchart LR
    subgraph TOPUP["Top-up leg"]
        CH["Cardholder"] -->|"sends crypto<br/>FACT K3"| DEP["Per-cardholder deposit address<br/>FACT K3 (controller of address UNKNOWN)"]
        DEP --> BAL["Cryptrum card balance / ledger<br/>INFERRED: 'load funds' implies platform ledger"]
    end
    subgraph SPEND["Spend leg"]
        CH -->|"pays at POS/online<br/>FACT K1 'spend globally'"| MER["POS merchant"]
        MER --> NET["Card network (unnamed)<br/>UNKNOWN: no Visa/MC named (K2)"]
        NET --> ISS["Issuer of record / BIN sponsor<br/>UNKNOWN K2"]
        ISS --> PROC["Issuer-processor (BaaS)<br/>UNKNOWN: auth webhook to program manager"]
        PROC -->|"authorization request"| PM["Cryptrum as program manager<br/>INFERRED from K5 controls"]
        PM --> CONV["Crypto→fiat conversion (JIT)<br/>INFERRED from K4; executor UNKNOWN"]
        CONV --> BAL
        BAL -->|"approve/decline within limits<br/>FACT K5 wording"| PROC
        PROC --> ISS --> NET -->|"fiat settlement"| MER
    end
    PM -.->|"2FA on 'every card action'<br/>FACT K5"| CH

    style DEP stroke-dasharray: 5 5
    style BAL stroke-dasharray: 5 5
    style NET stroke-dasharray: 5 5
    style ISS stroke-dasharray: 5 5
    style PROC stroke-dasharray: 5 5
    style CONV stroke-dasharray: 5 5
```

(`DEP` is dashed because although the per-cardholder address is FACT wording, who controls it is UNKNOWN.)

---

## HAND-OFFS

- **→ Agent 4 (custody):** consume 10.3 whole. Strongest items: no ToS exists (no custody disclaimer, no freeze clause anywhere); wallet page claims non-custodial while describing platform-side "Encrypted key storage" with 24/7 cloud access; in-app BEP20 deposit ledger language ("credited… not… refunded"); client bundle ships HD-wallet generation code (EVM + TRON path m/44'/195') AND a hardcoded static AES key constant; exchange claims "no intermediary holding your balance" while any realistic venue holds a leg.
- **→ Agent 2 (pricing):** zero-commission swap and card both omit any spread/FX/fee schedule — the silent-spread question belongs in the business-model section. Subscription deposits appear to be taken in crypto via BEP20 only (bundle disclaimer).
- **→ Agent 1 / 7:** marketing-site is Blazor/.NET ("SchoolCMS.Web"), app is CRA/React; backend host admin.cryptrum.com; p11.cryptrum.com runs a Laravel-tooling endpoint; all Cloudflare-proxied on 104.21.9.193/172.67.189.136.
- **→ Agent 7 (spec):** card + exchange should be scoped as *separate licensed businesses / partner programs*, not gateway features: no evidence either module is shipped in the app today (E9, K8).

## SOURCES (grouped)

**Official Cryptrum site (all fetched 2026-09-29):**
- https://cryptrum.com/ — footer legal links, FAQ security claims, fraud tile.
- https://cryptrum.com/terms-and-conditions.html and https://cryptrum.com/privacy-policy.html — soft-404 "No content exists at …" (legal docs absent).
- https://cryptrum.com/terms, /privacy, /terms-and-conditions, /privacy-policy — same soft-404.
- https://cryptrum.com/robots.txt — Disallow /admin/, /Account/; sitemap pointer.
- https://cryptrum.com/sitemap.xml — 25 URLs, no legal pages.
- https://cryptrum.com/.well-known/security.txt — HTML app shell returned (no security.txt).
- https://cryptrum.com/product/crypto-card — all K-series facts.
- https://cryptrum.com/product/crypto-exchange — all E-series facts.
- https://cryptrum.com/product/crypto-wallet — non-custodial + "Encrypted key storage" language.
- https://cryptrum.com/product/crypto-payment-gateway — fraud-prevention definition, payer no-KYC, 2FA onboarding.
- https://cryptrum.com/features — "Risk-free and secure", defense-grade wording.
- https://cryptrum.com/industry-solution — gaming/trading/TGE verticals.
- https://cryptrum.com/product/blockchain-solution — checked for cert/audit claims (none).
- Blog: https://cryptrum.com/top-industries-adopting-crypto-payments-in-2025 ("Ideal for: iGaming… Online Casinos"), /ultimate-guide-to-understand-crypto-payment-gateways, /evolution-of-payment-gateways-from-traditional-to-crypto, /cryptrum-revolutionizing-crypto-transactions-in-2025, /how-crypto-payment-gateways-are-transforming-world-s-digital-economy.

**Official app surfaces (public, unauthenticated; fetched 2026-09-29):**
- https://app.cryptrum.com/ — CRA shell; TronWeb 6.1.0 via cdn.jsdelivr.net.
- https://app.cryptrum.com/static/js/main.568ab1c0.js — routes, KYC module, OTP/TOTP flows, terms checkbox, build env block (QR service, API base, static key constant — value redacted), deposit disclaimer, permissions strings.

**Observed infrastructure (passive; 2026-09-29):**
- DNS `dig`: app/admin/p11.cryptrum.com → 104.21.9.193 / 172.67.189.136 (Cloudflare).
- https://p11.cryptrum.com/_ignition/health-check — 200 application/json (endpoint embedded in every marketing page's HTML).
- web.archive.org CDX for cryptrum.com* and app.cryptrum.com* — no legal-page captures; app captured Jul–Aug 2025.

**Regulatory (fetched 2026-09-29):**
- https://www.sc.com.my/regulation/guidelines/recognizedmarkets/list-of-registered-digital-asset-exchanges — 5 registered DAX; no Cryptrum; updated 20 Jul 2026.
- https://www.sc.com.my/investor-alert-list — no Cryptrum match in fetched content.
- https://www.sc.com.my/digital-assets — Prescription Order 2019; RMO-DAX / DAC / IEO categories.
- https://www.bnm.gov.my/-/bnm-and-sc-s-joint-response-on-policy-confusion-over-cryptocurrencies- — not legal tender; BNM/SC division.
- https://www.labuanfsa.gov.my/areas-of-business/financial-services/digital-financial-services — Labuan business categories incl. money broking, credit-token companies.

## FETCH LOG (every URL attempted this run)

| URL | Method | Outcome |
|---|---|---|
| https://cryptrum.com/ | curl GET | 200, 83,453 B |
| https://cryptrum.com/.well-known/security.txt | curl GET | 200 text/html 33,133 B — app shell, i.e. **no security.txt** |
| https://cryptrum.com/robots.txt | curl GET | 200 |
| https://cryptrum.com/sitemap.xml | curl GET | 200 application/xml, 25 URLs |
| https://cryptrum.com/terms-and-conditions.html | curl GET | 200 soft-404 ("No content exists at…") |
| https://cryptrum.com/privacy-policy.html | curl GET | 200 soft-404 |
| https://cryptrum.com/privacy-policy | curl GET | 200 soft-404 marker |
| https://cryptrum.com/terms-and-conditions | curl GET | 200 soft-404 marker |
| https://cryptrum.com/terms | curl GET | 200 soft-404 marker |
| https://cryptrum.com/privacy | curl GET | 200 soft-404 marker |
| https://cryptrum.com/product/crypto-card | curl GET | 200, 40,352 B |
| https://cryptrum.com/product/crypto-exchange | curl GET | 200, 41,933 B |
| https://cryptrum.com/product/crypto-wallet | curl GET | 200, 40,237 B |
| https://cryptrum.com/features | curl GET | 200, 40,416 B |
| https://cryptrum.com/product/crypto-payment-gateway | curl GET | 200, 43,322 B |
| https://cryptrum.com/industry-solution | curl GET | 200 |
| https://cryptrum.com/product/blockchain-solution | curl GET | 200, 38,147 B |
| https://cryptrum.com/ultimate-guide-to-understand-crypto-payment-gateways | curl GET | 200, 54,724 B |
| https://cryptrum.com/top-industries-adopting-crypto-payments-in-2025 | curl GET | 200, 56,126 B |
| https://cryptrum.com/evolution-of-payment-gateways-from-traditional-to-crypto | curl GET | 200, 64,283 B |
| https://cryptrum.com/cryptrum-revolutionizing-crypto-transactions-in-2025 | curl GET | 200, 52,636 B |
| https://cryptrum.com/how-crypto-payment-gateways-are-transforming-world-s-digital-economy | curl GET | 200, 48,206 B |
| https://app.cryptrum.com/ | curl GET | 200, 1,114 B (CRA shell) |
| https://app.cryptrum.com/static/js/main.568ab1c0.js | curl GET | 200, 2,144,184 B |
| https://p11.cryptrum.com/_ignition/health-check | curl GET (single; resource embedded in homepage HTML) | 200 application/json, 29 B |
| dig admin.cryptrum.com / p11.cryptrum.com / app.cryptrum.com | DNS | all → 104.21.9.193, 172.67.189.136 (Cloudflare) |
| http://web.archive.org/cdx/search/cdx?url=cryptrum.com* | curl GET | 200; zero terms/privacy/legal captures |
| http://web.archive.org/cdx/search/cdx?url=app.cryptrum.com* | curl GET | 200; 3 captures (/, /login, /register — Jul/Aug 2025) |
| https://crt.sh/?q=%25.cryptrum.com&output=json | curl GET | **FAILED** — non-JSON response (rate-limited/blocked); not retried |
| https://api.opensanctions.org/search/default?q=cryptrum | curl GET | 401 "No API key provided" — **inconclusive, not used** |
| https://www.opensanctions.org/search/?q=cryptrum | curl GET | 200 but query-echo makes grep inconclusive — **not used as evidence** |
| https://www.sc.com.my/regulation/guidelines/recognizedmarkets/list-of-registered-digital-asset-exchanges | WebFetch + curl | 200; 5 operators listed, no Cryptrum (curl raw also 0 matches) |
| https://www.sc.com.my/investor-alert-list | curl GET | 200, 2,465,607 B; 0 "cryptrum" matches |
| https://www.sc.com.my/development/digital/digitalassets | WebFetch | **FAILED** — returned a 404/maintenance page body |
| https://www.sc.com.my/digital-assets | WebFetch | 200; framework summary obtained |
| https://www.sc.com.my/development/digital/list-of-registered-recognized-market-operators | curl GET | 200 but 1,500 B JS shell — **inconclusive** (no data in raw HTML) |
| https://www.sc.com.my/regulation/guidelines/recognizedmarkets/list-of-registered-digital-asset-custodians | WebFetch | **FAILED** — 404 body; DAC-list membership therefore UNKNOWN |
| https://www.bnm.gov.my/-/bnm-and-sc-s-joint-response-on-policy-confusion-over-cryptocurrencies- | WebFetch | 200; statement summarized |
| https://www.labuanfsa.gov.my/areas-of-business/financial-services/digital-financial-services | curl GET | 200, 125,819 B; business categories extracted |
| WebSearch ×3 (SC DAX list; SC investor alerts; "cryptrum" + regulators) | WebSearch | OK; no Cryptrum hits in regulator contexts |
