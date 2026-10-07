# Agent 3 — API, Plugins & Integration Surface (Part B §8)

Run date: 2026-09-29. All URLs accessed 2026-09-29 (UTC) unless noted. Method: passive single GETs (curl with browser UA), public registry/marketplace JSON APIs, Wayback CDX, WebSearch. No signups, no logins, no fuzzing beyond the brief's allowed list; the only additional GETs were to URLs discovered inside published content (the app's public JS bundle, Wayback-archived pages).

**Bottom line:** Cryptrum has **no public API documentation anywhere** — no docs subdomain (NXDOMAIN ×4), no docs path (soft-404s), no docs link on the marketing site, and zero occurrences of "documentation/swagger/postman/openapi" in the merchant dashboard's own 2.1 MB JS bundle. There are **no SDKs, no packages, no plugins, no Postman workspace, no GitHub org, no mobile/POS apps** on any public registry or marketplace, despite the marketing site claiming plugins for "WordPress, WooCommerce, Shopify". However, the **public, unauthenticated JS bundle of app.cryptrum.com leaks the entire merchant-dashboard API surface**: base URL `https://admin.cryptrum.com/api` (a PHP 8.4 / Laravel+Livewire backend), a complete endpoint map under the namespace **`cryptosafelock/`** — which matches **cryptosafelock.com**, a now-suspended "self-hosted crypto payment gateway" brand whose archived product PDF describes the identical feature set. Cryptrum is, on this evidence, a cloud-hosted deployment/rebrand of the "Crypto SafeLock" codebase.

---

## 1. API documentation location: NOT FOUND (and no gate found either)

There is no signup-gated docs portal visible from public surfaces; the gate, if any, is *inside* the authenticated dashboard or handled manually (the dashboard bundle itself contains no docs URL, so docs are most likely delivered out-of-band after registration, or do not exist as a self-serve artifact).

### Attempt table (docs discovery)

| # | URL | Result | Evidence |
|---|-----|--------|----------|
| 1 | https://docs.cryptrum.com | **DNS does not resolve** (curl exit 6, NXDOMAIN) | OBSERVED, 2026-09-29 |
| 2 | https://api.cryptrum.com | **DNS does not resolve** (curl exit 6) | OBSERVED, 2026-09-29 |
| 3 | https://developer.cryptrum.com | **DNS does not resolve** (curl exit 6) | OBSERVED, 2026-09-29 |
| 4 | https://developers.cryptrum.com | **DNS does not resolve** (curl exit 6) | OBSERVED, 2026-09-29 |
| 5 | https://cryptrum.com/docs | HTTP **200 but soft-404**: `<title>Page not found</title>`, `<h1>Page not found` (33,113 B) | OBSERVED |
| 6 | https://cryptrum.com/api | HTTP **200 soft-404**, same "Page not found" body (33,127 B) | OBSERVED |
| 7 | https://cryptrum.com/developers | HTTP **200 soft-404**, same (33,109 B) | OBSERVED |
| 8 | https://app.cryptrum.com | HTTP 200, 1,114 B create-react-app shell; no docs link in HTML | OBSERVED |
| 9 | cryptrum.com homepage + /features + /product/crypto-payment-gateway | HTTP 200 each; **zero hrefs** matching doc/api/developer/swagger/redoc/postman/github/telegram/discord; only external link found: one Facebook profile (`facebook.com/profile.php?id=61587051579814`) | OBSERVED |
| 10 | app dashboard bundle main.568ab1c0.js (2,144,184 B) | grep counts: `documentation` 0, `swagger` 0, `postman` 0, `openapi` 0, `api-doc` 0 (`sandbox` 1 = DOM-attribute list, library noise) | OBSERVED |
| 11 | Wayback CDX cryptrum.com* (full history) | No `/docs`, `/api`, `/developer` path ever archived; history shows WordPress-era paths (`/author/admin/`, `/tag/*`, `/category/*`) and 2025 `.html` static pages | OBSERVED (web.archive.org CDX) |

Marketing-site wording (FACT, cryptrum.com/product/crypto-payment-gateway, 2026-09-29): "Connect through our developer-friendly API or drop in a plugin for WordPress, WooCommerce, Shopify" (≤15-word quote). No link accompanies the claim.

**Conclusion:** Docs status = **gated-at-signup at best; no public gate location exists**. The precise statement for the record: *no documentation URL is discoverable from any public Cryptrum surface, including the client code of the dashboard itself.* (UNKNOWN whether documentation exists at all; the predecessor product PDF advertised "complete documentation and API support" as part of a self-hosted purchase — see §3.)

---

## 2. API surface established from public evidence

All items below are **OBSERVED** from the public, unauthenticated JS bundle `https://app.cryptrum.com/static/js/main.568ab1c0.js` (fetched 2026-09-29; referenced by the public page `https://app.cryptrum.com`), unless labeled otherwise. This is the *dashboard↔backend* API (first-party). The *merchant-server↔gateway* API (create payment/invoice, webhook signing) is *not* present in this bundle → UNKNOWN except where noted.

### 2.1 Base URLs and build-time config (exact identifiers, baked into the bundle)

- `REACT_APP_BASE_URL:"https://admin.cryptrum.com/api"` — the only backend host in the entire bundle (23 total `admin.cryptrum.com` occurrences; no pay./checkout./api. host exists in the code).
- `REACT_APP_IMG_URL:"https://admin.cryptrum.com/api/images"` — asset/logo/KYC-image serving.
- `REACT_APP_2FA:"https://quickchart.io/qr?text="` — 2FA QR codes rendered via third-party quickchart.io (i.e., TOTP provisioning payload is passed to an external service in a URL query — security-relevant; Agent 6 should note).
- `REACT_APP_SECRET_KEY:"21rwf8!&!RFhfi#!111846FWFHvxbf#dcd87&@"` — a hardcoded client-side "secret" shipped to every visitor (purpose not established from strings; likely local encryption/obfuscation. Publishing note: this value is already public in the bundle).
- `REACT_APP_NAME:"Cryptrum"`, `REACT_APP_Amount_Symbol:""`.

### 2.2 Backend identification (OBSERVED, single passive GETs to host found in published code)

- `https://admin.cryptrum.com/` → HTTP 200 login page, header `x-powered-by: PHP/8.4.14`, HTML author meta "Phoenixcoded" (admin-template vendor), scripts `livewire/livewire.min.js?id=df3a17f2`, Livewire CSRF markers → **Laravel + Livewire admin panel**; jQuery/Bootstrap/ApexCharts/Quill/toastr/Choices.js from CDNs; Cloudflare in front. Accessed 2026-09-29.
- `https://admin.cryptrum.com/api` (bare base) → HTTP 404 custom page, same `x-powered-by: PHP/8.4.14`.
- So: React (CRA) merchant dashboard at app.cryptrum.com → REST calls to a PHP/Laravel backend at admin.cryptrum.com/api, which also hosts the staff panel. INFERRED: "admin" host doubles as API origin; not publicly disclosed — inferred from the hardcoded base URL plus the login page on the same host.

### 2.3 Auth model (dashboard API)

- Scheme: `Authorization: "Bearer " + token`, `Content-Type: application/json`, `Accept: application/json` (axios instance; exact concatenations visible in bundle).
- Session token stored client-side under cookie/storage key `authToken` (18 `.get("authToken")` call sites, js-cookie).
- 401 handling: every wrapper returns "Session timed out due to inactivity. Please sign in again."
- Login is two-step: `POST /pre-login` then `POST /login` (login request itself carries a Bearer — i.e., a pre-login token; 2FA flows via `resendotp` / `authentication` / `change-2fa`).
- Sensitive-action re-auth: a modal collects `authType` ∈ **`"mpin"`** (4-digit; "Enter your 4 digit MPIN to continue"), **`"otp"`** (6-digit), **`"authenticator"`** (TOTP) and merges the code into the same endpoint payload (observed on the payout-address change flow).
- Support impersonation endpoint exists: `POST /login-as-user` (staff→merchant session takeover; security/ops signal).

### 2.4 Endpoint map extracted from the bundle (method known only where the concrete axios call is visible; generic wrappers `gf(path, payload)` = POST with Bearer, GET wrapper analogous)

Account/auth (relative to `https://admin.cryptrum.com/api`):
`/pre-login`, `/login`, `/register`, `/verify-email`, `/resendotp`, `/forget-password`, `/logout`, `/login-as-user`, `authentication`, `change-2fa`, `change-password`, `change-mpin`, `change-picture`, `update-profile`, `check/username/`, `check/user/`, `countries`, `doc-type`, `upload-kyc`, `dashboard`, `balance`.

Gateway namespace **`cryptosafelock/`** (exact strings as shipped, incl. two with a trailing space — sloppy but verbatim):
- Apps (integrations): `cryptosafelock/get-apps`, `create-app`, `update-app`, `app-details/`
- Credentials: `cryptosafelock/generate-apikey`, `regenerate-secret`, `token-list/`, `revoke-token/`, `update-permissions/`, `available-token-permission`
- Payment methods: `cryptosafelock/available-payment-methods`, `"cryptosafelock/use-payment-method "`, `"cryptosafelock/update-payment-method "`
- Money/reporting: `cryptosafelock/fetch-balance/`, `fees-overview`, `pay-fees`, `daily-transactions`
- Billing: `cryptosafelock/packages`, `purchase`, `subscription-list`, `cancel-subscription/`
- **Custody-critical:** `cryptosafelock/export-operation-wallet`

Wallet product namespace: `cryptosafelockwallet/accounts`.

### 2.5 Merchant "app" (integration) object and credentials

- Create-app form fields (exact): `app_name`, `project_url`, `whitelist_ip` ("optional"), `callback_url` (label "Webhook URL", **required**, URL-regex validated, placeholder `https://yourproject.com/webhook`), `info`.
- Create-app response yields **`app_secret`** and **`public_key`** (shown with copy buttons; "App Key" = public_key; secret regenerable via `regenerate-secret`).
- Separate **API key** flow (`generate-apikey`): success screen "API Key Generated Successfully!" + "Copy and save your API key securely. You won't be able to see it again." → API key (`token`) displayed **once**; `token-list/` + `revoke-token/` + `update-permissions/` + `available-token-permission` imply **multiple, revocable, permission-scoped API tokens per app** (permission checklist UI populated from `available-token-permission` as `{title, value}` items).
- INFERRED (not publicly disclosed — inferred from field names): merchant-server API auth = API key/token (+ possibly public_key/app_secret signing), constrained by optional IP whitelist. Header names for the server-to-server API: UNKNOWN (no docs, no plugin code exists to read).

### 2.6 Webhooks

- DOCUMENTED-in-UI (OBSERVED in bundle): one webhook URL per app (`callback_url`), required at app creation, editable later. Placeholder `https://yourproject.com/webhook`.
- Signing algorithm, signature header, event list, retry policy, IPN payload: **UNKNOWN** — nothing in the bundle (webhooks are consumed by merchant servers; their contract lives in the gated/nonexistent docs. No plugin source exists anywhere to read an IPN handler from — see §4).

### 2.7 Payment-method / payout-address model (key input for Agent 4)

- Per app, merchants enable payment methods per asset+network (fields: `payment_method_id`, `network_name`, `network_type`, logo; toggles `deposit_status` and `withdraw_status` with values 0/1; UI "Enable/Disable Withdrawal for <asset>").
- Each method carries a merchant-entered **`collect_address`** ("Enter Payout Address" modal, button "Deposit Wallet"; stored truncated-displayed `first10 + "******" + last10`; error string, verbatim typo: "Payout addrress is required").
- Address validation branches on `network_type`: `"EVM"` → `/^(0x)?[0-9a-fA-F]{40}$/`; else TRON → `/^T[1-9A-HJ-NP-Za-km-z]{33}$/`. **Only these two families exist in the dashboard code** → chain support is EVM-family + TRON, consistent with the marketing chain list.
- Changing the payout address posts to `"cryptosafelock/update-payment-method "` and requires MPIN/OTP/authenticator re-verification.
- `cryptosafelock/export-operation-wallet` + UI strings "Export Private Key", "Private Key Export", "Private Key:", "Private Key Copied!" → each app has a platform-generated **operation wallet whose private key the merchant can export**. Combined with `pay-fees`/`fees-overview` ("merchant pays gas") this fits a model where the platform creates per-app hot/operations wallets, deposits are collected/swept, and payouts go to the merchant's `collect_address`. (Full hypothesis weighing = Agent 4; this is the evidence handoff.)
- Client-side crypto capability shipped in the dashboard: **ethers.js** (Mnemonic/SigningKey/pbkdf2/keccak256, keystore cipher string `"aes-128-ctr"` present), **web3.js v4** (incl. `web3-rpc-providers` with `networkHostMap[...] + ".publicnode.com"` — PublicNode RPC host map; whether actually called is UNKNOWN), **TronWeb** bundled *and* loaded again as `<script src="https://cdn.jsdelivr.net/npm/tronweb@6.1.0/dist/TronWeb.js">` on the page shell, exposing `generateAccountWithMnemonic`, `generateRandom`. → The browser can generate and encrypt keys locally; supports the "encrypted key storage" wallet-product claim. OBSERVED (presence in bundle); actual runtime use INFERRED only.

### 2.8 Other surface facts from the bundle

- Dashboard route map (react-router `path:` literals): `/login`, `/Register`, `/Reset`, `/verify-email`, `/changepassword`, and authed area `/app/*`: `dashboard`, `wallet`, `create-app`, `my-app/:id`, `all-app`, `kyc`, `authentication`, `subscriptions`, `usages`, `consumptions`, `history`, `support`, `profile`.
- Invoice/history table: field `invoice_id` (monospace), numeric `status` with badge branches observed: `0` → "Expired", `1` → success badge, `2` → "Canceled" (KYC context uses `2` → "Rejected"); other label strings present: "Pending", "Completed", "Confirmed", "Failed", "Approved", "Under Review".
- Metering/subscription UI: "Upgrade Plan", "Upgrade your tier", "Plan Duration", "Remaining", "Limit exceeded" + endpoints `packages`/`purchase`/`subscription-list`/`cancel-subscription/` → in-dashboard self-serve subscription with usage metering (`/usages`, `/consumptions`, `daily-transactions`).
- Support: `/support` route with chat UI ("msg-send-area", image send) → built-in ticket/chat, no third-party widget host observed.
- QR generation for payments/2FA via `https://quickchart.io/qr` (third-party).
- Block-explorer link bases hardcoded: tronscan.io, bscscan.com, polygonscan.com, optimistic.etherscan.io, explorer.fantom.network, etherscan.io.
- **No sandbox/test-mode flag, no testnet selector** anywhere in the dashboard bundle (only library-internal testnet tables from ethers/web3). Sandbox/test mode: **UNKNOWN/likely absent**.
- Pagination, idempotency keys, rate limits, error-code catalog for the server API: **UNKNOWN** (no docs).
- No OpenAPI/Swagger spec exposed anywhere (0 hits in bundle; no docs host).
- Deployment freshness: archived app shell 2025-08-04 used bundle `main.1a017adf.js`; current shell (last-modified 2026-05-21) uses `main.568ab1c0.js` → at least one major redeploy; CRA meta description still the default "Web site created using create-react-app".

---

## 3. The "cryptosafelock" finding (namespace → predecessor/white-label product)

- OBSERVED: every gateway endpoint in Cryptrum's dashboard is namespaced `cryptosafelock/` (and `cryptosafelockwallet/`).
- OBSERVED (2026-09-29): `https://cryptosafelock.com/` now serves an "Account Suspended" hosting page (HTTP 200, title "Account Suspended").
- FACT (Crypto SafeLock's own archived materials, via Wayback snapshot 2025-08-15, accessed 2026-09-29): the archived homepage (title "Crypto SafeLock") linked a 10-page product PDF `Crypto SafeLock_V1.0.pdf`. Extracted text (paraphrased; short verbatim quotes ≤15 words):
  - Positioning: "self-hosted payment solution with no third party interference" and zero transaction fees; merchants get "complete control over private keys, batch withdrawals".
  - Feature list mirrors Cryptrum's gateway page 1:1: developer-friendly **API integration**; "Create unique deposit addresses for every user"; pay "only the actual network fees"; accept payments "without a time-consuming identification check" (no payer KYC); "Batch processing of payment withdrawal"; multi-network support; "secure access to your private keys".
  - Deployment flow: "Self-hosted installation with complete documentation and API support" → connect via API → manage in dashboard → "Direct payouts without custody".
  - Currencies named: Ethereum, USDT, BNB "and more".
- Third-party: StreetInsider/GlobePRWire press release (May 2025) marketed "Crypto SafeLock Exchange" (found via WebSearch 2026-09-29; not fetched).
- INFERRED (not publicly disclosed — inferred from the shared API namespace, identical feature vocabulary, and timeline): **Cryptrum is a hosted deployment/rebrand of the Crypto SafeLock software** (self-hosted product → suspended brand → cloud "subscription" offering under Cryptrum). Alternative reading (same developer selling both) not excluded. Consequence for the build spec: the "cloud-hosted, decentralized" marketing sits on what was sold as a *self-hosted script with merchant-held keys* — i.e., a deployable PHP package per tenant or a multi-tenant fork; UNKNOWN which.
- Follow-up lead for Agent 1: WebSearch surfaced a Justia trademark-owner page "Acosta, Steve Trademarks" alongside cryptosafelock.com results (not fetched/verified this run).

---

## 4. Plugins, SDKs, packages, code search: complete zero (absence is the finding)

Marketing claims plugins exist ("drop in a plugin for WordPress, WooCommerce, Shopify" — MARKETING CLAIM, cryptrum.com/product/crypto-payment-gateway, 2026-09-29). **No plugin, package, or repository could be found on any official registry or marketplace.** No plugin source was obtainable anywhere → no DOCUMENTED BEHAVIOR items from plugin code exist in this report, and the server-API contract (endpoints for creating payments, IPN signature scheme) remains UNKNOWN.

### Registry / marketplace zero-result table (all accessed 2026-09-29)

| Surface | Query method | Result |
|---|---|---|
| WordPress.org plugin directory | `api.wordpress.org/plugins/info/1.2` search "cryptrum" | **0 plugins** (`"results":0`) |
| npm | registry search API + exact `registry.npmjs.org/cryptrum` | **0 results**; exact name 404 |
| PyPI | `pypi.org/pypi/cryptrum/json` | **404** (no package) |
| Packagist (PHP) | `packagist.org/search.json?q=cryptrum` | **No cryptrum result** (only cryptomus/cryptman name-neighbors) |
| RubyGems | API search | **`[]`** |
| NuGet | azuresearch query | **totalHits 0** |
| Docker Hub | v2 search API | **count 0** |
| GitHub | REST search API `q=cryptrum` + `/users/cryptrum` | **1 repo, unrelated** (`prasonkc/cryptrum`, "Encrypted secure forum"); org/user `cryptrum` **404**; domain-scoped WebSearch: only similarly-named unrelated projects (cryptum, cryptr, cryptorum) |
| Postman public workspaces | WebSearch (incl. postman.com-scoped) | **Nothing** |
| Shopify App Store | `apps.shopify.com/search?q=cryptrum` (HTTP 200) | **No app cards**; "cryptrum" appears only as echoed query in nav URLs |
| WooCommerce | covered by WordPress.org zero + WebSearch "cryptrum woocommerce/plugin" | **Nothing** |
| OpenCart marketplace | search page HTTP 200, 108 "cryptrum" hits | **All hits are filter-URL echoes; zero `extension_id` links** |
| PrestaShop Addons | direct search **HTTP 403 (blocked)**; fallback: addons.prestashop.com-scoped WebSearch | **Nothing** |
| WHMCS Marketplace | search HTTP 200 | **0 occurrences of "cryptrum"** in results page |
| Adobe/Magento Marketplace | direct search **HTTP 406 (blocked)**; fallback scoped WebSearch | **Nothing** |
| CS-Cart marketplace | search HTTP 200 (first URL pattern 404) | **No listing** (6 raw byte-level hits = query echo; no product contexts) |
| Ecwid | app search page HTTP 200 (JS-rendered, 0 hits) + ecwid.com-scoped WebSearch | **Nothing** |

### 5. POS / mobile apps

| Store | Method | Result |
|---|---|---|
| Apple App Store | iTunes Search API `term=cryptrum&entity=software` | **No app named Cryptrum** (only fuzzy crypto-app matches: CoinCap, Ledger, MoonPay, …) |
| Google Play | `play.google.com/store/search?q=cryptrum&c=apps` (HTTP 200, 1.06 MB) + WebSearch | **No app** — "cryptrum" appears only as the echoed query/title of the search page |

The dashboard's **MPIN** concept (4-digit PIN re-auth, `change-mpin`) is the kind of primitive a POS/mobile app would use, but no such app is published. POS feature: UNKNOWN beyond the marketing claim (no "point of sale" strings in the dashboard bundle; the string "pos" there is proof-of-stake library noise).

### 6. Developer community channels

- OBSERVED: home, /features, /product/crypto-payment-gateway contain **no Telegram/Discord/GitHub links**; the only external social href found is one Facebook profile. Telegram/Discord developer channels: **none advertised** on fetched pages (other pages = other agents' scope).

---

## 7. What this means for §8 of the final document (concise labels)

| Claim | Label | Source (2026-09-29) |
|---|---|---|
| No public API docs; no docs/api/developer subdomains (NXDOMAIN); /docs,/api,/developers are soft-404s | OBSERVED | curl attempts, table §1 |
| Marketing claims "developer-friendly API" + WordPress/WooCommerce/Shopify plugins | MARKETING CLAIM (plugins contradicted by marketplace zeros) | cryptrum.com/product/crypto-payment-gateway |
| Dashboard API base = https://admin.cryptrum.com/api; images at /api/images | OBSERVED | app bundle main.568ab1c0.js |
| Backend = PHP 8.4.14, Laravel+Livewire admin ("Phoenixcoded" template) behind Cloudflare | OBSERVED | admin.cryptrum.com headers/HTML |
| Dashboard auth: Bearer token (`authToken`), two-step /pre-login→/login, OTP/TOTP/MPIN re-auth enum `mpin|otp|authenticator`; staff `/login-as-user` | OBSERVED | app bundle |
| Full dashboard endpoint map incl. `cryptosafelock/*` namespace (list §2.4) | OBSERVED | app bundle |
| Per-app credentials: `public_key` + `app_secret` (regenerable) + one-time-shown API key; revocable permission-scoped tokens; optional `whitelist_ip` | OBSERVED | app bundle |
| One required webhook `callback_url` per app; placeholder `https://yourproject.com/webhook` | OBSERVED | app bundle |
| Webhook events/signing/retries; server-API endpoints (create payment etc.); pagination/idempotency; rate limits | UNKNOWN | absence of docs/plugins |
| No sandbox/test-mode in dashboard code | OBSERVED (absence in bundle) | app bundle |
| Payout model: per-asset `collect_address` (EVM `0x{40hex}` / TRON `T{33base58}` only), MPIN-protected changes; `export-operation-wallet` + "Export Private Key" UI; `pay-fees`/`fees-overview` | OBSERVED | app bundle |
| Client ships ethers.js + web3.js (PublicNode host map) + TronWeb 6.1.0 (CDN) with mnemonic account generation, aes-128-ctr keystore strings | OBSERVED | app bundle + page shell |
| 2FA QR + payment QR via quickchart.io; hardcoded `REACT_APP_SECRET_KEY` in public bundle | OBSERVED | app bundle |
| `cryptosafelock/` namespace ↔ cryptosafelock.com product; CSL site now "Account Suspended"; archived CSL PDF describes identical feature set as self-hosted product with merchant-held keys | OBSERVED (namespace, suspension) + FACT (archived CSL PDF content, Wayback 2025-08-15) |
| Cryptrum = hosted rebrand/deployment of Crypto SafeLock codebase | INFERRED — not publicly disclosed; inferred from shared namespace, feature parity, timeline |
| No SDKs/packages/plugins/apps on npm, PyPI, Packagist, RubyGems, NuGet, Docker Hub, GitHub, Postman, WordPress.org, Shopify, OpenCart, PrestaShop, WHMCS, Adobe/Magento, CS-Cart, Ecwid, Apple App Store, Google Play | OBSERVED (zero-result table §4–5) | registries as listed |

---

## Sources (grouped)

**Official Cryptrum site (accessed 2026-09-29)**
- https://cryptrum.com/ — homepage; no docs/dev links; Facebook-only social link.
- https://cryptrum.com/features — subscription/commission-free copy; "plugins, developer-friendly APIs".
- https://cryptrum.com/product/crypto-payment-gateway — API/plugin marketing claim (WordPress/WooCommerce/Shopify).
- https://cryptrum.com/docs, /api, /developers — soft-404 evidence.

**Cryptrum application surfaces (accessed 2026-09-29)**
- https://app.cryptrum.com — public CRA shell; TronWeb 6.1.0 CDN script; bundle reference.
- https://app.cryptrum.com/static/js/main.568ab1c0.js — the 2.1 MB public bundle; source of the endpoint map, credentials model, payout/custody signals, config constants.
- https://admin.cryptrum.com/ and https://admin.cryptrum.com/api — PHP 8.4.14 / Laravel+Livewire login page; 404 on bare /api.

**Crypto SafeLock (predecessor brand)**
- https://cryptosafelock.com/ — now "Account Suspended" (2026-09-29).
- https://web.archive.org/web/20250815003545/https://cryptosafelock.com/index.html — archived brochure homepage.
- https://web.archive.org/web/20250815003439/https://cryptosafelock.com/assets/pdf/Crypto%20SafeLock_V1.0.pdf — 10-page product PDF (self-hosted gateway, per-payer addresses, no payer KYC, batch withdrawals, private-key access).
- StreetInsider Globe PR Wire item "Crypto SafeLock Exchange…" (May 2025) — surfaced via WebSearch 2026-09-29, not fetched.

**Registries / marketplaces / stores (all accessed 2026-09-29)** — api.wordpress.org, registry.npmjs.org, pypi.org, packagist.org, rubygems.org, azuresearch-usnc.nuget.org, hub.docker.com, api.github.com, apps.shopify.com, www.opencart.com, addons.prestashop.com (403), marketplace.whmcs.com, commercemarketplace.adobe.com (406), marketplace.cs-cart.com, www.ecwid.com, itunes.apple.com, play.google.com — see zero-result tables §4–5.

**Archive/lookup infrastructure** — web.archive.org CDX API (cryptosafelock.com*, cryptrum.com*, app.cryptrum.com*, admin.cryptrum.com*).

## Fetch Log (every URL attempted this run → outcome)

| URL | Outcome |
|---|---|
| https://docs.cryptrum.com | curl exit 6 — DNS not resolved |
| https://api.cryptrum.com | curl exit 6 — DNS not resolved |
| https://developer.cryptrum.com | curl exit 6 — DNS not resolved |
| https://developers.cryptrum.com | curl exit 6 — DNS not resolved |
| https://cryptrum.com/docs | 200, 33,113 B — soft-404 "Page not found" |
| https://cryptrum.com/api | 200, 33,127 B — soft-404 |
| https://cryptrum.com/developers | 200, 33,109 B — soft-404 |
| https://app.cryptrum.com | 200, 1,114 B — CRA shell (headers: last-modified 2026-05-21) |
| https://cryptrum.com/ | 200, 83,448 B |
| https://cryptrum.com/features | 200, 40,371 B |
| https://cryptrum.com/product/crypto-payment-gateway | 200, 43,322 B (first attempt in batch failed from a zsh 1-indexing bug — refetched OK) |
| https://app.cryptrum.com/static/js/main.568ab1c0.js | 200, 2,144,184 B; no sourceMappingURL |
| https://registry.npmjs.org/-/v1/search?text=cryptrum&size=10 | 200 — total 0 |
| https://registry.npmjs.org/cryptrum | 404 |
| https://packagist.org/search.json?q=cryptrum | 200 — no cryptrum package |
| https://rubygems.org/api/v1/search.json?query=cryptrum | 200 — [] |
| https://azuresearch-usnc.nuget.org/query?q=cryptrum | 200 — totalHits 0 |
| https://pypi.org/pypi/cryptrum/json | 404 |
| https://hub.docker.com/v2/search/repositories/?query=cryptrum | 200 — count 0 |
| https://api.github.com/search/repositories?q=cryptrum | 200 — 1 unrelated repo |
| https://api.github.com/users/cryptrum | 404 |
| https://api.wordpress.org/plugins/info/1.2/?action=query_plugins&request[search]=cryptrum | 200 — results 0 |
| https://apps.shopify.com/search?q=cryptrum | 200, 100,076 B — no app cards |
| https://admin.cryptrum.com/ | 200, 16,560 B — login page, PHP/8.4.14 |
| https://admin.cryptrum.com/api | 404, 1,378 B — custom 404 |
| https://www.opencart.com/index.php?route=marketplace/extension&filter_search=cryptrum | 200, 44,244 B — echo only, no listings |
| https://addons.prestashop.com/en/search?search_query=cryptrum | **403 blocked** — fallback WebSearch used |
| https://marketplace.whmcs.com/search?q=cryptrum | 200, 25,563 B — 0 hits |
| https://commercemarketplace.adobe.com/catalogsearch/result?q=cryptrum | **406 blocked** — fallback WebSearch used |
| https://marketplace.cs-cart.com/search/?...q=cryptrum (route 1) | 404 (wrong route) |
| https://marketplace.cs-cart.com/add-ons/?q=cryptrum&dispatch=products.search | 200, 158,076 B — query echo only |
| https://www.ecwid.com/apps/search?q=cryptrum | 200, 982,520 B — JS-rendered, 0 hits (inconclusive; WebSearch fallback nothing) |
| https://itunes.apple.com/search?term=cryptrum&entity=software&limit=10 | 200 — no Cryptrum app |
| https://play.google.com/store/search?q=cryptrum&c=apps&hl=en | 200, 1,063,730 B — query echo only |
| web.archive.org CDX cryptosafelock.com* | 200 — list incl. PDF + index.html snapshots |
| web.archive.org CDX cryptrum.com* | 200 — no docs/api path ever archived |
| web.archive.org CDX app.cryptrum.com* / admin.cryptrum.com* | 200 — app: /, /login, /register (Jul–Aug 2025); admin: never archived |
| https://cryptosafelock.com/ | 200, 7,789 B — "Account Suspended" |
| https://web.archive.org/web/20250815003439/…/Crypto%20SafeLock_V1.0.pdf | 200, 840,943 B — PDF v1.4, 10 pages, text extracted |
| https://web.archive.org/web/20250815003545/…/index.html | 200, 27,694 B — brochure, links only the PDF |
| https://web.archive.org/web/20250804061442/https://app.cryptrum.com/ | 200, 3,837 B — old bundle main.1a017adf.js |
| WebSearch "cryptosafelock" | OK — surfaced cryptosafelock.com + May-2025 PR + Justia trademark page |
| WebSearch cryptrum plugin woocommerce/wordpress/opencart/prestashop/magento | OK — nothing Cryptrum |
| WebSearch cryptrum github/sdk/postman/"api documentation" | OK — nothing Cryptrum |
| WebSearch "cryptrum" app play.google/apps.apple/"point of sale" | OK — no app |
| WebSearch cryptrum (domains: prestashop/adobe/magento/ecwid/whmcs/shopify) | OK — nothing |
| WebSearch cryptrum (domains: github/postman/npmjs/pypi) | OK — only name-collision projects (cryptum, cryptr, cryptorum) |
