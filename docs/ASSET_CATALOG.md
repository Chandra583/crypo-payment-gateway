# Asset catalog — GD-10 draft (for operator confirmation)

**Status: CONFIRMED by the operator 2026-10-15 (GD-10 RULED).** Operator answers 2026-10-15: **Q2** accept USDT0; **Q3** use the testnet tokens that exist; **Q4** lower-case EVM addresses in the DB; **Q1** both Binance-Peg tokens on BSC ("accept multi token", confirmed), **plus a request to accept the operator's own AVG token** (GD-82: ruled **not at launch**; the operator supplies its contract later, and a charter §2.2 amendment comes first). Nothing here is loaded anywhere. P1.T8.S1 (`packages/config` catalog file → `chains`, `assets`, `chain_policy`) stays `blocked(O2)` until the operator confirms this list (GD-10; PHASES P1.T8.S1). Drafted 2026-10-15 from the issuers' own published pages; every row names its source.

Charter §2.2: "Assets: native coin + USDT + USDC per chain **where they exist** (canonical contract addresses resolved at implementation)." This draft resolves "where they exist" against the issuers, and that turns out to be the main finding:

- **Circle issues USDC on 5 of our 7 chains.** Not on BNB Smart Chain (never) and not on TRON (no longer).
- **Tether issues USD₮ on 2 of our 7 chains**: Ethereum and TRON. On Arbitrum, OP and Polygon the USDT in circulation is **USDT0**, a LayerZero OFT that Tether's USDT0 project lists as the token there; on BNB Smart Chain it is **Binance-Peg BSC-USD** (Binance-issued, **18 decimals**); on **Base there is no USDT** from either.
- **No issuer publishes a testnet USDT on any EVM testnet**, and none publishes testnet USDC on BSC Testnet or TRON Nile.

So the charter's "USDT and USDC on every chain" is not available issuer-native; the operator decides which non-issuer tokens, if any, the gateway accepts (questions Q1–Q4 below).

## Mainnet

Asset ids follow the 04-lld §2.2 pattern `asset_<symbol>_<chain>` (`^asset_[a-z0-9_]+$`; hyphens become `_`, GD-70).

| Chain | Asset | Contract | Decimals | Issuer / provenance | Source | Verdict |
|---|---|---|---|---|---|---|
| ethereum | ETH | native | 18 | native | — | include |
| ethereum | USDT | `0xdac17f958d2ee523a2206206994597c13d831ec7` | 6 | Tether (native) | [Tether supported protocols][tether] | include |
| ethereum | USDC | `0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48` | 6 † | Circle (native) | [Circle USDC addresses][circle] | include |
| bsc | BNB | native | 18 | native | — | include |
| bsc | USDT | `0x55d398326f99059fF775485246999027B3197955` | **18** ‡ | Binance-Peg BSC-USD (Binance, not Tether) | secondary only ([Coinranking][bscusd-cr], [CoinGecko][bscusd-cg]); BscScan refused automated reads | include (Q1) |
| bsc | USDC | `0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d` | **18?** ‡ | Binance-Peg USDC (Binance, not Circle) | secondary only; decimals unconfirmed | include (Q1) |
| polygon | POL | native | 18 | native (POL replaced MATIC as the gas token, 2024) | — | include |
| polygon | USDT | `0xc2132D05D31c914a87C6611C10748AEb04B58e8F` | 6 † | USDT0 (Tether-endorsed OFT; formerly PoS-bridged USDT at the same address) | [USDT0 deployments][usdt0] | include (Q2) |
| polygon | USDC | `0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359` | 6 † | Circle (native) | [Circle][circle] | include |
| arbitrum | ETH | native | 18 | native | — | include |
| arbitrum | USDT | `0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9` | 6 † | USDT0 | [USDT0 deployments][usdt0] | include (Q2) |
| arbitrum | USDC | `0xaf88d065e77c8cC2239327C5EDb3A432268e5831` | 6 † | Circle (native) | [Circle][circle] | include |
| optimism | ETH | native | 18 | native | — | include |
| optimism | USDT | `0x01bFF41798a0BcF287b996046Ca68b395DbC1071` | 6 † | USDT0 (the older bridged USDT `0x94b008aA00579c1307B0EF2c499aD98a8ce58e58` is a different token; not proposed) | [USDT0 deployments][usdt0] | include (Q2) |
| optimism | USDC | `0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85` | 6 † | Circle (native) | [Circle][circle] | include |
| base | ETH | native | 18 | native | — | include |
| base | USDT | — | — | **none**: neither Tether nor USDT0 lists Base | [Tether][tether], [USDT0][usdt0] | **exclude** |
| base | USDC | `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` | 6 † | Circle (native) | [Circle][circle] | include |
| tron | TRX | native | 6 | native | — | include |
| tron | USDT | `TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t` | 6 † | Tether (native, TRC-20) | [Tether][tether] | include |
| tron | USDC | — | — | **none**: Circle no longer lists TRON | [Circle][circle] | **exclude** |

## Testnets (sandbox; RULES.md §5.9)

| Chain | Asset | Contract | Decimals | Provenance | Source | Verdict |
|---|---|---|---|---|---|---|
| ethereum-sepolia | ETH | native | 18 | native | — | include |
| ethereum-sepolia | USDC | `0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238` | 6 † | Circle testnet | [Circle][circle] | include |
| bsc-testnet | BNB (tBNB) | native | 18 | native | — | include |
| polygon-amoy | POL | native | 18 | native | — | include |
| polygon-amoy | USDC | `0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582` | 6 † | Circle testnet | [Circle][circle] | include |
| arbitrum-sepolia | ETH | native | 18 | native | — | include |
| arbitrum-sepolia | USDC | `0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d` | 6 † | Circle testnet | [Circle][circle] | include |
| optimism-sepolia | ETH | native | 18 | native | — | include |
| optimism-sepolia | USDC | `0x5fd84259d66Cd46123540766Be93DFE6D43130D7` | 6 † | Circle testnet | [Circle][circle] | include |
| base-sepolia | ETH | native | 18 | native | — | include |
| base-sepolia | USDC | `0x036CbD53842c5426634e7929541eC2318f3dCF7e` | 6 † | Circle testnet | [Circle][circle] | include |
| tron-nile | TRX | native | 6 | native | — | include |
| tron-nile | USDT | `TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf` | 6? ‡ | TRON Nile faucet test token (not Tether) | [Nile faucet][nile] | include (Q3) |
| every EVM testnet | USDT | — | — | **none published by any issuer** | [Tether][tether], [USDT0][usdt0] | gap accepted (Q3): USDT paths tested on TRON Nile only |
| bsc-testnet, tron-nile | USDC | — | — | **none published by Circle** | [Circle][circle] | gap accepted (Q3): BSC Testnet native-only |

† Decimals are the token's well-known value; the source pages list addresses, not decimals (USDT0's docs state "USDT0: 6 decimals"). ‡ Not confirmed from a primary source.

**Every decimals value, symbol and address must be re-read on-chain before load** (proposed default for P1.T8: the loader calls `decimals()` / `symbol()` through `packages/chain-adapter` and refuses any row that differs; decimals live only in `assets`, 02-lld §1.2). A wrong decimals value mis-prices every payment in that asset by powers of ten.

## As loaded (P1.T8.S1, migration 007)

The confirmed list lives as data in `packages/config/src/catalog.ts` and reaches the database through `backend/migrations/sql/007_chain_catalog.sql`, generated from it. 007 is **frozen** (its hash is pinned in `manifest.ts` `FROZEN_FILES`): a later catalog change ships as a new forward migration, and the DB gate's step 4 proves the loaded tables equal the catalog, whole, before any test writes. Asset ids are `asset_<symbol>_<chain>`; EVM addresses are lower-case (Q4).

**chain_policy** (operator ruling 2026-10-15: dust ≈ $0.01 rounded down to a power of ten; 02-lld §6.4 min-sweep and fee gate; §4.1 tier):

| Scope | Dust floor (base units) | Min-sweep | Fee gate | High-value tier |
|---|---|---|---|---|
| chain-wide, ETH chains (ethereum, arbitrum, optimism, base + testnets) | 10¹² wei (≈ $0.0024 at ETH ≈ $2 360) | $25 ethereum, $1 L2s | 10 % | $50 000 |
| chain-wide, bsc / bsc-testnet | 10¹³ (BNB ≈ $716 → ≈ $0.0072) | $1 | 10 % | $50 000 |
| chain-wide, polygon / polygon-amoy | 10¹⁷ (POL ≈ $0.093 → ≈ $0.0093) | $1 | 10 % | $50 000 |
| chain-wide, tron / tron-nile | 10⁴ sun (TRX ≈ $0.33 → ≈ $0.0033) | $2 | 10 % | $50 000 |
| each 6-decimal stablecoin | 10⁴ ($0.01) | the chain's | 10 % | — (chain-wide only, GD-81 vii) |
| each BSC stablecoin (18 decimals) | 10¹⁶ ($0.01) | $1 | 10 % | — |

Native floors use the prices the P1.T8 verifier read on 2026-10-15 (above); the draft had assumed POL ≈ $0.25 and set 10¹⁶, corrected to 10¹⁷. GD-83 tracks recalibration.

**Explorer cross-check, 2026-10-15** (RULES.md §3.9: explorers as dev-only cross-checks; chain ids and native decimals from the chainid.network registry, response sha256[:16] `8c3fa76b474195e8`). The automated check through `chain-adapter` waits for RPC vendors (P1.T9, GD-05; GD-83):

| Chain | Contract | Source | Symbol | Decimals | sha256[:16] of the response |
|---|---|---|---|---|---|
| base-sepolia | 0x036CbD53842c5426634e7929541eC2318f3dCF7e | Blockscout API | USDC | 6 | ca46ca2724b9d5ca |
| arbitrum | 0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9 | CoinGecko usdt0 | USDT0 | 6 | 49daaa4e643b8f65 |
| arbitrum | 0xaf88d065e77c8cC2239327C5EDb3A432268e5831 | CoinGecko usd-coin | USDC | 6 | bcfbb37b2b1f87b5 |
| base | 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913 | CoinGecko usd-coin | USDC | 6 | bcfbb37b2b1f87b5 |
| bsc | 0x55d398326f99059fF775485246999027B3197955 | CoinGecko binance-bridged-usdt-bnb-smart-chain | BSC-USD | 18 | d14c60b0bb57c275 |
| bsc | 0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d | CoinGecko binance-bridged-usdc-bnb-smart-chain | USDC | 18 | dd3d04016e851131 |
| polygon | 0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359 | CoinGecko usd-coin | USDC | 6 | bcfbb37b2b1f87b5 |
| polygon | 0xc2132D05D31c914a87C6611C10748AEb04B58e8F | CoinGecko usdt0 | USDT0 | 6 | f2ab11a27696f408 |
| ethereum | 0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48 | Blockscout API | USDC | 6 | 181a12a3e8469b77 |
| ethereum | 0xdac17f958d2ee523a2206206994597c13d831ec7 | Blockscout API | USDT | 6 | eebfad5297f0b80b |
| ethereum-sepolia | 0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238 | Blockscout API | USDC | 6 | 69dfa1747eb452f0 |
| optimism | 0x01bFF41798a0BcF287b996046Ca68b395DbC1071 | Blockscout API | USDT0 | 6 | 72850ad119b79698 |
| optimism | 0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85 | Blockscout API | USDC | 6 | 238aa192962f137b |
| optimism-sepolia | 0x5fd84259d66Cd46123540766Be93DFE6D43130D7 | Blockscout API | USDC | 6 | f154e59baa53252d |
| tron | TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t | TronScan API | USDT | 6 | 4be4e7fbe355f8c9 |
| tron-nile | TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf | TronScan API | USDT | 6 | d89e9ce6f5337572 |
| arbitrum-sepolia | 0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d | sepolia.arbiscan.io page | USDC | 6 | (page, not stored) |
| polygon-amoy | 0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582 | **UNVERIFIED** (Blockscout 404, Polygonscan 403) | — | — | — |

On-chain symbols differ from the API symbol for USDT0 (`USDT0`, Arbitrum/OP/Polygon) and Binance-Peg USDT (`BSC-USD` per CoinGecko); `catalog.ts` records `onchainSymbol` where an explorer showed the contract's own value.

## Questions for the operator (answered 2026-10-15 except as noted)

- **AVG token (GD-82): not at launch** (operator, 2026-10-15). The operator will supply the contract address after launch. Before it can be catalogued then: its chain(s), contract address(es) and decimals; its USD price source (RULES.md §2.3: a quote is a recorded rate, locked server-side; a thin or self-referential market makes the quote the weak point); whether every merchant may accept it or only the operator's own; and a charter §2.2 amendment, since the charter pins native + USDT + USDC.

- **Q1 — BNB Smart Chain stablecoins.** Neither Tether nor Circle issues on BSC. The USDT and USDC in circulation there are Binance-Peg tokens, custodial pegs backed by Binance, at **18 decimals**. Accept both (most BSC payers hold them), accept BSC-USD only, or launch BSC with BNB only?
- **Q2 — USDT0 on Arbitrum, OP and Polygon.** USDT0 is the USDT Tether's USDT0 project lists on these chains (a LayerZero OFT: supply is locked USDT on Ethereum). Accept it as "USDT" on those chains, or launch them with USDC + native only?
- **Q3 — Sandbox stablecoins.** Testnet E2E (GD-10 "blocks testnet E2E"; PHASES P3) needs a stablecoin per testnet. Available: Circle testnet USDC on 5 EVM testnets, the Nile faucet USDT on TRON. Nothing on BSC Testnet, and no USDT on any EVM testnet. Accept that coverage (USDT paths tested on TRON Nile only; BSC Testnet native only), or deploy our own 6/18-decimal test tokens (needs a contracts decision; GD-12 omits `contracts/`)?
- **Q4 — Address spelling.** EVM addresses: store EIP-55 checksummed and compare case-insensitively, or store lower-case? (Watchers filter logs by address; one spelling everywhere, RULES.md §3.8 spirit.) Proposed default: lower-case in the DB, checksummed at the edges.

[tether]: https://tether.to/en/supported-protocols/
[circle]: https://developers.circle.com/stablecoins/usdc-contract-addresses
[usdt0]: https://docs.usdt0.to/technical-documentation/deployments
[nile]: https://nileex.io/join/getJoinPage
[bscusd-cr]: https://coinranking.com/coin/i5jggxiwp+binance-pegbsc-usd-bsc-usd/about
[bscusd-cg]: https://coingecko.com/en/coins/binance-bridged-usdt-bnb-smart-chain/usd
