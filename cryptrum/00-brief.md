# Cryptrum Research Brief — Governing Spec for All Agents

Run date: 2026-09-29. Orchestrator: Claude (Fable 5). This file is authoritative for every agent in this run. Read it fully before doing anything else.

## A1. Mission

Reconstruct, from public evidence only, the technology stack, data flows, and system design of **Cryptrum** (cryptrum.com, app.cryptrum.com) — a crypto payment gateway that markets itself as commission-free, subscription-based, cloud-hosted, decentralized, with unique deposit addresses per payer, direct withdrawals to the merchant's own wallet, and "pay only gas fees + subscription".

Then produce a **build-equivalent specification**: everything a small engineering team would need (components, stack, infrastructure, integrations, operational processes) to build a gateway with the same capabilities — for the operator's own crypto payment gateway project. We are learning the model, not copying code.

## A2. What is already known (verified 28 Sep 2026 from cryptrum.com — agents must re-verify and extend)

- Products: Crypto Payment Gateway, Crypto Wallet (non-custodial, multi-chain, "encrypted key storage", mass payouts), Crypto Card (virtual cards), Crypto Exchange (swaps), "Blockchain Solution", plus Accept Payments / Manage Funds pages.
- Gateway features claimed: payment links, custom invoices, point of sale, batch processing, mass payouts, API integration, plugins, subscriptions, fraud prevention, 2FA on merchant onboarding, multiple deposit addresses (one per payer), direct client-wallet withdrawals, customers not required to do KYC.
- Chains shown: BNB Chain, Ethereum, Polygon, Optimism, Arbitrum, Avalanche, Fantom, Core, TRON, USDT; "10+ blockchains", "+10 more". Marketing emphasizes EVM.
- Pricing: subscription tiers based on monthly transaction limits and integrations; zero per-transaction merchant commission; merchant pays gas. Plans page: cryptrum.com/company/plans.
- Deployment: "cloud-hosted"; merchant app at app.cryptrum.com (register/login).
- Company: address in Seremban, Negeri Sembilan, Malaysia; phone numbers in Malaysia and the US; site copyright 2025; Cloudflare in front (cdn-cgi paths observed).
- Site pages to crawl: /industry-solution, /company/about-us, /company/plans, /company/contact-us, /product/accept-payment, /product/manage-funds, /product/crypto-card, /product/crypto-wallet, /product/crypto-payment-gateway, /product/crypto-exchange, /product/blockchain-solution, /supported-currencies, /features, /blog.
- No public API documentation link was found on the homepage. Locating the docs (or confirming they are gated behind signup) is a first-order task.

## A3. Evidence rules

Every claim carries exactly one label:

- **FACT** — stated by an official Cryptrum source (site, docs, blog, plugin listing, app-store listing, official social). Cite URL + date accessed.
- **DOCUMENTED BEHAVIOR** — observable in official API docs / plugin code / SDK.
- **OBSERVED** — passively observable from public surfaces: HTTP response headers, DNS records, TLS certificate issuer/CT logs, public JS bundles on cryptrum.com or the public, unauthenticated pages of app.cryptrum.com (login/register page only), package registries, plugin marketplaces, job postings, LinkedIn company page, social profiles. State exactly what was observed and how.
- **INFERRED** — reasoned from documented behavior; must say "Not publicly disclosed — inferred from …".
- **MARKETING CLAIM** — a claim on their site with no technical evidence (e.g., "defense-grade security", "99.99% uptime", "decentralized"). Record it, but never promote it to FACT.
- **UNKNOWN** — could not be established. Do not fill gaps with plausible guesses.

Rules:

1. One claim, one label, one source.
2. Current date: September 2026. Note dates on every source.
3. **Passive observation only.** No account creation, no login attempts, no probing, no scanning, no fuzzing, no authenticated areas, no rate-limit testing, no bypassing Cloudflare, nothing that violates their terms. If API docs are only available after signup, report that; the human operator decides whether to register manually later.
4. Expect a thin footprint. A small company with mostly marketing pages will yield a profile dominated by INFERRED and UNKNOWN. That is the correct result. The value is in (a) exhaustively harvesting what is public, (b) rigorous hypothesis analysis, (c) the build-equivalent spec.
5. Paraphrase; do not reproduce long passages. Quote at most 15 words, in quotation marks.
6. Testimonials, "#1", satisfaction rates, and uptime figures are MARKETING CLAIMS unless independently evidenced.
7. **Anti-fabrication (orchestrator addition):** a FACT / OBSERVED / DOCUMENTED BEHAVIOR label may only cite content actually fetched during this run by the citing agent. If a URL 404s, times out, or is challenge-blocked, log that outcome in the Fetch Log; never substitute plausible content. Many UNKNOWNs is a correct result; invented detail is a failed run.

## Part B — Output template (final document structure)

1. **Company snapshot** — legal entity (Malaysian SSM signals, LinkedIn, Crunchbase-type sources), location, founding year, team size signals, regulatory status in Malaysia (Bank Negara Malaysia / Securities Commission digital-asset frameworks — classification questions only, not legal advice), jurisdictions served.
2. **Product surface** — every product and feature, one line each, with source page.
3. **Pricing & business model** — subscription tiers, transaction limits, what "integrations" means in tier pricing, gas-fee handling, hidden fees (swap spread, card fees).
4. **Tech stack table** — Layer | Technology | Evidence | Label | Source | Date. Layers: frontend framework (marketing site vs app), backend hints, hosting/cloud, CDN/WAF, DNS, TLS, databases (likely UNKNOWN), queues (likely UNKNOWN), blockchain RPC providers / nodes, wallet/signing tech, mobile apps, analytics/observability, third-party services (email, KYC vendor, card issuer/BIN sponsor, swap liquidity provider).
5. **Custody & address model — hypothesis analysis (core section).** Enumerate and weigh:
   - H1: Platform-controlled HD wallet generates a deposit address per payer; platform sweeps to merchant wallet (platform holds keys transiently → custodial in practice).
   - H2: Merchant supplies an xpub/wallet; platform derives payer addresses the merchant controls; platform only watches (truly non-custodial; but who pays sweep gas, and how do mass payouts work?).
   - H3: Smart-contract forwarders (CREATE2) per payer that forward to the merchant wallet; gas paid by merchant deposit or relayer.
   - H4: Omnibus custodial wallet with attribution + on-request withdrawal to merchant wallet ("direct client wallet withdrawals" = payout, not routing).
   - H5: Hybrid by chain (e.g., EVM forwarders, TRON custodial).
   For each: evidence for / against from site, plugins, docs, blog, FAQ wording ("direct client wallet withdrawals", "pay only gas fees", "encrypted key storage"), and operational consequences. State best fit + confidence.
6. **Reconstructed system design** — Mermaid diagrams: (a) high-level components, (b) payment creation → payer pays → detection → confirmation → status → webhook → settlement to merchant wallet, (c) mass-payout / batch flow, (d) swap/exchange flow, (e) card flow (implied external issuer/processor). Every box gets an evidence note; UNKNOWN boxes drawn dashed (`style X stroke-dasharray: 5 5`).
7. **Data flow & data model (inferred)** — entities implied by the product (merchant, sub-accounts/roles, API keys, invoices, payment links, POS sessions, deposit addresses, transactions, payouts, batches, subscriptions/plans, swaps, cards), ID formats if visible, statuses if visible, decimals/precision handling if visible.
8. **API & integration surface** — docs location (or "gated"), auth model, endpoints, webhooks (events, signing, retries), SDKs, plugins (read plugin source if published), POS app, sandbox/test mode.
9. **Blockchain coverage & confirmation policy** — per chain: supported tokens, confirmation counts if published, TRON vs EVM handling, gas/energy handling, freshness signals (Polygon MATIC→POL, Fantom→Sonic renames).
10. **Security & compliance posture** — 2FA, RBAC, merchant KYC/KYB, stated absence of payer KYC, sanctions/AML statements (or absence), key-storage claims, audits/certifications (or absence), bug bounty (or absence), ToS/privacy analysis (custody, liability, prohibited industries — note iGaming is marketed).
11. **Reliability & scale signals** — uptime claims vs evidence, status page (or absence), incident history, merchant count claims.
12. **Build-equivalent specification** — Capability | Components required | Stack options | Third-party dependency | Effort for 1–3 person team | Regulatory trigger. Cover: multi-EVM + TRON payment detection, per-payer deposit addresses, sweep/forwarding with merchant-paid gas, payment links/invoices/POS, mass payouts/batching, webhooks, merchant dashboard with roles + 2FA, subscription billing with transaction-limit metering, plugins, swap module, card module (separate licensed business), non-custodial wallet product.
13. **Adopt / Adapt / Avoid** — patterns for the operator's gateway, with reasons. Explicitly assess subscription-instead-of-commission: economics, metering design, abuse risk, interaction with non-custodial architecture.
14. **Unknowns & follow-ups** — what could not be established; next actions for the human operator (register and export docs, request demo, read plugin code).
15. **Sources** — grouped: official site / docs / plugins & code / observed / third-party / regulatory.

## Part C — Agent assignments

- **Agent 1 — Footprint, Company & Stack** → sections 1, 4, 11 → `01-footprint-stack.md`
- **Agent 2 — Product Surface, Pricing & Business Model** → sections 2, 3 → `02-products-pricing.md`
- **Agent 3 — API, Plugins & Integration Surface** → section 8 → `03-api-integration.md`
- **Agent 4 — Custody Model, Payment Flow & Data Flow (core)** → sections 5, 6(a–c), 7 → `04-custody-flows-datamodel.md` (runs after 1–3; reads their files)
- **Agent 5 — Blockchain Coverage, Confirmations & Infra Implications** → section 9 + blockchain rows of 4 → `05-chains-confirmations.md`
- **Agent 6 — Security, Compliance, Card & Exchange Modules** → sections 10, 6(d–e) → `06-security-compliance-card-exchange.md`
- **Agent 7 — Synthesis & Build-Equivalent Spec** (after 1–6) → sections 12, 13, 14 + full Part B merge → `synthesis.md`
- **Agent 8 — Verifier / Red Team** (after 7) → `verification-report.md` + corrected `synthesis-final.md`

## Part D — Final deliverable

`cryptrum/synthesis-final.md` in the Part B structure, with: ≥5 Mermaid diagrams (dashed boxes for unknowns); custody-model hypothesis table with best-fit + confidence; build-equivalent specification table; Adopt/Adapt/Avoid table; KNOWN / INFERRED / MARKETING CLAIM / UNKNOWN summary; follow-up actions; sources with access dates.

Success criteria: a backend architect can (a) state with evidence how Cryptrum most likely moves a payment from payer to merchant and who holds keys at each step, (b) list every technology and third-party dependency needed to build an equivalent, (c) decide which of Cryptrum's patterns — especially subscription pricing and direct-to-merchant settlement — to adopt, and why.

## Orchestrator run notes

- Waves: agents 1, 2, 3, 5, 6 run in parallel (wave 1). Agent 4 runs in wave 2 after 1–3 finish so its hypothesis analysis can consume their files (per Part C's own intent). Agent 7 after all six. Agent 8 last.
- No OxaPay/Razorpay research documents were attached to this run → Agent 7 omits the three-way comparison table and lists it under follow-ups (section 14).
- Tooling calibration (orchestrator, 2026-09-29 04:10 UTC): Bash `curl` and `dig` work from this environment and are NOT challenge-blocked. cryptrum.com answers HEAD with 405 (allow: GET, POST; server: cloudflare; strict CSP with script-src limited to self + cdn.jsdelivr.net; connect-src includes wss:). app.cryptrum.com answers 200 text/html with last-modified 2026-05-21 (static-file signature). DNS: Cloudflare nameservers (bart/mia.ns.cloudflare.com), proxied A records 104.21.9.193 / 172.67.189.136.
- Primary tools: WebSearch (discovery), WebFetch (page reads), Bash curl/dig/openssl (headers/DNS/TLS only, passive). Passive CT-log lookup via https://crt.sh/?q=cryptrum.com and DNS-over-HTTPS via https://dns.google/resolve are allowed fallbacks. Browser-pane tools (mcp__Claude_Browser__*) are reserved for the orchestrator — agents must not use them.
- File paths contain spaces — always quote paths in shell commands.
- Every agent file ends with: **Sources** (grouped, URL + access date + what each supports) and **Fetch Log** (every URL attempted → HTTP status / outcome, including failures).
