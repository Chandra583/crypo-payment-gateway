# BLOCKCHAIN_SPEC — Gateway

**Purpose:** chain-side orientation — chains/assets, detection, confirmation/finality, reorg handling, derivation, sweep hooks, TRON specifics — as decision summaries pointing into the chain LLD.

**Sources (authoritative):** `docs/design/02-lld-chain.md` §§1–8 (chain-adapter §1, watchers §2–§3, confirmator §4, address service §5, sweeper §6, gas §7, TRON energy §8) and §11 (invariants); `docs/design/DESIGN.md` II.1 (II.1.1–II.1.8); `docs/design/00-design-charter.md` §2.2 (chains), §2.3 (derivation), §2.8 (confirmation policy); `docs/design/bootstrap/02-project-bootstrap.md` §5–§6.

**Supersession:** This doc summarizes; docs/design/ governs until an explicit supersession note appears here.

## Chains, assets, ChainKeys (pinned)

Launch: Ethereum, BNB Smart Chain, Polygon PoS, Arbitrum One, OP Mainnet, Base + TRON; sandbox on Sepolia, BSC Testnet, Polygon Amoy, Arbitrum Sepolia, OP Sepolia, Base Sepolia, TRON Nile (charter §2.2). Canonical ChainKeys (frozen, one spelling across API/queues/DB — CR-02a): `ethereum | bsc | polygon | arbitrum | optimism | base | tron` + 7 testnet keys; under a `pk_test_` key the API still says `chain: "ethereum"` — the environment resolves the testnet key internally (DESIGN II.1.1; 03-lld §7). Assets: native + USDT + USDC where they exist (`ETH, BNB, POL, TRX, USDT, USDC` — CR-21). **Token decimals come only from the `assets` table — never chain-fetched, never hardcoded** (02-lld §1.2). Canonical token contract addresses + testnet equivalents are **not pinned — GD-10** (blocks testnet E2E; catalog seed P1.T8).

## `chain-adapter` and the RPC pool

One thin abstraction, two implementations (viem for EVM, TronWeb 6 for TRON); everything above is chain-family-agnostic. The `ChainAdapter` TS interface (`getBlockRef/getLogsRange/getTxStatus/feeEstimate/buildTransfer/broadcast`, base-unit string amounts) is **frozen at 02-lld §1.2** — consumers import, never re-declare. RPC pool (02-lld §1.3): two managed vendors per chain (vendor pair = GD-05, blocks Q1 exit), EWMA health score, failover below 0.5 with hysteresis, `eth_chainId` verified at init; **consistency guard:** ranged scans pin one vendor, mid-scan failover aborts the range, and divergence on a *finalized* hash freezes the chain with a P1. Rate budgets: detection 70% / broadcast 20% / backfill 10%. Per-vendor `eth_getLogs`/topic caps = GD-06 (defaults pinned).

## Detection (watchers)

Server-side ranged scanning — **never payer-submitted hashes** (T §6b). Summary of 02-lld §2 (EVM) and §3 (TRON); full scan math there:

- **Tokens (EVM):** ranged `eth_getLogs` on USDT/USDC contracts + Transfer topic0; watch-set as `topics[2]` chunks when ≤ ~1,600 addresses (chunk ≤ vendor cap — P-04 ⚠), else contract-wide logs matched in memory — **membership is always re-checked locally**. Adaptive range sizing per chain.
- **Native (EVM):** full-tx scan on `to` ∈ watch-set only while a native quote is active; balance-check backstop at half-life and expiry−60 s; a balance hit without a matching tx routes to **manual match — heuristics never move money** (DESIGN II.1.2). Traces = Phase-2 (GD-08, fed by GD-57 measurement). Stray assets are never auto-credited.
- **TRON:** head loop (provisional) + solidified loop (final) + per-block `gettransactioninfobyblocknum` TRC-20 logs; native `TransferContract` scan always on. Differences table: 02-lld §3.1.
- **Cursors:** one `chain_cursors` row per chain (`finalized ≤ safe ≤ last_scanned ≤ head`, finalized monotonic — I-10) + 512-block `chain_recent_blocks` ring; scans commit events + cursor advance in one Postgres tx (02-lld §2.3). Backfill mode per §2.4.
- **Dedupe keys (frozen, 02-lld §2.5):** token `(chain, tx_hash, log_index)`; native `(chain, tx_hash, 'native', to)`; balance `(chain, address, 'balance', epoch)`. BullMQ job-ids standardized per kind (P-03; DESIGN II.4.7 row 1).
- **Chain-event schema (frozen, 02-lld §2.6):** kinds `transfer_detected | transfer_finality_update | reorg_detected | cursor_advanced`; transport = per-chain `chain.events.{chain_id}` queues (CR-08). EVM watchers do **not** emit per-tx finality updates — `confirmator` derives finality from `cursor_advanced` (P-04); TRON emits per-tx `transfer_finality_update` at solidification.
- **Watch-set protocol (02-lld §2.7; CR-19):** Postgres (`deposit_addresses` watch columns) is the source; Redis pub/sub deltas with monotonic `seq`, gap ⇒ full reload, 60 s full reconcile; `watch_from_block < last_scanned` triggers a targeted mini-backfill (insert→refresh race closed). The EVM plane is watched across **all** EVM chains, so wrong-chain sends are observable.

## Confirmation policy and finality (confirmator)

`confirmator` owns `detected → confirming → confirmed`, branch classification, reorg compensation, and (CR-11/P-01) the terminal `settled` transaction as **sole writer**. Provisional vs final credit is first-class (`confirming (n/N)`); **`confirmed` is only entered at the FINAL basis** — per-chain defaults (config-owned; charter §2.8; full table 02-lld §4.1 / DESIGN II.1.3):

| Chain | Provisional | Final basis |
|---|---|---|
| `ethereum` | 1 block | `finalized` tag (fallback 12) |
| `bsc` | 3 blocks | 15 blocks / fast-finality tag ⚠ (GD-07) |
| `polygon` | 3 blocks | milestone-`finalized` ⚠; fallback 128 |
| `arbitrum`/`optimism`/`base` | 10 L2 blocks | L2 block ≤ `safe` (L1-posted) |
| `tron` | seen at head | solidified AND depth ≥ 19 |

Value-tier escalation ≥ $50k (via `chain_policy.high_value_tier_usd_minor`, P-07) hardens the *confirmation* basis; the dwell clock is unaffected (NFR-5 note). "N confirmations" is never the whole story — the operational meaning per chain is the table's basis column, documented per 02-bootstrap §6.

**Amount policy (frozen defaults, CR-16; per-app overridable; values in `chain_policy` P-07):** under-tolerance 50 bps; over-tolerance `max(100 bps, dust_floor(chain, asset))`; multi-tx accumulation until `expires_at + 15 min` grace, **every counted tx independently final**; below ⇒ `underpaid` at expiry, above ⇒ `overpaid` (full amount swept, surplus resolution sub-flow). (DESIGN II.1.3.)

## Reorg handling

02-lld §4.4 (diagram inlined at DESIGN II.1.3): parent-hash ring checks; normal path = `reorg_detected` → rewind → rescan on the pinned vendor; orphaned credits are **tombstoned + re-credited under new dedupe keys** — the ledger sees compensating entries only, `chain_txs` rows go `orphaned`, never mutated. Allowed reverts are exactly `detected → pending` and `confirming → detected|pending`; **no state ≥ `confirmed` ever reverts** (I-3). No revert webhook exists by design — `payment.detected` is documented provisional (CR-14-adjacent clarification H-4). Catastrophic path (fork below finalized, or vendor disagreement on a finalized hash): freeze the chain, P1 page, two-human resume (RB-02/RB-08). Reorg drill = GA DoD item 3; chain-sim forks run in CI (DESIGN III.4).

## Address derivation and lifecycle

Charter §2.3 / 02-lld §5 (verbatim pin): one BIP-32 master per environment (prod/sandbox separate seeds); planes `m/44'/60'/0'/0/i` (EVM deposit — one address valid on all six EVM chains), `m/44'/195'/0'/0/i` (TRON deposit), `…/1'/0/k` operator planes, `…/2'` reserved. Deposit and operator subtrees never share an account. Index allocation: Postgres sequence per plane, gaps allowed, an index is never handed out twice; **pre-derivation pool ~200 unassigned per plane** (CR-18) so payment creation never waits on the signer. Binding: `addr_ ↔ pay_` exclusive while non-terminal; grace watch tier 72 h → dormant → 30-day cooldown; **reuse never crosses merchants** (02-lld §5.3–§5.4). Phase-2 xpub watch-only tier: no sweep leg, `confirmed → settled` short-circuits, signer refuses `merchant-xpub` signs (02-lld §5.5; GD-09).

## Settlement hooks (sweeper) and TRON

Sweep mechanics, thresholds/batching, funding math, and the `sw_*` job machine live in 02-lld §6 and `docs/PAYMENT_STATE_MACHINE.md`; the chain-spec facts: sweeps run only post-final credit; the **`sweeps.finality` seam** (P-01, frozen at 02-lld §6.7a) carries collect-leg finality from `sweeper`'s own `getTxStatus` polling to `confirmator` (jobId `swp:{sweep_id}:fin`, carries the frozen `gas_cost` DTO — 02-lld §7.3); min-sweep/fee-ratio/dust/batching per 02-lld §6.4 with the ETH two-lane carve-out published in NFR-5. Gas wallets + float sizing: 02-lld §7 (no withdrawal op at MVP — CR-17; outflows only to platform deposit addresses or self-ops — I-5). **TRON energy manager** (02-lld §8): stake + JIT `DelegateResource` at `estEnergy × 1.3`, 120 s timeout → burn fallback, undelegate after `sw_swept`; constants drift ⚠ weekly recalibration (GD-11); stake sizing = GD-20; `energy_provisioning` is the TRON-only payment state.

## Invariants and failure modes

Chain-side invariants **I-1…I-12** (02-lld §11.1; DESIGN II.1.8) are testable and monitored — each gets a monitor or test (DoD 4). Delivery semantics pinned: at-least-once transport, exactly-once effect at the dedupe points; consumers order by `(block.number, log_index)`, never arrival. Crash-recovery anchors per worker + failure-mode table: 02-lld §11.2–§11.4.

## Open items touching this spec

GD-05 (RPC vendor pair — blocks Q1 exit; ADR-0009), GD-06 (getLogs caps), GD-07 (BSC/Polygon finality tags), GD-08 (+GD-57 traces), GD-10 (token contracts/decimals — blocks testnet E2E), GD-11 (gas/energy constants), GD-12 (CREATE2 rejected MVP), GD-18 (ETH batching knobs), GD-20 (TRON stake ratio). Live register: `docs/DECISION_LOG.md`.
