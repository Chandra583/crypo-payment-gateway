# Agent 2 — Product Surface, Pricing & Business Model (Sections 2 & 3)

Run date: 2026-09-29. All cryptrum.com and app.cryptrum.com content below was fetched by this agent on 2026-09-29 (raw HTML via curl with a browser User-Agent; no login, no signup, no probing). Quotes are ≤15 words. Labels per brief: FACT / DOCUMENTED BEHAVIOR / OBSERVED / INFERRED / MARKETING CLAIM / UNKNOWN.

Method note: "FACT" below means "stated on an official Cryptrum page" (the brief's definition). It attests that the claim is published, not that the capability works. Statements observed in the public, unauthenticated app JS bundle (`https://app.cryptrum.com/static/js/main.568ab1c0.js`, fetched 2026-09-29, 2,144,184 bytes) are labeled OBSERVED.

---

## SECTION 2 — PRODUCT SURFACE

### 2.0 Product portfolio (one line per product)

| # | Product / page | One-line positioning (site wording, paraphrased) | Source (accessed 2026-09-29) | Label |
|---|---|---|---|---|
| 1 | Crypto Payment Gateway | "commission-free, cloud-hosted gateway" for accepting crypto globally | https://cryptrum.com/product/crypto-payment-gateway | FACT |
| 2 | Accept Payments (gateway sub-page) | Commission-free acceptance; API suite; plugins; subscription model; invoice + payment URL listed under "UPCOMING PAYMENT TOOLS" | https://cryptrum.com/product/accept-payment | FACT |
| 3 | Manage Funds (gateway sub-page) | Mass payouts, cloud hosting, multi-account/RBAC, recurring transactions | https://cryptrum.com/product/manage-funds | FACT |
| 4 | Crypto Wallet | "multi-chain, non-custodial wallet built for businesses"; encrypted key storage; batch transfers; wallet API | https://cryptrum.com/product/crypto-wallet | FACT |
| 5 | Crypto Card | Virtual and physical cards funded from crypto balances; spend controls; per-cardholder deposit address | https://cryptrum.com/product/crypto-card | FACT |
| 6 | Crypto Exchange | In-account swaps between supported assets; batch conversions; API | https://cryptrum.com/product/crypto-exchange | FACT |
| 7 | Blockchain Solution | Services line: smart-contract design/audit/deploy, token generation (TGE), "wallet layers", custom integrations | https://cryptrum.com/product/blockchain-solution | FACT |
| 8 | Features page | "Core features" of the gateway + a "GET READY TO UPGRADE" set (payment links, POS, invoices) | https://cryptrum.com/features | FACT |
| 9 | Merchant web app | Register/login at app.cryptrum.com (React SPA) | https://app.cryptrum.com/register , https://app.cryptrum.com/login | OBSERVED |

The homepage frames items 1, 4, 5, 6 as "Four products, one ecosystem" (https://cryptrum.com/, FACT). The name "Cryptrum Pay" appears once, in the gaming-industry blurb (https://cryptrum.com/industry-solution, FACT).

### 2.1 Crypto Payment Gateway — feature inventory

Source for all rows unless noted: https://cryptrum.com/product/crypto-payment-gateway and https://cryptrum.com/ (both accessed 2026-09-29).

| Feature (site wording) | Detail on page | Label |
|---|---|---|
| "Cloud-hosted core" | Entire gateway on cloud infrastructure; no merchant servers | FACT (uptime figure in it = MARKETING CLAIM) |
| "Zero merchant commission" | "flat subscription based on your transaction and integration limits" | FACT (but see §3 contradictions) |
| "Multiple cryptocurrencies" | Assets across Ethereum, BNB Chain, Polygon, "more than 10 supported blockchains"; "no limit" on currencies enabled | FACT / "10+" = MARKETING CLAIM |
| "Direct settlement" | "Funds move straight to your own wallet without an intermediary holding them." | FACT (custody-relevant; see §2.9) |
| "Fraud prevention" | 2FA + multiple deposit addresses + "defense-grade encryption" | FACT that it's claimed; "defense-grade" = MARKETING CLAIM |
| "Integrations that fit" | "drop in a plugin for WordPress, WooCommerce, Shopify, and other popular platforms" | FACT (claimed; no plugin listings verified by this agent — Agent 3 scope) |
| Onboarding flow "How it works" 01–05 | Register + 2FA → pick plan → integrate (API / "CMS plugin" / "hosted payment URL") → accept payments ("no KYC friction at checkout") → "Settle to your wallet" | FACT |
| "Developer API" | "secure API suite with multi-layered protection" | FACT (claimed; docs not linked anywhere on site — see Fetch Log) |
| "Monitoring & analytics" | Live transaction insights, reporting | FACT |
| "PAYMENT LINKS & INVOICES" | Unique payment URL; invoices with "personalized fields, due-date reminders, and live payment status" from one dashboard | FACT (present tense here; contrast §2.8 status tensions) |
| 2FA at merchant onboarding | "two-factor authentication process for merchants onboarding" (homepage "Secure authentication") | FACT |
| "Multiple Deposit Addresses" | "Allocate a unique deposit address for the individual" (homepage) | FACT |
| "EVM Network Support" | Ethereum, BNB Chain, Polygon named; marketing emphasizes EVM | FACT |
| "Batch Processing" | "bulk transactions at a single time" (homepage feature grid) | FACT |
| "Point of Sale" | Homepage feature grid; features page: accept "via QR code" | FACT (claimed; see §2.8) |
| "Custom Invoice" / "Custom Payment Links" | Homepage feature grid | FACT (claimed; see §2.8) |
| "Seamless Transaction" | "Transfer funds to your wallet directly without any delay." (homepage) | FACT (custody-relevant) |
| Subscriptions (recurring billing) | FAQ: "API integration, plug-ins, mass payouts, and subscriptions" as integration mechanisms; manage-funds "Recurring Transactions" | FACT (wording ambiguous: could mean Cryptrum's own plan subscriptions or merchant recurring billing — UNKNOWN which) |
| Customer KYC not required | Testimonial: "our customers don't need to go through KYC"; gateway page: "no KYC friction at checkout" | FACT (stated); testimonial itself = MARKETING CLAIM |

### 2.2 Accept Payments page — additions

Source: https://cryptrum.com/product/accept-payment (2026-09-29).

| Feature | Site wording (≤15 words where quoted) | Label |
|---|---|---|
| API development | "secure and developer-friendly API suite" | FACT |
| Live monitoring & analytics | transaction tracking, live insights | FACT |
| Subscription model | "subscription fees based on transaction volume and integration limits" | FACT (note: "volume" here vs "limits" elsewhere) |
| Plugins | "popular CMS platforms like WordPress, WooCommerce, Shopify, and more" | FACT (claimed) |
| **"UPCOMING PAYMENT TOOLS"** header | Sits directly above the INVOICE and PAYMENT URL sections | FACT — invoices and payment URLs are flagged as upcoming on this page |
| Invoice | "personalized fields, payment due date reminders, and payment status" | FACT (upcoming per header) |
| Payment URL | "Generate and share unique payment links" | FACT (upcoming per header) |

### 2.3 Manage Funds — additions

Source: https://cryptrum.com/product/manage-funds (2026-09-29).

| Feature | Site wording | Label |
|---|---|---|
| Mass payout step 1 | "uploading a list of wallet addresses, cryptocurrencies, and transaction amounts" | FACT |
| Mass payout step 2 | "Automate more than a thousand payouts at once with minimal gas fees"; "initiating a single API call" | FACT (claimed scale = MARKETING CLAIM) |
| Mass payout step 3 | real-time status tracking | FACT |
| Multi-user / RBAC | "create multiple accounts with role-based access" (heading typo on site: "Mange User Accounts") | FACT |
| Recurring transactions | "automate recurring payment activities with real-time status updates" | FACT |
| Reduced charges | "minimal gas fees, zero commission from the merchant transaction, and no hidden fees" | FACT (claimed) |

### 2.4 Crypto Wallet — feature inventory

Source: https://cryptrum.com/product/crypto-wallet (2026-09-29).

| Feature | Site wording | Label |
|---|---|---|
| Positioning | "multi-chain, non-custodial wallet built for businesses"; "complete control of your keys" | FACT (claimed; custody-relevant) |
| Wallet creation | "Generate your wallet and lock it down with two-factor authentication" | FACT (platform-side generation implied; custody-relevant) |
| Deposit addresses | "Allocate a unique deposit address per customer or department" | FACT |
| Send/receive | "Transfer funds directly to any wallet with minimal gas fees" | FACT |
| "Encrypted key storage" | "Private keys stay under strong encryption and multi-layered authentication, never exposed to third parties" | FACT (claimed; custody-relevant — implies server-side key custody under encryption) |
| Cloud access | "Reach your wallet 24/7 from anywhere through a cloud-hosted architecture" | FACT (custody-relevant: a key you can reach from anywhere via cloud is platform-held) |
| "Batch Transfers" | "hundreds of wallet addresses in a single action"; "one API call to trigger the whole batch" | FACT |
| "Transaction History" | live status, network details, reconciliation | FACT |
| "Wallet API" | "automate balances, transfers, and reporting" | FACT |
| Homepage teaser | "Mass payouts in one click" | FACT |

### 2.5 Crypto Card — feature inventory

Source: https://cryptrum.com/product/crypto-card (2026-09-29).

| Feature | Site wording | Label |
|---|---|---|
| Card types | "Issue virtual and physical cards for your team, your merchants, or your customers" | FACT (homepage teaser says only "Instant virtual cards") |
| Funding | "Load funds from multiple cryptocurrencies" | FACT |
| "Instant virtual cards" | issued "in seconds" | FACT (claimed) |
| "Live spend monitoring" | balances, limits, per-transaction tracking | FACT |
| Spending controls | "Set daily limits, freeze and unfreeze cards instantly" | FACT |
| Per-cardholder address | "assign a separate deposit address to each cardholder" | FACT (custody/address-relevant) |
| Card fees | "You pay only transparent gas fees and your subscription fee" ; "We take no cut from your spending." | FACT (claimed; see §3.4 — issuance/FX/top-up fees undisclosed) |
| "Multi-currency balance" | spend "across major EVM networks without converting manually" | FACT (implies auto-conversion at spend; mechanism UNKNOWN) |
| "Worldwide acceptance" | "more than 100 countries" | MARKETING CLAIM |
| "Team and merchant cards" | multiple cards under one account, individual limits | FACT |
| Card 2FA | every card action behind 2FA | FACT (claimed) |
| Issuer / BIN sponsor / network (Visa/Mastercard) | — not named anywhere on the site | UNKNOWN |

### 2.6 Crypto Exchange — feature inventory

Source: https://cryptrum.com/product/crypto-exchange (2026-09-29).

| Feature | Site wording | Label |
|---|---|---|
| Swap scope | "Swap between major digital assets"; assets shown: BNB, ETH, USDT, POL, TRX, "+10 More blockchains" | FACT ("+10" = MARKETING CLAIM) |
| "Exchange engine" | "Convert between supported assets without leaving your Cryptrum account" | FACT (custody-relevant: implies in-account balances) |
| Settlement | "every swap settles straight into your own wallet"; "no intermediary holding your balance" | FACT (claimed; custody-relevant) |
| Rates | "Rates are shown before you confirm"; "See the rate and the gas fee up front." | FACT |
| Swap fee | "Nothing is deducted from your conversion as commission." | FACT (claimed; spread undisclosed — §3.4) |
| Exchange + payouts combined | "convert and distribute in the same workflow", one to a thousand recipients | FACT (claimed) |
| Pricing basis | "flat subscription based on your transaction and integration limits, plus transparent network gas fees" | FACT |
| "Batch processing" | "bulk conversions in a single operation" | FACT |
| "API access" | "Trigger swaps, read rates, and reconcile settlements programmatically" | FACT |
| Liquidity source / venue | — never named (own book? DEX? aggregator?) | UNKNOWN |

### 2.7 Blockchain Solution (services line)

Source: https://cryptrum.com/product/blockchain-solution (2026-09-29).

| Offering | Site wording | Label |
|---|---|---|
| Scope | "Smart contracts, token launches, wallet layers, and custom integrations" across EVM networks | FACT |
| Smart contracts | "We design, audit, and deploy contracts" ; "reviewed against multi-layered security standards" | FACT (claimed; no third-party auditor named — UNKNOWN) |
| On-chain monitoring | live contract activity insights | FACT |
| Token generation | "fair launches, vesting schedules, and multi-network deployment" | FACT |
| Ecosystem tie-in | "Every token we deploy plugs straight into the Cryptrum wallet and payment gateway" | FACT (implies custom-token support in gateway) |
| Pricing for this service | — none published | UNKNOWN |

### 2.8 Feature-status tensions (marketed vs upcoming vs observed in app)

The public app bundle (main.568ab1c0.js, OBSERVED 2026-09-29) contains routes and UI strings for: `/app/dashboard`, `/app/all-app`, `/app/create-app`, `/app/my-app/`, `/app/wallet`, `/app/subscriptions`, `/app/kyc`, `/app/consumptions`, `/app/usages`, `/app/authentication`, `/app/profile`, `/app/changepassword`, `/app/support`. API paths observed in it (prefix `cryptosafelock/`): get-apps, create-app, update-app, app-details, generate-apikey, regenerate-secret, revoke-token, token-list, available-token-permission, update-permissions, packages, purchase, subscription-list, cancel-subscription, fees-overview, pay-fees, daily-transactions, fetch-balance, export-operation-wallet, use-payment-method, update-payment-method.

| Capability | Marketing status | Evidence in public app bundle | Assessment |
|---|---|---|---|
| API keys / apps / webhooks | Marketed (API integration) | Present: create-app form with required "Webhook URL" (`callback_url`), API key/secret management ("your current secret key will be permanently invalidated") | OBSERVED live surface |
| Merchant wallet + payout address | Marketed ("direct settlement") | Present: `/app/wallet`, per-app "Payout Address" (`collect_address`) with EVM `0x` regex and an EVM-vs-other network switch; "Export Private Key" flow (`export-operation-wallet`) behind a 2FA-style "Security Verification" | OBSERVED live surface (custody-relevant) |
| Subscription purchase/metering | Marketed | Present: packages list, purchase/upgrade/downgrade/cancel, `transaction_used`/`transaction_limit`/`expiry` | OBSERVED live surface |
| Merchant KYC | Not marketed (site only says customers skip KYC) | Present: `/app/kyc` route and `status_kyc` field with Verified/Unverified/Pending/Rejected labels | OBSERVED — merchant-side KYC exists in-app |
| Payment links | Marketed; "UPCOMING" on accept-payment page | No payment-link UI strings found in main bundle | INFERRED not yet live — "Not publicly disclosed — inferred from 'UPCOMING PAYMENT TOOLS' header + absence in the main app bundle." Absence in one bundle is not proof (code splitting possible). |
| POS (QR) | Marketed under features-page "GET READY TO UPGRADE" | No POS UI strings (all "POS" hits are HTTP "POST" noise) | INFERRED not yet live (same caveat) |
| Custom invoices (merchant-to-customer) | Marketed; "UPCOMING" on accept-payment page | Only an "Invoice No." table tied to the merchant's own subscription purchase history | INFERRED not yet live (same caveat) |
| Mass payouts / batch | Marketed heavily | No mass-payout UI strings in main bundle | INFERRED not yet live (same caveat) |
| Swap/exchange | Marketed as product | No swap UI strings ("Exchange"/"Subscription" hits are web3.js library internals) | INFERRED not yet live (same caveat) |
| Crypto card | Marketed as product | No card UI strings | INFERRED not yet live (same caveat) |
| Sandbox/test mode | Not marketed | "Testnet"/"Mainnet" strings exist only inside bundled web3/TronWeb libraries | UNKNOWN |

Related quality signals (OBSERVED 2026-09-29): the four "Get Started" buttons on the plan cards link to `href="#"` (dead), while header buttons go to app.cryptrum.com/register; the marketing site is built on a school-CMS template ("SchoolCMS.Web.*" CSS/JS assets, default meta description "Knowledge, character, community", soft-404 school routes /notices /events /gallery /blogs listed in sitemap.xml and returning HTTP 200 "Page not found"); a stray `<link rel="stylesheet" href="https://p11.cryptrum.com/_ignition/health-check">` (Laravel Ignition URL) sits in every page head; the app login shell is create-react-app and loads `tronweb@6.1.0` from jsdelivr; the bundle contains web3.js and TRON BIP39-path constants (stack details → Agents 1/3/4/5).

### 2.9 Custody / address-model / gas wording harvest (for Agent 4)

Every custody-, address- or gas-relevant phrase found on the public site and app surface this run. All accessed 2026-09-29. Quotes ≤15 words, exact.

**Settlement / custody claims**
1. "Funds move straight to your own wallet without an intermediary holding them." — https://cryptrum.com/product/crypto-payment-gateway — FACT (claimed)
2. "no third party between you and your revenue" (also "No settlement delays, no lock-up periods") — same page — FACT (claimed)
3. "Funds arrive directly in your wallet. You pay only transparent gas fees" — same page ("Settle to your wallet" step) — FACT (claimed)
4. "Transfer funds to your wallet directly without any delay." — https://cryptrum.com/ ("Seamless Transaction") — FACT (claimed)
5. "direct client wallet withdrawals" — FAQ block, on every page (e.g., https://cryptrum.com/, https://cryptrum.com/company/plans) — FACT (claimed). Note the wording is "withdrawals", not "routing" — consistent with a payout step, not pass-through.
6. "every swap settles straight into your own wallet" / "no intermediary holding your balance" — https://cryptrum.com/product/crypto-exchange — FACT (claimed)
7. "Convert between supported assets without leaving your Cryptrum account" — same page — FACT (implies platform-side account balances)
8. "direct wallet withdrawal, multiple account access" — https://cryptrum.com/industry-solution (real estate) — FACT (claimed)
9. "Borderless payments and bulk transactions settle in seconds with direct wallet withdrawals." — https://cryptrum.com/how-crypto-payment-gateways-are-transforming-world-s-digital-economy — FACT (blog)
10. "Direct settlement" — https://cryptrum.com/ (exchange teaser) — FACT (claimed)

**Address model**
11. "Allocate a unique deposit address for the individual" — https://cryptrum.com/ ("Multiple Deposit Addresses") — FACT
12. "Allocate a unique deposit address per customer or department" — https://cryptrum.com/product/crypto-wallet — FACT
13. "assign a separate deposit address to each cardholder" — https://cryptrum.com/product/crypto-card — FACT
14. "multiple deposit addresses" — FAQ block, every page — FACT
15. Per-app "Payout Address" field `collect_address`, EVM `0x` hex regex validation, network-type switch (`"EVM"==B` branch) — app bundle main.568ab1c0.js — OBSERVED. The field name "collect_address" suggests collection/sweep to a merchant-set address.

**Keys / wallet custody**
16. "multi-chain, non-custodial wallet" / "complete control of your keys" — https://cryptrum.com/ and /product/crypto-wallet — FACT (claimed)
17. "Encrypted key storage" — https://cryptrum.com/ (wallet teaser) — FACT (claimed)
18. "Private keys stay under strong encryption and multi-layered authentication, never exposed to third parties" — /product/crypto-wallet — FACT (claimed)
19. "Generate your wallet and lock it down with two-factor authentication" — /product/crypto-wallet — FACT (platform generates the wallet)
20. "Reach your wallet 24/7 from anywhere through a cloud-hosted architecture" — /product/crypto-wallet — FACT (cloud-resident keys implied)
21. "Your keys, your assets." — /product/crypto-wallet — FACT (claimed)
22. App bundle: "Export Private Key" modal title + `cryptosafelock/export-operation-wallet` endpoint behind "Security Verification" (2FA code) — OBSERVED. An exportable "operation wallet" private key means the platform generates and holds that key server-side until export.
23. App login shell loads `tronweb@6.1.0`; bundle embeds web3.js and TRON BIP39 derivation-path constants (`TRON_BIP39_PATH_PREFIX`) — OBSERVED (client-side signing/derivation is at least technically present).

**Gas fees**
24. "Pay only gas fees and subscription fees." — https://cryptrum.com/ ("Transparent gas fees") — FACT
25. "just a flat subscription and standard gas fees, no revenue cuts" — https://cryptrum.com/ (testimonial) — MARKETING CLAIM
26. "we only pay transparent and low gas fees and subscription fees" — https://cryptrum.com/product/accept-payment — FACT (sic — subject slip "we")
27. "You pay only transparent gas fees, and every transaction is trackable" — /product/crypto-payment-gateway — FACT
28. "Automate more than a thousand payouts at once with minimal gas fees" — /product/manage-funds — FACT (claimed)
29. "Transfer funds directly to any wallet with minimal gas fees" — /product/crypto-wallet — FACT (claimed)
30. "See the rate and the gas fee up front." — /product/crypto-exchange — FACT
31. "plus transparent network gas fees" — /product/crypto-exchange — FACT
32. "You pay only transparent gas fees and your subscription fee" — /product/crypto-card — FACT
33. "zero commission and transparent gas fees" — https://cryptrum.com/company/about-us — FACT
34. App bundle: `fees-overview` returns `total_unpaid_fees`; `pay-fees` posts payment; UI error "Wallet balance is less than the outstanding fees." — OBSERVED. Fees accrue as a debt and are settled from the merchant's in-app wallet balance.
35. App bundle: plan attribute note "Fee applies on transactions beyond this daily limit" — OBSERVED.
36. No page states who fronts gas for deposit sweeps/forwarding, or whether gas is passed at cost vs marked up — UNKNOWN.

**Other custody-adjacent**
37. "Decentralized and most secure crypto payment gateway" — https://cryptrum.com/ — MARKETING CLAIM
38. "customers don't need to go through KYC" — https://cryptrum.com/ (testimonial) — MARKETING CLAIM; "no KYC friction at checkout" — /product/crypto-payment-gateway — FACT (claimed)
39. `status_kyc` field + `/app/kyc` route in app bundle — OBSERVED (merchant KYC exists despite no mention on marketing site)
40. "projects manage contributions and withdrawals without complexity" — https://cryptrum.com/top-industries-adopting-crypto-payments-in-2025 (TGE) — FACT (blog)

### 2.10 Industries marketed

Source: https://cryptrum.com/industry-solution and homepage carousel (2026-09-29). All FACT (marketed) — descriptions are MARKETING CLAIMs.

| Industry | Notable wording |
|---|---|
| Trading platforms | "mass payouts, deposits, and transfers through a single platform" |
| Gaming / **iGaming** | Homepage carousel item is literally "IGaming"; industry page: "batch transactions for multiple deposits, in-game purchases, and batch payouts"; testimonial: "instant payouts" for players. High-risk vertical marketed openly (relevant to Agent 6). |
| Token Generation Events (TGE) | "acceptance of 300+ cryptocurrencies and support from EVM networks" (the 300+ figure = MARKETING CLAIM, conflicts with the 10-asset currencies page) |
| Travel & Hospitality | "real-time payout, no transaction commission" |
| E-Commerce | commission-free checkout, no customer KYC |
| Technology & Software / SaaS | "secure APIs" |
| Real Estate | "direct wallet withdrawal, multiple account access" |
| Food & Beverages | "via any digital device or in person" (POS-adjacent) |
| Media & Entertainment | subscriptions, content purchases |
| Medical & Healthcare | consultations, prescriptions, treatments |

Not marketed: adult content, gambling-licensed casinos by name, cannabis, or any prohibited-industries list. No ToS/AUP found on the site at all (no terms/privacy links in header or footer) — UNKNOWN what is prohibited (Agent 6).

### 2.11 Supported currencies (as published)

Source: https://cryptrum.com/supported-currencies (2026-09-29). Ten assets, each shown with "Network : Mainnet":

| Asset (as displayed) | Ticker (as displayed) |
|---|---|
| Binance Coin | BNB |
| Ethereum Coin | ETH |
| Tether USDT | USDT |
| Optimism Coin | OP |
| Core Coin | **COR** (sic — Core's ticker is CORE) |
| Arbitrum Coin | ARB |
| Avalanche Coin | AVAX |
| Fantom Coin | **FTM** (pre-Sonic branding) |
| Polygon Coin | **POL** (post-MATIC rename — fresh) |
| Tron Coin | TRX |

All FACT (published list). Inconsistencies (all FACT, conflicting): the same page's body text claims acceptance of "Bitcoin, Ethereum, and more"; the features page claims "From USDT and USDC to popular assets like BTC, ETH"; the industry page claims "300+ cryptocurrencies". BTC/USDC do not appear in the published asset list. USDT's chain(s) are not specified ("Mainnet" only). Exchange page shows the swap set as BNB, ETH, USDT, POL, TRX "+10 More blockchains". Per-chain token matrices, confirmation counts: UNKNOWN (Agent 5).

### 2.12 Claimed integrations

| Integration | Source | Label |
|---|---|---|
| Developer API (gateway, wallet, exchange, mass payout) | product pages, 2026-09-29 | FACT (claimed); no public docs link found anywhere on cryptrum.com — UNKNOWN where docs live |
| WordPress plugin | /product/crypto-payment-gateway, /product/accept-payment | FACT (claimed; not verified in any plugin marketplace by this agent) |
| WooCommerce plugin | same | FACT (claimed) |
| Shopify | same ("drop in a plugin for ... Shopify") | FACT (claimed) |
| "other popular platforms" / "and more" | same | MARKETING CLAIM |
| Hosted payment URL as integration route | /product/crypto-payment-gateway ("a CMS plugin, or a hosted payment URL") | FACT (claimed) |
| In-app "App Integrations" (API key + secret + required Webhook URL + payout address) | app bundle | OBSERVED |
| Magento | mentioned only in a generic blog-education passage, not as a Cryptrum plugin | Not a claim — excluded |
| White-label | blog describes white-label as an industry option; never offered as a Cryptrum product | UNKNOWN |

### 2.13 Numbers found → MARKETING CLAIM register

All accessed 2026-09-29.

| Claim | Where |
|---|---|
| "10+ Blockchains" / "more than 10 supported blockchains" / "+10 More blockchains" | https://cryptrum.com/, /product/crypto-payment-gateway, /supported-currencies, /product/crypto-exchange |
| "99.99% historical uptime" | FAQ block on every page; /product/crypto-payment-gateway; /product/crypto-wallet |
| "Zero downtime" / "no scheduled interruptions" | https://cryptrum.com/, /product/crypto-exchange |
| "100% uptime experience" | https://cryptrum.com/cryptrum-revolutionizing-crypto-transactions-in-2025 |
| "99.99% satisfaction rate from our vendor businesses and clients" | https://cryptrum.com/ |
| "more than 100 countries" / "Supported 100+ Countries" | FAQ block; /company/about-us; /product/crypto-card; /product/crypto-exchange |
| "#1" | https://cryptrum.com/ (bare "#1" heading over "Commission-free decentralized payment gateway") |
| "300+ cryptocurrencies" | /industry-solution (TGE); /top-industries-adopting-crypto-payments-in-2025 |
| "more than a thousand payouts at once" | /product/manage-funds |
| Five unattributed merchant testimonials (e-commerce, gaming, etc.) | https://cryptrum.com/ |
| "defense-grade security" (recurring) | FAQ block; multiple pages |
| Traditional processors charge "5–7%" (blog) / "2%–3.5% + fixed fees" vs crypto "often below 1%" | /how-crypto-payment-gateways-are-transforming-world-s-digital-economy; /evolution-of-payment-gateways-from-traditional-to-crypto |
| Generic market stats: "420 million people", "1.5 million transactions daily" (Ethereum), "Over 90% of digital currencies" | /ultimate-guide-to-understand-crypto-payment-gateways |
| Blog aside: "not just for India, but for the world" (odd geographic slip for a Malaysian company) | /how-crypto-payment-gateways-are-transforming-world-s-digital-economy |

**No merchant-count or volume-processed claims exist anywhere on the site** (searched all fetched pages) — notable absence.

---

## SECTION 3 — PRICING & BUSINESS MODEL

### 3.1 Published plan table (reproduced exactly)

Source: https://cryptrum.com/company/plans (accessed 2026-09-29; sitemap lastmod for this page: 2026-06-09).

Page headline: "Commission-Free Subscription Model". Above the cards: "at only 2% transaction charges — no subscriptions, no barriers, no risk, no commitments" (pay-as-you-go entry option — FACT).

| Tier | Overage wording (exact) | "Start at" price | Struck-through price (`<del>`) | Period shown | "Daily Transaction Limit" | "Integrations" |
|---|---|---|---|---|---|---|
| Basic Plan | "For extra transactions, 1% Fees will be deducted from per transaction" | $499 | ~~$999~~ | /year | 20 | 02 |
| Advance Plan | "For extra transactions, 0.75% Fees will be deducted from per transaction" | $999 | ~~$1999~~ | /year | 50 | 02 |
| Business Plan | "For extra transactions, 0.5% Fees will be deducted from per transaction" | $1999 | ~~$3999~~ | /year | 100 | 03 |
| Business Plus Plan | "For extra transactions, 0.5% Fees will be deducted from per transaction" | $2999 | ~~$5999~~ | /year | 150 | 05 |

Formatting notes (OBSERVED in raw HTML, 2026-09-29):
- Markup per card: `$499` in an `<h5>`, then `<del>$999 </del>/year` in an adjacent `<h6>`. Natural reading: current promo price $499/year, list price $999/year. Strictly, "/year" is typeset next to the struck price; the site never spells out "billed annually" — noted as presentation ambiguity.
- Currency: "$" symbol only. USD is never stated on the page → currency designation UNKNOWN (US-dollar presumption is an inference, not a page statement).
- All four in-card "Get Started" buttons link to `href="#"` (no plan-linked signup) — OBSERVED.
- No enterprise/custom tier, no "contact sales" tier, no monthly billing option, no free tier, no trial on the page.

**Legacy pricing card (OBSERVED, HTML comment in the same page source, 2026-09-29):** a commented-out card reads: Basic Plan, "Popular", "Ideal choice for entrepreneurs", "Start at" $49 with `<del>$99 </del>/month`, "Transaction Limit" (not "Daily") 500, Integrations 01. Evidence of an earlier per-month model (~$49/mo, 500 tx/month, 1 integration) later replaced by yearly plans with daily limits. Label: OBSERVED (page source artifact; not a live offer).

### 3.2 What the tiers actually meter (in-app evidence)

OBSERVED in the public app bundle main.568ab1c0.js (2026-09-29) — the in-app plan card renders exactly these five attributes:

| Bundle key | In-app label | Notes from bundle |
|---|---|---|
| `duration_days` | "Plan Duration" (suffix " days") | plans are time-boxed in days |
| `fees` | "Transaction Fee" (suffix "%", 2 decimals) | every package carries a per-transaction fee percentage |
| `tnx_limit` | "Transaction Credits" | total credit pool |
| `daily_tnx_limit` | "Daily Transaction Credits" | note string: "Fee applies on transactions beyond this daily limit" |
| `app_count` | "App Integrations" | values ≥ 1e9 render as "Unlimited" |

Supporting observations: `subscription.transaction_used` and `subscription.transaction_limit` are parsed as integers (count-based metering); `subscription.expiry` shown on dashboard; `/app/subscriptions` page copy "Browse plans, manage your subscription, and review purchase history."; purchase flow has Confirm Purchase / Confirm Downgrade (downgrade requires a typed reason) / Cancel Subscription ("You'll retain access until the end of" the period); endpoints `cryptosafelock/packages`, `purchase`, `subscription-list`, `cancel-subscription`. How the subscription itself is paid (crypto from wallet balance vs external processor) is not visible in the bundle → UNKNOWN.

### 3.3 What "Integrations" means in tier pricing

- On the plans page: bare label "Integrations 02" — undefined. Site-level meaning: **UNKNOWN**; closest on-site wording is the FAQ's list "API integration, plug-ins, mass payouts, and subscriptions" and the gateway page's "transaction and integration limits", neither of which defines the counted unit.
- In-app (OBSERVED): the counted unit is "App Integrations" (`app_count`) = the number of "apps" a merchant may create, where each app = name + required "Webhook URL" (`callback_url`, placeholder "https://yourproject.com/webhook") + generated API key/secret (`generate-apikey`, `regenerate-secret`) + payout configuration ("Payout Address" / `collect_address`).
- Synthesis: an "integration" is best evidenced as **one API-credentialed application/store connection with its own webhook and payout address** (OBSERVED), i.e., roughly "number of stores/sites you can plug in". The marketing-page term remains formally undefined (UNKNOWN on wording alone).

### 3.4 Complete fee inventory (every fee mention found on the public surface)

| Fee topic | What the public surface says (source, 2026-09-29) | Label |
|---|---|---|
| Subscription | Tiers above; "flat subscription based on your transaction and integration limits" (/product/crypto-payment-gateway) | FACT |
| Pay-as-you-go | "at only 2% transaction charges — no subscriptions" (/company/plans) | FACT |
| Overage | 1% / 0.75% / 0.5% / 0.5% "deducted from per transaction" beyond the daily limit (/company/plans); bundle note "Fee applies on transactions beyond this daily limit" | FACT + OBSERVED |
| Gas — who pays | Merchant: "Pay only gas fees and subscription fees." (homepage); repeated on gateway/wallet/card/exchange/about pages | FACT (claimed) |
| Gas — how collected | Site: silent. App bundle: fees accrue (`total_unpaid_fees`) and are paid via `pay-fees` from the in-app wallet ("Wallet balance is less than the outstanding fees.") — mechanism exists for collecting accrued fees from merchant balance; whether it covers gas, overage, or both is not labeled in the bundle | OBSERVED (mechanism) + UNKNOWN (composition) |
| Gas — at cost or marked up | Never addressed | UNKNOWN |
| Sweep/forwarding gas for per-payer deposit addresses | Never addressed (who fronts native coin for sweeps) | UNKNOWN (core question for Agent 4) |
| Swap fee | "Nothing is deducted from your conversion as commission." (/product/crypto-exchange) | FACT (claimed) |
| Swap spread | Rates "shown before you confirm"; whether the rate embeds a spread is never addressed | UNKNOWN |
| Card fees | "We take no cut from your spending."; "only transparent gas fees and your subscription fee" (/product/crypto-card) | FACT (claimed) |
| Card issuance / top-up / FX / ATM fees | Never addressed; issuer/BIN sponsor never named | UNKNOWN |
| Mass-payout fee | "minimal gas fees" only (/product/manage-funds) | FACT (claimed); platform fee per payout UNKNOWN |
| Withdrawal/payout fee to merchant wallet | Never addressed | UNKNOWN |
| Refund handling (payer overpay/underpay/refunds) | Never mentioned anywhere on the site | UNKNOWN |
| Chargebacks | Blog: crypto "eliminates ... chargebacks" (generic education) | MARKETING CLAIM |
| Trial period | Not mentioned; no "trial" string in app bundle | UNKNOWN (no evidence of one) |
| Free tier | None published; the 2% pay-as-you-go option is the de-facto no-subscription entry | FACT |
| Setup/onboarding fee | Not mentioned | UNKNOWN |
| Blockchain Solution (services) pricing | Not published | UNKNOWN |
| "no hidden fees" | /product/manage-funds, /company/about-us, blog | MARKETING CLAIM |
| Blog fee language | "very low transaction fees" (/how-crypto-payment-gateways-...); "subscription-based without transaction fees" (/cryptrum-revolutionizing-...) | FACT (blog; mutually inconsistent) |

### 3.5 UNKNOWN list — fee questions the public site does not answer

1. Currency of plan prices (only "$" shown; USD never stated).
2. Whether $499/$999/$1999/$2999 are the annual totals (natural reading) — "billed annually" is never spelled out.
3. What counts as one transaction against the daily limit: per payment received? per invoice? per payout leg? per chain? per API call? Do swaps, card spends and mass-payout items consume credits? (Bundle shows only integer `transaction_used` vs `transaction_limit` and a separate total `tnx_limit` vs `daily_tnx_limit` — units undefined.)
4. Whether unused daily credits roll over; what "Transaction Credits" (total) covers relative to the daily figure; proration on upgrade.
5. How the 2% pay-as-you-go charge is collected (deducted on-chain? from balance?) and whether it has minimums.
6. Whether the overage percentage is deducted from the settled amount ("deducted from per transaction" suggests yes) or invoiced separately — the pay-fees mechanism suggests accrual + balance debit, but composition is unlabeled.
7. Gas: passed at cost vs marked up; who fronts sweep gas; which chain's native coin the merchant must hold.
8. Swap spread; swap liquidity source.
9. All card economics (issuance, FX, top-up, monthly, ATM), card issuer, card network, availability timeline.
10. Refund/underpay/overpay policy and fees.
11. Payment methods accepted for buying the subscription itself.
12. Any volume-based (value, not count) limits — none are published; limits are transaction-count based.
13. Blockchain Solution service pricing.
14. Whether a trial or refund of subscription exists.

### 3.6 Contradictions & wording drift (pricing-relevant, all FACT-level conflicts)

1. **"Commission-free" vs published percentages.** The headline model is "Commission-Free Subscription Model" and "Zero merchant commission", yet the same page sells a no-subscription option at "2% transaction charges" and every tier carries a 0.5–1% per-transaction overage fee. In practice: commission-free only within your daily credit allowance. (/company/plans vs sitewide claims.)
2. **Daily vs monthly limits.** Plans page: "Daily Transaction Limit". Homepage "Subscription model" blurb and gateway "Pick your plan" step: "monthly transaction limits". Accept-payment page: "transaction volume". The app bundle sides with daily ("Daily Transaction Credits"). Likely stale copy on homepage/gateway pages; recorded as conflicting FACTs.
3. **"Zero transaction fees" vs "very low transaction fees"** across two blog posts (see §3.4).
4. **Currencies:** "300+ cryptocurrencies" (industry page) vs 10 published assets (+BTC/USDC/Bitcoin mentions in prose that the list doesn't back).
5. **Pricing-model churn:** commented-out $49/month card with a 500-transaction (non-daily) limit vs live $499–$2999/year cards with 20–150/day limits — the model pivoted; marketing copy elsewhere wasn't fully updated (supports #2).

### 3.7 Business-model analysis (short)

- **Subscription-instead-of-commission, in numbers.** Using the promo prices and the natural annual reading: Basic $499/yr breaks even against a 1%-commission competitor at ~$50k/yr of volume; Business Plus $2999/yr at ~$300k/yr (0.5-pt comparison: ~$600k). Against a typical 0.5–1% crypto-gateway fee, the tiers are priced to win for merchants doing roughly $50k–$1M+/yr — small-to-mid e-commerce, iGaming and trading operations. The published ceiling (150 tx/day ≈ 54,750 tx/yr) with 0.5% overage keeps genuinely high-volume merchants paying a commission again, so the "commission-free" pitch is really "commission-capped": INFERRED from the published tier and overage numbers.
- **Daily count-based metering.** Limits are counts of transactions per day, not value — cheap to meter, immune to token-price volatility, but blind to ticket size (a 20-tx/day cap suits high-ticket, low-frequency merchants like real estate far better than food & beverage). Overage converts the model into a volume-based fee precisely when merchants succeed. How a "transaction" is counted is UNKNOWN (see §3.5 #3).
- **Integrations as the second axis.** Price scales with the number of API-credentialed apps (stores/platforms) — a proxy for merchant sophistication that costs Cryptrum almost nothing to provision: INFERRED from §3.3.
- **Fee collection design (observed).** Overage/fees accrue as `total_unpaid_fees` and are debited from the merchant's in-app wallet balance on `pay-fees` — meaning the platform must be able to see and gate a balance it credits, which quietly presupposes platform-side balance accounting despite the "no intermediary" marketing (custody implication → Agent 4).
- **Unit economics posture.** Revenue = subscriptions (prepaid, yearly) + 2% PAYG + overage percentages; costs = infra + gas only if Cryptrum fronts sweep gas (UNKNOWN). Prepaid annual subscriptions with count metering give predictable cash flow and no exposure to crypto price swings; the 50%-off strikethrough pricing on every tier suggests early-stage demand generation: INFERRED from published prices.
- **Maturity signal.** Dead plan-card buttons, "UPCOMING PAYMENT TOOLS", legacy pricing in HTML comments, and the absence of payment-link/POS/payout/swap/card strings in the live app bundle all point to a product earlier in its life than the marketing implies — the reliably-live surface is: merchant registration, KYC, apps with API keys + webhooks + payout address, a wallet, and subscription purchase. INFERRED from §2.8 observations.

---

## Sources (grouped)

**Official site — product/marketing pages (all accessed 2026-09-29):**
- https://cryptrum.com/ — homepage: ecosystem, feature grid, core-solution blurbs, industries carousel, testimonials, FAQ, footer/contact
- https://cryptrum.com/home — duplicate of homepage under CMS route (title "Home")
- https://cryptrum.com/product/crypto-payment-gateway — gateway features, 5-step flow, plugins, payment links & invoices
- https://cryptrum.com/product/accept-payment — API, subscription wording, plugins, "UPCOMING PAYMENT TOOLS"
- https://cryptrum.com/product/manage-funds — mass payout flow, RBAC, recurring transactions
- https://cryptrum.com/product/crypto-wallet — non-custodial claims, key storage, batch transfers, wallet API
- https://cryptrum.com/product/crypto-card — card issuance, controls, fee claims
- https://cryptrum.com/product/crypto-exchange — swap engine, rates/fees, settlement claims
- https://cryptrum.com/product/blockchain-solution — services line
- https://cryptrum.com/features — core features + "GET READY TO UPGRADE" (links, POS, invoice)
- https://cryptrum.com/industry-solution — ten industries incl. iGaming; "300+ cryptocurrencies"; "Cryptrum Pay"
- https://cryptrum.com/supported-currencies — 10-asset list
- https://cryptrum.com/company/plans — pricing tiers, 2% PAYG line, overage fees; legacy card in HTML comment
- https://cryptrum.com/company/about-us — pillars, subscription blurbs
- https://cryptrum.com/company/contact-us — contact channels (support@cryptrum.com decoded from Cloudflare email obfuscation; phones +60 19-320 9176 / +1 (332) 270-1535; Seremban address)
- https://cryptrum.com/sitemap.xml , https://cryptrum.com/robots.txt — page discovery; lastmod dates; Disallow /admin/, /Account/

**Official blog (accessed 2026-09-29):**
- https://cryptrum.com/blog — listing (5 posts)
- https://cryptrum.com/ultimate-guide-to-understand-crypto-payment-gateways — generic 5-step gateway flow; integration-type education
- https://cryptrum.com/top-industries-adopting-crypto-payments-in-2025 — industry claims, "300+"
- https://cryptrum.com/evolution-of-payment-gateways-from-traditional-to-crypto — fee-comparison table (2–3.5% vs <1%)
- https://cryptrum.com/cryptrum-revolutionizing-crypto-transactions-in-2025 — "without transaction fees", mass-payment claims
- https://cryptrum.com/how-crypto-payment-gateways-are-transforming-world-s-digital-economy — "5–7%" claim; "India" slip; "direct wallet withdrawals"

**Observed (public, unauthenticated app surface, accessed 2026-09-29):**
- https://app.cryptrum.com/login , https://app.cryptrum.com/register — 1,114-byte create-react-app shell; loads tronweb@6.1.0 via jsdelivr
- https://app.cryptrum.com/static/js/main.568ab1c0.js — routes, `cryptosafelock/*` endpoint names, plan attribute schema, fee-collection strings, payout-address form, "Export Private Key" flow, KYC statuses, webhook form, web3/TronWeb libraries

**Third-party:**
- WebSearch ("Cryptrum" pricing/plans/fees, 2026-09-29) — no third-party source publishes Cryptrum pricing; results were competitor content plus cryptrum.com itself. Nothing usable; nothing cited.

## Fetch Log (every URL attempted this run)

| URL | Method | Outcome (2026-09-29) |
|---|---|---|
| https://cryptrum.com/robots.txt | curl GET | 200, 103 B |
| https://cryptrum.com/sitemap.xml | curl GET | 200, 2,469 B |
| https://cryptrum.com/ | curl GET | 200, 83,438 B |
| https://cryptrum.com/home | curl GET | 200, 72,732 B (duplicate homepage, title "Home") |
| https://cryptrum.com/product/crypto-payment-gateway | curl GET | 200, 43,312 B |
| https://cryptrum.com/product/crypto-wallet | curl GET | 200, 40,232 B |
| https://cryptrum.com/product/crypto-card | curl GET | 200, 40,347 B |
| https://cryptrum.com/product/crypto-exchange | curl GET | 200, 41,933 B |
| https://cryptrum.com/product/blockchain-solution | curl GET | 200, 38,092 B |
| https://cryptrum.com/product/accept-payment | curl GET | 200, 40,672 B |
| https://cryptrum.com/product/manage-funds | curl GET | 200, 40,261 B |
| https://cryptrum.com/features | curl GET | 200, 40,356 B |
| https://cryptrum.com/industry-solution | curl GET | 200, 43,159 B |
| https://cryptrum.com/supported-currencies | curl GET | 200, 40,137 B |
| https://cryptrum.com/company/plans | curl GET | 200, 44,187 B |
| https://cryptrum.com/company/about-us | curl GET | 200, 42,217 B |
| https://cryptrum.com/company/contact-us | curl GET | 200, 40,599 B |
| https://cryptrum.com/notices | curl GET | 200 but soft-404: "No content exists at /notices" |
| https://cryptrum.com/blogs | curl GET | 200 but soft-404: "No content exists at /blogs" |
| https://cryptrum.com/events | curl GET | 200 but soft-404: "No content exists at /events" |
| https://cryptrum.com/gallery | curl GET | 200 but soft-404: "No content exists at /gallery" |
| https://cryptrum.com/blog | curl GET | 200, 38,385 B (real blog listing) |
| https://cryptrum.com/ultimate-guide-to-understand-crypto-payment-gateways | curl GET | 200, 54,739 B |
| https://cryptrum.com/top-industries-adopting-crypto-payments-in-2025 | curl GET | 200, 56,116 B |
| https://cryptrum.com/evolution-of-payment-gateways-from-traditional-to-crypto | curl GET | 200, 64,268 B |
| https://cryptrum.com/cryptrum-revolutionizing-crypto-transactions-in-2025 | curl GET | 200, 52,636 B |
| https://cryptrum.com/how-crypto-payment-gateways-are-transforming-world-s-digital-economy | curl GET | 200, 48,186 B |
| https://app.cryptrum.com/login | curl GET | 200, 1,114 B (SPA shell) |
| https://app.cryptrum.com/register | curl GET | 200, 1,114 B (SPA shell, same bytes) |
| https://app.cryptrum.com/static/js/main.568ab1c0.js | curl GET | 200, 2,144,184 B (public bundle; string analysis only) |
| WebSearch: "Cryptrum" pricing OR plans OR fees crypto payment gateway | WebSearch | OK; no third-party Cryptrum pricing sources found (only cryptrum.com + unrelated competitor pages) |

No fetch failures, timeouts, or Cloudflare challenges occurred this run. No login, registration, form submission, or non-GET request was made. FAQ content: no dedicated FAQ page exists; the same 5-question FAQ block is embedded on every page (captured from https://cryptrum.com/, 2026-09-29).
