# 05 — Blockchain Coverage, Confirmation Policy & Infra Implications (Agent 5)

Run date: 2026-09-29. All Cryptrum pages and the app bundle were fetched this run (see Fetch Log). Labels per brief: FACT / DOCUMENTED BEHAVIOR / OBSERVED / INFERRED / MARKETING CLAIM / UNKNOWN.

Headline: the marketing site advertises "10+ Blockchains" and ten currency cards (including Avalanche and Core), but the public merchant-app bundle at app.cryptrum.com hardcodes exactly **7 networks** (Ethereum, BSC, Polygon, Arbitrum One, OP Mainnet, Fantom, TRON). No confirmation counts, payment windows, or under/overpayment rules are published anywhere. The bundle leaks the operational design: per-merchant-app, per-chain **"gas_address"** operational wallets and a deposit pipeline whose UI statuses are literally "Hash Verified (Awaiting Gas)" → "Gas Transferred (Awaiting Collect)" — i.e., a platform-orchestrated top-up-gas-then-sweep model, with a TRON "Energy Transferred" step.

---

## 1. Canonical coverage table — as published

### 1a. cryptrum.com/supported-currencies (fetched 2026-09-29; raw HTML)

Ten currency cards, each with logo, name, ticker, and the same network line. Reproduced exactly as written:

| # | Name as written | Ticker as written | Network line as written | Logo file (`front/img/supported-currencies/`) | Logo alt |
|---|---|---|---|---|---|
| 1 | Binance Coin | BNB | "Network : Mainnet" | bnb.png | "BNB logo" |
| 2 | Ethereum Coin | ETH | "Network : Mainnet" | eth.png | "ETH logo" |
| 3 | Tether USDT | USDT | "Network : Mainnet" | usdt.png | *(malformed attribute: `alt=""USDT logo`)* |
| 4 | Optimism Coin | OP | "Network : Mainnet" | op.png | "OP logo" |
| 5 | Core Coin | **COR** | "Network : Mainnet" | core.png | "CORE logo" |
| 6 | Arbitrum Coin | ARB | "Network : Mainnet" | arbitrum.png | "ARB logo" |
| 7 | Avalanche Coin | AVAX | "Network : Mainnet" | **aval.png** | "AVAL logo" |
| 8 | Fantom Coin | FTM | "Network : Mainnet" | **phantom.png** | "FTM logo" |
| 9 | Polygon Coin | POL | "Network : Mainnet" | polygon.png | "POL logo" |
| 10 | Tron Coin | TRX | "Network : Mainnet" | tron.png | "TRX logo" |

- FACT — the page lists exactly these 10 entries and nothing else; every entry's network is the string "Network : Mainnet"; **no token standard (ERC-20/BEP-20/TRC-20) appears anywhere on the page**, and USDT's chain is never specified. Source: https://cryptrum.com/supported-currencies (2026-09-29).
- FACT — body text claims acceptance of "Bitcoin, Ethereum, and more" — **Bitcoin appears in prose but not in the currency cards**, and no BTC support exists anywhere else observed. Same source, same date. (Body text also contains the typo "Cryptum".)
- FACT — page FAQ names chains "such as Ethereum, BNB Chain, and Polygon". Same source/date.

### 1b. Homepage chain strip (cryptrum.com, fetched 2026-09-29; raw HTML)

- FACT — hero: "Support **10+** Blockchains"; token strip shows 10 logos with alt texts `BNB, ETH, USDT, OP, CORE, ARB, AVAX, FTM, POL, TRX` followed by the text "**+10 More blockchains**". Source: https://cryptrum.com/ (2026-09-29).
- FACT — homepage feature #4 "EVM Network Support": "Ethereum, BNB Chain, and Polygon… engage with EVM networks"; feature #3 "Multiple Deposit Addresses": "a unique deposit address for the individual"; feature #5 "Transparent gas fees". Same source/date.
- OBSERVED — homepage decorative coin alts include the typo "Etherum". Same source/date.

### 1c. Chain/token mentions on other marketing pages (all fetched 2026-09-29)

| Page | Chains/tokens mentioned | Notes |
|---|---|---|
| /features | "From USDT and **USDC** to popular assets like **BTC**, ETH" | FACT — the **only** page mentioning USDC; BTC again appears in prose only. |
| /product/crypto-payment-gateway | Ethereum, BNB Chain, Polygon; "more than 10 supported blockchains" | FACT; also "pay only transparent gas fees", "no settlement delays, no lock-up periods". |
| /product/crypto-wallet | "One wallet for every **EVM network** you work with"; Ethereum, BNB Chain, Polygon | FACT — wallet product is described as EVM-only (TRON not named on that page); "minimal gas fees"; "Real-time confirmation on every transaction". |
| /product/crypto-exchange | "Convert between supported assets" | FACT — no asset list published for the exchange. |
| /product/accept-payment, /product/manage-funds, /industry-solution, /company/plans, /blog | Only the same Ethereum/BNB Chain/Polygon FAQ boilerplate | FACT — no additional chains/tokens anywhere. |

The site does **not** distinguish gateway vs wallet vs exchange coverage anywhere; no per-product asset matrix exists (FACT, all pages above, 2026-09-29).

### 1d. Coverage actually wired into the merchant app (public, unauthenticated bundle)

OBSERVED — `https://app.cryptrum.com/static/js/main.568ab1c0.js` (fetched 2026-09-29; referenced by the public login page; `last-modified: 2026-05-21`) contains three app-authored chain maps (verbatim):

```js
lf = {56:"BNB", 137:"POL", 1:"ETH", 42161:"ETH", 250:"FTM", 10:"ETH", 728126428:"TRX"}   // chainId -> gas symbol
cf = {56:"https://bscscan.com/tx", 137:"https://polygonscan.com/tx", 1:"http://etherscan.io/tx",
      42161:"https://arbiscan.io/tx", 10:"https://optimistic.etherscan.io/tx",
      250:"https://explorer.fantom.network/tx", 728126428:"https://tronscan.io/#/transaction"}  // tx explorers
uf = { same 7 keys -> address explorers }
```

- OBSERVED — the app therefore wires **7 networks: Ethereum (1), BSC (56), Polygon (137, gas symbol "POL"), Arbitrum One (42161), OP Mainnet (10), Fantom Opera (250), TRON (728126428)**. **No Avalanche (43114), no Core (1116), no Base — and no snowtrace/coredao explorer URL exists anywhere in the bundle** (grep negative). Source: bundle URL above, 2026-09-29.
- OBSERVED — the concrete list of payment currencies is **not hardcoded**: the app fetches `available-payment-methods` from `https://admin.cryptrum.com/api` at runtime; each method carries `name`, `network_name`, `network_type`, `logo`, `deposit_status`, and a deposit address is fetched per method via `fetch-address?payment_method_id=…`. So the true token-per-chain matrix lives server-side (UNKNOWN without an account). Same source/date.
- OBSERVED — a merchant-facing "My Wallet" screen is captioned "USDT BEP20 deposits on Binance Smart Chain" with the disclaimer: "Deposits sent through other networks (e.g., ERC20, TRC20) will not be credited or refunded." This is the platform's own top-up wallet (USDT-BEP20 as internal settlement rail) — the only place any token standard is named in the whole public footprint. Same source/date.
- OBSERVED — TronWeb 6.1.0 is loaded globally from `https://cdn.jsdelivr.net/npm/tronweb@6.1.0/dist/TronWeb.js` in the app HTML shell **and** a TronWeb copy is compiled into the bundle; web3.js v4 and ethers v6 are also both bundled. Sources: https://app.cryptrum.com/ and the bundle (2026-09-29).

**Canonical verdict:** marketed = 10 currencies / "10+ blockchains"; app-front-end = 7 chains; per-chain token lists = server-defined and unpublished. The delta (AVAX, "COR", "+10 more") is unbacked by any observable surface.

---

## 2. Freshness audit — published names vs September-2026 reality

| # | Cryptrum wording (source, 2026-09-29) | 2026 reality (authoritative source fetched this run) | Verdict / label |
|---|---|---|---|
| 1 | "Polygon Coin — POL" (supported-currencies); app maps chain 137 → "POL" (bundle) | Polygon docs: "POL is the native token of the Polygon ecosystem, replacing MATIC" — https://docs.polygon.technology/pos/concepts/tokens/pol/ (2026-09-29) | **PASS — current.** OBSERVED: POL naming is post-migration-correct on both site and app. (The bundled web3.js still uses legacy `*.matic.quiknode.pro` hostnames, but that is library-internal, not Cryptrum copy.) |
| 2 | "Fantom Coin — FTM" listed as 1 of 10 flagship currencies (supported-currencies); app links `explorer.fantom.network` (bundle) | Sonic docs (migration overview): Sonic launched 2024-12-18; "Opera will continue to operate, but all future development focus will shift to Sonic"; FTM upgrades 1:1 to S, two-way swap only for the first 90 days — https://docs.soniclabs.com/migration/overview (2026-09-29) | **STALE curation.** OBSERVED mismatch: ~21 months after the ecosystem's successor chain launched, Cryptrum still headlines Fantom/FTM and never mentions Sonic/S anywhere (site or bundle greps for "Sonic": zero). Note: `explorer.fantom.network` still answers HTTP 200 (curl, 2026-09-29), so the app link is not dead — the chain is alive but legacy. |
| 3 | "Core Coin — **COR**" (supported-currencies) | Core DAO docs: native token is **CORE**, "the gas token for all Core network transactions"; "COR" never appears — https://docs.coredao.org/docs/Learn/core-token/overview (2026-09-29) | **WRONG ticker.** OBSERVED mismatch. "Core Coin" also collides with the unrelated Core Blockchain (XCB) project's naming, and the app supports no Core network at all (no chainId 1116 in bundle maps). |
| 4 | "Binance Coin" (supported-currencies card); app disclaimer says "BEP20 (Binance Smart Chain)" (bundle) | Current official naming is BNB / **BNB Smart Chain** — the chain's own docs live under https://docs.bnbchain.org/bnb-smart-chain/ (fetched 2026-09-29) | **STALE naming** (pre-2022 branding). OBSERVED mismatch, cosmetic. |
| 5 | "Tether USDT — Network : Mainnet" (supported-currencies) | USDT is a multi-chain token; "Mainnet" is not a network designation. Which chains' USDT are accepted is never stated on the site; the only concrete variant observed anywhere is the app's internal "USDT BEP20" wallet (bundle, 2026-09-29) | **Meaningless network label.** OBSERVED data-quality defect; per-chain USDT coverage UNKNOWN. |
| 6 | "Optimism Coin — OP", "Arbitrum Coin — ARB" listed as supported *currencies* | OP and ARB are governance tokens; gas on both chains is ETH — consistent with the app's own map (`42161:"ETH", 10:"ETH"`, bundle 2026-09-29) | **Chain/token conflation.** OBSERVED: the cards read as if OP/ARB tokens are payment currencies; whether they actually are is server-defined (UNKNOWN). |
| 7 | "Support 10+ Blockchains" + "+10 More blockchains" (homepage) | App bundle wires exactly 7 chains (§1d); the 10 displayed logos include USDT, a token — so even the marketing strip shows at most 9 chains | **Unsupported count.** MARKETING CLAIM contradicted by OBSERVED app surface (both 2026-09-29). |
| 8 | "Avalanche Coin — AVAX" (supported-currencies) | No Avalanche chainId/explorer anywhere in the app bundle (grep negative, 2026-09-29). (Avalanche itself is healthy: avalanche.com claims payments "finalize in seconds", fetched 2026-09-29) | **Marketed but not wired** in the observable app. OBSERVED mismatch. |
| 9 | Asset files: `phantom.png` for Fantom, `aval.png`/alt "AVAL" for Avalanche, alt "Etherum", malformed `alt=""USDT logo`, body-text "Cryptum" | — | OBSERVED maintenance-quality signals (all on cryptrum.com pages, 2026-09-29): the coverage content is hand-made and lightly QA'd. |

**Freshness summary:** one genuine pass (POL), one wrong ticker (COR), one 21-months-stale flagship (Fantom, no Sonic awareness), stale BSC branding, a token-count claim the app contradicts, and two marketed chains absent from the app. INFERRED — Not publicly disclosed, inferred from the above: the supported-currencies page is a static marketing artifact, not generated from the live payment-method table the app consumes.

---

## 3. Confirmation & expiry policy — what is (not) published

**Published policy: none.** Checked this run (2026-09-29): homepage, /supported-currencies, /features, /product/{crypto-payment-gateway, crypto-wallet, crypto-exchange, accept-payment, manage-funds, blockchain-solution}, /company/plans, /industry-solution, /blog (5 generic posts), all page FAQs, robots.txt, sitemap.xml. Zero occurrences of: confirmation counts, block requirements, finality wording, payment window/expiry, underpayment, overpayment, minimum amounts, refund rules. `docs.cryptrum.com` and `api.cryptrum.com` do not resolve (NXDOMAIN via dns.google, 2026-09-29) — there is no public API doc that could carry such a policy.

What the marketing pages do say (all FACT, 2026-09-29, sources per §1c):
- Gateway page: "the transaction is confirmed in real time"; "no settlement delays, no lock-up periods".
- Wallet page: "Real-time confirmation on every transaction".
- Features page: "real-time crypto transactions with minimal delay".
These are MARKETING CLAIMS with no numeric backing.

What the public app bundle reveals (all OBSERVED, main.568ab1c0.js, 2026-09-29):
- **Payment status polling every 10 seconds** (`setInterval(…,1e4)` on the payment-methods/deposit screen). No client-side countdown/expiry timer for payments was found (the only countdown is the OTP resend timer).
- **Deposit pipeline statuses** (per deposit record, `deposit_status`): 2 "Queued for Verification", 3 "Hash Verified (Awaiting Gas)", 4 "Gas Transferred (Awaiting Collect)", 5 "Failed". → detection→verify→gas-top-up→sweep pipeline; confirmation policy is inside the server-side "Verification" step (UNKNOWN depth).
- **Transfer/payout statuses**: 0 Pending, 1 Completed, 2 Queued for Verification, 3 Processing Transfer, 4 **"Energy Transferred"**, 5 "Awaiting Blockchain Confirmation", 6 Unsuccessful, 7 Cancelled. → outbound transfers on TRON get an explicit energy-provisioning step before broadcast.
- **Wrong-network deposits**: "will not be credited or refunded" (internal USDT-BEP20 wallet disclaimer) — the only published-ish mis-payment rule, and it applies to the merchant top-up wallet, not customer payments.
- The bundle carries web3.js v4 defaults (`transactionConfirmationBlocks:24`, `transactionPollingInterval:1e3` …) — **library defaults, not evidence of Cryptrum policy**; and the bundled TronWeb distinguishes `fullNode` (unconfirmed) vs `solidityNode` (solidified) requests, so the *mechanism* for TRON confirmed-state reads is present.

**UNKNOWN (correct answer per brief):** per-chain confirmation counts; whether "real time" means 0-conf crediting; payment link/invoice expiry window; underpayment/overpayment handling for customer payments; reorg handling policy; refund mechanics. These live behind signup (operator follow-up: register and read the dashboard/API docs).

---

## 4. Infra implications for a build-equivalent (INFERRED)

*Not publicly disclosed — inferred from: the observed 7-chain set and gas-then-collect pipeline (§1d, §3), the observed per-app `gas_address` operational wallets, and per-chain characteristics from official chain documentation fetched this run (cited per row). This is the section-9 engineering payload for Agent 7.*

### 4a. Per-chain infrastructure table

| Chain (as wired) | Deposit detection | RPC options (managed / self-host) | Confirmation & reorg policy for a gateway (cited basis) | Sweep-gas economics (who-pays-gas model) | Special handling |
|---|---|---|---|---|---|
| **Ethereum L1** (chainId 1) | ERC-20: `eth_getLogs` on Transfer topic filtered to watched deposit addresses per block range; native ETH: per-block scan of `to` fields (or trace/balance-delta for internal txs). ~7,200 blocks/day @12s slots. | Alchemy, Infura, QuickNode, Ankr, dRPC, PublicNode (free), or self-hosted geth/nethermind+consensus client (heavy: multi-TB SSD). | Finality ≈ 2 epochs ≈ **~13 min** ("supermajority link" between epochs; short-range reorgs possible before that) — ethereum.org PoS doc (2026-09-29). Gateway practice: credit provisionally at n≈12 blocks or on `finalized` tag; never sweep before finality. | Expensive rail: an ERC-20 sweep = fund address with ETH (21k gas) + token transfer (~50-65k gas). At L1 fee spikes this is dollars per sweep → viable only with payment minimums or batched sweeps. Merchant-funded `gas_address` float in ETH. | EIP-1559 fee estimation; nonce management on the funding wallet; sweep batching strongly advised. |
| **BSC / BNB Smart Chain** (56) | Same log-based model; **block time ≈0.45s** ("reduced from 3s through the Lorentz, Maxwell, and Fermi hardforks") → ~192,000 blocks/day; must follow head via websocket or ranged `getLogs` every few seconds. Source: https://docs.bnbchain.org/bnb-smart-chain/overview/ (2026-09-29). | QuickNode, Ankr, dRPC, PublicNode `bsc-rpc`, official public endpoints; self-host erigon/geth-bsc (large state). | Sub-second blocks with validator fast-finality; a seconds-scale wait (or the chain's `finalized` tag) suffices for gateway crediting (block-time cited above; exact fast-finality depth not verified this run → treat as ~15-30 blocks ≈ 7-14s conservatively). | **Cheap rail** (cents or below per sweep). This is visibly Cryptrum's own internal settlement rail (USDT-BEP20 top-up wallet, §1d). BNB float required. | Watch 18-decimal Binance-Peg USDT/USDC (differs from 6-decimal ETH/TRON USDT — engineering note, verify on-chain). |
| **Polygon PoS** (137) | Log-based; ~2s blocks (~43,200/day). | QuickNode, Alchemy, Ankr, dRPC, PublicNode `polygon-bor-rpc`; self-host bor+heimdall. | **Milestones give deterministic finality "within 2 to 5 seconds"** (vs legacy ~256-block probabilistic) — https://docs.polygon.technology/pos/architecture/heimdall/milestones/ (2026-09-29). Gateway can credit on milestone-finalized blocks in seconds. | Cheap (sub-cent). Gas token is **POL** (docs.polygon.technology, 2026-09-29) — float must be POL, and legacy MATIC-labeled tooling should be renamed. | Historic Polygon reorgs predate milestones; use `finalized` tag, not fixed depth. |
| **Arbitrum One** (42161) | Log-based via provider; sequencer feed gives ~250ms soft receipts; very high block cadence → never per-block scan, always ranged log filters. | QuickNode, Alchemy, Infura, Ankr, dRPC, PublicNode `arbitrum-one-rpc`; self-host nitro node. | Three tiers: sequencer **soft confirmation** ("a promise from the Sequencer, not yet backed by the parent chain"), then batch posted, then **"Ethereum `finalized` (~2 epochs, ~13 min)" + batch-posting time** — https://docs.arbitrum.io/how-arbitrum-works/reference/finality-and-reorgs (2026-09-29). Gateway: show "seen" on soft receipt, credit on L1-finalized batch (~15-20 min) or accept sequencer-trust for small tickets. | Cheap (cents). ETH is the gas token → shared ETH float discipline with L1/OP but separate balances. | Reorg exposure = parent-chain unfinalized window; index at `safe`/`finalized` heads. |
| **OP Mainnet** (10) | Log-based; 2s blocks (~43,200/day). | Same managed set (PublicNode `optimism-rpc` exists); self-host op-geth+op-node. | **unsafe ≈ 2s (trusts sequencer) → safe (data on L1, "within a few minutes") → finalized "within about 15 to 30 minutes"** — https://docs.optimism.io/stack/transactions/transaction-finality (2026-09-29). Same crediting strategy as Arbitrum. | Cheap (cents). ETH gas token. | Identical indexer pattern to Arbitrum → one "OP-stack/L2" code path covers both. |
| **Fantom Opera** (250) | Log-based; ~1s aBFT blocks. | QuickNode/Ankr/dRPC/PublicNode still list Opera; self-host opera node. | aBFT single-slot finality (seconds); low reorg risk. **Strategic risk instead**: ecosystem migrated — Sonic launched 2024-12-18 and "all future development focus will shift to Sonic" (docs.soniclabs.com, 2026-09-29). | Cheap, but FTM float is a depreciating operational asset post-migration. | **A build-equivalent should target Sonic (S) or drop this rail**; supporting "Fantom" in 2026 mainly signals stale coverage (§2 row 2). |
| **TRON** (728126428) | No EVM logs: poll blocks (3s interval → 28,800/day) via `getblock`, or use TronGrid event API per contract/address; read **solidified** state via solidityNode endpoints (mechanism present in the bundled TronWeb, §3). | **TronGrid** (official, keyed free tier), TronStack, QuickNode TRON, GetBlock/NOWNodes; self-host java-tron (high RAM + multi-TB, operationally heavy — managed API strongly preferred for a small team). | 3s blocks; a block is solid when "acknowledged by at least 70% of the SRs (i.e., 27 × 70% ≈ 19 SRs)" → ~19 blocks ≈ **~54-57s** — https://tronprotocol.github.io/documentation-en/mechanism-algorithm/dpos/ (2026-09-29). Gateway: credit at solidified, ~1 min. | See §4c — energy, not gas. Cryptrum's own pipeline shows an explicit "Energy Transferred" step (OBSERVED, §3). | Address = secp256k1 but base58check with 0x41 prefix, derivation `m/44'/195'` (observed in bundle, §4b); fresh accounts need activation; TRC-20 transfers consume energy+bandwidth. |

### 4b. Address derivation (evidence-anchored)

- OBSERVED — the bundle contains ethers v6's default EVM path **`m/44'/60'/0'/0/0`** (twice, in the keystore/HD modules) and a TRON derivation module with **`m/44'/195'` + `/0'/0/0`**, address length 34, hex prefix "41" (bundle, 2026-09-29). Plus 28 bip39/mnemonic/HDNode/fromSeed references and a zustand-persisted `wallet-storage` store → client-side wallet creation exists in the app (the non-custodial wallet product), with scrypt-encrypted keystores (ethers) matching the "encrypted key storage" claim.
- INFERRED — Not publicly disclosed; inferred from BIP-44 semantics + the above: one secp256k1 xpub branch serves **all six EVM chains with the same addresses** (coin type 60), while TRON needs a parallel branch (coin type 195) and different address encoding. A build-equivalent needs exactly two derivation planes; deposit-address generation server-side (the app fetches addresses from the backend per payment method, §1d) implies the *gateway* keys are platform-side, distinct from the client-side wallet product. (Custody weighing is Agent 4's; the raw evidence is handed over here.)

### 4c. TRON energy/bandwidth for TRC-20 USDT (why sweeps cost energy)

- FACT (TRON docs, both fetched 2026-09-29): Bandwidth is consumed by transaction bytes (600 free/day/account); **Energy has "no free quota"** — obtained by staking TRX, receiving delegated energy, or burned TRX fallback (https://developers.tron.network/docs/resource-model). Energy price chain parameter: "The current value is 100 sun per Energy (0.0001 TRX)" (https://developers.tron.network/docs/set-feelimit).
- INFERRED — Not publicly disclosed — inferred from the resource model + commonly observed contract costs (order-of-magnitude, verify on-chain): a TRC-20 USDT transfer consumes roughly 65k energy to an existing holder and ~2× to a fresh address; at 100 sun/energy that is ≈6.5-13+ TRX **burned per sweep if unstaked**. Hence every serious USDT-TRC20 gateway either (a) stakes a TRX treasury for a standing energy pool and **delegates energy** to deposit addresses just before sweeping, or (b) rents energy from markets. Cryptrum's "Energy Transferred" transfer status (OBSERVED, §3) is direct evidence of exactly this provisioning step — though whether by delegation or TRX send is UNKNOWN.
- Build-equivalent: TRX float + staking position sized to sweep volume; energy estimation via `wallet/estimateenergy` (endpoint present in the bundled TronWeb); bandwidth budget or ~0.35 TRX/tx burn; account-activation cost for each fresh deposit address.

### 4d. Indexer scope estimate (small gateway, ≤1k active deposit addresses)

INFERRED — Not publicly disclosed — inferred from chain block rates cited in §4a: head-following load is dominated by BSC (~192k blocks/day) and the L2s, so a per-block full-scan design does not scale — the workable pattern is ranged `eth_getLogs` per token contract with an address-set filter every 2-5s per chain (7 chains ≈ 10-20 RPC calls/min steady state, well inside one mid-tier managed-RPC plan), plus TRON via TronGrid block/event polling at 3s. Event volume for a small gateway is trivial (<10k relevant transfers/day); the real costs are (a) reorg-safe cursor management per chain (store last-safe block, re-scan on reorg), and (b) provider redundancy (two providers per chain, health-checked failover).

### 4e. Gas float per chain (whoever pays sweep gas must hold these)

INFERRED (same basis): ETH (shared symbol, three separate balances: L1, Arbitrum, OP), BNB, POL, FTM (or S after a Sonic move), TRX (liquid + staked-for-energy). Cryptrum's model makes the **merchant** pre-fund this: each merchant app exposes a per-chain `gas_address` "Operational Wallet" whose native balance the UI shows, with the error string "Oprational Wallet is not Ready Yet,Please try After sometime" when provisioning lags (OBSERVED, bundle 2026-09-29, sic). That design pushes gas-price volatility onto merchants and keeps the operator's balance-sheet exposure near zero — coherent with "commission-free + subscription + pay only gas".

### 4f. Where a sweep-based model is economically viable

INFERRED — Not publicly disclosed — inferred from §4a/§4c economics: sweep-per-payment is comfortably viable on BSC, Polygon, Arbitrum, OP, Fantom (fees ≪ typical payment); viable-with-staking on TRON (energy pool amortizes sweeps — the dominant USDT rail); **marginal on Ethereum L1** unless minimum payment sizes, sweep batching, or merchant-configurable sweep thresholds exist. The observed chain set (heavy on cheap EVM rails + TRON, no Bitcoin/UTXO) is exactly the set a small team can serve with one EVM code path + one TRON path — which is also why the marketing mentions of "Bitcoin"/BTC (§1a/§1c) are almost certainly aspirational copy, not capability.

---

## 5. Blockchain rows for the section-4 stack table

| Layer | Technology | Evidence | Label | Source | Date |
|---|---|---|---|---|---|
| Server-side blockchain RPC providers | **UNKNOWN** — nothing observable identifies the backend's node/RPC vendor | Backend is `admin.cryptrum.com/api` (Cloudflare-proxied, same IPs as cryptrum.com: 104.21.9.193 / 172.67.189.136); detection/sweeps happen server-side, invisible publicly | UNKNOWN | bundle env `REACT_APP_BASE_URL`; dns.google resolve | 2026-09-29 |
| Front-end EVM libraries | web3.js v4 (bundled, incl. `web3-rpc-providers`) **and** ethers v6 (bundled) | Minified bundle contains both libraries' signatures (web3 receipt schemas, ethers scrypt/keystore + `m/44'/60'/0'/0/0`) | OBSERVED | app.cryptrum.com/static/js/main.568ab1c0.js | 2026-09-29 |
| Front-end RPC defaults (library, **not** Cryptrum's keys) | QuickNode dev endpoints w/ embedded tokens (e.g. `powerful-holy-bush.quiknode.pro`, `small-chaotic-moon.matic.quiknode.pro`) + PublicNode host map, incl. testnets (Sepolia, Holesky, Amoy, BSC-testnet) | **Verbatim match with web3.js's public `web3-rpc-providers` source, incl. the typo "Network info not avalible."** → these are the web3.js project's published free-tier defaults, not a Cryptrum credential leak | OBSERVED (attribution verified) | bundle + https://raw.githubusercontent.com/web3/web3.js/4.x/packages/web3-rpc-providers/src/web3_provider_quicknode.ts | 2026-09-29 |
| Front-end TRON library | TronWeb **6.1.0** from cdn.jsdelivr.net (global script) + a bundled TronWeb copy; `fullHost` configured at runtime (no TRON host hardcoded; no TronGrid string in bundle) | App HTML shell `<script src="https://cdn.jsdelivr.net/npm/tronweb@6.1.0/dist/TronWeb.js">`; bundle TransactionBuilder/estimateenergy/solidityNode code | OBSERVED | https://app.cryptrum.com/ + bundle | 2026-09-29 |
| Chains wired in app | 7 networks: 1, 56, 137 (POL), 42161, 10, 250, 728126428 | `lf`/`cf`/`uf` maps (§1d); explorers bscscan/polygonscan/etherscan (note: `http://` etherscan, mixed-content typo)/arbiscan/optimistic.etherscan/explorer.fantom.network/tronscan | OBSERVED | bundle | 2026-09-29 |
| Payment-method & deposit-address source | Backend-served: `available-payment-methods`, `fetch-address?payment_method_id=`, 10s status polling | Function bodies in bundle | OBSERVED | bundle | 2026-09-29 |
| Sweep orchestration surface | Per-app per-chain `gas_address` ("Operational Wallet", server-provisioned) + `token_contract_address`; backend route prefix **`cryptosafelock/fetch-balance/{method}/{gas_address}/{app}`**; deposit statuses "Hash Verified (Awaiting Gas)" / "Gas Transferred (Awaiting Collect)"; transfer status "Energy Transferred" | UI strings + route strings in bundle | OBSERVED | bundle | 2026-09-29 |
| QR generation | 2FA TOTP QR via **quickchart.io** (`REACT_APP_2FA:"https://quickchart.io/qr?text="` → otpauth secret sent to a third party); wallet-address QRs rendered locally (React component) | Env block + components in bundle | OBSERVED (security note handed to Agent 6) | bundle | 2026-09-29 |
| Front-end app platform | create-react-app (default meta left in), MUI, react-router, zustand (`wallet-storage` persisted store), js-cookie (`authToken`, `wallets`…), crypto-js; hardcoded `REACT_APP_SECRET_KEY:"21rwf8!&!RF…"` (truncated here; full value sits in the public bundle) | HTML shell + bundle env block | OBSERVED (for Agents 1/6) | app.cryptrum.com + bundle | 2026-09-29 |
| Auth-adjacent endpoints seen | `login`, `pre-login`, `register`, `verify-email`, `resendotp`, `change-2fa`, `change-mpin` (4-digit PIN UI), `change-password`, **`login-as-user`** (impersonation) | String literals in bundle | OBSERVED (for Agents 3/6) | bundle | 2026-09-29 |
| Public docs/API hosts | `docs.cryptrum.com`, `api.cryptrum.com`: **NXDOMAIN**; no sourcemap (`main.….js.map` returns SPA HTML fallback) | DNS-over-HTTPS lookups; curl content-type check | OBSERVED | dns.google; app.cryptrum.com | 2026-09-29 |

---

## Sources (grouped)

**Official Cryptrum (all accessed 2026-09-29)**
- https://cryptrum.com/ — homepage chain strip, "Support 10+ Blockchains", "+10 More blockchains", EVM/deposit-address/gas features (raw HTML + WebFetch).
- https://cryptrum.com/supported-currencies — canonical 10-currency table, "Network : Mainnet", FAQ chains, "Bitcoin, Ethereum, and more" prose (raw HTML + WebFetch).
- https://cryptrum.com/features — USDT/USDC/BTC/ETH prose (raw HTML + WebFetch).
- https://cryptrum.com/product/crypto-payment-gateway — "confirmed in real time", "pay only transparent gas fees" (raw + WebFetch).
- https://cryptrum.com/product/crypto-wallet — "every EVM network", "Real-time confirmation" (raw + WebFetch).
- https://cryptrum.com/product/crypto-exchange, /product/accept-payment, /product/manage-funds, /product/blockchain-solution, /company/plans, /industry-solution, /blog — chain/confirmation keyword sweep (raw HTML).
- https://cryptrum.com/sitemap.xml, https://cryptrum.com/robots.txt — page inventory, no docs surface.

**Observed app surfaces (accessed 2026-09-29)**
- https://app.cryptrum.com/ — CRA shell; TronWeb 6.1.0 via jsDelivr; static-file `last-modified: 2026-05-21`.
- https://app.cryptrum.com/static/js/main.568ab1c0.js — all bundle observations (chain maps, statuses, gas_address, env block, derivation paths, endpoints).
- dns.google/resolve for docs./api./admin.cryptrum.com — NXDOMAIN ×2; admin → Cloudflare IPs.

**Chain-authoritative (accessed 2026-09-29)**
- https://docs.polygon.technology/pos/concepts/tokens/pol/ — POL replaces MATIC.
- https://docs.polygon.technology/pos/architecture/heimdall/milestones/ — 2-5s deterministic finality.
- https://docs.soniclabs.com/migration/overview — Sonic launch 2024-12-18, FTM→S, Opera de-focused.
- https://docs.coredao.org/docs/Learn/core-token/overview — CORE ticker/gas token.
- https://docs.bnbchain.org/bnb-smart-chain/overview/ — 0.45s block time (Lorentz/Maxwell/Fermi).
- https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/ — epoch finality (~2 epochs).
- https://docs.arbitrum.io/how-arbitrum-works/reference/finality-and-reorgs — soft confirmation vs parent-chain finality (~13 min + batch).
- https://docs.optimism.io/stack/transactions/transaction-finality — unsafe/safe/finalized, 15-30 min.
- https://tronprotocol.github.io/documentation-en/mechanism-algorithm/dpos/ — 3s blocks, 19/27 SR solidity.
- https://developers.tron.network/docs/resource-model — energy/bandwidth, staking vs burning, no free energy.
- https://developers.tron.network/docs/set-feelimit — 100 sun/energy parameter.
- https://www.avalanche.com/ — "finalize in seconds" (context row only).
- https://raw.githubusercontent.com/web3/web3.js/4.x/packages/web3-rpc-providers/src/web3_provider_quicknode.ts — attribution of QuickNode defaults to web3.js.
- https://explorer.fantom.network/ — liveness check (HTTP 200).

**Search assists (2026-09-29, discovery only):** WebSearch for Sonic migration docs, Core DAO token docs, Arbitrum finality page (led to the fetched URLs above; Arbitrum soft-confirmation ~250ms figure appears in docs.arbitrum.io search snippets).

## Fetch Log (every URL attempted)

| URL | Method | Outcome (2026-09-29) |
|---|---|---|
| https://cryptrum.com/supported-currencies | WebFetch + curl | 200 (40,167 B raw) |
| https://cryptrum.com/ | WebFetch + curl | 200 (83,448 B raw) |
| https://cryptrum.com/features | WebFetch + curl | 200 (40,401 B) |
| https://cryptrum.com/product/crypto-payment-gateway | WebFetch + curl | 200 (43,322 B) |
| https://cryptrum.com/product/crypto-wallet | WebFetch + curl | 200 (40,257 B) |
| https://cryptrum.com/product/accept-payment | curl | 200 (40,677 B) |
| https://cryptrum.com/product/manage-funds | curl | 200 (40,276 B) |
| https://cryptrum.com/product/crypto-exchange | curl | 200 (41,938 B) |
| https://cryptrum.com/product/blockchain-solution | curl | 200 (38,122 B) |
| https://cryptrum.com/company/plans | curl | 200 (44,162 B) |
| https://cryptrum.com/industry-solution | curl | 200 (43,129 B) |
| https://cryptrum.com/blog | curl | 200 (38,390 B; 5 generic posts, no chain content) |
| https://cryptrum.com/sitemap.xml | curl | 200 (also reveals /notices, /events, /gallery, /home) |
| https://cryptrum.com/robots.txt | curl | 200 (Disallow /admin/, /Account/) |
| https://app.cryptrum.com/ | curl | 200 (1,114 B CRA shell) |
| https://app.cryptrum.com/static/js/main.568ab1c0.js | curl | 200 (2,144,184 B) |
| https://app.cryptrum.com/static/js/main.568ab1c0.js.map | curl HEAD | 200 but `content-type: text/html` → SPA fallback, **no real sourcemap** |
| https://dns.google/resolve?name=docs.cryptrum.com | curl | NXDOMAIN (Status 3) |
| https://dns.google/resolve?name=api.cryptrum.com | curl | NXDOMAIN (Status 3) |
| https://dns.google/resolve?name=admin.cryptrum.com | curl | NOERROR → 172.67.189.136, 104.21.9.193 (Cloudflare) |
| https://explorer.fantom.network/ | curl | 200 (alive) |
| https://raw.githubusercontent.com/web3/web3.js/4.x/packages/web3-rpc-providers/src/web3_provider_quicknode.ts | WebFetch | 200 — QuickNode defaults + "avalible" typo confirmed |
| https://polygon.technology/pol-token | WebFetch | 301 → pol.polygon.technology (not auto-followed) |
| https://pol.polygon.technology/ | WebFetch | 301 → polygon.technology (redirect chain back) |
| https://polygon.technology/ | WebFetch | 200 — no token info on homepage (payments-stack copy) |
| https://docs.polygon.technology/pos/concepts/tokens/pol/ | WebFetch | 200 — "POL … replacing MATIC" |
| https://docs.polygon.technology/pos/architecture/heimdall/milestones/ | WebFetch | 200 — 2-5s finality |
| https://developers.tron.network/docs/resource-model | WebFetch | 200 |
| https://developers.tron.network/docs/set-feelimit | WebFetch | 200 — 100 sun/energy; no per-USDT-transfer figure |
| https://tronprotocol.github.io/documentation-en/mechanism-algorithm/dpos/ | WebFetch | 200 — 3s slots, ≈19/27 SR solidity |
| https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/ | WebFetch | 200 |
| https://docs.soniclabs.com/migration/overview | WebFetch | 200 |
| https://docs.coredao.org/docs/Learn/core-token/overview | WebFetch | 200 |
| https://docs.arbitrum.io/how-arbitrum-works/tx-lifecycle | WebFetch | 200 but page now covers tx submission only (no finality content) |
| https://docs.arbitrum.io/how-arbitrum-works/reference/finality-and-reorgs | WebFetch | 200 |
| https://docs.bnbchain.org/bnb-smart-chain/overview/ | WebFetch | 200 — 0.45s block time; no finality numbers on page |
| https://docs.optimism.io/stack/transactions/transaction-finality | WebFetch | 200 |
| https://build.avax.network/docs/quick-start | WebFetch | 200 but no finality content |
| https://www.avax.network/ | WebFetch | 301 → www.avalanche.com |
| https://www.avalanche.com/ | WebFetch | 200 — "finalize in seconds" |
| WebSearch: Sonic docs migration / Core DAO token / Arbitrum finality | WebSearch ×3 | OK — discovery only, led to fetched URLs above |
