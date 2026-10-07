# Agent 1 — Footprint, Company & Stack (Sections 1, 4, 11)

Run date: 2026-09-29 (all fetches this date, UTC, unless noted). Method: passive only — GET requests with a browser User-Agent, dig, whois, openssl, crt.sh CT-log lookup, Wayback CDX, web search. No signups, no logins, no scanning, no Cloudflare bypass.

---

## Section 1 — Company snapshot

### Narrative

"Cryptrum" is the trade name on cryptrum.com; **no legal entity name appears anywhere on the site** (the footer's "Privacy policy" and "Terms & Condition" links point to `privacy-policy.html` / `terms-and-conditions.html`, both of which render a "Page not found" error — there are no published legal terms at all; OBSERVED 2026-09-29). The site gives a Malaysian address in Seremban and two phone numbers (Malaysian mobile + US), but the strongest public evidence points to Cryptrum being a **product of ITSpectrum Solution Private Limited, a 10–50-person software agency in Kolkata, India**, not an independent Malaysian operating company:

- A press release distributed via IssueWire (2025-07-03) by ITSpectrum Solutions announces Cryptrum ("B2C") among its product suite (with Crypto SafeLock "B2B", Web3 Wallet Suite, MLM Block Solutions, FOREX CRM Suite) and names directors **Rohan Jha and Prosenjit Mondal**, Kolkata address (Astra Towers, Rajarhat, New Town). [FACT — fetched]
- The mail server `mail.cryptrum.com` (also the bare IP in Cryptrum's SPF record, 173.248.136.99, AccuWebHosting/Handy Networks, US) has reverse DNS **`se50accu12006.itspectrumsolutions.in`**. [OBSERVED]
- `design.cryptrum.com` is an open directory ("Index of /") of ~22 design-mockup folders including **`ITS-Product/`**, **`Schoolsoft/`**, **`VastCRM/`** and a long list of retail-FX/crypto-broker brand names (Apex-Markets, FazoFx, NorvoFx, Piptrex, HSI-broker, BlockBridgex, Moneymagnate, Oracle-Reactor, PrimeOrbitAi2, CryptoSafeLock, GainX, Heddge-Capitals, Crown, P.K-Associates, AI-prime-groups, Gifx-Prime-Markets2). Vast CRM is ITSpectrum's forex-CRM product (listed as a VertexFX partner at hybridsolutions.com per search results), matching the `vertexfx.` and `mt5.` subdomains. [OBSERVED; interpretation INFERRED]
- The marketing site's own asset names are `SchoolCMS.Web.*` — a repurposed school-CMS codebase; leftover school-template artifacts survive in production: meta description "Knowledge, character, community", an `info@school.local` string, and sitemap routes /notices, /events, /gallery, /blogs that render "Page not found". [OBSERVED]
- Crunchbase lists Cryptrum as a product of "ITSpectrum Solutions" (search snippet; direct fetch returned 403). ITSpectrum's LinkedIn reports 11–50 employees; Clutch reports 10–49, founded 2015, services including ASP.NET, Laravel, React Native, blockchain/crypto-exchange development. [Third-party]
- Cryptrum's blog content is conspicuously India-centric (RBI statistics, UPI/NPCI history, "India ranks #1 … Chainalysis … 2025"; one post alternates between "India's goal" and "World's digital economy" as if adapted from India-focused copy). [OBSERVED text; origin inference INFERRED]

Timeline: domain registered 2017-11-01 (GoDaddy, registrant privacy-proxied); the domain hosted a "Coming Soon" countdown as late as Dec 2021 (Wayback); a cPanel shared-hosting era (2020 CT certs incl. `mixer.`, `jimta.`, webmail/cpanel names) and a 2022–2025 era of `p1…p19` "project" subdomains and trading-platform demos precede the gateway. The Cryptrum gateway product itself launched around **July 2025** (IssueWire PR 2025-07-03; first Wayback capture of app.cryptrum.com 2025-08-04; site copyright "© 2025"; blog begins Nov 2025). The domain registration runs only to **2026-11-01** (single-year renewal; ~1 month from run date). [OBSERVED/FACT per row below]

Regulatory (classification signals only): Cryptrum does **not** appear on Securities Commission Malaysia's list of Registered Digital Asset Exchanges (5 registered RMOs as of the list dated 2026-07-20: HATA Digital, Luno Malaysia, MX Global, SINEGY DAX, Kinetic DAX — fetched directly from sc.com.my). Note a payment gateway is not necessarily a DAX, so absence from that list is expected either way; the classification-relevant point is that no Malaysian registration or license of any kind is claimed on the site. Web searches surfaced no match for "Cryptrum" on SC's Investor Alert List or BNM's Financial Consumer Alert list; those databases are interactive, so this is an absence-of-search-hits observation, not a full-database check. No SSM (Companies Commission of Malaysia) record for a "Cryptrum" entity surfaced in searches (SSM lookups are paywalled; UNKNOWN whether a Malaysian entity exists).

Reputational/operational-hygiene flags observed in the same footprint: `p1.cryptrum.com` and `mt5.cryptrum.com` currently serve an Indonesian "PUBTOGEL" togel-gambling page (SEO-spam/compromise indicator); `design.` and `p2.` are open directory listings; `p12.` shows "Server Error"; a 2020-era certificate existed for `mixer.cryptrum.com` (host now unresolvable). [OBSERVED]

### Facts table

| Item | Finding | Label | Source | Date |
|---|---|---|---|---|
| Trade name | Cryptrum, "The Best Crypto Payment Gateway" (title tag) | FACT | https://cryptrum.com/ | 2026-09-29 |
| Legal entity behind cryptrum.com | Not stated anywhere on site; no ToS/privacy pages exist (links render "Page not found") | OBSERVED (absence) | https://cryptrum.com/privacy-policy.html, /terms-and-conditions.html | 2026-09-29 |
| Malaysian company registration | No SSM record surfaced via search; SSM e-Info requires paid lookup | UNKNOWN | (searches, 2026-09-29) | 2026-09-29 |
| Developer/operator link | Cryptrum announced as a product of ITSpectrum Solutions; directors Rohan Jha, Prosenjit Mondal; Kolkata HQ | FACT (company-issued PR) | https://www.issuewire.com/itspectrum-solutions-leads-the-blockchain-revolution-with-innovative-decentralized-solutions-1836613044216130 (PR dated 2025-07-03) | 2026-09-29 |
| Corroboration of ITSpectrum link | rDNS of Cryptrum mail-server IP = se50accu12006.itspectrumsolutions.in; `ITS-Product/`, `VastCRM/`, `Schoolsoft/` folders on design.cryptrum.com | OBSERVED | whois/dig 173.248.136.99; https://design.cryptrum.com/ | 2026-09-29 |
| Corroboration (third-party) | Crunchbase lists Cryptrum + Vast CRM under "ITSpectrum Solutions" (snippet; page fetch 403) | Third-party | crunchbase.com/organization/itspectrum-solutions via search | 2026-09-29 |
| Address | No.233-1A, Jalan Haruan 5/6, Pusat Komersial Oakland II, 70300 Seremban, Negeri Sembilan (Malaysia) | FACT | https://cryptrum.com/company/about-us | 2026-09-29 |
| Phones | +60 19-320 9176 (MY mobile); +1 (332) 270-1535 (US) | FACT | https://cryptrum.com/company/about-us | 2026-09-29 |
| Support email | support@cryptrum.com (decoded from Cloudflare email-obfuscation markup on homepage) | OBSERVED | https://cryptrum.com/ | 2026-09-29 |
| Domain created | 2017-11-01; registrar GoDaddy; registrant "Domains By Proxy, LLC"; expiry 2026-11-01 (1-yr) | OBSERVED | whois cryptrum.com | 2026-09-29 |
| Site in Dec 2021 | "Coming Soon" countdown page | OBSERVED | Wayback snapshot 20211227104545 (fetched) | 2026-09-29 |
| Product launch window | PR "officially launched" 2025-07-03; app.cryptrum.com first archived 2025-08-04; copyright "© 2025" | FACT + OBSERVED | IssueWire PR; Wayback CDX app.cryptrum.com; site footer | 2026-09-29 |
| Team size (Cryptrum-specific) | No Cryptrum-branded staff, LinkedIn page, or job posts found | UNKNOWN / OBSERVED absence | LinkedIn search 2026-09-29 | 2026-09-29 |
| Team size (ITSpectrum) | 11–50 (LinkedIn), 10–49 (Clutch), founded 2015, Kolkata | Third-party | in.linkedin.com/company/itspectrum (snippet); clutch.co/profile/itspectrum-solutions-private (fetched) | 2026-09-29 |
| ITSpectrum stack per job/profiles | ".NET, PHP, Node.js, React.js, Laravel, CodeIgnitor", React Developer opening (Naukri) | Third-party | Indeed/Naukri via search | 2026-09-29 |
| SC Malaysia DAX registration | Not on the SC registered-DAX list (5 operators, list dated 2026-07-20). Gateway ≠ DAX; no license of any kind claimed on site | FACT (list fetched) | https://www.sc.com.my/regulation/guidelines/recognizedmarkets/list-of-registered-digital-asset-exchanges | 2026-09-29 |
| SC/BNM alert lists | No search hit associating Cryptrum with SC Investor Alert List or BNM FCA list; interactive DBs not fully checkable passively | OBSERVED (absence in search) | sc.com.my / bnm.gov.my via search | 2026-09-29 |
| Jurisdictions served | "Supported 100+ Countries"; no restricted-country list (no ToS exists) | MARKETING CLAIM | https://cryptrum.com/company/about-us | 2026-09-29 |
| Social profiles | Facebook (numeric page id 61587051579814, no vanity URL), Instagram @cryptrum; footer has no LinkedIn/X/Telegram; no LinkedIn company page found at all | OBSERVED | https://cryptrum.com/ footer; LinkedIn search | 2026-09-29 |
| Blog activity | 5 posts: 2025-11-05 (×2), 2025-11-06, 2025-12-05, 2026-03-10; no authors named | OBSERVED | https://cryptrum.com/blog + posts | 2026-09-29 |
| Homepage quality signals | School-template leftovers ("Knowledge, character, community" meta description; info@school.local); "Cryptum" typo; unattributed testimonials | OBSERVED | https://cryptrum.com/ | 2026-09-29 |

---

## Section 4 — Tech stack table

Production surfaces observed: `cryptrum.com` (marketing site + CMS), `app.cryptrum.com` (merchant SPA), `admin.cryptrum.com` (back-office UI + API origin the SPA calls). All behind Cloudflare.

| Layer | Technology | Evidence | Label | Source | Date |
|---|---|---|---|---|---|
| Marketing-site frontend | **ASP.NET Core Blazor Web App** (server + WebAssembly assets), Bootstrap 5, Bootstrap Icons (jsDelivr), jQuery, Owl Carousel, AOS, Summernote (WYSIWYG interop), marquee.js | Import map references `_framework/blazor.server.js`, `blazor.web.js`, `dotnet.native.js`, `dotnet.runtime.js`; `blazor-enhanced-nav: allow` response header; fingerprinted CSS/JS names | OBSERVED | https://cryptrum.com/ HTML + headers | 2026-09-29 |
| Marketing-site codebase provenance | Repurposed **"SchoolCMS.Web"** project (asset names `SchoolCMS.Web.*.css/js`, school-motto meta description, `info@school.local`, dead /notices /events /gallery routes in sitemap) | Asset paths & strings in served HTML; sitemap.xml | OBSERVED | https://cryptrum.com/ , /sitemap.xml | 2026-09-29 |
| Marketing-site backend | **ASP.NET Core** (antiforgery cookie `.AspNetCore.Antiforgery.*`), ASP.NET Identity area (`/Account/Login` returns 200; robots.txt disallows `/admin/`, `/Account/`); passkey/WebAuthn support (`Components/Account/Shared/PasskeySubmit.razor.js` in import map — a .NET 10 Identity-template component) | Response headers, robots.txt, import map | OBSERVED (.NET 10 = INFERRED: not publicly disclosed — inferred from the PasskeySubmit Identity-template asset, which ships with .NET 10 templates; BuiltWith also lists "WebAuthn") | https://cryptrum.com/ ; /robots.txt ; /Account/Login | 2026-09-29 |
| Merchant app frontend | **React SPA built with create-react-app** ("Web site created using create-react-app" meta; `/static/js/main.568ab1c0.js`, 2.14 MB; single index.html for /login and /register), **MUI (Material UI)** (mui.com/production-error URL in bundle), Bootstrap CSS, Poppins (Google Fonts) | index.html + bundle contents | OBSERVED | https://app.cryptrum.com/ ; /static/js/main.568ab1c0.js | 2026-09-29 |
| Blockchain JS in merchant app | **TronWeb 6.1.0 loaded from cdn.jsdelivr.net at page level** + **TronWeb 4.7.1 bundled** (`const C2="4.7.1"` beside TronWeb class); **web3.js** (eth_getBlockByNumber wrappers, `<network>.publicnode.com` host-map default-provider code); **ethers.js**; **bip39** (3 hits), `mnemonic` ×37, `HDNode` ×3, `privateKey` ×122; TRON Stake 2.0 paths (`/getdelegatedresourcev2`, `/estimateenergy`) from TronWeb | Script tag + string counts in public unauthenticated bundle | OBSERVED (strings present; whether key generation/signing actually runs client-side is for Agent 4 — presence is consistent with client-side wallet ops) | https://app.cryptrum.com/static/js/main.568ab1c0.js | 2026-09-29 |
| Merchant/API backend | **Laravel on PHP 8.4.14** at admin.cryptrum.com (`x-powered-by: PHP/8.4.14`; Laravel cookies `XSRF-TOKEN` + `cryptrum_session`); back-office UI = **Laravel Livewire** (`wire:submit.prevent="preLogin"`, `/livewire/livewire.min.js`) on a **Phoenixcoded** Bootstrap admin template with ApexCharts, Quill 1.3.6, Choices.js, toastr, jQuery | Response headers + login-page HTML | OBSERVED | https://admin.cryptrum.com/ | 2026-09-29 |
| API base URL used by SPA | `https://admin.cryptrum.com/api` (13 occurrences) + `…/api/images/` for assets; `/api` root itself returns 404 (route-based) | Public bundle strings; GET /api | OBSERVED | main.568ab1c0.js; https://admin.cryptrum.com/api | 2026-09-29 |
| App routes visible in bundle | /login, /register, /pre-login (2-step login; matches Livewire `preLogin`), /verify-email, /resendotp, /forget-password, /changepassword, /app/dashboard, /app/create-app, /app/all-app, /app/my-app/, **/app/kyc**, /app/subscriptions, **/app/consumptions**, /app/usages, /app/wallet, /app/authentication, /app/profile, /app/support, /transfers, /history, **/login-as-user** (impersonation), /websocket | Quoted strings in public bundle | OBSERVED | main.568ab1c0.js | 2026-09-29 |
| Real-time | `/websocket` string in app bundle; marketing-site CSP `connect-src` includes `wss:`; CT cert for `ws.cryptrum.com` issued 2025-02-17 but host has no DNS today; no socket.io/Pusher/SignalR/Firebase strings in bundle | Bundle + CSP header + CT log + dig | OBSERVED fragments; transport/implementation UNKNOWN | bundle; cryptrum.com headers; crt.sh | 2026-09-29 |
| CDN / WAF | **Cloudflare** (NS bart/mia.ns.cloudflare.com; proxied A 104.21.9.193 / 172.67.189.136 + AAAA; `server: cloudflare`; cf-ray; /cdn-cgi/ email obfuscation; NEL reporting) | DNS + headers | OBSERVED | dig; curl | 2026-09-29 |
| Hosting / origin | Origin behind Cloudflare — **UNKNOWN**. Known edges: mail.cryptrum.com = 173.248.136.99 (Handy Networks / AccuWebHosting, US; rDNS itspectrumsolutions.in); 2020-era certs show a cPanel host (cpanel/webmail/webdisk names; "cPanel, Inc." issuer); "cloud-hosted" is a marketing term with no provider named | whois IP; CT logs; site copy | OBSERVED (mail/cPanel history); UNKNOWN (current app origin); MARKETING CLAIM ("cloud-hosted") | whois; crt.sh; cryptrum.com | 2026-09-29 |
| DNS | Cloudflare DNS; MX → **Zoho Mail India** (mx.zoho.in ×3) + mail.cryptrum.com (prio 51); SPF `include:zoho.in a mx include:_spf.elasticemail.com ip4:173.248.136.99 ~all`; **three DMARC TXT records**, all `p=none`, one with `rua@dmarc.brevo.com` (multiple DMARC records is invalid per RFC 7489 — receivers ignore all) | dig TXT/MX | OBSERVED | dig | 2026-09-29 |
| TLS | Current: Google Trust Services **WE1**, CN=cryptrum.com, SAN `cryptrum.com` + `*.cryptrum.com`, 2026-09-25 → 2026-12-24 (Cloudflare-managed 90-day; same cert on app). Historical issuers in CT: Let's Encrypt, ZeroSSL, Sectigo/Comodo, cPanel Inc, Cloudflare Inc ECC CA-3, GTS 1P5 (431 CT entries since 2017-11-16) | openssl s_client; crt.sh | OBSERVED | crt.sh/?q=%25.cryptrum.com | 2026-09-29 |
| Databases | **UNKNOWN** — nothing observable. (Laravel's common pairings are MySQL/MariaDB/PostgreSQL; that is background knowledge, not evidence. Not publicly disclosed.) | — | UNKNOWN | — | 2026-09-29 |
| Queues / workers | **UNKNOWN** — nothing observable (no job-queue, Redis, or worker signals reachable passively) | — | UNKNOWN | — | 2026-09-29 |
| Blockchain RPC providers / nodes | **UNKNOWN.** The bundle's `<network>.publicnode.com` host-building code is web3.js library default-provider code, not proof of use; `getblock` hits are `eth_getBlock*` method names, not GetBlock.io. No Infura/Alchemy/Ankr/QuickNode/TronGrid keys or hosts in the public bundle; RPC endpoints are presumably delivered server-side at runtime | Bundle string analysis | UNKNOWN (with OBSERVED negative results) | main.568ab1c0.js | 2026-09-29 |
| Wallet / signing tech | Site claims "Encrypted key storage — Private keys stay under strong encryption and multi-layered authenti[cation]" (crypto-wallet page) and "non-custodial wallet … complete control of your keys" (homepage). Client bundle carries bip39/HD/privateKey machinery (above). Custody architecture → Agent 4 | Site copy; bundle | MARKETING CLAIM (copy) + OBSERVED (bundle strings) | /product/crypto-wallet; homepage; bundle | 2026-09-29 |
| Mobile apps | No "Cryptrum" app found on Google Play / App Store searches; no store badges on site | UNKNOWN / OBSERVED absence | app-store searches | 2026-09-29 |
| Analytics / observability | Merchant app: **none detected** — no Sentry DSN, no GA/gtag config, no Mixpanel/Amplitude/PostHog keys in bundle. Marketing site: **Zoho SalesIQ** chat snippet inline (widgetcode `siq1908d88f…`, loader from `salesiq.zohopublic.in` — Zoho **India** DC); note the site's own CSP (`script-src 'self' … cdn.jsdelivr.net`) does not whitelist zohopublic.in, so the widget script load should be blocked by CSP (not publicly disclosed — inferred from the CSP header vs. the snippet's external src). Cloudflare NEL/report-to enabled | Bundle greps; homepage HTML; CSP header | OBSERVED (+1 INFERRED note) | app bundle; cryptrum.com | 2026-09-29 |
| Third-party scanner view | BuiltWith (profile updated 2026-09-26) lists: Blazor, ASP.NET Core, WordPress 6.9/7.0 + Yoast (likely a historical/earlier site generation — no WordPress markers in today's HTML), Zoho SalesIQ, Web3Forms, Brevo, Cloudflare Insights/Web Analytics, ElasticEmail, Zoho Mail, WebAuthn, jQuery 3.5.1/3.7.1 | BuiltWith profile | Third-party (kept separate from own observations) | https://builtwith.com/cryptrum.com | 2026-09-29 |
| Email / messaging vendors | Zoho Mail (India DC), **ElasticEmail** (SPF include + `tracking.cryptrum.com` CNAME → api.elasticemail.com, created 2026-08-27 per CT; GET returns ElasticEmail "Unauthorized: Dashboard"), **Brevo** (DMARC rua), plus self-hosted mail.cryptrum.com | dig; curl; crt.sh | OBSERVED | DNS records; tracking.cryptrum.com | 2026-09-29 |
| QR generation | **quickchart.io/qr** (third-party QR-image service) referenced in app bundle — payment-address QR codes would transit a third party | Bundle string (×2) | OBSERVED | main.568ab1c0.js | 2026-09-29 |
| Explorer links in app | tronscan.io, bscscan.com, polygonscan.com, optimistic.etherscan.io, explorer.fantom.network, etherscan.io | Bundle strings | OBSERVED | main.568ab1c0.js | 2026-09-29 |
| KYC vendor | `/app/kyc` route exists in merchant app; vendor/method **UNKNOWN** | Bundle route string | OBSERVED route; UNKNOWN vendor | main.568ab1c0.js | 2026-09-29 |
| Card issuer / BIN sponsor | **UNKNOWN** (Crypto Card marketed; no issuer named anywhere public) — Agent 6 | — | UNKNOWN | — | 2026-09-29 |
| Swap liquidity provider | **UNKNOWN** (Crypto Exchange marketed; no provider named) — Agent 6 | — | UNKNOWN | — | 2026-09-29 |
| Sister/legacy Laravel apps on same domain | p11.cryptrum.com = Laravel app, cookies `XSRF-TOKEN` + **`prediction_games_session`**, title "Admin Login"; the cryptrum.com homepage even links `https://p11.cryptrum.com/_ignition/health-check` (Laravel Ignition path) as a stylesheet — an apparent keep-alive/monitoring hack or copy-paste artifact; vertexfx. and serverless. show default "Laravel" welcome pages | curl each host | OBSERVED | p11/vertexfx/serverless.cryptrum.com; cryptrum.com HTML | 2026-09-29 |

### Subdomain census (CT logs, crt.sh, 431 cert entries; first cert `not_before` dates)

- 2017-11-16: `cryptrum.com`, `*.cryptrum.com` (domain parked behind Cloudflare early)
- 2020-06-06 (cPanel era): mail, www, jimta, **mixer**, cpanel, cpcalendars, cpcontacts, webdisk, webmail
- 2022-02-08: p1, p2
- 2024 (May–Nov): rentlays, xpress, xpressspares, p11–p19, p2p, ussd, rm, omne, exchange, ecryptomart, copytrade, growx, growxspot
- 2025: ws (02-17), design (02-17), fazo (03-10), serverless (03-12), project (03-28), **admin (04-26)**, vertexfx (05-19), mt5 (06-20), meta (06-20)
- 2026-08-27: tracking (ElasticEmail CNAME)

Resolving today (Cloudflare-proxied unless noted): www, app, admin, mail (direct IP), tracking (CNAME api.elasticemail.com), design, p1, p2, p11–p19, p2p, meta, serverless, mt5, vertexfx. Not resolving: mixer, copytrade, exchange, project, ws, fazo, growx, growxspot, omne, rm, ussd, jimta, rentlays, ecryptomart, xpress, xpressspares, webmail, cpanel, api, docs, status, blog. [OBSERVED, dig 2026-09-29]

Interpretation: **Not publicly disclosed — inferred from** the CT census, the design.cryptrum.com folder names, and the p-series numbering: cryptrum.com has long served as ITSpectrum's demo/staging domain for many client projects (forex brokers, MT5/VertexFX platforms, copy-trading, P2P, a "prediction games" app, an e-mart, even a 2020 "mixer"), with the Cryptrum gateway (app + admin) being the productized layer added in 2025. This materially affects how to read "cloud-hosted, defense-grade" marketing.

---

## Section 11 — Reliability & scale signals

### Claims (all MARKETING CLAIM; none independently evidenced)

| Claim | Where | Date |
|---|---|---|
| "99.99% historical uptime, supports more than 100 countries", "24/7 global support" | https://cryptrum.com/company/about-us (FAQ) | 2026-09-29 |
| "99.99% uptime and no scheduled interruptions" | industry-solution / product pages (grep across downloaded pages) | 2026-09-29 |
| "99.99% uptime, so your checkout stays live … without you managing a single server" | product page copy | 2026-09-29 |
| "99.99% satisfaction rate from our vendor businesses and clients" | site copy (page grep) | 2026-09-29 |
| "Zero downtime experience", "Supported 100+ Countries", "Subscription-based model" pillars | https://cryptrum.com/company/about-us | 2026-09-29 |
| "24/7 uptime and cloud reliability … for players worldwide" (gaming) | blog: top-industries post | 2026-09-29 |

### Evidence and counter-signals

| Signal | Finding | Label | Source | Date |
|---|---|---|---|---|
| Status page | **None.** status.cryptrum.com does not resolve; no status/SLA link on any page; no statuspage/instatus/betteruptime presence found | OBSERVED (absence) | dig; site crawl | 2026-09-29 |
| Incident history | None found anywhere (no user reports, no posts) — consistent with a very small user base rather than proven reliability | UNKNOWN | searches | 2026-09-29 |
| Merchant / volume counts | **No merchant count, transaction volume, or named customer anywhere.** Homepage testimonials are unattributed (no names/companies); one contains the "customers don't need to go through KYC" quote | OBSERVED (absence) | https://cryptrum.com/ | 2026-09-29 |
| Third-party reviews | No Trustpilot/G2/Scamadviser/Reddit results for Cryptrum found | OBSERVED (absence in search) | web searches | 2026-09-29 |
| Age signals | Domain 2017 but "Coming Soon" in Dec 2021 (Wayback, fetched); earliest capture at all 2018-08-07 (301); first archived 200 of the current product era 2026-02-14; app.cryptrum.com single archive capture 2025-08-04 → the product is roughly **14 months old** at run date | OBSERVED | Wayback CDX + snapshot | 2026-09-29 |
| Deploy cadence | app.cryptrum.com index.html Last-Modified 2026-05-21 (SPA shell last built ~4 months ago); admin favicon filename timestamp ≈ 2026-06-24; sitemap lastmods Jun–Sep 2026; blog updated Mar 2026 | OBSERVED | curl headers; admin.html; sitemap.xml | 2026-09-29 |
| Ops hygiene | (a) legal pages 404; (b) sitemap advertises four dead routes; (c) **p1. and mt5. serve Indonesian togel-gambling spam** (title "PUBTOGEL…"), a common cPanel-compromise pattern; (d) design. and p2. are open directory listings; (e) p12. returns "Server Error"; (f) three conflicting DMARC records, `p=none` (invalid per RFC 7489 → effectively no DMARC); (g) admin asset cache-buster `?v=` equals fetch-time Unix timestamp (1790655737 ≈ 2026-09-29 04:22 UTC — suggests time()-based busting, defeating caching); (h) homepage links a Laravel `_ignition/health-check` URL of an unrelated app (p11 "prediction games") as a stylesheet; (i) domain registered year-to-year, expiring 2026-11-01 | OBSERVED (each item verified this run; (g) interpretation INFERRED) | curls listed in Fetch Log | 2026-09-29 |
| Single-vendor front | All public reliability rests on Cloudflare (free-tier-style GTS certs); origin redundancy UNKNOWN | OBSERVED + UNKNOWN | headers/DNS | 2026-09-29 |

**Net assessment (INFERRED):** Not publicly disclosed — inferred from the totality above: the 99.99%-uptime and 100+-country language is template marketing without any measurable backing (no status page, no SLA, no incident channel, no named customer, ~14-month-old product, agency-grade ops hygiene). Scale signals are consistent with a very early-stage product with few or no significant production merchants.

---

## Blog technical-statement harvest (all posts fetched 2026-09-29)

- 2025-11-05 — "Ultimate Guide to Understand Crypto Payment Gateways" (https://cryptrum.com/ultimate-guide-to-understand-crypto-payment-gateways): 5-step payment flow — initiation → currency/mode selection → broadcast to blockchain ("processing") → gateway "waiting for the necessary block confirmations" → status update to buyer and merchant. [FACT (their stated model); confirmation-based detection is the operative technical signal]. Integration menu: API, e-commerce plugins ("Shopify, WooCommerce, Magento" named as the generic plugin landscape, not explicitly Cryptrum's own), payment links/QR, **white-label**. [FACT, wording ambiguous re: own plugins]
- 2025-11-05 — "Cryptrum: Revolutionizing Crypto Transactions in 2025" (…/cryptrum-revolutionizing-crypto-transactions-in-2025): accepts "Bitcoin, Ethereum, and many more" (BTC mention conflicts with the EVM-centric chain list — freshness/accuracy flag); "Token Generation Events … support for **300+ cryptocurrencies and EVM networks**"; industries incl. trading platforms, gaming ("bulk transactions, in-game purchases, instant settlements"), real estate ("direct wallet withdrawals, multiple account access, and EVM network support"). [FACT as statements; 300+ = MARKETING CLAIM]
- 2025-11-06 — "How Crypto Payment Gateways Are Transforming World's Digital Economy" (…/how-crypto-payment-gateways-are-transforming-world-s-digital-economy): "multi-currency support spans over 300+ cryptocurrencies across EVM-compatible networks"; "integrates multi-layer authentication, encrypted APIs, and direct wallet transfers"; cites Chainalysis 2025 (India #1); heavy India framing ("India's goal of becoming a digitally empowered … economy"). [FACT as statements; MARKETING CLAIMs within]
- 2025-12-05 — "Top Industries Adopting Crypto Payments in 2025" (…/top-industries-adopting-crypto-payments-in-2025): "Support for 300+ Cryptocurrencies and EVM Networks"; "24/7 uptime and cloud reliability" for iGaming/eSports/online casinos/blockchain games ("Ideal for: iGaming …"). [FACT as statements; iGaming targeting relevant to Agent 6]
- 2026-03-10 — "Evolution of Payment Gateways: From Traditional to Crypto" (…/evolution-of-payment-gateways-from-traditional-to-crypto): long RBI/NPCI/UPI digression (2010–2020 India digital-payments stats); "Cryptrum stands apart by removing these barriers". [FACT as statements; India-origin signal]
- Cross-post FAQ block (also on about-us and blog index): 2FA at merchant onboarding; "multiple deposit addresses, direct client wallet withdrawals"; chains "Ethereum, BNB Chain, and Polygon". [FACT]
- Homepage/product-page technical copy captured for other agents: "Allocate a unique deposit address for the individual"; "Settle to your wallet. Funds arrive directly in your wallet"; "no KYC friction at checkout"; wallet: "Encrypted key storage. Private keys stay under strong encryption"; gateway plugin claim: "integrates seamlessly into popular CMS platforms like W…" (accept-payment page; continuation is Agent 2/3 material); "subscription fees based on transaction volume and integration limits". [FACT, cryptrum.com pages, 2026-09-29]

---

## Notes for other agents

- **Agent 3:** No API docs exist publicly: api./docs. don't resolve; no docs link on any crawled page; the only integration surface signals are the bundle routes (`/app/create-app`, `/app/all-app`) suggesting merchants create "apps" (API credentials) in-dashboard, and `admin.cryptrum.com/api` as the base. `/api` root 404s; nothing else was probed (passive rule).
- **Agent 4 (custody):** the merchant SPA ships bip39 + HD-wallet + privateKey machinery and dual TronWeb (4.7.1 bundled, 6.1.0 CDN) with ethers + web3 — consistent with client-side key handling (H2/H3-flavored) — while marketing says "encrypted key storage" server-side for the wallet product (H1/H4-flavored). Both surfaces are OBSERVED; reconcile there. QR via quickchart.io implies the payment page renders address QR from a URL parameter (address leakage to a third party).
- **Agent 6:** no ToS/privacy policy exists (links 404) — that is itself the compliance posture; iGaming/online-casino targeting is explicit in the 2025-12-05 blog post; payer-KYC absence is quoted in a homepage testimonial; `/login-as-user` (staff impersonation of merchants) is in the app bundle; togel-spam on p1/mt5 and a historical `mixer.` subdomain are reputational flags.

---

## Sources (grouped)

**Official site (fetched this run, 2026-09-29):**
- https://cryptrum.com/ — homepage HTML + headers (Blazor/ASP.NET, SchoolCMS assets, CSP, cookies, testimonials, socials, p11 ignition link)
- https://cryptrum.com/robots.txt ; https://cryptrum.com/sitemap.xml — crawl surface, /admin/ + /Account/ disallow
- https://cryptrum.com/company/about-us — address, phones, FAQ, uptime/countries claims
- https://cryptrum.com/company/plans, /company/contact-us, /product/accept-payment, /product/manage-funds, /product/crypto-card, /product/crypto-wallet, /product/crypto-payment-gateway, /product/crypto-exchange, /product/blockchain-solution, /supported-currencies, /features, /industry-solution, /blog — product/feature/claim copy
- Blog posts: /ultimate-guide-to-understand-crypto-payment-gateways, /top-industries-adopting-crypto-payments-in-2025, /evolution-of-payment-gateways-from-traditional-to-crypto, /cryptrum-revolutionizing-crypto-transactions-in-2025, /how-crypto-payment-gateways-are-transforming-world-s-digital-economy
- https://cryptrum.com/privacy-policy.html, /terms-and-conditions.html — both "Page not found"
- https://cryptrum.com/Account/Login — ASP.NET Identity login (200)
- https://app.cryptrum.com/ (+ /login, /register) — CRA SPA shell; TronWeb 6.1.0 CDN script
- https://app.cryptrum.com/static/js/main.568ab1c0.js and /static/css/main.65cd2168.css — public bundle analysis
- https://admin.cryptrum.com/ — Laravel/Livewire login, PHP 8.4.14; https://admin.cryptrum.com/api — 404

**Observed infrastructure (this run):**
- dig A/AAAA/NS/MX/TXT/_dmarc cryptrum.com; A app/www/mail/p11/tracking/etc.
- whois cryptrum.com (GoDaddy; created 2017-11-01; expiry 2026-11-01); whois 173.248.136.99 (Handy Networks/AccuWebHosting; rDNS se50accu12006.itspectrumsolutions.in)
- openssl s_client cryptrum.com / app.cryptrum.com (GTS WE1 wildcard, 2026-09-25→2026-12-24)
- https://crt.sh/?q=%25.cryptrum.com&output=json — 431 entries, subdomain census + dates
- Subdomain GETs: p11 (+ /_ignition/health-check), design, p1, p2, mt5, vertexfx, p2p, meta, serverless, p12, tracking
- Wayback: http://archive.org/wayback/available; https://web.archive.org/cdx/search/cdx (cryptrum.com, app.cryptrum.com); snapshot 20211227104545 ("Coming Soon")

**Third-party (labeled third-party; not promoted to FACT/OBSERVED):**
- https://builtwith.com/cryptrum.com (fetched; profile updated 2026-09-26)
- https://www.crunchbase.com/organization/itspectrum-solutions (fetch 403; content via search snippet)
- https://in.linkedin.com/company/itspectrum (search snippet: 11–50 employees)
- https://clutch.co/profile/itspectrum-solutions-private (fetched: 10–49, founded 2015)
- Naukri/Indeed ITSpectrum job listings (search snippets: .NET/PHP/Laravel/React stack)
- https://hybridsolutions.com/partners/vast-crm/ (search result: Vast CRM as VertexFX partner)

**Company/PR:**
- https://www.issuewire.com/itspectrum-solutions-leads-the-blockchain-revolution-with-innovative-decentralized-solutions-1836613044216130 (fetched; PR dated 2025-07-03; Cryptrum launch; directors)
- https://itspectrumsolutions.com/press-release/ (fetched → page now 404s; Cryptrum-launch text survives in search index — treated as search-snippet evidence only)

**Regulatory:**
- https://www.sc.com.my/regulation/guidelines/recognizedmarkets/list-of-registered-digital-asset-exchanges (fetched; list dated 2026-07-20; 5 operators; no Cryptrum/ITSpectrum)
- SC Investor Alert List & BNM Financial Consumer Alert list — searched only (no hits); interactive databases not fully checkable passively

## Fetch Log (every URL attempted → outcome; all 2026-09-29 UTC)

| # | URL / query | Outcome |
|---|---|---|
| 1 | GET https://cryptrum.com/ (headers) | 200; server cloudflare; .AspNetCore.Antiforgery cookie; blazor-enhanced-nav; CSP as documented |
| 2 | GET https://app.cryptrum.com/ (headers) | 200; text/html; Last-Modified 2026-05-21 |
| 3 | GET https://cryptrum.com/ (body) | 200; 83,453 B saved |
| 4 | GET https://app.cryptrum.com/ (body) | 200; 1,114 B (CRA shell; TronWeb 6.1.0 CDN tag) |
| 5 | dig cryptrum.com A/AAAA/NS/MX/TXT; _dmarc; app/www CNAME+A | Answered (values in Section 4) |
| 6 | whois cryptrum.com | OK — GoDaddy; created 2017-11-01; updated 2025-11-03; expiry 2026-11-01; Domains By Proxy |
| 7 | whois 173.248.136.99 + rDNS | Handy Networks/AccuWebHosting; PTR se50accu12006.itspectrumsolutions.in |
| 8 | dig mail/p11/api/docs/status/blog.cryptrum.com | mail→173.248.136.99; p11→CF-proxied; api/docs/status/blog → no record |
| 9 | openssl s_client cryptrum.com (attempt 1 with -ext) | Failed (LibreSSL flag); retried |
| 10 | openssl s_client cryptrum.com + app (attempt 2) | OK — GTS WE1; SAN cryptrum.com, *.cryptrum.com; 2026-09-25→2026-12-24 |
| 11 | GET https://cryptrum.com/robots.txt | 200 — Allow /; Disallow /admin/, /Account/; sitemap ref |
| 12 | GET https://cryptrum.com/sitemap.xml | 200 — 25 URLs (incl. 4 dead SchoolCMS routes, 5 blog posts) |
| 13 | GET https://crt.sh/?q=%25.cryptrum.com&output=json | 200 — 151,408 B; 431 entries parsed |
| 14 | GET https://p11.cryptrum.com/_ignition/health-check | 200 application/json (Laravel Ignition) |
| 15 | GET https://p11.cryptrum.com/ | 200 — XSRF-TOKEN + prediction_games_session cookies; title "Admin Login" |
| 16 | GET 18 pages (about-us, plans, contact-us, 7 product pages, supported-currencies, features, industry-solution, blog, notices, events, gallery, blogs) | All 200 (notices/events/gallery/blogs render "Page not found" content) |
| 17 | GET https://app.cryptrum.com/static/js/main.568ab1c0.js | 200 — 2,144,184 B |
| 18 | GET https://app.cryptrum.com/static/css/main.65cd2168.css | 200 — 119,111 B |
| 19 | GET archive.org/wayback/available?url=cryptrum.com&timestamp=2017 | 200 — no 2017 snapshot |
| 20 | GET web.archive.org CDX cryptrum.com (full + 2025–2026) | 200 — earliest 2018-08-07 (301); 200 on 2021-12-27; 2026-02-14, 2026-06-17 |
| 21 | GET web.archive.org CDX app.cryptrum.com | 200 — single capture 2025-08-04 (200) |
| 22 | WebFetch https://web.archive.org/web/20211227104545/… | Tool refused (web.archive.org blocked for WebFetch) — logged; used curl instead |
| 23 | curl same Wayback snapshot | 200 — "Coming Soon" countdown page |
| 24 | GET https://admin.cryptrum.com/ | 200 — PHP/8.4.14; Laravel cookies; Livewire login ("preLogin"); Phoenixcoded template |
| 25 | GET https://admin.cryptrum.com/api | 404 |
| 26 | GET 5 blog posts | All 200 (48–64 KB each) |
| 27 | GET https://ws.cryptrum.com/, exchange., project. | Connection failed — no DNS record |
| 28 | GET https://tracking.cryptrum.com/ | 200 text/plain "Unauthorized: Dashboard" (ElasticEmail; SERVERID=API-175 cookie) |
| 29 | GET https://p1.cryptrum.com/ | 200 — 622,970 B; title "PUBTOGEL…" (togel gambling spam) |
| 30 | GET https://design.cryptrum.com/ | 200 — "Index of /" with 22 project folders |
| 31 | dig batch: mixer, mt5, vertexfx, copytrade, exchange, p2p, fazo, growx, growxspot, omne, rm, meta, serverless, ussd, jimta, rentlays, ecryptomart, xpress, xpressspares, p2, p12–p19, webmail, cpanel, project, ws, admin | Resolving: mt5, vertexfx, p2p, meta, serverless, p2, p12–p19, admin. Others: no record |
| 32 | GET mt5/vertexfx/p2p/meta/serverless/p2/p12 roots (title only) | mt5: togel spam; vertexfx: "Laravel"; serverless: "Laravel"; p2: "Index of /"; p12: "Server Error"; meta: "302 Found"; p2p: no title |
| 33 | GET https://p2.cryptrum.com/ (saved) | 200 — listing shows only cgi-bin/ |
| 34 | GET https://cryptrum.com/Account/Login | 200 — 19,660 B |
| 35 | GET https://app.cryptrum.com/login and /register | 200 — 1,114 B each (same SPA shell) |
| 36 | GET http://cryptrum.com/ | 301 → https://cryptrum.com/ |
| 37 | GET https://www.cryptrum.com/ | 200 (serves site on www, no canonical redirect) |
| 38 | GET https://cryptrum.com/privacy-policy.html and /terms-and-conditions.html | 200 shells rendering "Page not found" |
| 39 | WebFetch https://www.crunchbase.com/organization/itspectrum-solutions | 403 Forbidden — content used via search snippet only |
| 40 | WebFetch https://itspectrumsolutions.com/press-release/ | Page returns 404 content ("No content exists") |
| 41 | WebFetch https://www.sc.com.my/…/list-of-registered-digital-asset-exchanges | 200 — 5 operators, list dated 2026-07-20, no Cryptrum |
| 42 | WebFetch https://www.issuewire.com/itspectrum-solutions-leads-… | 200 — PR 2025-07-03; directors; Cryptrum B2C |
| 43 | WebFetch https://builtwith.com/cryptrum.com | 200 — profile updated 2026-09-26 |
| 44 | WebFetch https://clutch.co/profile/itspectrum-solutions-private | 200 — 10–49 staff, founded 2015 |
| 45 | WebSearch ×13: "Cryptrum … Malaysia company"; ""Cryptrum" LinkedIn"; ""Cryptrum" review OR scam"; ""cryptrum" site:builtwith/wappalyzer/trustpilot/crunchbase"; ""ITSpectrum Solutions" Cryptrum OR Vast CRM"; "SC Malaysia DAX list 2026 Cryptrum"; ""Cryptrum" SSM/Sdn Bhd/Seremban"; "site:itspectrumsolutions.com Cryptrum"; "SC investor alert Cryptrum"; ""itspectrum" LinkedIn employees"; ""Cryptrum" app Google Play/App Store"; "BNM FCA "Cryptrum""; "ITSpectrum careers Laravel React .NET" | Results as cited; no hits for Cryptrum on LinkedIn, app stores, review sites, SSM, SC/BNM alert lists |
