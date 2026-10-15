# GD-05: RPC vendor shortlist (DRAFT, a decision aid, not a decision)

> **GD-86 RULED 2026-10-15:** BSC must expose fast-finality `finalized` at both vendors (a hard requirement for the BSC pair; else 120-block fallback with an alert).
>
> **Status: DRAFT for the operator, AWAITING_HUMAN** (GD-05; PHASES P1.T9.S1). Researched by an agent on 2026-10-15 from vendors' own pages, read through a summarising fetcher; **re-read every number you sign on against the live page.** The BSC finality figures in §5 were re-checked directly against BNB Chain's docs the same day (GD-86). Nothing was signed up for, no vendor was contacted, no keyed call was made.

Prepared 2026-10-15 for the operator (P1.T9.S1 / O1). Nothing was signed up for, no vendor was contacted, and no keyed API call was made. Every fact cites a vendor's own page, listed as `[key]` in §7. Pages were read through an automated fetcher that summarises them, so **re-read any number you sign on against the live page**. Two kinds of source are marked: `[S]` means a search-result excerpt of a vendor page that did not render, and `hint` means a third-party source. "n/p" means not published.

Requirements were checked against `docs/design/02-lld-chain.md` §1.2–1.3, §2.1–2.2, §3 and §4.1, and `DESIGN.md` II.1.2:
- two independent vendors per chain, with one vendor pinned per range scan;
- `eth_getLogs` with `address[]` and a `topics[2]` OR-array (≤200 per chunk, up to 8 chunks);
- range defaults of 500 blocks (ethereum), 1,000 (bsc, polygon) and 2,000 (L2s), growing up to ×4 (2,000 / 4,000 / 8,000);
- `eth_getBlockByNumber(n, true)` for native detection;
- `safe` and `finalized` tags;
- TRON: `/wallet/gettransactioninfobyblocknum` and `/walletsolidity/getnowblock`;
- no archive and no traces at MVP.

## 1. Coverage matrix

S = supported, N = not supported, U = unverified. S\* = supported, but the vendor does not name the network (for example "BSC Testnet" without "Chapel").

| Vendor | eth | bsc | polygon | arb | op | base | tron | sepolia | bsc-test | amoy | arb-sep | op-sep | base-sep | nile | Source |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Alchemy | S | S | S | S | S | S | S | S | S\* | S | S | S | S | U ("Tron Testnet") | [AL1] |
| Infura | S | S | S | S | S | S | N | S | S\* (HTTPS only) | S | S | S | S | N | [IN1] |
| QuickNode | S | S | S | S | S | S | S | S | S\* | S | S | S | S | S | [QN1][QN7] |
| Chainstack | S | S | S | S | S | S | S | S | S | S | S | S | S | S (gRPC endpoint named; HTTP U) | [CS1][CS7] |
| Ankr | S | S | S | S | S | S | S (Premium only) | S | S | S | S | S | S | N | [AN1][AN7] |
| BlockPI | S | S | S | S | S | S | N | S (paid tier) | S | S | S | S | S | N | [BP1] |
| dRPC | S | S | S | S | S | S | S | S | S | S | S | S | S | S | [DR1] |
| NOWNodes | S | S | S | S | S | S | S | S | U | U | U | U | U | U | [NN1] |
| GetBlock | S | S | S | S | S | S | S | S | S (chain 97) | S | S | S | S | U ("Testnet") | [GB1] |
| TronGrid | — | — | — | — | — | — | S | — | — | — | — | — | — | S (nile.trongrid.io) | [TG1] |

**Alchemy BSC (the operator's flag):** Alchemy documents BSC mainnet (`bnb-mainnet.g.alchemy.com`) and testnet [AL1][AL2]. **TronStack:** I found no evidence that it is an RPC provider. tronstack.io is an anonymous landing page [TS1], and the only listing under that name is a high-yield scheme (hint [TS2]). Read the design's "TronGrid/TronStack-class" as "TronGrid-class".

## 2. Per-vendor facts (EVM)

| Vendor | `eth_getLogs` range (paid) | Address / topic-array cap | `safe`/`finalized` | Billing unit and per-method cost | SLA (tier) | Compliance / residency |
|---|---|---|---|---|---|---|
| Alchemy | Free tier: 10 blocks. PAYG: **unlimited** on eth, base, op, arb, polygon, "BNB". 150 MB response cap [AL3] | n/p | Listed in the tag enum on the BNB, Polygon and Base method pages. The enum looks generic, so the per-chain meaning is n/p [AL4] | CU: getLogs 60, getBlockByNumber 20, blockNumber 10, call 26, receipt 20, sendRaw 40; TRON /wallet 20 [AL5]. PAYG $0.525/M CU, 10k CU/s [AL6] | None below Enterprise. MSA: SLAs "may be procured for an additional charge" [AL7] | "SOC 2" (Type n/p); DPA in MSA; ISO and region n/p [AL8] |
| Infura | No fixed range; ≤10,000 results, ≤5,000 params, ≤10 s per query [IN2] | 5,000 params total (my reading) | Accepted on the eth, BSC and Polygon getLogs pages; per-chain meaning n/p [IN2] | Credits **per day**: getLogs **255**, other common methods 80 [IN3]. Developer $50 = 15M/day; Team $225 = 75M/day [IN4] | Enterprise "Enhanced Support SLA", figure n/p. "99.9% uptime" marketing claim, not contractual [IN4][IN5] | Consensys ISO 27001; SOC 2 does not name Infura [IN6] |
| QuickNode | Free trial 5 blocks; paid 10,000 [QN2] | n/p | **"only supported on Ethereum, Gnosis, Arbitrum, Arbitrum Nova, Avalanche"**, so none on bsc, polygon, op, base or tron [QN2] | 20 credits per call on EVM, 30 on TRON [QN3]. Scale $499 = 950M; Business $999 = 2B; overage $0.50–0.62 per 1M [QN4] | Response-time SLAs only; uptime SLA on Dedicated/Enterprise [QN4][QN5] | SOC 1 Type 2, SOC 2 Type 2, ISO 27001 [QN6] |
| Chainstack | Developer 100; Growth–Business 10,000; Enterprise custom [CS2] | n/p | Documented on the eth getLogs and BNB getBlockByNumber pages; Polygon and L2 n/p [CS3] | **1 RU per call** (2 RU if the target is ≥127 blocks behind the tip) [CS4]. Pro $199 = 80M, $12.5 per 1M over; Business $499 = 200M [CS5] | Enterprise (from $990): 99.9% per quarter, 10%/25% credits. The SLA's §1.5 and §2.2 disagree [CS6] | SOC 2 Type II and ISO 27001 claimed [CS8]. Global Node has no region choice; Dedicated nodes have regions [CS9] |
| Ankr | 10,000 (Premium); **Polygon 1,000** ("temporary"). 200,000 logs per response [AN2] | n/p | n/p | 200 credits per EVM call; $0.10 per 1M credits, i.e. **$20 per 1M calls** [AN3] | Enterprise only: 99.9% per month, 10% credit [AN4] | SOC 2 Type II (Asphere/W3); ISO in progress; region pinning on Enterprise only [AN5][AN6] |
| BlockPI | 5,000 private / 1,024 public; the two docs pages word this differently [BP2][BP3] | n/p | n/p (docs show only `latest`) | RU: getLogs 50 (+100% per extra 200 KB), getBlockByNumber 20 (+100% per extra MB), sendRaw 200 [BP4]. Premium pack $299 = 4B RU per 90 days [BP5] | None contractual; "99.99% historical" [BP6] | n/p |
| dRPC | No range number published; 10,000-log cap [S] [DR2] | n/p | Shown on the eth, op, arb, bsc and base pages [S] [DR3] | Flat 20 CU per call, $6 per 1M calls [DR4][DR5] | "As-is" in the terms; Enterprise "99.99%" [S] contradicts "99.9%" elsewhere [DR6] | n/p |
| NOWNodes | n/p | n/p | n/p | 1 unit per call. Business €200 = 30M; Enterprise €500 = 100M [NN2] | "99.95% uptime" per FAQ; the agreement PDF is a "draft" [NN3] | n/p; region choice only on Custom [NN2] |
| GetBlock | eth **1,500**; others n/p [GB2] | "Up to 4 topics" (positions); OR-array cap n/p [GB3] | Documented on eth only [GB4] | 20 × method multiplier. The getLogs multiplier is n/p (JS page unreadable). Pro $499 = 1B CU; Premium $699 = 1.6B [GB5] | Shared tier: "SLA" with no figure. Dedicated: 99.99% [GB6] | SOC 2 Type II (Q2 2026; another page says Type 1); "GDPR-aligned"; NY, Frankfurt, Singapore [GB7] |

**No vendor publishes an address-array or `topics[2]` OR-array cap.** P-04 (`topicChunkMax ≤ vendor topicArrayMax`) therefore has to be answered in procurement or by a testnet probe after the keys are issued.

**Range caps against the design.** The design's maximum ranges (2,000 / 4,000 / 8,000 blocks) are blocked by these published caps:
- Ankr Polygon at 1,000 blocks;
- GetBlock eth at 1,500 blocks;
- BlockPI at 5,000 for L2s;
- every free tier: Alchemy 10, QuickNode 5, Chainstack 100.

So `packages/config` needs a per-vendor `maxRange`, and **dev and sandbox keys must be on paid tiers**.

**Finality tags.** BSC `finalized` is fast-finality: final ≈2 blocks [BNB1], and the chain is now at 0.45 s blocks with ~0.65 s finality [BNB2]. Polygon `finalized` is milestone-based, 2–5 s [POL1]. On Arbitrum and OP Stack chains, `safe` means the batch has been posted to L1 [ARB1][OP1].

## 3. TRON specifics

| Provider | `/wallet/gettransactioninfobyblocknum` | `/walletsolidity/…` (getnowblock, txinfo-by-block) | Mainnet / Nile | Notes |
|---|---|---|---|---|
| TronGrid | Documented [TG2] | Documented [TG3] | S / S [TG1] | API key required. **Quota, price and SLA are n/p**: the rate-limit page gives only examples (e.g. "30 rps") [TG4], and trongrid.io/price did not render. The operator entity is not named on the pages fetched. |
| QuickNode TRON | Documented [QN8]. A second check did not find this page, so re-verify | Documented [QN9] | S / S, HTTP only | 30 credits per call; per-method Nile confirmation n/p |
| Chainstack TRON | Documented [CS10] | Listed in the methods table [CS7] | S / S (Nile: gRPC endpoint named; HTTP U) | 1 RU per call. JSON-RPC is read-only, and broadcast goes via /wallet [CS11] |
| Ankr TRON | Listed [AN7] | Listed [AN7] | S (Premium) / **N** | Fails the Nile requirement |
| GetBlock TRON | Noted | Documented [GB8] | S / U ("Testnet", Frankfurt) | Nile is named only on the vendor blog |
| NOWNodes TRON | n/p | n/p | S / U | Docs list no methods [NN4] |
| Alchemy TRON | n/p | Documented, 20 CU [AL9] | S / U | |
| dRPC TRON | Documented [S] [DR7] | U | S / S | Upstream unknown (see §4) |

java-tron's own JSON-RPC (`eth_getLogs` on TRON) has these limits: 5,000-block range, 1,000 addresses, 1,000 sub-topics, 25 MiB response, `safe` unsupported, and no broadcast. "Gateways such as TronGrid may use different limits" [TRON1][TRON2]. **The design's per-block HTTP path is the right portable choice.** java-tron can return HTTP 200 with an `Error` body, so the adapter must check the body [TG2].

## 4. Recommended pairs

**Independence.** Each of these publishes that it runs its own nodes: Alchemy, Infura (Consensys), QuickNode, Chainstack [CS12], GetBlock [GB7], and Ankr (Asphere bare metal) [AN6]. dRPC is a marketplace of more than 60 unnamed providers [DR8], and BlockPI admits third-party nodes [BP7]. Neither can be *shown* independent of any other vendor, so neither is recommended as half of a pair. NOWNodes publishes too little to evaluate.

| Chain | Primary | Secondary | Reasoning |
|---|---|---|---|
| ethereum | Alchemy | Chainstack | Independent companies, both own their nodes. Alchemy's unlimited PAYG range covers the design's 2,000-block maximum. Chainstack's 1 RU per call makes it a cheap hot standby. |
| **bsc** (demonstrated pair) | Alchemy | Chainstack | Both document BSC mainnet and testnet endpoints, and both list `finalized` on their BSC block methods. *Demonstrated* means a fast-finality `finalized` probe on both, before signing (§6). Alternate: GetBlock (BSC and Chapel documented). |
| polygon | Alchemy | Chainstack | Avoid Ankr (1,000-block Polygon cap) and QuickNode (no `finalized` on Polygon, which loses the milestone basis). |
| arbitrum | Alchemy | Chainstack | QuickNode is a valid alternate here, since it documents tags on Arbitrum. |
| optimism | Alchemy | Chainstack | The final basis is `safe`. QuickNode excludes `safe` on OP. |
| base | Alchemy | Chainstack | Same as optimism. |
| tron | Chainstack | TronGrid | Both document `gettransactioninfobyblocknum` and serve Nile. TronGrid is the reference gateway, but its quota, price and SLA are unpublished, so it is the secondary until a quota is in writing. Alternate: QuickNode TRON. |
| testnets | same vendors | same vendors | Free tiers fail the range requirement (§2), so use paid dev keys. Confirm whether testnet calls consume the same quota. |

Two vendors cover all six EVM chains, which keeps it to three contracts in total. **The trade-off:** an Alchemy outage fails over all six chains at once, so Chainstack must be sized for 100% of the load. A third vendor kept on standby (GetBlock, or QuickNode for eth/arb) is optional.

**Load model** (my estimate, not vendor data):
- **Assumptions:**
  - a 2 s poll loop of about 3 calls (head, `getLogs` with one topic chunk, a tag read);
  - one block fetch per block for the hash ring;
  - about 25 calls per payment.
- **Blocks per day (assumed):** eth 7.2k, bsc 192k (0.45 s [BNB2]), polygon 43k, arb 346k, op 43k, base 43k, tron 29k.
- **Total:** about 1.8M calls/day, or **about 55M calls/month mainnet**, with 8 topic chunks adding up to about 54M more. A 24/7 sandbox adds a similar order.

**Indicative monthly cost at about 55M calls** (list prices from §2):

| Vendor | Estimate |
|---|---|
| Alchemy | ≈1.3B CU ≈ $680 |
| Chainstack | Pro, $199 (80M RU) |
| QuickNode | Business, $999 |
| dRPC | ≈$330 |
| Ankr | ≈$1,100 |
| NOWNodes | Enterprise, €500 |
| Infura | ≈180M credits/day, beyond Team, so Enterprise |

**Open questions for procurement (every vendor):**
1. The `eth_getLogs` address-array and `topics[2]` OR-array caps, the log-count cap, and the per-chain range cap. P-04 needs these numbers.
2. Uptime SLA value, measurement, credits and exclusions, and its price below Enterprise. Chainstack: which credit clause (§1.5 or §2.2) governs.
3. CU overage price, the behaviour at quota (hard 429 or billed overage), and burst RPS under failover.
4. Per chain: is `finalized` on BSC fast-finality and on Polygon milestone-based, or synthesised by the vendor? Is `safe` on the L2s L1-batch-based?
5. Non-archive log retention: how far back `getLogs` works on a full node (§1.3 backfill).
6. Testnet quota and pricing, and Nile HTTP and walletsolidity support (Chainstack, QuickNode, GetBlock).
7. Upstream: do you resell or aggregate other providers, TronGrid in particular?
8. The SOC 2 report (Type and date), DPA, and region or residency commitments.
9. TronGrid only: the written QPS and daily quota, the price, and the operating legal entity.

## 5. A design note found during research (route to the design owner, not procurement)

02-lld §4.1 sets the `bsc` fallback to **15 blocks** when the `finalized` tag is unavailable. BNB's own docs say the probabilistic fallback without fast finality is **88 blocks (>½ of validators) or 120 blocks (>⅔)** [BNB1]. At 0.45 s blocks, 15 blocks is about 7 s. This is a `confirmed`-irreversibility risk (I-3), and it applies whenever a vendor lacks the tag. QuickNode is one such vendor, by its own docs.

## 6. Verify before signing

- [ ] Alchemy's "Tron Testnet" is Nile; Alchemy's and QuickNode's "BSC testnet" is Chapel (chain 97).
- [ ] With trial keys, on each chosen vendor and chain: `eth_getBlockByNumber("finalized"|"safe")` returns and matches the chain's semantics (BSC lag about 2 blocks; Polygon milestone; L2 batch-posted).
- [ ] A `topics[2]` array of 200 entries succeeds on Alchemy and Chainstack, and the actual cap is found.
- [ ] Alchemy's unlimited-range row names "BNB" but not BNB Smart Chain explicitly; confirm.
- [ ] Chainstack Nile serves HTTP `/wallet` and `/walletsolidity` (only gRPC is named).
- [ ] Whether QuickNode TRON's `/wallet/gettransactioninfobyblocknum` page exists; the research found it once and missed it once.
- [ ] TronGrid quota, pricing (the page did not render), SLA and operator entity.
- [ ] Infura free-tier figures: the pricing page says 3M/day and the FAQ says 6M/day.
- [ ] dRPC facts (pages did not render; search excerpts only), NOWNodes testnets and SLA PDF, GetBlock getLogs multiplier and SOC 2 Type.
- [ ] Alchemy's 99.9% SLA figure, seen only on an older legal page (lead only).
- [ ] Chainstack and GetBlock certification issuers and dates, from the reports under NDA.

## 7. Sources

- AL1 https://www.alchemy.com/docs/reference/node-supported-chains
- AL2 https://www.alchemy.com/docs/reference/bnb-smart-chain-api-quickstart
- AL3 https://www.alchemy.com/docs/reference/eth-getlogs
- AL4 https://www.alchemy.com/docs/chains/bnb-smart-chain/bnb-smart-chain-api-endpoints/eth-get-block-by-number (also the …/polygon-pos/… and …/base/… equivalents)
- AL5 https://www.alchemy.com/docs/reference/compute-unit-costs
- AL6 https://www.alchemy.com/pricing
- AL7 https://legal.alchemy.com/
- AL8 https://www.alchemy.com/security
- AL9 https://www.alchemy.com/docs/chains/tron/tron-solidity-http-api-endpoints/tron-solidity-http-api-endpoints/get-transaction-info-by-block-number
- IN1 https://docs.infura.io/get-started/endpoints/
- IN2 https://docs.infura.io/reference/ethereum/json-rpc-methods/eth_getlogs/
- IN3 https://docs.infura.io/get-started/pricing/credit-cost/
- IN4 https://www.infura.io/pricing
- IN5 https://www.infura.io/product/ethereum
- IN6 https://consensys.com/security
- QN1 https://www.quicknode.com/chains
- QN2 https://www.quicknode.com/docs/binance-smart-chain/eth_getLogs (same text on the /ethereum/ and /polygon/ pages)
- QN3 https://www.quicknode.com/api-credits
- QN4 https://www.quicknode.com/pricing
- QN5 https://www.quicknode.com/docs/platform/billing/flat-rate-rps
- QN6 https://www.quicknode.com/security
- QN7 https://www.quicknode.com/docs/tron/api-overview
- QN8 https://www.quicknode.com/docs/tron/wallet-gettransactioninfobyblocknum
- QN9 https://www.quicknode.com/docs/tron/walletsolidity-gettransactioninfobyblocknum
- CS1 https://docs.chainstack.com/docs/protocols-networks
- CS2 https://docs.chainstack.com/docs/limits
- CS3 https://docs.chainstack.com/reference/bnb-getblockbynumber
- CS4 https://docs.chainstack.com/docs/request-units
- CS5 https://chainstack.com/pricing/
- CS6 https://chainstack.com/enterprise-support-sla/
- CS7 https://docs.chainstack.com/docs/tron-methods
- CS8 https://chainstack.com/soc-2-type-ii-iso-27001-blockchain-node-infrastructure/
- CS9 https://docs.chainstack.com/docs/nodes-clouds-regions-and-locations
- CS10 https://docs.chainstack.com/reference/tron-gettransactioninfobyblocknum
- CS11 https://docs.chainstack.com/docs/tron-tooling
- CS12 the SLA page CS6
- AN1 https://www.ankr.com/docs/rpc-service/chains/chains-list/c-i/index.md (and the sibling chains-list pages)
- AN2 https://www.ankr.com/docs/rpc-service/service-plans/
- AN3 https://www.ankr.com/docs/rpc-service/pricing/
- AN4 https://www.ankr.com/docs/rpc-service/sla/index.md
- AN5 https://www.ankr.com/docs/rpc-service/regions/index.md
- AN6 https://www.ankr.com/docs/trust/overview/index.md
- AN7 https://www.ankr.com/docs/rpc-service/chains/chains-api/tron/
- BP1 https://docs.blockpi.io/build/supported-networks-and-advanced-features.md
- BP2 https://docs.blockpi.io/build/api-reference/bsc/eth_getlogs.md
- BP3 https://docs.blockpi.io/basic-tutorials/api-key/best-practices
- BP4 https://docs.blockpi.io/pricing/request-unit-ru/evm-ru-table
- BP5 https://docs.blockpi.io/pricing/pricing-and-rate-limit.md
- BP6 https://blockpi.io/enterprise-rpc/
- BP7 https://docs.blockpi.io/welcome-to-blockpi/background.md
- DR1 https://drpc.org/chainlist.md
- DR2 https://drpc.org/docs/howitworks/ratelimiting
- DR3 https://drpc.org/docs/ethereum-api/blocksinfo/eth_getBlockByNumberfull
- DR4 https://drpc.org/docs/pricing/compute-units
- DR5 https://blog.drpc.org/announcing-flat-pricing-simple-transparent-fair/ (vendor blog)
- DR6 https://drpc.org/terms-of-use.md and https://drpc.org/pricing
- DR7 https://drpc.org/docs/tron-api/tron-http-api/transactionsinfo/gettransactioninfobyblocknum
- DR8 https://blog.drpc.org/drpc-key-settings-fine-tuning-for-top-performance/
- NN1 https://nownodes.io/nodes
- NN2 https://nownodes.io/pricing
- NN3 https://nownodes.io/faq and https://nownodes.io/assets/data/service-agreement.pdf
- NN4 https://docs.nownodes.io/trx/
- GB1 https://docs.getblock.io/api-reference/bnb-smart-chain-bsc.md (and the per-chain pages)
- GB2 https://docs.getblock.io/api-reference/ethereum-eth/eth_getlogs-ethereum.md
- GB3 https://docs.getblock.io/api-reference/base/eth_getlogs-base.md
- GB4 https://docs.getblock.io/api-reference/ethereum-eth/eth_getblockbynumber-ethereum
- GB5 https://docs.getblock.io/getting-started/plans-and-limits/cu-and-rate-limits.md and https://docs.getblock.io/getting-started/plans-and-limits/what-counts-as-a-cu.md
- GB6 https://getblock.io/dedicated-nodes/
- GB7 https://getblock.io/
- GB8 https://docs.getblock.io/api-reference/tron-trx/tron-solidity-api/walletsolidity-gettransactioninfobyblocknum-tron
- TG1 https://developers.tron.network/docs/networks
- TG2 https://developers.tron.network/reference/gettransactioninfobyblocknum
- TG3 https://developers.tron.network/reference/gettransactioninfobyblocknum-1
- TG4 https://developers.tron.network/reference/rate-limits
- TS1 https://tronstack.io
- TS2 https://dappradar.com/dapp/tronstack (hint, third-party)
- TRON1 https://tronprotocol.github.io/documentation-en/api/json-rpc/
- TRON2 https://developers.tron.network/reference/eth_getlogs
- BNB1 https://docs.bnbchain.org/bnb-smart-chain/developers/json_rpc/bsc-api-list/
- BNB2 https://www.bnbchain.org/en/blog/what-sub-second-finality-means-for-bsc-settlement (vendor blog, 2026-08-20)
- POL1 https://docs.polygon.technology/pos/concepts/finality/finality
- ARB1 https://docs.arbitrum.io/how-arbitrum-works/reference/finality-and-reorgs
- OP1 https://docs.optimism.io/stack/transactions/transaction-finality
