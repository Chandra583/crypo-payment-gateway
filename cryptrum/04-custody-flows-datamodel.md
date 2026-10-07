# Agent 4 — Custody Model, Payment Flow & Data Model (Part B §5, §6a–c, §7)

Run date: 2026-09-29 (UTC). Method: synthesis of Agent 1/2/3/5/6 deliverables plus this agent's own spot-verification fetches (passive GETs with a browser User-Agent only; every fetch logged at the end). Labels per `00-brief.md`: FACT / DOCUMENTED BEHAVIOR / OBSERVED / INFERRED / MARKETING CLAIM / UNKNOWN. Quotes ≤15 words. Where a peer claim was load-bearing, this agent re-fetched the primary source and re-extracted the string with byte-offset context; those items are marked "verified this run".

**Headline.** The public, unauthenticated merchant-app bundle (`https://app.cryptrum.com/static/js/main.568ab1c0.js`, re-fetched this run, 2,144,184 B, byte-identical size to all peer fetches) leaks the operating custody design: per-merchant-app, **platform-provisioned wallets** (a per-method "Operational Wallet" `gas_address` whose **private key the server returns over the API** on a 2FA-gated "Export Private Key" flow), a deposit pipeline whose literal statuses are *Pending → Queued for Verification → "Hash Verified (Awaiting Gas)" → "Gas Transferred (Awaiting Collect)" → Completed*, a server-queued outbound pipeline with a TRON "Energy Transferred" step, a merchant-typed `collect_address` payout destination (EVM/TRON regex only), and a custodial BEP20 ledger wallet for fees/subscriptions. This is a **platform-keyed sweep gateway with a merchant key-export escape hatch** — custodial in practice, "non-custodial" only in marketing. Best fit: **H1b** (defined in §5.3), confidence moderate-high.

---

## SECTION 5 — CUSTODY & ADDRESS MODEL: HYPOTHESIS ANALYSIS

### 5.0 Evidence register

Every hypothesis row and diagram note below cites these items. "Bundle" = `https://app.cryptrum.com/static/js/main.568ab1c0.js`, public and unauthenticated, referenced by `https://app.cryptrum.com/` (both re-fetched by this agent 2026-09-29). Peer-file items keep their original URL.

| # | Label | Evidence (verbatim strings ≤15 words) | Source |
|---|---|---|---|
| E1 | OBSERVED | Deposit-record status map, complete switch: `0` default "Pending", `1` "Completed", `2` "Queued for Verification", `3` "Hash Verified (Awaiting Gas)", `4` "Gas Transferred (Awaiting Collect)", `5` "Failed" (badge colors 1=success, 2=info, 3/4=warning, 5=danger). Record fields rendered: "Tx Creation Time" (`created_at`), "Last Process Time" (`process_datetime`), `collect_txid` (displayed first10+…+last10). | Bundle, verified this run (extends Agent 5 file §3, which listed 2–5, citing same bundle) |
| E2 | OBSERVED | Outbound "Send Transactions" table (columns "Tx Hash", "Network", "Amount", "Rec…") with status map: `0` "Pending", `1` "Completed", `2` "Queued for Verification", `3` "Processing Transfer", `4` "Energy Transferred", `5` "Awaiting Blockchain Confirmation", `6` "Unsuccessful", `7` "Cancelled". | Bundle, verified this run (matches Agent 5 file §3) |
| E3 | OBSERVED | Each enabled payment method row carries `gas_address`; missing → error "Oprational Wallet is not Ready Yet,Please try After sometime" (sic). Balance call `GET cryptosafelock/fetch-balance/{method_id}/{gas_address}/{user_app_id}` returns `{nativeAmount, tokenAmount}`; UI shows both (native at 6 dp) with copy button. | Bundle, verified this run (matches Agent 5 §4e, Agent 3 §2.7) |
| E4 | OBSERVED | The "Operational" modal deep-links explorers **filtered on the gas_address**: TRON → `{tronscan}/{gas_address}/transfers`; EVM → `{explorer}advanced-filter?tadd={gas_address}&txntype=2&tkn={token_contract_address}` (a second variant passes the native symbol as `tkn`) — i.e. the UI expects **token transfers to/at the operational wallet** to be merchant-relevant. | Bundle, verified this run (new detail, not in peer files) |
| E5 | OBSERVED | `POST cryptosafelock/export-operation-wallet` with payload `{mpin\|otp\|authenticator: <code>}`; modal "Export Private Key", subtitle "Enter your security code to export the private key. Keep it safe!"; the **API response `data` is rendered as "Private Key:"** in a read-only input with a "Private Key Copied!" copy action. | Bundle, verified this run (matches Agent 2 §2.9 item 22, Agent 3 §2.7) |
| E6 | OBSERVED | Per-method merchant-typed `collect_address` ("Deposit Wallet" button opens the payout modal; "Enter Payout Address"; error "Payout addrress is required", sic). Validation branches on `network_type`: `"EVM"` → `/^(0x)?[0-9a-fA-F]{40}$/`, else TRON → `/^T[1-9A-HJ-NP-Za-km-z]{33}$/` — **only these two address families exist**. Setting/changing posts `use-payment-method` / `update-payment-method` (type `"address"`) behind a "Security Verification" re-auth (MPIN 4-digit / OTP 6-digit / authenticator; default `auth_type` cookie = `mpin`). Enabling a method **requires** a `collect_address` (`use-payment-method` payload = `{payment_method_id, collect_address}`). | Bundle, verified this run (matches Agent 3 §2.7) |
| E7 | OBSERVED | Per-method toggles `withdraw_status` / `deposit_status` (0/1) with UI "Withdraw Enabled"/"Withdraw Disabled". | Bundle, verified this run |
| E8 | OBSERVED | Fee ledger: `cryptosafelock/fees-overview` → `total_unpaid_fees`, `total_paid_fees`, `unpaid_count`, `paid_count`; `cryptosafelock/daily-transactions`; page copy "Daily transaction usage and the fees associated with each day."; "Pay Fees" button gated by "Wallet balance is less than the outstanding fees."; amounts shown `.toFixed(4)`. An adjacent compiled enum reads `PENDING=0, DISAPPROVED=1, APPROVED=2, CANCELED=3` (semantics INFERRED — fee/payment-record review states). | Bundle, verified this run (matches Agent 2 §2.9 item 34) |
| E9 | OBSERVED | Internal top-up wallet: "My Wallet" page, "USDT BEP20 deposits on Binance Smart Chain"; disclaimer: other-network deposits "will not be credited or refunded"; per-method deposit address via `GET fetch-address?payment_method_id=…`; **address QR rendered locally** (React QR component, value = address); screen re-polls every 10 s (`setInterval(…,1e4)`). | Bundle, verified this run (matches Agent 5 §1d/§3; corrects Agent 1 — see §8 contradiction C1) |
| E10 | OBSERVED | App/credential model: create-app fields `app_name`, `project_url`, `whitelist_ip` (optional), `callback_url` (**required**, URL-validated, "Webhook URL"), `info`; response `public_key` + `app_secret` (`regenerate-secret`); separate one-time-shown API tokens via `generate-apikey` `{token_name, app_id, abilities[]}` with scopes from `available-token-permission` (`{title,value}`), plus `token-list`/`revoke-token`/`update-permissions`. `app-details/{id}` response includes `api_logs` and the payment-method/deposit/send collections. | Bundle, verified this run (matches Agent 3 §2.5) |
| E11 | OBSERVED | Hardcoded chain maps: `{56:"BNB",137:"POL",1:"ETH",42161:"ETH",250:"FTM",10:"ETH",728126428:"TRX"}` + explorer maps for the same 7 keys — 6 EVM rails + TRON; no Avalanche/Core/BTC wired. | Bundle, verified this run (matches Agent 5 §1d) |
| E12 | OBSERVED | Client-side wallet machinery shipped: ethers v6 keystore (`aes-128-ctr`, scrypt) with default path `m/44'/60'/0'/0/0`; a TRON derivation module `m/44'/195'` + `/0'/0/0` (prefix "41", length 34); TronWeb 6.1.0 from jsDelivr in the page shell **and** a bundled TronWeb (`generateAccountWithMnemonic`); case-sensitive counts `mnemonic`×24, `HDNode`×3, `privateKey`×62 (`bip39` case-insensitive ×3); zustand store persisted as `wallet-storage`; wallet list fetched from **server** `cryptosafelockwallet/accounts` and cached in a `wallets` cookie. | Bundle + `https://app.cryptrum.com/` shell, verified this run (matches Agents 1 §4, 3 §2.7, 5 §4b) |
| E13 | OBSERVED | Build config in bundle: `REACT_APP_BASE_URL:"https://admin.cryptrum.com/api"`, `REACT_APP_IMG_URL`, `REACT_APP_2FA:"https://quickchart.io/qr?text="`, hardcoded `REACT_APP_SECRET_KEY:"21rwf8!…"` (full value ships publicly), `REACT_APP_Amount_Symbol:""`; display currency symbol from cookie, default `"$"`. Backend re-confirmed this run: `admin.cryptrum.com` → `x-powered-by: PHP/8.4.14`, Laravel `XSRF-TOKEN`+`cryptrum_session` cookies, Cloudflare. | Bundle + admin.cryptrum.com headers, verified this run |
| E14 | OBSERVED (absence) | In the gateway screens: **no xpub input** (`xpub` 0 hits), no CREATE2/factory/forwarder vocabulary (`getCreate2Address` 0 hits; tree-shaking caveat noted), no seed/mnemonic entry in the gateway plane, no mass-payout UI (`mass` case-insensitive **0** hits), no payment-link/POS/swap/card screens ("Payment Link" 0). | Bundle, verified this run (matches Agent 2 §2.8, Agent 6 E9/K8) |
| E15 | FACT (site statement) | Gateway page: "Funds move straight to your own wallet without an intermediary holding them."; step 05 "Settle to your wallet" / "Funds arrive directly in your wallet. You pay only transparent gas fees". | https://cryptrum.com/product/crypto-payment-gateway, verified this run (also Agent 2 §2.9 items 1–3) |
| E16 | FACT (site statement) | "Allocate a unique deposit address for the individual" (homepage, per Agent 2 file citing https://cryptrum.com/); "Allocate a unique deposit address per customer or department" (wallet page, verified this run). | cryptrum.com pages, 2026-09-29 |
| E17 | MARKETING CLAIM | Wallet page (all verified this run): "multi-chain, non-custodial wallet"; "Your keys, your assets."; "Encrypted key storage" / keys "never exposed to third parties"; wallet reachable "24/7 from anywhere through a cloud-hosted architecture"; "Generate your wallet and lock it down with two-factor authentication". | https://cryptrum.com/product/crypto-wallet |
| E18 | FACT (site statement) | "Pay only gas fees and subscription fees." (homepage, per Agent 2 §2.9 item 24); "You pay only transparent gas fees" (gateway page, verified this run). | cryptrum.com, 2026-09-29 |
| E19 | OBSERVED (absence) | No ToS/privacy policy exists: `/terms-and-conditions.html` renders "No content exists at /terms-and-conditions.html" (verified this run); no Wayback capture of any legal page ever; the register form's "I accept the Terms & Conditions" checkbox (bundle, 1 hit, verified) links to nothing. → **No custody disclaimer and no fund-freeze/termination clause exists anywhere public.** | cryptrum.com + bundle, verified this run (matches Agent 6 §10.1–10.2, citing same URLs + web.archive.org CDX) |
| E20 | FACT (predecessor brand's archived official page) | Crypto SafeLock homepage (Wayback snapshot 2025-08-15, fetched this run): "self-hosted crypto payment gateway solution"; feature "Full access of private keys" — "permitting private key access"; FAQ: "complete access to private keys with just a simple platform fee" and "You can self-host your gateway on your own server"; "Offer every consumer a unique deposit address"; "Batch withdrawal"; "No KYC required"; closing pitch: a gateway "you can host and manage keys"; footer: "www.itspectrumsolutions.com" + two +91 phone numbers. | https://web.archive.org/web/20250815003545if_/https://cryptosafelock.com/index.html, 2026-09-29 |
| E21 | OBSERVED | All gateway endpoints in Cryptrum's bundle are namespaced `cryptosafelock/` (25 hits) + `cryptosafelockwallet/` (1 hit); cryptosafelock.com itself now serves "Account Suspended" (per Agent 3 file, citing https://cryptosafelock.com/, 2026-09-29). | Bundle verified this run; Agent 3 §3 |
| E22 | OBSERVED | Deposit/wallet screens poll every 10 s; no client-side payment-expiry countdown found. | Bundle (Agent 5 §3; interval string verified this run) |
| E23 | OBSERVED | Byte-offset position map of the minified bundle places `all_payment_methods`/`gas_address` (~1.257M), "Deposit Wallet"/"Operational"/`advanced-filter` (~1.262–1.267M), `export-operation-wallet` (~1.270M), `collect_txid`+deposit-status switch (~1.290–1.292M), "Send Transactions" (~1.292M) and the `app-details` fetcher (~1.295M) in **one contiguous component cluster** = the merchant's per-app (my-app/:id) gateway screen. The "My Wallet" BEP20 top-up screen is a separate cluster (~1.187–1.191M). → The gas/collect deposit pipeline and the queued send pipeline are **gateway-app features, per merchant app**, not only wallet-product features. | Bundle, position analysis this run |
| E24 | OBSERVED | Dashboard payload: `subscription.transaction_used`/`transaction_limit`, `daily_transaction`, `latest_transacctions` (sic); profile `status_kyc` map `1` Verified / `2` Rejected / `3` Pending / default Unverified; KYC step badges "Approved/Rejected/Under Review/Pending". | Bundle, verified this run (matches Agents 2 §2.8, 6 §10.4) |
| E25 | OBSERVED | Plan schema (verbatim array): `duration_days` "Plan Duration"; `fees` "Transaction Fee" (%, 2 dp); `tnx_limit` "Transaction Credits"; `daily_tnx_limit` "Daily Transaction Credits" + note "Fee applies on transactions beyond this daily limit"; `app_count` "App Integrations". Purchase history rows: `package`, `price` (2 dp + currency symbol), `invoice_id` (monospace), `status` (0 "Expired", 1 "Active", 2 danger badge), `created_at`. | Bundle, verified this run (matches Agent 2 §3.2) |
| E26 | UNKNOWN | Server-to-server payment-creation API, webhook events/signature/retries, per-chain confirmation counts, payment expiry, under/over-payment handling: **no public docs exist** (docs./api. NXDOMAIN; /docs soft-404; no plugin source anywhere). | Agent 3 file §1/§2.6 (attempt tables), Agent 5 §3 |
| E27 | INFERRED | Cryptrum is a hosted deployment/rebrand of the Crypto SafeLock codebase. Not publicly disclosed — inferred from the shared `cryptosafelock/` API namespace (E21), 1:1 feature vocabulary (E20 vs Cryptrum pages), the CSL→Cryptrum timeline, and the ITSpectrum footer on the archived CSL page (E20) matching Agent 1's ITSpectrum findings (PR + rDNS, per Agent 1 file citing issuewire.com PR 2025-07-03 and whois/dig). | Agent 3 §3 + E20/E21 |
| E28 | OBSERVED | Staff impersonation endpoint `POST /login-as-user` ships in the app (1 hit, verified this run). | Bundle (Agents 1 §4, 3 §2.3) |
| E29 | FACT (site statement) | Mass payouts as marketed: "uploading a list of wallet addresses, cryptocurrencies, and transaction amounts"; "more than a thousand payouts at once"; "initiating a single API call". | https://cryptrum.com/product/manage-funds, per Agent 2 file §2.3, 2026-09-29 |
| E30 | OBSERVED | The archived CSL product PDF could **not** be text-extracted by this agent (image/subset-font PDF: Skia-produced, 35 DCTDecode page images, glyph-remapped strings). Agent 3's PDF quotes (e.g. "Direct payouts without custody") are therefore reused **on Agent 3's authority only**, flagged not independently reproduced; the archived CSL homepage (E20) independently corroborates the substance. | csl.pdf fetch + extraction attempts this run; Agent 3 §3 |

### 5.1 The five hypotheses, weighed

#### H1 — Platform-controlled HD wallet; per-payer addresses; platform sweeps to merchant wallet (custodial in practice)

- **FOR:** E1 (a literal gas-then-collect sweep pipeline with `collect_txid`); E3 (server-provisioned per-app gas wallets — a client-generated wallet would never be "not Ready Yet, please try after sometime"); E5 (the server can return the operation wallet's private key → platform generated and holds key material); E23 (all of it lives in the per-app gateway screen); E14 (no client-side key input anywhere in the gateway plane); E2 (outbound transfers pass through server queue states — "Queued for Verification", "Processing Transfer" — impossible if only the merchant could sign); E20+E27 (the codebase's own heritage: a script whose deployer holds the keys; in the cloud deployment the deployer is Cryptrum).
- **AGAINST:** the **HD** part is unproven — no server-side derivation is observable; deposit-address keys could equally be per-address random keypairs in a DB (the client HD machinery, E12, belongs to the separate wallet product; suggestive only) → the "HD" qualifier is UNKNOWN. Marketing asserts the opposite model (E15, E17) — weak, since mechanics contradict it. And pure H1 does not predict a merchant key-export feature (E5) or merchant-funded gas wallets (E3+E18).
- **Operational consequences:** platform is a de facto custodian while funds dwell; hot-key concentration risk on the API host; sweep gas per payment; regulatory "safekeeping" exposure (per Agent 6 file §10.6(b), citing https://www.sc.com.my/digital-assets).
- **Verdict:** closest base model; the observed deviations define variant **H1b** (§5.3).

#### H2 — Merchant supplies xpub; platform is watch-only (truly non-custodial)

- **FOR:** nothing. No xpub/descriptor/watch-only vocabulary anywhere (E14); the only merchant-supplied key material is a single plain address per asset (`collect_address`, E6).
- **AGAINST:** E5 (platform holds/returns a private key it generated — a watch-only platform has none to export); E1 (a watch-only design needs no "Awaiting Gas"/"Awaiting Collect" — the merchant would already control funds at derived addresses); E3 (why would a watch-only platform provision an operational wallet per app?); E2 (server-queued outbound signing).
- **Operational consequences (had it been true):** no sweep gas, no custody, but mass payouts impossible without client-side signing — which the observed server-queued send pipeline contradicts.
- **Verdict:** **rejected, high confidence.**

#### H3 — CREATE2 forwarder contracts per payer; relayer- or deposit-funded gas

- **FOR:** nothing positive. No factory/forwarder/deployment vocabulary, no contract-address handling in app-authored code (E14; string-search caveat: minification/tree-shaking could hide library helpers, but product UI text would still show).
- **AGAINST:** E1's status semantics are the **EOA signature**: "Hash Verified (**Awaiting Gas**)" → "**Gas Transferred** (Awaiting Collect)" means native coin is moved **to** the deposit address before the token can move — forwarder flushes are paid by the caller/relayer and need no gas transfer to the deposit address; TRON's "Energy Transferred" step (E2) is likewise EOA-style resource provisioning (per Agent 5 file §4c, citing https://developers.tron.network/docs/resource-model); a CREATE2 design also has no natural role for a per-app exportable "operation wallet" key (E5).
- **Operational consequences (had it been true):** no per-address key custody; deterministic addresses; higher one-off deployment gas.
- **Verdict:** **rejected, moderate-high confidence** (subject to the on-chain falsifier in §5.4 — code at a real deposit address would resurrect it).

#### H4 — Omnibus custodial wallet with internal attribution; "withdrawal" = payout on request

- **FOR (partial):** the internal **fee/top-up wallet is exactly this** — deposits are "credited" to a ledger, wrong-network deposits are kept ("will not be credited or refunded", E9), fees are debited from the balance (E8). The swap product's "Convert … without leaving your Cryptrum account" (per Agent 6 file E1, citing https://cryptrum.com/product/crypto-exchange) implies account balances too — but no swap module ships (Agent 6 E9).
- **AGAINST (for the payment rail):** per-payer deposit addresses are the product's flagship (E16, corroborated by predecessor E20); per-app segregated operational wallets (E3, E23) are the opposite of an omnibus; each deposit record carries its own `collect_txid` (E1) — per-deposit sweeps, not book transfers; payouts are constrained to a per-asset `collect_address` (E6), not free-form withdrawal.
- **Operational consequences:** for the sub-flows where it does apply (fees/subscriptions), Cryptrum operates a plain custodial ledger — with mis-sent funds forfeited by disclaimer rather than ToS (E19).
- **Verdict:** **rejected for the payment rail; accepted for the subscription/fee wallet sub-flow.**

#### H5 — Hybrid by chain (e.g., EVM forwarders + TRON custodial)

- **FOR:** TRON gets an extra pipeline step ("Energy Transferred", E2) and its own address regex (E6).
- **AGAINST:** the custody *shape* is identical across chains — one deposit enum, one collect design, one payout model, one export flow for all 7 chains (E1–E6, E11); TRON differs only in **resource provisioning** (energy vs gas), which is a chain-mechanical necessity, not a custody difference.
- **Verdict:** **rejected as a custody hybrid**; retained as an implementation footnote (TRON energy step).

### 5.2 Where the marketing sits, and why it conflicts

The wording "non-custodial", "Your keys, your assets", "no intermediary holding them" (E15, E17) is best explained by **provenance, not architecture** (INFERRED — not publicly disclosed; inferred from E20/E21/E27): the codebase was sold as *self-hosted* software where the deploying merchant genuinely held every key ("complete access to private keys… self-host your gateway on your own server", E20). Re-hosted as a multi-tenant cloud service, the same key-holding code now runs on Cryptrum's servers — the *deployer* still holds the keys, but the deployer is now Cryptrum. The self-custody language survived the rebrand; the "Export Private Key" button (E5) is the vestige of the old ownership model, downgraded from "you run the wallet" to "you may fetch a copy of the key we operate".

### 5.3 Best fit: variant H1b (defined)

> **H1b — Per-merchant-app platform-keyed wallets with gas-fronted sweep, merchant-set payout address, and a shared-key export escape hatch.**
> The platform generates and operates, per merchant app: (i) payer-facing deposit addresses (EVM + TRON only), and (ii) a per-payment-method "Operational Wallet" (`gas_address`) that the merchant must fund with native coin. Deposits are detected/verified server-side, topped up with gas (TRON: energy) from the operational wallet, then "collected" (swept) — the collection destination is best evidenced as the **operational wallet itself**, with a separately queued, server-signed **send/payout leg** to the merchant's per-asset `collect_address` (toggleable via `withdraw_status`). The merchant's only self-custodied element is the external `collect_address`; the merchant may additionally export the operational wallet's private key after 2FA (shared key). Subscriptions/fees run on a separate, fully custodial USDT-BEP20 ledger wallet. Detection method, confirmation depth, derivation scheme (HD vs per-address DB keys), and the webhook contract remain UNKNOWN (E26).

**Confidence:**
- Platform-side key generation/operation of the gateway plane (the custody-defining part): **high (~85–90%)** — anchored on E5 (server returns the key), E3 (server provisions wallets), E1/E2 (server-orchestrated pipelines), E14 (no client key input).
- Two-hop routing (deposit address → operational wallet → `collect_address`) rather than a direct deposit→`collect_address` sweep: **moderate (~65%)** — anchored on E4 (explorer link filtered to token transfers at `gas_address`), E3 (`tokenAmount` reported for the gas wallet), E2 (a distinct outbound leg exists per app), E7 (withdrawals are a toggleable state). The alternative — direct sweep to `collect_address`, with E4 merely auditing gas movements — cannot be excluded without observing a live payment on-chain; it would make E15's "straight to your own wallet" nearly true (minus the deposit-address dwell and the platform's keys). Both readings stay custodial-in-practice; only the dwell location/time differs.
- **Overall H1b as stated: moderate-high (~75%).**

**What would falsify H1b (operator follow-ups):**
1. After signup, the gateway asks the merchant to supply an xpub or generate the deposit master key client-side → H2; H1b dead.
2. A real deposit address shows contract code on-chain → H3.
3. On-chain tracing of a test payment shows sweeps landing in one shared platform omnibus address across merchants → H4 main rail.
4. On-chain tracing shows deposit→`collect_address` in a single hop with no token balance ever at `gas_address` → H1b's two-hop clause falls back to direct-sweep H1b′ (custody verdict unchanged).
5. Export returns a key the server provably cannot use (e.g., key generated client-side and stored encrypted under a merchant-held passphrase) **and** sweeps/sends turn out to be client-signed → custody verdict would need rewriting; currently contradicted by E2/E5 mechanics.
6. A published ToS with a custody disclaimer or fund-freeze clause (none exists today, E19) would recharacterize the legal, though not the technical, picture.

### 5.4 The brief's questions, answered head-on

1. **Who holds keys at each step?** Payer's wallet: payer. Per-payer deposit address: platform-generated, platform-held (INFERRED, strong — not publicly disclosed; inferred from E1/E3/E5/E14; no export UI exists for deposit-address keys, only for the operation wallet). Operational wallet (`gas_address`): platform-generated and platform-operated, **merchant-exportable copy** after 2FA (OBSERVED E5) — a shared key thereafter. `collect_address`: merchant's own external wallet, keys never touch Cryptrum (OBSERVED E6). Fee/top-up wallet: platform only (OBSERVED E8/E9). Wallet-product accounts: server-registered (`cryptosafelockwallet/accounts`); whether their keys stay client-side is UNKNOWN (E12 cuts both ways).
2. **Who pays gas, and how is it funded?** Economically the merchant, by stated policy ("Pay only gas fees and subscription fees.", E18 — FACT as statement). Mechanically: the per-app operational wallet fronts the gas ("Awaiting Gas" → "Gas Transferred", E1); the merchant funds that wallet with native coin (INFERRED from the balance display + copyable address + "merchant pays gas" policy; the exact top-up flow is not directly observable). TRON runs energy provisioning instead ("Energy Transferred", E2; delegation vs TRX-burn UNKNOWN, per Agent 5 §4c). Separately, fees accrue as **daily debt records** settled from the custodial wallet balance ("Pay Fees", E8); whether that ledger recovers gas, overage percentages, or both is UNKNOWN (Agent 2 §3.4).
3. **Where do funds sit between payer send and merchant receipt?** At the platform-keyed deposit address through Pending → Queued for Verification → Hash Verified → Gas Transferred (E1) — a queue-shaped window of unknown duration (10 s UI polling is the only cadence evidence, E22; "Queued for Verification" admits batched or even manual processing) — then, per the better-evidenced reading, at the platform-keyed operational wallet until the send leg pays out to `collect_address` (E2/E4/E7; two-hop confidence ~65%, §5.3). Merchant receipt = arrival at `collect_address`. There is no evidence of a cross-merchant omnibus on this rail (E1 `collect_txid` is per-deposit).
4. **How are per-payer addresses generated?** Server-side, on demand — the client only ever *fetches* addresses (`fetch-address?payment_method_id=`, E9) and no key material is created client-side in the gateway plane (E14). Per-payer uniqueness is the marketed contract (E16, FACT as statement; predecessor identical, E20). Generation mechanics (BIP-32 HD tree per app vs random per-address keys in the DB) and reuse policy: UNKNOWN. If HD, two derivation planes suffice for the whole chain set — secp256k1 coin-type 60 for all six EVM chains (same address everywhere) and coin-type 195 for TRON — exactly the two paths shipped in the client for the wallet product (E12; INFERRED as the natural server design, not evidence of it).
5. **How would mass payouts be signed?** By the platform, server-side. The marketed batch flow ("upload a list… single API call", E29) has **no shipped UI** (E14) — but the shipped single-send pipeline is server-queued with platform-side resource provisioning and broadcast (E2: "Queued for Verification" → "Processing Transfer" → "Energy Transferred" → "Awaiting Blockchain Confirmation"), so batch payouts would be N such server-signed sends from platform-held wallets (operational wallet and/or wallet-product accounts). INFERRED — not publicly disclosed; inferred from E2+E5+E14. Client-side signing at batch scale is contradicted by the observed queue semantics.

### 5.5 "Export Private Key" — why it does not make this non-custodial

- The key is **generated by the platform** (provisioning message, E3) and **transits the platform in plaintext at export** (API response body rendered as the key, E5) — so the platform has, at minimum, on-demand plaintext access.
- Export produces a **copy**, not a transfer: nothing observed rotates or retires the platform's key after export, and the pipelines (E1/E2) continue to require platform signing to function. Post-export the key is *shared* — both parties can spend.
- Under the common regulatory framing (control-based custody tests; in Malaysia, the SC's digital-asset "safekeeping"/DAC category — per Agent 6 file §10.6(b), citing https://www.sc.com.my/digital-assets, 2026-09-29), a provider that generates, stores, and can sign with the key is providing safekeeping **regardless of whether the customer also has the key**. Shared key ≠ non-custodial.
- The marketing set ("non-custodial", "Your keys, your assets", E17) is therefore unsupported for the gateway plane; the honest formulation the evidence supports is "**exportable-key custodial**". Note also that the wallet product's "Encrypted key storage" story is undermined in the client tier by a static AES constant shipped to every visitor (E13; Agent 6 C10) — if that constant participates in key encryption, the encryption is obfuscation.
- Contractually there is **nothing either way**: no ToS exists to disclaim custody or reserve freeze powers (E19) — users accept unpublished terms (E30/E19). The custody characterization above rests entirely on observed mechanics.

### 5.6 Summary hypothesis table

| H | One-line description | Key evidence | Verdict | Confidence |
|---|---|---|---|---|
| H1 | Platform HD wallet per payer; platform sweeps to merchant; custodial in practice | E1, E3, E5, E23 for; "HD" unproven | Base model — superseded by H1b | High that platform-keyed sweep is right; "HD" UNKNOWN |
| H2 | Merchant xpub; platform watch-only | E14 (no xpub); E5/E1/E2 against | **Rejected** | High |
| H3 | CREATE2 forwarders per payer | E14 (no traces); E1 gas-to-address semantics against | **Rejected** | Moderate-high |
| H4 | Omnibus custodial + payout-on-request | E9/E8 for (fees only); E16/E3/E1/E6 against for payments | **Rejected for payment rail; true for fee/subscription wallet** | High (for the split verdict) |
| H5 | Hybrid custody by chain | E2 TRON energy step only; same pipeline shape otherwise | **Rejected** (TRON differs in resources, not custody) | High |
| **H1b** | **Per-app platform-keyed deposit + operational wallets; merchant-funded gas; server-signed collect & payout to merchant `collect_address`; 2FA-gated key export (shared-key custodial); custodial BEP20 fee ledger** | E1–E9, E14, E18–E23, E27 | **Best fit** | **Moderate-high (~75%)** — key custody ~85–90%, two-hop routing ~65% |

---

## SECTION 6 — RECONSTRUCTED SYSTEM DESIGN (diagrams a–c; d–e are in Agent 6's file)

Conventions: solid box = existence directly evidenced (label in the note); dashed box (`stroke-dasharray: 5 5`) = UNKNOWN/unevidenced component or contract; dotted arrow `-.->` = INFERRED linkage. Notes are keyed to node IDs.

### 6(a) High-level component diagram

```mermaid
flowchart TB
    subgraph PUBLIC["Public surfaces"]
        MKT["cryptrum.com marketing site (Blazor / ASP.NET)"]
        SPA["app.cryptrum.com merchant SPA (React CRA + MUI)"]
        CHK["Payer checkout surface (hosted payment URL / plugin)"]
    end
    subgraph EDGE["Edge"]
        CF["Cloudflare CDN/WAF"]
    end
    subgraph CORE["Backend (admin.cryptrum.com)"]
        API["Laravel API, PHP 8.4.14 (/api, cryptosafelock/* namespace)"]
        STF["Staff back-office (Livewire) incl. login-as-user"]
        DB[("Database")]
        JOB["Deposit watcher / gas & sweep / payout workers, queues, schedulers"]
        LGR["Subscription + fee ledger (packages, fees-overview, pay-fees)"]
    end
    subgraph KEYS["Wallet / key plane (platform-side)"]
        DEP["Per-payer deposit addresses (EVM + TRON)"]
        OPW["Per-app, per-method Operational Wallet (gas_address) - key exportable via 2FA"]
        FEEW["Internal USDT-BEP20 top-up wallet (custodial ledger)"]
        WPR["Wallet-product accounts (cryptosafelockwallet/accounts)"]
    end
    subgraph EXT["External"]
        RPC["Blockchain RPC / node providers"]
        CH["7 chains: ETH, BSC, Polygon, Arbitrum, OP, Fantom, TRON"]
        COL["Merchant collect_address (merchant's own external wallet)"]
        WHK["Merchant webhook consumer (callback_url)"]
        QC["quickchart.io (2FA QR)"]
        XPL["Block explorers (deep links)"]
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
    API -.->|"events? (contract UNKNOWN)"| WHK
    SPA --> QC
    SPA --> XPL

    style CHK stroke-dasharray: 5 5
    style DB stroke-dasharray: 5 5
    style JOB stroke-dasharray: 5 5
    style RPC stroke-dasharray: 5 5
    style WHK stroke-dasharray: 5 5
```

**Evidence notes (6a):**
1. `MKT` — OBSERVED: Blazor/ASP.NET marketing site (per Agent 1 file §4, citing https://cryptrum.com/ HTML/headers, 2026-09-29).
2. `SPA` — OBSERVED: CRA React shell + 2.1 MB bundle (re-fetched this run; Agent 1 §4).
3. `CHK` — UNKNOWN (dashed): a "hosted payment URL" is marketed (per Agent 2 §2.1, citing /product/crypto-payment-gateway) but no payer-facing checkout surface, route, or subdomain was ever observed (Agent 3 §1; "Payment Link" 0 hits in bundle, E14).
4. `CF` — OBSERVED: Cloudflare NS/headers (Agent 1 §4, citing dig/curl).
5. `API`/`STF` — OBSERVED: `REACT_APP_BASE_URL=https://admin.cryptrum.com/api` (E13); PHP 8.4.14 + Laravel cookies re-confirmed this run; Livewire staff login (Agent 3 §2.2 citing https://admin.cryptrum.com/); `login-as-user` (E28).
6. `DB` — UNKNOWN engine (dashed): nothing observable (Agent 1 §4).
7. `JOB` — INFERRED (dashed): not publicly disclosed — inferred from queue-shaped statuses ("Queued for Verification", "Processing Transfer", E1/E2), async wallet provisioning ("not Ready Yet", E3), and `process_datetime` on deposit records (E1). No queue technology is observable (Agent 1 §4).
8. `LGR` — OBSERVED: packages/subscription endpoints + fee ledger fields (E8, E25).
9. `DEP` — OBSERVED existence via the deposit pipeline and `fetch-address` mechanics (E1, E9); per-payer cardinality is the marketed contract (E16, FACT as statement); key custody platform-side INFERRED (§5.4 Q1).
10. `OPW` — OBSERVED: `gas_address`, balance API, export flow (E3–E5).
11. `FEEW` — OBSERVED: BEP20-only top-up wallet with credited-balance semantics (E9).
12. `WPR` — OBSERVED endpoint (E12); key custody UNKNOWN.
13. `RPC` — UNKNOWN vendor (dashed): no provider identifiable; client-side PublicNode/QuickNode strings are web3.js library defaults (per Agent 5 file §5, citing the web3.js source on raw.githubusercontent.com).
14. `CH` — OBSERVED: 7 hardcoded chains (E11).
15. `COL` — OBSERVED: merchant-typed per-asset payout address, EVM/TRON regexes, MPIN-gated changes (E6).
16. `WHK` — dashed: `callback_url` is required per app (OBSERVED, E10) so a consumer must exist merchant-side, but events/signing/retries are UNKNOWN (E26).
17. `QC` — OBSERVED: 2FA QR base URL in build env (E13). The deposit-address QR renders locally (E9) — see contradiction C1 in §8.
18. `XPL` — OBSERVED: hardcoded explorer link maps (E11, E4).

### 6(b) Payment flow — creation → detection → gas → collect → payout → status/webhook

```mermaid
flowchart TB
    subgraph SETUP["One-time setup (merchant, OBSERVED)"]
        S1["Create app: app_name, project_url, callback_url (required), whitelist_ip"]
        S2["Receive public_key + app_secret; mint scoped API tokens (abilities[])"]
        S3["Enable payment method per asset+network; must enter collect_address (EVM 0x40hex / TRON T33base58); MPIN/OTP re-auth"]
        S4["Platform provisions Operational Wallet gas_address (async)"]
        S5["Merchant funds gas_address with native coin (BNB/ETH/POL/FTM/TRX)"]
    end
    subgraph PAY["Per payment"]
        P1["Payment created via server-to-server API (endpoint & payload UNKNOWN)"]
        P2["Per-payer deposit address issued (server-side generation)"]
        P3["Payer sends token/coin to deposit address"]
        P4["Detection & verification: status 0 Pending -> 2 Queued for Verification -> 3 Hash Verified (Awaiting Gas)"]
        P5["Gas leg: native coin (TRON: energy) sent from gas_address to deposit address -> 4 Gas Transferred (Awaiting Collect)"]
        P6["Collect leg: token swept from deposit address (collect_txid recorded) -> 1 Completed; destination = Operational Wallet (inferred) or collect_address directly"]
        P7["Payout leg (queued send): 0 Pending -> 2 Queued for Verification -> 3 Processing Transfer -> (TRON) 4 Energy Transferred -> 5 Awaiting Blockchain Confirmation -> 1 Completed; to merchant collect_address"]
    end
    subgraph NOTIFY["Status & notification"]
        N1["Dashboard status: app-details deposits/sends tables; 10s polling; daily-transactions"]
        N2["Webhook POST to callback_url - events, signature, retries UNKNOWN"]
        N3["Fee accrual: daily fee records -> total_unpaid_fees; Pay Fees debited from internal wallet balance"]
    end

    S1 --> S2 --> S3 --> S4 --> S5
    S5 --> P1
    P1 --> P2 --> P3 --> P4 --> P5 --> P6
    P6 -.-> P7
    P4 -->|"failure"| PF["5 Failed"]
    P6 --> N1
    P7 --> N1
    N1 -.-> N2
    P6 --> N3

    style P1 stroke-dasharray: 5 5
    style P2 stroke-dasharray: 5 5
    style N2 stroke-dasharray: 5 5
```

**Evidence notes (6b):**
1. `S1`/`S2` — OBSERVED create-app + credential flows (E10; Agent 3 §2.5, citing the bundle).
2. `S3` — OBSERVED (E6, E7): payout address is mandatory at method-enable; changes re-authenticated (MPIN/OTP/TOTP).
3. `S4` — OBSERVED (E3): server-side, asynchronous ("not Ready Yet…").
4. `S5` — INFERRED funding responsibility (not publicly disclosed — inferred from the copyable `gas_address` + native-balance display, E3, and the merchant-pays-gas policy, E18). Native-coin float set per chain per Agent 5 §4e.
5. `P1`, `P2` — dashed: the server-to-server payment API and address-issuance contract are UNKNOWN (E26); per-payer uniqueness is FACT-as-statement only (E16). The dashboard analogue (`fetch-address?payment_method_id=`) is OBSERVED for the internal wallet (E9).
6. `P3` — chain-mechanical step; payer-side.
7. `P4` — OBSERVED status strings and order by numeric code (E1); *transition* order is INFERRED from code numbering + badge semantics; detection method (block scan vs payer-submitted hash — "Hash Verified" admits both) UNKNOWN.
8. `P5` — OBSERVED status string (E1); TRON energy analogue per E2/Agent 5 §4c.
9. `P6` — OBSERVED terminal state + `collect_txid` (E1); destination reading per §5.3 (two-hop ~65%: E4 explorer filter on `gas_address` token transfers + `tokenAmount` at gas wallet, E3).
10. `P7` — OBSERVED status enum on "Send Transactions" (E2); whether payout is automatic on collect or merchant-triggered is UNKNOWN (`withdraw_status` toggle, E7, suggests a gate); dotted edge P6→P7 reflects the inferred linkage.
11. `PF` — OBSERVED "Failed" state (E1); triggering conditions UNKNOWN.
12. `N1` — OBSERVED (E22, E10 `app-details`, E8 `daily-transactions`).
13. `N2` — dashed: only the required `callback_url` is OBSERVED (E10); the whole webhook contract is UNKNOWN (E26).
14. `N3` — OBSERVED (E8); whether the ledger recovers gas, overage, or both: UNKNOWN (Agent 2 §3.4).

### 6(c) Mass-payout / batch flow — AS MARKETED (not observed in the shipped app)

The entire marketed lane is dashed: **no mass-payout UI or strings exist in the current bundle** (`mass` case-insensitive = 0 hits, verified this run; per Agent 2 §2.8 and Agent 6 E9/K8 the same holds for payment links, POS, swap, card). The only shipped machinery in this direction is the single-send pipeline (solid, right).

```mermaid
flowchart TB
    subgraph MARKETED["Mass payout as marketed - no evidence of implementation"]
        M1["Upload list: wallet addresses, cryptocurrencies, amounts"]
        M2["Single API call triggers the batch"]
        M3["Platform validates & queues 1000+ payouts"]
        M4["Server-side signing from platform-held wallets"]
        M5["Real-time status tracking per payout"]
    end
    subgraph SHIPPED["Closest shipped machinery (OBSERVED)"]
        T1["Send Transactions pipeline per app: Pending -> Queued for Verification -> Processing Transfer -> Energy Transferred (TRON) -> Awaiting Blockchain Confirmation -> Completed / Unsuccessful / Cancelled"]
        T2["Recipient rows: Tx Hash, Network, Amount, Recipient"]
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

**Evidence notes (6c):**
1. `M1`–`M3`, `M5` — FACT as statements only: "uploading a list of wallet addresses, cryptocurrencies, and transaction amounts"; "initiating a single API call"; "more than a thousand payouts at once"; real-time tracking (E29, per Agent 2 §2.3, citing https://cryptrum.com/product/manage-funds, 2026-09-29). MARKETING CLAIM for the scale figure. No corresponding UI/API strings ship (E14) → whole lane dashed.
2. `M4` — INFERRED signing model: not publicly disclosed — inferred from E2 (server-queued sends), E5 (platform-held keys), E14 (no client-side batch signer); see §5.4 Q5. Dashed with the lane.
3. `T1`/`T2` — OBSERVED (E2), in the per-app gateway screen (E23). Batch-withdrawal heritage exists in the predecessor product ("Batch withdrawal", E20), so the capability likely exists server-side in some form — but that is INFERRED provenance, not observation.

---

## SECTION 7 — DATA FLOW & DATA MODEL (INFERRED FROM OBSERVED SURFACE)

Everything below is reconstructed from field names, payloads, and UI strings in the public bundle plus peer-verified endpoints. **OBSERVED** = the field/enum literally appears in the bundle or a response-handling path (this agent re-verified each unless noted). **INFERRED** = entity/relationship implied; "not publicly disclosed — inferred from" the cited items. Server-side schemas, types, and IDs are otherwise UNKNOWN.

### 7.1 Entity catalogue

| # | Entity | Fields actually observed (source in parentheses) | Status |
|---|---|---|---|
| 1 | **Merchant user** | email, password, username (`check/username/`), country (`countries`), picture (`change-picture`), MPIN (`change-mpin`, 4-digit), 2FA mode (`change-2fa`; otp/authenticator), `status_kyc` (E24), profile cookie, `authToken` bearer (E13; Agent 3 §2.3) | OBSERVED; roles/sub-accounts NOT observed (marketed RBAC unevidenced — Agent 6 §10.4) |
| 2 | **App (integration)** | id (`my-app/:id`), `app_name`, `project_url`, `whitelist_ip`, `callback_url` (required), `info`, `public_key`, `app_secret` (E10); plan-limited count `app_count` (E25); `api_logs` collection in `app-details` response (E10 — request log per app; contents UNKNOWN) | OBSERVED |
| 3 | **API token** | `token_name`, `app_id`, `abilities[]` (scopes from `available-token-permission` as `{title,value}`), one-time display, revocable (`token-list`, `revoke-token`, `update-permissions`) (E10) | OBSERVED; header/signing scheme for server API UNKNOWN (E26) |
| 4 | **Payment method (catalog)** | id, `name`, `network_name`, `network_type` ("EVM" vs other), `logo`, `chain_id` (keys of E11 maps), `token_contract_address` (E4) | OBSERVED (list served at runtime via `available-payment-methods`; full matrix server-side, UNKNOWN — Agent 5 §1d) |
| 5 | **App-payment-method (enablement)** | `payment_method_id`, `user_app_id`, `collect_address`, `gas_address`, `deposit_status` toggle (0/1), `withdraw_status` toggle (0/1) (E3, E6, E7) — note: this **toggle** `deposit_status` is a different field from the deposit-record **enum** of the same name (E1) | OBSERVED |
| 6 | **Deposit (inbound tx)** | `deposit_status` enum 0–5 (E1), `created_at`, `process_datetime`, `collect_txid`; table context implies tx hash + amount + network columns (E1/E2 table pattern); payer identity fields: none observed | OBSERVED fields; per-record deposit address field INFERRED (not publicly disclosed — inferred from the per-payer-address contract E16 + sweep semantics E1) |
| 7 | **Send / transfer (outbound tx)** | status enum 0–7 (E2), Tx Hash, Network, Amount, Recipient columns | OBSERVED |
| 8 | **Operational wallet** | `gas_address`, `nativeAmount`, `tokenAmount` (via `fetch-balance/{method}/{gas}/{app}`), exportable private key (E3–E5) | OBSERVED; storage format of the key server-side UNKNOWN |
| 9 | **Internal wallet / ledger** | balance (`balance` endpoint + `fetchBalance` store), USDT-BEP20 deposit address (`fetch-address`), deposit history ("Recent USDT Transactions"), forfeiture disclaimer (E9) | OBSERVED; ledger implementation UNKNOWN |
| 10 | **Fee ledger** | daily fee records (`daily-transactions`), `total_unpaid_fees`, `total_paid_fees`, `unpaid_count`, `paid_count`, `pay-fees` action; adjacent enum PENDING/DISAPPROVED/APPROVED/CANCELED (E8) | OBSERVED fields; fee composition (gas vs overage) UNKNOWN (Agent 2 §3.4) |
| 11 | **Package / subscription** | package: `name`, `price`, `duration_days`, `fees` (%), `tnx_limit`, `daily_tnx_limit`, `app_count`; subscription: `transaction_used`, `transaction_limit`, `expiry`, `current_subscription`; purchase record: `package`, `price`, `invoice_id`, `status`, `created_at` (E24, E25) | OBSERVED; what counts as one "transaction" UNKNOWN (Agent 2 §3.5) |
| 12 | **KYC record** | `status_kyc` (1/2/3/other → Verified/Rejected/Pending/Unverified), step statuses approved/rejected/review/pending, `is_profile_complete`, document types (`doc-type`), uploads (`upload-kyc`, DataURL images) (E24; Agent 6 §10.4) | OBSERVED; no IDV vendor in bundle → manual review INFERRED (Agent 6 §10.4) |
| 13 | **Webhook config** | `callback_url` per app, required, editable (E10) | OBSERVED; events/signature/retry model UNKNOWN (E26) |
| 14 | **Wallet-product account** | server list `cryptosafelockwallet/accounts` → `walletList`/`selectedWallet` (zustand `wallet-storage`, cookie-cached); client HD paths `m/44'/60'/0'/0/0` and `m/44'/195'/0'/0/0` (E12) | OBSERVED endpoint + client machinery; key custody UNKNOWN |
| 15 | **Payer / customer** | — nothing. No payer entity, no payer KYC, no payer records appear anywhere in the dashboard bundle | UNKNOWN / absent by design ("no KYC friction at checkout" — E15 page, verified) |

### 7.2 Observed status-string state machines

Solid arrows = ordering directly implied by numeric codes + badge semantics (OBSERVED states, INFERRED transitions); dotted = uncertain entry/exit.

**Deposit pipeline** (`deposit_status`, E1):

```mermaid
flowchart LR
    D0["0 Pending"] --> D2["2 Queued for Verification"]
    D2 --> D3["3 Hash Verified (Awaiting Gas)"]
    D3 --> D4["4 Gas Transferred (Awaiting Collect)"]
    D4 --> D1["1 Completed"]
    D2 -.-> D5["5 Failed"]
    D3 -.-> D5
    D4 -.-> D5
```

Reading (INFERRED, not publicly disclosed — inferred from the labels + code order): detect/registered → verification queue → tx-hash verified, waiting for native-coin top-up → gas landed, waiting for sweep → swept (`collect_txid` set) and completed. Which states can reach "Failed", retry policy, and timing are UNKNOWN. Note the skipped code 1<2..5: `1` is the terminal success across both pipelines — consistent with a shared status convention (0 pending / 1 done) plus pipeline-specific intermediate codes.

**Outbound send pipeline** (E2):

```mermaid
flowchart LR
    T0["0 Pending"] --> T2["2 Queued for Verification"]
    T2 --> T3["3 Processing Transfer"]
    T3 -.->|"TRON only"| T4["4 Energy Transferred"]
    T4 -.-> T5["5 Awaiting Blockchain Confirmation"]
    T3 --> T5
    T5 --> T1["1 Completed"]
    T2 -.-> T6["6 Unsuccessful"]
    T3 -.-> T6
    T5 -.-> T6
    T0 -.-> T7["7 Cancelled"]
    T2 -.-> T7
```

Reading: outbound requests are queued and pass a platform-side verification stage before broadcast; TRON gets an explicit energy-provisioning state; then chain-confirmation wait; terminal Completed/Unsuccessful/Cancelled. Who/what "verifies" (automation vs staff) is UNKNOWN — but the state's existence means the platform can hold or decline outbound transfers, which is custody-relevant (§5.4 Q5). "Awaiting Blockchain Confirmation" implies confirmation-tracked crediting with **no published depth** (Agent 5 §3: no confirmation counts anywhere public).

**Other observed enums:** subscription purchase `status`: 0 "Expired", 1 "Active", 2 danger badge ("Canceled" per Agent 3 §2.8 reading; my extraction cut at the badge class) (E25). KYC: §7.1 #12. Fee-adjacent enum PENDING(0)/DISAPPROVED(1)/APPROVED(2)/CANCELED(3) (E8, semantics INFERRED). Payment-method toggles: 0/1 (E7).

### 7.3 IDs, precision, decimals

- **IDs:** `invoice_id` rendered monospace (opaque string; format UNKNOWN); app id appears in the route (`my-app/:id`) and numeric-ish payload ids (`app_id`, `payment_method_id`, `user_app_id`); no UUID/prefix convention observable. UNKNOWN beyond this. (E10, E25)
- **Displayed precision (OBSERVED):** plan price and fee-% at 2 dp; fee totals and wallet balance at 4 dp (`.toFixed(4)`, 17 occurrences); operational-wallet balances at 6 dp (`.toFixed(6)`). Currency symbol comes from a cookie, default `"$"`; `REACT_APP_Amount_Symbol` is empty (E13).
- **Token decimals / on-chain precision:** no app-authored decimal-conversion logic surfaced (the server evidently sends display-ready `nativeAmount`/`tokenAmount` strings, E3). Handling of 6- vs 18-decimal USDT variants: **UNKNOWN** (flagged as an engineering risk by Agent 5 §4a BSC row).
- **Amount semantics of `total_unpaid_fees`** (fiat-denominated vs USDT): UNKNOWN; it is compared directly against the internal wallet balance (E8), suggesting a single denomination — INFERRED, not publicly disclosed.

### 7.4 Data-flow notes (cross-cutting)

1. All merchant-plane data flows client→`https://admin.cryptrum.com/api` over Bearer-token REST; no second backend host exists in the bundle (E13; Agent 3 §2.1).
2. Sensitive material crossing the wire (OBSERVED): the operational wallet's **private key** in an API response (E5); KYC document images as DataURLs (Agent 6 §10.4); TOTP provisioning payloads to quickchart.io if the 2FA QR path is used (E13; Agent 6 §10.4 note).
3. Client-side persistence (OBSERVED): `authToken`, profile, `apps`, `wallets` in cookies (JS-readable — Agent 6 §10.4); wallet-product state in localStorage via zustand `wallet-storage` (E12). A static AES constant (`REACT_APP_SECRET_KEY`) ships publicly (E13) — anything encrypted under it is effectively plaintext (Agent 6 C10).
4. No sandbox/testnet plane exists in the shipped app (Agent 3 §2.8: OBSERVED absence; "Testnet" hits are library tables — 3 hits verified, all library context).
5. Real-time: the only observed mechanism is 10 s polling (E22). The `/websocket` string in the bundle is **web3.js library code** (PublicNode URL builder), not a Cryptrum route — see contradiction C2 below.

---

## SECTION 8 — PEER-FILE CONTRADICTIONS RESOLVED THIS RUN (for Agents 7/8)

| # | Conflict | Resolution (with my verification) |
|---|---|---|
| C1 | Agent 1 §4: payment-address QR "would transit" quickchart.io (bundle string ×2) vs Agent 5 §5: address QRs rendered locally, only 2FA QR uses quickchart | **Agent 5 is correct.** Both `quickchart` hits are the duplicated build-env block (`REACT_APP_2FA`); the deposit-address QR is a local React component with `value={address}` (E9, context extracted this run). 2FA-QR third-party exposure stands; address leakage to quickchart does not. |
| C2 | Agent 1 §4 lists `/websocket` among app route strings (transport UNKNOWN) | The string sits inside web3.js's `web3-rpc-providers` `getRPCURL` (PublicNode host map) — **library code, not a Cryptrum endpoint** (context extracted this run). No in-app realtime channel is evidenced at all; polling only (E22). |
| C3 | Agent 5 §3 lists deposit statuses 2–5 only | Full switch observed: `0` Pending (default) and `1` Completed exist in the same map (E1). Same for sends (0/1 alongside 2–7, E2). State machines in §7.2 use the full sets. |
| C4 | Agent 2 §2.8 "no mass-payout UI strings" vs Agent 5's transfer statuses (incl. "Energy Transferred") | Both true, different objects: a **single-send** pipeline ships (per-app "Send Transactions", E2/E23); a **batch/mass** flow does not (`mass` ci=0, E14). 6(c) draws exactly this split. |
| C5 | Agent 1 string counts (bip39 ×3, privateKey ×122) vs this run (bip39 case-sensitive 0 / case-insensitive 3; privateKey case-sensitive 62) | Grep-method artifact (case sensitivity). Presence of the HD/mnemonic/keystore machinery is confirmed either way (E12); none of the counts is load-bearing. |
| C6 | Agent 3's CSL PDF text extraction (e.g. "Direct payouts without custody") | Not reproducible locally — the archived PDF is image-based with subset-font glyph remapping (E30). I verified the equivalent claims on the archived CSL **homepage** instead (E20: "Full access of private keys", "complete access to private keys", self-host wording). The PDF-only phrase is retained but attributed strictly "per Agent 3 file, citing web.archive.org/web/20250815003439…Crypto%20SafeLock_V1.0.pdf". |
| C7 | Agent 2 §3.2: how the subscription is paid = UNKNOWN vs Agent 6 hand-off: "Subscription deposits appear to be taken in crypto via BEP20" | Kept split: the **internal BEP20 wallet + credited balance + Pay-Fees debit** are OBSERVED (E8/E9); that the *subscription purchase* debits the same balance is plausible but not string-evidenced ("Confirm Purchase" modal shows no payment-source text, verified this run) → UNKNOWN stands for purchase funding. |

---

## SOURCES (grouped)

**Official Cryptrum surfaces — fetched by this agent this run (2026-09-29):**
- https://app.cryptrum.com/static/js/main.568ab1c0.js — the public merchant-app bundle (2,144,184 B): all E-register bundle items (status enums, gas_address/fetch-balance, export-operation-wallet, collect_address + regexes + re-auth, fee ledger, BEP20 wallet, chain maps, env block, HD paths, position map).
- https://app.cryptrum.com/ — CRA shell; TronWeb 6.1.0 jsDelivr tag (E12).
- https://cryptrum.com/product/crypto-wallet — non-custodial/encrypted-key-storage/2FA wallet copy (E16, E17).
- https://cryptrum.com/product/crypto-payment-gateway — direct-settlement, gas, no-payer-KYC copy (E15, E18).
- https://cryptrum.com/terms-and-conditions.html — soft-404 "No content exists…" (E19).
- https://admin.cryptrum.com/ — headers only: PHP/8.4.14, Laravel cookies, Cloudflare (E13).

**Crypto SafeLock (predecessor brand) — fetched this run:**
- https://web.archive.org/web/20250815003545if_/https://cryptosafelock.com/index.html — archived official homepage: self-hosted positioning, "Full access of private keys", per-consumer deposit addresses, batch withdrawal, no-KYC, ITSpectrum footer (E20).
- https://web.archive.org/web/20250815003439if_/https://cryptosafelock.com/assets/pdf/Crypto%20SafeLock_V1.0.pdf — fetched; text layer not recoverable locally (E30).

**Reused from peer files (original URLs retained; all accessed 2026-09-29 by the citing agent):**
- Agent 1 (`01-footprint-stack.md`): stack table rows (Blazor site, CRA app, Laravel backend, Cloudflare, RPC-unknown), citing https://cryptrum.com/, https://admin.cryptrum.com/, dig/whois/crt.sh; ITSpectrum linkage citing https://www.issuewire.com/itspectrum-solutions-leads-the-blockchain-revolution-with-innovative-decentralized-solutions-1836613044216130 and rDNS of 173.248.136.99.
- Agent 2 (`02-products-pricing.md`): custody/gas wording harvest §2.9 citing https://cryptrum.com/ and product pages; mass-payout marketing citing https://cryptrum.com/product/manage-funds; plan/fee schema §3.2, fee-collection analysis §3.4/§3.7.
- Agent 3 (`03-api-integration.md`): endpoint map, credential model, auth model citing the app bundle; docs-absence attempt table citing docs./api.cryptrum.com NXDOMAIN and /docs soft-404; Crypto SafeLock findings citing https://cryptosafelock.com/ ("Account Suspended") and the Wayback PDF; plugin/marketplace zero-result tables (registries as listed there).
- Agent 5 (`05-chains-confirmations.md`): 7-chain wiring and sweep-status analysis citing the bundle; TRON energy model citing https://developers.tron.network/docs/resource-model and https://developers.tron.network/docs/set-feelimit; confirmation-policy absence; gas-float analysis §4e.
- Agent 6 (`06-security-compliance-card-exchange.md`): ToS/privacy absence and unlinked acceptance checkbox citing cryptrum.com legal URLs + web.archive.org CDX + bundle; custody-language table §10.3 (C1–C10); Malaysian classification questions citing https://www.sc.com.my/digital-assets and https://www.sc.com.my/regulation/guidelines/recognizedmarkets/list-of-registered-digital-asset-exchanges; client-tier key-hygiene items.

## FETCH LOG (this agent's own fetches, 2026-09-29 UTC; passive GETs with browser UA)

| # | URL | Outcome |
|---|---|---|
| 1 | https://app.cryptrum.com/static/js/main.568ab1c0.js | 200, 2,144,184 B (matches all peer fetches byte-for-byte in size) |
| 2 | https://app.cryptrum.com/ | 200, 1,114 B — CRA shell, TronWeb 6.1.0 CDN tag confirmed |
| 3 | https://cryptrum.com/product/crypto-wallet | 200, 40,212 B — E16/E17 quotes confirmed verbatim |
| 4 | https://cryptrum.com/product/crypto-payment-gateway | 200, 43,317 B — E15/E18 quotes confirmed verbatim |
| 5 | https://cryptrum.com/terms-and-conditions.html | 200, 33,124 B — soft-404 "No content exists at /terms-and-conditions.html" confirmed |
| 6 | https://web.archive.org/web/20250815003439if_/https://cryptosafelock.com/assets/pdf/Crypto%20SafeLock_V1.0.pdf | 200, 840,943 B — %PDF-1.4; 35 DCTDecode image streams; text layer glyph-remapped, not locally extractable (3 extraction attempts: literal-string scan, 4-hex bfchar map, merged bfchar/bfrange map → gibberish) |
| 7 | https://admin.cryptrum.com/ | 200 (headers only) — server: cloudflare; x-powered-by: PHP/8.4.14; XSRF-TOKEN + cryptrum_session cookies |
| 8 | https://web.archive.org/web/20250815003545if_/https://cryptosafelock.com/index.html | 200, 27,688 B — E20 wording extracted from visible text (incl. FAQ + ITSpectrum footer) |

Bundle analysis: three local string/position scans over fetch #1 (scan.py, scan2.py, scan3.py in this agent's scratchpad); no network access involved beyond the fetches above. No signup, login, form submission, or non-GET request was made this run.
