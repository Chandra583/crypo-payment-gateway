# 02 — LLD: Chain Infrastructure (Agent B)

**Scope:** `watcher-evm`, `watcher-tron`, `confirmator`, `sweeper`, `signer`, address service (derivation + watch-set), gas & TRON-energy management, RPC abstraction, reorg handling.
**Binding inputs:** Design Charter (all §2 pins), `../cryptrum/synthesis-final.md` §5 (H1b / gas-then-collect pipeline we improve on), §6(b), §9 (per-chain finality + TRON energy economics), §12 rows 1–3 & 5, §13 verdicts.
**Interfaces frozen here (consumers use verbatim, per charter §5.4):** the `chain-adapter` TypeScript interface, the chain-event message schema (transport: per-chain `chain.events.{chain_id}` queues — CR-08), the `sweeps.finality` payload (§6.7a — P-01), the `signer` service API, and the nonce-management contract.
**Conventions:** canonical service/state names per charter §2.5/§2.7. Chain keys pinned in §1.1 below. All money values are integer base-unit strings (charter §2.11). Anything uncertain is tagged `⚠ verify at implementation`. Physical table names below are *logical* proposals — LLD-D owns final DDL and naming (charter §5.4).

## Amendment log (2026-10-05)

Post-review patch wave per `FIX-PLAN.md` (binding). Applied in place:

- **CR-02a** — ChainKey Ethereum spellings unified to `'ethereum'`/`'ethereum-sepolia'` (short forms retired) in the §1.1 enum and every example/table (§2.1, §4.1, §6.4, §7.1–7.2).
- **CR-05** — sweep ids are `swp_…` (the `tx_` prefix now belongs to `chain_txs` only): §6.1 row spec, §7.3 and §9.10 examples.
- **CR-06** — payout-destination activation delay in guard a-3 corrected to **24 h** (the stale shorter placeholder is retired) (§9.5).
- **CR-07** — destination table renamed → `payout_destinations` (§9.2 note 2, §9.5).
- **CR-08** — chain-event transport is per-chain **`chain.events.{chain_id}`** (§2.6, §2.8, §4, §5.5, §10, §11.3, header).
- **CR-09** — the dedicated gas re-bill queue is removed; §7.3 is recast as the posting-library **`gas_cost` DTO** (§6.6, §7.3, §11.3, footer).
- **CR-11** — `confirmator` is the **sole writer of `settled`**; sweeper conveys sweep-leg finality instead of settling (§4, §4.2, §6.2 note 1, §6.7/§6.7a).
- **CR-18/CR-19** — the standalone watch table and the `pooled` status are retired; merged `deposit_addresses` shape (status `fresh`, watch-tier columns) (§2.7, §5, §5.2, §5.4, §9.5d).
- **P-01** — pinned `sweeps.finality` seam: queue, jobId `swp:{sweep_id}:fin`, payload v1, settlement transaction (§6.7a, §4.2).
- **P-03** — canonical BullMQ job-id scheme wherever job ids appear (§2.6, §6.2 note 6, §11.2).
- **P-04** — EVM finality conveyance (no per-tx EVM `transfer_finality_update`; `confirmator` compares against `cursor_advanced` cursors) + `caps.topicChunkMax ≤ vendor topicArrayMax` note (§2.6).
- **P-05** — `chain_nonces.max_observed_pending` column + NonceObservation response schema (§9.9).
- **P-06** — canonical signer refusal-code enum (§9.10).
- **P-07** — dust floors / min-sweep / fee-ratio caps / high-value tier now reference the `chain_policy` config table (DDL: LLD-D 04) (§4.1–4.3, §6.3–6.4).

---

## 1. `chain-adapter` layer

One thin abstraction, two implementations (EVM via viem, TRON via TronWeb 6 — charter §2.4). Everything above it (`watcher-*`, `confirmator`, `sweeper`, `payout`) is chain-family-agnostic except where a capability flag says otherwise. This is the §12-row-1 "per-family watcher" split: exactly one EVM code path and one TRON code path (§13 Adopt: chain scoping).

### 1.1 Pinned identifiers

```ts
// Canonical chain keys — FROZEN. All services, queues, DB rows, and metrics use these.
// CR-02a: the two Ethereum keys are amended to the long spellings below, unified with the
// public API slugs and the `chains` table natural keys (one spelling everywhere).
export type ChainKey =
  | 'ethereum' | 'bsc' | 'polygon' | 'arbitrum' | 'optimism' | 'base' | 'tron'     // mainnets
  | 'ethereum-sepolia' | 'bsc-testnet' | 'polygon-amoy' | 'arbitrum-sepolia'
  | 'optimism-sepolia' | 'base-sepolia' | 'tron-nile';                             // sandbox (charter §2.2)

export type ChainFamily = 'evm' | 'tron';
export type FinalityTag = 'latest' | 'safe' | 'finalized';
// Mapping: EVM chains use native tags where the node supports them (see §4 policy table).
// TRON: 'latest' = head block, 'finalized' = solidified block; 'safe' aliases 'finalized'.

export type AssetKind = 'native' | 'erc20' | 'trc20';
export interface AssetRef {
  chain: ChainKey;
  kind: AssetKind;
  contract: string | null;   // checksummed 0x… / TRON base58 T…; null for native
  code: string;              // display code from LLD-D asset reference table: 'ETH','BNB','POL','TRX','USDT','USDC'
  decimals: number;          // from reference table, never trusted from chain at runtime
}
```

### 1.2 Interface (FROZEN)

```ts
export interface BlockRef { number: bigint; hash: string; parentHash: string; timestamp: number }

export interface LogQuery {
  fromBlock: bigint; toBlock: bigint;            // inclusive
  contracts: string[];                           // token contracts to filter on
  topic0: string;                                // Transfer(address,address,uint256) signature hash
  toAddresses?: string[];                        // optional topic2 filter chunk (≤ topicChunkMax)
}
export interface TransferLog {
  txHash: string; logIndex: number; block: BlockRef;
  contract: string; from: string; to: string; amountBaseUnits: string;
}

export interface NativeTx { txHash: string; block: BlockRef; from: string; to: string; valueBaseUnits: string; success: boolean }

export type TxStatus =
  | { state: 'unknown' }                          // not in mempool or chain
  | { state: 'pending' }                          // seen, not yet included
  | { state: 'included'; block: BlockRef; success: boolean; feePaidBaseUnits: string }
  | { state: 'dropped' };                         // previously included, now absent (reorg)

export interface FeeEstimate {
  // EVM (EIP-1559): all base-unit strings
  evm?: { baseFee: string; priorityP50: string; priorityP90: string; suggestedMaxFee: string };
  // TRON
  tron?: { energyPriceSun: number; bandwidthPriceSun: number; estEnergyForTrc20: number | null };
}

export type TransferIntent =
  | { kind: 'native'; to: string; amountBaseUnits: string }
  | { kind: 'erc20' | 'trc20'; contract: string; to: string; amountBaseUnits: string };

export interface UnsignedTx {
  family: ChainFamily;
  // EVM: fully-typed EIP-1559 fields, nonce and fee fields left null — signer fills (see §9)
  evm?: { to: string; data: string; value: string; gasLimit: string; chainId: number };
  // TRON: raw_data built node-side (carries ref_block_bytes/hash + expiration); signer re-validates (see §9.8)
  tron?: { rawDataHex: string; txID: string; expiresAt: number; feeLimitSun: number };
}

export interface BroadcastResult { accepted: boolean; txHash: string; providerError?: string }

export interface ChainAdapter {
  readonly chain: ChainKey;
  readonly family: ChainFamily;
  readonly caps: { nativeTags: FinalityTag[]; traces: boolean; topicArrayMax: number };

  getBlockRef(at: FinalityTag | bigint): Promise<BlockRef>;
  getBlockWithTxs(n: bigint): Promise<{ ref: BlockRef; txs: NativeTx[] }>;
  getLogsRange(q: LogQuery): Promise<TransferLog[]>;
  getNativeBalance(addr: string, at?: FinalityTag): Promise<bigint>;
  getTokenBalance(contract: string, addr: string, at?: FinalityTag): Promise<bigint>;
  getTxStatus(txHash: string): Promise<TxStatus>;
  getTransactionCount(addr: string, at: 'latest' | 'pending'): Promise<number>;   // EVM only; TRON throws
  feeEstimate(): Promise<FeeEstimate>;
  buildTransfer(i: TransferIntent, opts?: { feeLimitSun?: number }): Promise<UnsignedTx>;
  broadcast(signed: { family: ChainFamily; rawHex: string; txHash: string }): Promise<BroadcastResult>;
}
```

**EVM implementation notes (viem).** `getLogsRange` = `eth_getLogs` with `address: contracts`, `topics: [topic0, null, toAddresses?]` (viem `args.to` array). `getBlockRef('safe'|'finalized')` uses native tags; where a chain/vendor lacks a tag the adapter synthesizes it from the §4 policy table (e.g., `finalized ≈ head − N`) and flags `synthetic: true` in metrics. `broadcast` treats `nonce too low` / `already known` as idempotent success when `getTxStatus` finds the hash (see §6.7).

**TRON implementation notes (TronWeb 6).** `getBlockRef('finalized')` = `walletsolidity/getnowblock`. `getLogsRange` = per-block `gettransactioninfobyblocknum`, decoding TRC-20 `Transfer` logs (same keccak topic0 as ERC-20; log addresses are 20-byte TVM form — adapter converts to/from base58). `getBlockWithTxs` surfaces `TransferContract` txs as `NativeTx`. `buildTransfer` calls `triggersmartcontract` (TRC-20) / `createtransaction` (TRX) so `raw_data` carries fresh `ref_block_bytes/hash`; adapter sets explicit `expiration = now + 10 min` ⚠ verify max accepted by nodes at implementation. `getTransactionCount` throws `UnsupportedOnChain` (no nonces on TRON).

### 1.3 RPC provider pool

Per charter §2.4: **two managed vendors per chain** (§12 row 1 dependency note). Pool design:

- **Registry:** `ProviderPool(chain) → { primary, secondary }`, each `{ vendorId, url, weight, budget }`. API keys from the secrets manager; never in client bundles (§13 Avoid E13 — server-side only by construction).
- **Health scoring:** per vendor, EWMA over a 60 s window of (a) error rate, (b) p95 latency, (c) **head lag** = vendor head vs max(both vendors' heads), (d) rate-limit (429) incidence. Score ∈ [0,1]; failover when primary < 0.5 and secondary ≥ 0.7; recover with 5-minute hysteresis to prevent flapping. At pool init, verify `eth_chainId` / node info matches the configured `ChainKey` (guards key/URL misconfiguration).
- **Consistency guard (pinned rule):** a ranged scan **pins one vendor for the entire range call sequence; vendors are never mixed inside one range scan**. On mid-scan failover, the current range is aborted (no partial commit), and the new vendor must first return the block at `last_scanned` with the **same hash** the cursor recorded. Hash mismatch ⇒ treated as potential reorg/vendor divergence: scanning halts for that chain, the §4.4 reorg procedure runs, and if the two vendors disagree about an already-`finalized` hash the chain is frozen with a P1 alert (vendor-divergence guard).
- **Rate-budget handling:** token bucket per vendor (CU/s and CU/day; per-method cost table in config ⚠ verify vendor CU pricing at implementation). Budget allocation per chain: detection 70%, sweep/broadcast 20%, reconciliation/backfill 10%. When a bucket drops under 20%, watchers stretch poll interval ×2 and halve `getLogs` ranges; under 5%, only broadcast + head polling survive (detection latency degrades before correctness does).
- **No archive requirement at MVP:** all reads are within recent ranges; balance reads at `safe` are head-adjacent. Backfill after long downtime may exceed non-archive log retention on some vendors ⚠ verify retention windows at implementation.

---

## 2. `watcher-evm`

One deployment per chain (charter §2.5), stateless except Postgres cursors + Redis watch-set cache. Mission: convert chain state into exactly-once-effect `chain.events.{chain_id}` rows. Cryptrum's detection method was UNKNOWN (§6(b) note: "Hash Verified admits block-scan or payer-submitted hash"); we pin **server-side ranged scanning** — never payer-submitted hashes (§12 row 1).

### 2.1 Token detection — ranged `eth_getLogs`

- Scan loop per chain: advance `[last_scanned+1 … min(head − confirm_lag₀, last_scanned + range)]` where `confirm_lag₀ = 0` (we detect at head; confirmation depth is `confirmator`'s job).
- Filter: `address = [USDT, USDC contracts on this chain]`, `topics[0] = keccak(Transfer(address,address,uint256)) = 0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef`.
- **topics[2] strategy:** when the active watch-set ≤ `topicChunkMax × 8` (default 200 × 8 = 1,600 addresses), pass the watch-set as `topics[2]` chunks of ≤ 200 padded addresses (multiple calls per range). Above that, fall back to contract-only logs + in-memory match against the watch-set. Rationale: topic2 filtering cuts response size by orders of magnitude on USDT-heavy chains, but vendors cap topic-array sizes and response items (~10k logs) ⚠ verify per-vendor caps at implementation. The fallback keeps correctness identical — filtering is an optimization, membership is always re-checked locally.
- **Batch sizing:** adaptive per chain. Defaults: `ethereum` 500 blocks, `bsc`/`polygon` 1,000, `arbitrum`/`optimism`/`base` 2,000. Halve on `query returned more than…`/timeout errors; grow ×1.5 after 10 clean scans, up to 4× default. Range accounting is per (range × topic-chunk) call against the §1.3 budget.

### 2.2 Native-coin detection — decision

Options considered: (a) block-by-block full-tx scan matching `to` ∈ watch-set; (b) `trace_block`/`debug_traceBlock` for internal transfers; (c) balance polling per active address.

**Pinned for MVP: (a) full-tx block scan, plus a balance-check backstop.** Justification: traces are not uniformly available or affordable across 2 vendors × 6 EVM chains at standard tiers ⚠ verify trace support at implementation; balance polling alone scales O(addresses) per block and gives no `tx_hash` for receipts/webhooks. The block body is already needed for the hash-chain cursor; the marginal cost is body size (~0.3–1 MB on busy L2s). Two mitigations: (1) full bodies are fetched **only while ≥ 1 active watched payment on this chain quotes the native asset** — otherwise header-only (`getBlockRef`) advancement; (2) **backstop:** `getNativeBalance(addr, 'safe')` at payment half-life and at expiry−60 s catches contract-mediated (internal) transfers the tx scan cannot see; a positive balance without a matching tx emits a `transfer_detected` event with `txHash: null, detector: 'balance'` and routes to the §4.6 manual-match flow. Documented MVP limitation; phase-2 upgrade: traces on chains where both vendors support them (dashed in HLD).
- Stray-asset policy: we detect **only the quoted asset** per payment. Other assets landing on a deposit address are not credited automatically (mirrors industry practice; recovery = ops runbook, LLD-E). This bounds native scanning as above.

### 2.3 Cursor semantics

Logical table `chain_cursors` (final DDL: LLD-D), one row per chain:

| column | meaning |
|---|---|
| `chain` | ChainKey (PK) |
| `last_scanned_number` / `last_scanned_hash` | tip of the contiguous fully-scanned prefix |
| `safe_number` | latest `safe` observed (provisional basis for L2s) |
| `finalized_number` / `finalized_hash` | latest `finalized` observed — **monotonic; never decreases** |
| `vendor_pinned` | vendor of the in-flight scan (consistency guard) |
| `updated_at` | heartbeat; staleness > 60 s pages (watcher-down alert) |

Companion ring `chain_recent_blocks` (last 512 per chain: number, hash, parentHash) is the reorg-detection window (§4.4). Invariant: `finalized ≤ safe ≤ last_scanned ≤ head`. Scans commit atomically with their emitted events (same Postgres tx: outbox insert + cursor advance), so crash recovery = resume from cursor; replays are absorbed by the dedupe key.

### 2.4 Backfill / catch-up mode

Entered when `head − last_scanned > 3 × range_default` (downtime, vendor outage). Behavior: max range sizes, topic2 filtering mandatory, native full-body scan replaced by per-address balance diff + targeted per-address `getLogs` (cheaper over long spans), poll loop without inter-range sleep, budget cap raised to 90% detection. Events emitted during catch-up carry true block refs, so `confirmator` immediately classifies most as already-confirmable — ordering is preserved by block number, not arrival time. Exit at `head − last_scanned ≤ range_default`.

### 2.5 Dedupe keys (FROZEN)

- Token transfer: `(chain, tx_hash, log_index)`.
- Native transfer: `(chain, tx_hash, 'native', to)` (one credit per recipient per tx; EVM txs have a single top-level `to`).
- Balance-detector events: `(chain, address, 'balance', balance_epoch)` where `balance_epoch` = block number of the balance read.
Unique index on the watcher outbox enforces exactly-once *recording*; everything downstream is at-least-once + idempotent on these keys (§11).

### 2.6 Chain-event schema (FROZEN — consumers: `confirmator`, LLD-C status surface, LLD-D ledger)

Queues: **`chain.events.{chain_id}`** — separate queue per chain, so a halted or reorging chain cannot head-of-line-block the others (CR-08; BullMQ on Redis; topology/retention: LLD-D). Fed via the Postgres outbox-relay pattern — watchers write rows, a relay publishes, consumers dedupe on `dedupe_key`. BullMQ job ids by kind (P-03): token log `{chain}:{txid}:{log_index}`; native `{chain}:{txid}:native:{address}`; TRON per-tx finality `{chain}:{txid}:fin`; reorg `{chain}:reorg:{block_hash}`; cursor `{chain}:cursor:{height}`.

```jsonc
{
  "v": 1,                                  // schema version; additive changes bump minor fields, breaking → v2
  "event_id": "evt_01JD…",                 // ULID (charter §2.11)
  "kind": "transfer_detected",             // transfer_detected | transfer_finality_update | reorg_detected | cursor_advanced
  "chain": "polygon",
  "family": "evm",
  "dedupe_key": "polygon:0xabc…:17",       // per §2.5
  "observed_at": "2026-10-01T12:00:00.000Z",
  "provider": "vendorA",                   // pinned vendor of the scan
  "finality_at_emit": "latest",            // latest | safe | finalized
  "block": { "number": "65012345", "hash": "0x…", "timestamp": 1769900000 },
  "tx": { "hash": "0x…", "log_index": 17, "detector": "logs" },   // detector: logs | blockscan | balance
  "asset": { "kind": "erc20", "contract": "0x…", "code": "USDT", "decimals": 6 },
  "from": "0x…",
  "to": "0x…",                              // the watched deposit address (addr_… resolved by consumer)
  "amount_base_units": "25000000",
  "watch": { "address_id": "addr_01JD…", "payment_id": "pay_01JD…" }   // resolved from watch-set at emit; authoritative re-check in confirmator
}
```

`reorg_detected` events carry `{ fork_point: BlockRef, old_tip: BlockRef, new_tip: BlockRef, affected_dedupe_keys: [...] }`. `cursor_advanced` (one per committed range) carries the three cursor numbers — this is how `confirmator` learns depth without polling vendors itself.

**EVM finality conveyance (P-04):** on EVM chains, watchers do NOT emit per-tx `transfer_finality_update`; `confirmator` derives finality by comparing a tx's block height against `cursor_advanced` safe/finalized cursors. TRON emits per-tx `transfer_finality_update` at solidification (unchanged — §3). Cap note (P-04): `caps.topicChunkMax ≤ vendor topicArrayMax` — the §2.1 topic2 chunk size must respect the vendor's topic-array cap surfaced in §1.2 `caps`.

### 2.7 Watch-set sync protocol (with the address service)

Source of truth: the watch-tier columns of `deposit_addresses` (Postgres, §5 — CR-19; the formerly separate watch table is folded in). Watchers hold an in-memory set per chain-family (EVM set is shared across all EVM chains — one plane, same address, charter §2.3; membership checks are per-chain filtered by the payment's quoted chain, but *detection* watches all EVM chains for the address so wrong-chain sends are at least observable, feeding LLD-C's "wrong network" support surface).

1. **Delta channel:** Redis pub/sub `watchset.evm` / `watchset.tron`; messages `{seq, op: add|retire, address, address_id, watch_from_block: {chain→number}, plane}`. `seq` is a per-plane monotonic epoch from Postgres.
2. **Gap handling:** a watcher seeing `seq` jump reloads the full active set (`SELECT … WHERE watch_status IN ('active','grace')` — CR-19). Full reconcile also runs every 60 s regardless.
3. **Late-activation catch-up (closes the insert→refresh race):** on `add`, if `watch_from_block < last_scanned` for any chain, the watcher runs a targeted mini-backfill for that single address over `[watch_from, last_scanned]` (topic2 = that address; plus one native balance check). `watch_from` = head−2 at allocation time, so in practice this scan is 0–2 blocks; the protocol makes "missed because the set refreshed late" structurally impossible rather than merely unlikely.
4. **Retire:** `op: retire` moves the address to the grace tier (§5.4); watchers drop it from the hot set only after grace expiry.

### 2.8 EVM detection sequence (diagram)

```mermaid
sequenceDiagram
    autonumber
    participant PY as "Payer wallet"
    participant RPC as "RPC pool (pinned vendor)"
    participant W as watcher-evm
    participant PG as "postgres (outbox+cursors)"
    participant Q as "redis: chain.events.{chain_id}"
    participant CF as confirmator

    PY->>RPC: token/native transfer tx (on-chain)
    loop "scan loop"
        W->>RPC: getBlockRef(latest / safe / finalized)
        W->>RPC: "eth_getLogs [range, tokens, topic0, topic2 chunk]"
        RPC-->>W: "Transfer logs"
        W->>RPC: "getBlockWithTxs(n) — only if native quotes active"
        RPC-->>W: "block bodies"
        W->>W: "match against watch-set, build events, dedupe keys"
        W->>PG: "TX: insert outbox events + advance cursor (atomic)"
        PG-->>Q: "outbox relay publishes"
    end
    Q-->>CF: transfer_detected / cursor_advanced
    CF->>PG: "payment: pending → detected; schedule depth checks"
    CF-->>Q: "payment-state events (to LLD-D outbox → LLD-C webhooks)"
```

Notes — **1** Payer pays; nothing payer-side is trusted (no payer-submitted hashes; contrast Cryptrum's UNKNOWN detection, §6(b)). **2–3** Head/safe/finalized refs come from the pinned vendor; cross-vendor lag feeds health scores only (§1.3). **4** Ranged logs per §2.1; one vendor per range (consistency guard). **5–6** Full bodies only when a native quote is active (§2.2). **7** Membership re-checked locally even when topic2-filtered. **8** Outbox insert + cursor advance in one Postgres tx = crash-safe resume (§2.3). **9** Relay → `chain.events.{chain_id}` is at-least-once; consumers dedupe (§2.5). **10–12** `confirmator` drives the canonical payment states; it, not the watcher, owns `detected → confirming → confirmed` (charter §2.7).

---

## 3. `watcher-tron`

Same skeleton as §2 (cursors, outbox, watch-set, dedupe, schema) — differences only:

- **Polling:** head loop on `getnowblock` for provisional detection; solidified loop on `walletsolidity/getnowblock` advances `finalized_number`. Events detected pre-solidification emit `finality_at_emit: 'latest'`; once the block ≤ solidified height, the watcher emits `transfer_finality_update` (same dedupe key + `finality_at_emit: 'finalized'`).
- **TRC-20 retrieval:** per-block `gettransactioninfobyblocknum`, decode `Transfer` logs (topic0 identical to ERC-20), convert 20-byte TVM addresses ↔ base58. TronGrid's `/v1/contracts/{token}/events` is vendor-specific sugar; the block-range method keeps the two-vendor abstraction uniform ⚠ verify both chosen TRON vendors expose `gettransactioninfobyblocknum` compatibly at implementation.
- **Native TRX:** scan block txs for `TransferContract` where `to_address` ∈ watch-set (cheap: TRON block bodies are compact; no "native quote active" gate needed).
- **Cursors:** `last_scanned` follows head; `finalized` = solidified height; `safe` aliases `finalized`. Reorg window: blocks above solidified only (solidified is treated as irreversible — §4.5).

### 3.1 Differences table (vs EVM path)

| Dimension | EVM | TRON |
|---|---|---|
| Finality basis | tags `safe`/`finalized` (or depth fallback) | solidified block (2/3 SR confirmation, ≈ 19 blocks / ~57 s, §9 teardown) |
| Address form | 0x + 40 hex, EIP-55 checksum | base58 `T…` (21-byte, 0x41 prefix) — the only two families, per teardown E6 |
| Log retrieval | ranged `eth_getLogs` | per-block `gettransactioninfobyblocknum` |
| Native detection | block tx scan, gated | block tx scan, always on |
| Fee model | gas × EIP-1559 fees | bandwidth + **energy** (no free energy quota — stake/delegate or burn TRX, teardown §9) |
| Tx sequencing | per-address nonce (signer-owned, §9.9) | none — `ref_block` + `expiration` (§9.8) |
| Replacement/bump | same-nonce fee bump | impossible; rebuild + rebroadcast after expiry |
| Reorg exposure | up to policy max-depth (§4.5) | above solidified only; solidified assumed irreversible |
| Sweep prelude | native gas top-up when needed | `energy_provisioning` payment state (charter §2.7; §13 Adopt: TRON resource step is first-class) |

---

## 4. `confirmator`

The confirmation policy engine (charter §2.5). Consumes `chain.events.{chain_id}` and `sweeps.finality` (§6.7a); owns the canonical transitions `detected → confirming → confirmed` plus amount classification (`underpaid`/`overpaid`), reorg compensation — and, per CR-11, the terminal **`settled`** transaction (`confirmator` is the sole writer of `settled`). Stateless workers over Postgres state; ticks on `cursor_advanced` events (not vendor polling).

### 4.1 Per-chain confirmation policy table (config-owned defaults; charter §2.8)

"Provisional" drives UI `confirming (n/N)` and the `payment.detected` webhook; **`confirmed` is only ever entered at the FINAL basis** — this is what makes `confirmed` irreversible-by-construction (§4.4).

| Chain | Provisional basis (UI/`detected`) | Final basis (`confirmed`) | Max-reorg assumption | Notes |
|---|---|---|---|---|
| `ethereum` | 1 block | `finalized` tag; fallback **12 blocks** if tag unavailable | 2 epochs (~64 blocks) absent finality | finality ≈ 13 min (teardown §9) |
| `bsc` | 3 blocks | **15 blocks**, OR `finalized` tag if vendor exposes fast-finality ⚠ verify | ~30 blocks | "fast-finality aware" per charter |
| `polygon` | 3 blocks | **milestone-finalized** (`finalized` tag) ⚠ verify both vendors expose milestones; fallback 128 blocks | pre-milestone deep reorgs historically ~100+ | POL naming per teardown §9 |
| `arbitrum` | 10 L2 blocks | L2 block ≤ `safe` (batch posted to L1) | `safe` reverts only on L1 reorg of the batch | + value-tier escalation below |
| `optimism` | 10 L2 blocks | ≤ `safe` | same | |
| `base` | 10 L2 blocks | ≤ `safe` | same | |
| `tron` | seen at head | block ≤ solidified **and depth ≥ 19** | solidified irreversible | charter: 19 blocks solidified |
| `ethereum-sepolia` | 1 | `finalized` tag (fallback 2) | — | same code path as mainnet — that is the point of the sandbox |
| `bsc-testnet` | 1 | 15 | — | |
| `polygon-amoy` | 1 | `finalized` (fallback 16) | — | |
| `arbitrum-sepolia` / `optimism-sepolia` / `base-sepolia` | 3 | ≤ `safe` | — | |
| `tron-nile` | head | solidified ∧ depth ≥ 19 | — | |

**Value-tier escalation (config):** payments ≥ $50k USD-equivalent additionally require `finalized` on L2s (L1-finalized batch) and `finalized`+32 on `ethereum`. Keeps the dwell SLO honest for normal tickets without under-securing whales. The threshold is the `chain_policy.high_value_tier_usd_minor` column (P-07; DDL: LLD-D 04 — reference only; seed values ⚠ verify at implementation; charter §2.8: config owns exact values).

### 4.2 State transitions driven

Per charter §2.7, on the canonical machine:

- `pending → detected`: first `transfer_detected` for the payment's quoted asset (any amount > dust floor — `chain_policy.dust_floor_base_units`, P-07). Emits `payment.detected` (documented **provisional** in LLD-C docs).
- `detected → confirming`: provisional basis met; UI shows `confirming (n/N)` where N = final threshold rendering (depth-based chains) or `finality` label (tag-based).
- `confirming → confirmed`: **all** credited txs reach the final basis AND amount policy (§4.3) says `paid-in-full`. Emits `payment.confirmed`. Hand-off: enqueue sweep job (EVM: → `sweeping` when `sweeper` picks it up; TRON: → `energy_provisioning` first — charter §2.7).
- `sweeping → settled` (CR-11 + P-01): on a `sweeps.finality` event (§6.7a) with `status: "final"`, `confirmator` — the **sole writer of `settled`** — executes the settled transition in ONE Postgres tx: payment → `settled`, `events` + `webhook_outbox` insert (`payment.completed`), ledger postings via D's posting library (R2 overage, R2b value-cap, R3 gas re-bill using the `gas_cost` DTO per CR-09); after commit, runs the metering Lua (04 §4.3). On `status: "failed"`, it routes to the §6 sweep-retry/operator path; the payment stays pre-settled.
- `→ underpaid` / `→ overpaid`: amount policy outcome at final basis (or at expiry for underpaid). Resolution sub-flow is LLD-C/E's surface; chain-side, both states keep the address in the active watch-set (top-up payments continue to accumulate until expiry+grace).
- `→ expired`: quote expiry passes with zero detected value (expiry engine in LLD-C; `confirmator` only guarantees no late transition out of `expired` without the §4.6 manual path).

### 4.3 Amount policy (FROZEN defaults; per-merchant overrides via LLD-C API)

Let `Q` = quoted amount in asset base units, `R` = Σ confirmed received (quoted asset only).

- `under_tolerance_bps = 50` → `R ≥ Q × (1 − 0.005)` ⇒ paid-in-full (the gap is absorbed; LLD-D books it as a quote-tolerance expense line).
- `over_tolerance = max(100 bps of Q, dust_floor(chain, asset))` → `R ≤ Q + over_tolerance` ⇒ paid-in-full (surplus swept with principal, settled to merchant). Dust floors are read from the `chain_policy` config table (`dust_floor_base_units` — P-07; DDL: LLD-D 04, reference only).
- `R < Q × 0.995` at expiry ⇒ `underpaid` (partial sum reported; sub-flow decides refund/credit/settle-short).
- `R > Q + over_tolerance` ⇒ `overpaid` (full amount swept; surplus resolution per LLD-C sub-flow).
- **Multi-tx accumulation:** `R` sums any number of txs to the address before `expires_at + grace (default 15 min)`; each tx is independently confirmed per §4.1 before it counts; the payment confirms when the *total* crosses the threshold and *every counted tx* is final. Dedupe on §2.5 keys makes accumulation idempotent under replays.
- Fiat drift between quote and receipt is the merchant's published quote-window risk (LLD-C pricing); `confirmator` evaluates in asset units only.

### 4.4 Reorg handling LLD

**Detection (two triggers):**
1. **Parent-hash mismatch:** scanning block `n+1` whose `parentHash ≠ hash(n)` in `chain_recent_blocks` ⇒ walk back through the ring to the fork point (deepest ancestor whose hash still matches).
2. **Finalized-cursor divergence:** a `finalized`-tagged ref whose hash ≠ stored `finalized_hash` for the same height, or any fork point below `finalized_number` ⇒ **catastrophic** path (below).

**Rollback procedure (normal, fork above `finalized`):**
1. Watcher emits `reorg_detected` (fork point + affected dedupe keys = events with `block.number > fork_point` on the orphaned branch), rewinds `last_scanned` to fork point, rescans on the pinned vendor.
2. `confirmator` marks affected credits `orphaned(pending-recheck)` — not deleted. Rescan outcomes per tx: *re-included* (possibly new block/log_index → new dedupe key; old key tombstoned, amounts unchanged) or *dropped* after `2 × provisional` depth of rescan.
3. **State reverts allowed:** `detected → pending`, `confirming → detected|pending`, and recomputation of `underpaid/overpaid` classifications **if not yet final**. **`confirmed`, `sweeping`, `settled` never revert** — `confirmed` requires the final basis, and the fork point being above `finalized` means no final credit was on the orphaned branch.
4. **Compensating events:** internal `payment.detection_reverted` (LLD-D ledger compensation; append-only — reversal entries, never updates). The pinned webhook catalog (charter §2.9) has no revert event — by design: `payment.detected` is documented provisional, merchants are instructed to ship only on `payment.confirmed`/`payment.completed`, and the payment resource (GET) is the always-true source. If a dropped tx leaves the payment short at expiry, the normal `payment.expired`/`payment.underpaid` events fire — corrections ride existing vocabulary rather than a new one.
5. If a drop happens mid-`accumulation`, `R` is recomputed and the state machine re-evaluated from the surviving set.

**Catastrophic path (finalized divergence / fork below finalized / vendor disagreement on a finalized hash):** freeze the chain (stop `confirmed` transitions and sweep job intake chain-wide), P1 page, require the LLD-E runbook (two-human ack) to resume. This should never fire if §4.1 assumptions hold; it exists because "assumed irreversible" is an assumption, not a law.

**Max-depth assumptions** are the §4.1 column; the ring buffer (512) comfortably covers all of them.

```mermaid
flowchart TB
    A["scan block n+1"] --> B{"parentHash == hash(n)?"}
    B -- yes --> C["commit range, advance cursor"]
    B -- no --> D["walk ring buffer to fork point f"]
    D --> E{"f >= finalized_number?"}
    E -- no --> F["CATASTROPHIC: freeze chain, P1 page, manual runbook (LLD-E)"]
    E -- yes --> G["emit reorg_detected(f, affected keys)"]
    G --> H["rewind last_scanned to f; rescan on pinned vendor"]
    H --> I{"per affected tx: re-included?"}
    I -- yes --> J["tombstone old key, credit under new key (amount unchanged)"]
    I -- "no, after 2x provisional depth" --> K["mark dropped; recompute R"]
    K --> L{"payment state ≥ confirmed?"}
    L -- no --> M["revert: confirming/detected → earlier state; internal payment.detection_reverted; ledger compensation (LLD-D)"]
    L -- yes --> N["impossible by construction — confirmed requires final basis; if ever observed → F"]
```

Notes — **1 (A–C)** Hash-chain continuity is checked on every advance, not probabilistically. **2 (D–E)** Fork depth is bounded by §4.1 assumptions; ring = 512 blocks. **3 (F)** Finalized divergence is a freeze, never an auto-heal — money provably moved on an assumption that broke. **4 (G–K)** Orphaned credits are tombstoned + re-credited, never mutated; the ledger sees compensating entries only (LLD-D double-entry). **5 (M–N)** The revert frontier is exactly the provisional/final boundary; this is why `confirmed` is pinned to the final basis.

### 4.5 TRON specifics

Reorg handling applies only above solidified; below it, divergence = catastrophic path. Depth `n/N` renders as `19 − (solidified_lag)`.

### 4.6 Manual-match flow

Balance-detector events (`detector: 'balance'`, §2.2) and late sends to `grace`-tier addresses do not auto-credit; they open an ops review item (LLD-E admin console) that can attach the credit to the payment (full audit trail). Keeps internal-transfer blindness and late-payer edge cases from silently losing funds, without trusting a heuristic to move money.

---

## 5. Address service

Lives inside `api`'s process boundary as a module (HLD may split it later); owns `deposit_addresses` — the **single merged address table** (CR-18/CR-19: row status `fresh → assigned → observed → retired → quarantined`, plus watch-tier columns; the formerly separate watch table is folded in) — index allocation, and the watch-set protocol (§2.7). It **never sees key material** — it calls `signer.DeriveAddress` (addresses out, nothing secret in; charter §2.6).

### 5.1 Derivation (charter §2.3)

One BIP-32 master per environment (prod, sandbox — separate seeds, not separate accounts), two deposit planes:

```
m/44'/60'/0'/0/i    → EVM deposit plane (one address valid on all six EVM chains)
m/44'/195'/0'/0/i   → TRON deposit plane
m/44'/60'/1'/0/k    → EVM operator plane (per-chain gas wallets; k = chain slot)      [§7]
m/44'/195'/1'/0/k   → TRON operator plane (gas wallet k=0, energy-stake wallet k=1)   [§8]
m/…/2'/…            → reserved (future payout floats, phase-2)
```

The operator plane is an account-level separation under the same two coin planes the charter pins — deposit custody and operator float never share an account subtree, so audit queries and balance sweeps can never confuse them. Teardown §12 row 2 is the basis (HD children on two planes, signer-isolated); Cryptrum's own scheme was UNKNOWN (§5.4) — we pin HD and publish it.

### 5.2 Index allocation — Postgres sequence per plane, gaps allowed

`addr_index_evm` and `addr_index_tron` sequences; `nextval` at address creation, recorded on the `deposit_addresses` row before the address is ever shown. **Gap-free is explicitly NOT required**: sequences don't roll back with aborted transactions, and that is fine because (a) derivation is sparse-tolerant — an unused index is just an unused child key, costing nothing; (b) recovery/restore never iterates "0…N" blindly, it replays the `deposit_addresses` table (index → address is re-derivable, address → funds is on-chain); (c) a gap-free allocator would serialize all payment creation on one lock for zero functional benefit. The only invariant that matters: **an index is never handed out twice per plane** — the sequence guarantees it even across crashes.

**Pre-derivation pool:** a refill worker keeps ~200 unassigned derived addresses per plane (`status='fresh'` — CR-18/CR-19: `fresh` is the merged-table spelling of the former `pooled`), so payment creation never waits on a signer round-trip; assignment is a single-row `UPDATE … WHERE status='fresh' LIMIT 1 … RETURNING`. Pool refill is the only steady-state caller of `DeriveAddress`.

### 5.3 Binding, expiry, reuse (charter §2.3 policy)

- Binding: `addr_… ↔ pay_…` exclusive while the payment is non-terminal; bound at creation, `watch_from_block = head − 2` per chain (the §2.7.3 catch-up closes the race).
- Expiry: binding outlives quote expiry by `grace = 15 min` (late-but-honest payers), then the address moves to `grace` watch tier.
- **Reuse policy (pinned):** never across merchants — an index, once assigned to a merchant, belongs to that merchant forever (the address may appear in payer wallets/explorers tied to that merchant's commerce; cross-merchant reuse would cross-contaminate attribution). Within a merchant, reuse only after the prior payment is terminal **and** a 30-day cooldown has passed (default; config). Rationale for allowing reuse at all: payer wallets replay old addresses; a cooled-down address with a live binding is strictly safer than a dead one silently collecting funds. Fresh-per-payment remains the default allocator behavior; reuse is the fallback when the merchant's pool of cooled addresses is large (keeps index growth and watch-set size bounded for high-volume merchants).

### 5.4 Watch-set lifecycle

Watch tiers live on `deposit_addresses` as watch columns (CR-19: `watch_status ∈ active|grace|dormant` + per-chain `watch_from_block`), alongside the row status `fresh → assigned → observed → retired → quarantined` (final DDL: LLD-D). `deposit_addresses.watch_status`: `active` (hot scan; set on payment create) → `grace` (terminal payment; still scanned for 72 h — late sends route to §4.6) → `dormant` (not scanned; cooldown clock runs) → eligible for rebind. Phase-2 (dashed): weekly balance audit over `dormant` addresses (batch `getNativeBalance`/`getTokenBalance` at `finalized`) as a safety net for very late sends. All transitions publish §2.7 deltas.

### 5.5 xpub watch-only tier (phase-2 — dashed; charter §1 phase-2, teardown H2 — "the design Cryptrum rejected")

Merchant supplies an account-level **EVM xpub** (`m/44'/60'/a'` neutered); the address service derives watch-only children on the merchant's own plane; TRON xpub support is rare in merchant wallet tooling ⚠ verify demand/wallet compatibility at implementation — tier may launch EVM-only. Downstream deltas: no `DeriveAddress` call (local xpub derivation, no signer involvement); **no sweep leg at all** — funds are merchant-custodied from genesis, so the state machine short-circuits `confirmed → settled` (no `sweeping`, no `energy_provisioning`); no gas fronting, no re-billing events; `signer` policy refuses any sign request whose `from` is an xpub-tier address (they are not ours to sign — enforced by plane bookkeeping: xpub addresses carry `plane='merchant-xpub'`); detection/confirmation path identical (same watchers, same `chain.events.{chain_id}`). This tier is the honest non-custodial option the custody disclosure points to (charter §2.1).

---

## 6. `sweeper`

Direct sweep, **Option B** (charter §2.1; teardown §12 row 3 recommendation): deposit address → **merchant payout address in one hop**. We deliberately keep Cryptrum's evidenced two-step *gas-then-collect* mechanic for token balances (§5 E1: "Hash Verified (Awaiting Gas) → Gas Transferred (Awaiting Collect)" — the EOA signature, §5.1 H3 note) but delete the intermediate custody hop (their ~65% two-hop reading, §5.1/§5.2 falsifier 4): gas comes from **operator** gas wallets (not merchant-prefunded operational wallets) and the token leaves custody in the same motion it leaves the deposit address.

### 6.1 Job model

One sweep job per `(payment_id, asset)`, created at `confirmed` (EVM) / at `energy_provisioning` entry (TRON). Job row (logical `sweeps`, DDL: LLD-D): `sweep_id (swp_… — CR-05)`, `payment_id`, `chain`, `asset`, `deposit_address_id`, `dest_payout_address` (snapshot of the binding **at job creation**; signer re-checks the live binding at sign time — both must match, §9.5), `amount_base_units`, `state`, `gas_topup_txid`, `collect_txid`, `gas_native_spent`, `gas_usd_quote`, `attempts`, `bumps`, `last_error`, `idempotency_key = sweep_id`. `collect_txid` bookkeeping is adopted verbatim from the teardown's E1 field vocabulary (§13 Adopt: explicit pipelines).

### 6.2 State machine (job-level; mapped to canonical payment states)

```mermaid
stateDiagram-v2
    [*] --> sw_eligible
    sw_eligible --> sw_deferred : "below min-sweep / batching window (ETH)"
    sw_deferred --> sw_eligible : "window opens / fee ratio OK / value accrues"
    sw_eligible --> sw_funding_check
    state funding_fork <<choice>>
    sw_funding_check --> funding_fork
    funding_fork --> sw_energy_delegating : "TRON: pool has energy"
    funding_fork --> sw_gas_topup_signing : "EVM token or TRON fallback: native insufficient"
    funding_fork --> sw_sweep_signing : "native sufficient (native sweeps; pre-gassed retries)"
    sw_energy_delegating --> sw_energy_ready : "DelegateResource confirmed"
    sw_energy_delegating --> sw_gas_topup_signing : "delegation timeout/failed → burn fallback"
    sw_gas_topup_signing --> sw_gas_topup_broadcast : "signer: SignGasTopup"
    sw_gas_topup_broadcast --> sw_gas_topup_confirming
    sw_gas_topup_confirming --> sw_sweep_signing : "top-up at provisional depth"
    sw_gas_topup_confirming --> sw_bump_topup : "stuck > T_stuck"
    sw_bump_topup --> sw_gas_topup_broadcast : "same nonce, fee × 1.25, ≤ 3 bumps"
    sw_energy_ready --> sw_sweep_signing
    sw_sweep_signing --> sw_sweep_broadcast : "signer: SignSweep (dest = live binding)"
    sw_sweep_broadcast --> sw_sweep_confirming
    sw_sweep_confirming --> sw_swept : "collect tx final (§4.1 basis)"
    sw_sweep_confirming --> sw_bump_sweep : "stuck > T_stuck (EVM)"
    sw_bump_sweep --> sw_sweep_broadcast : "same nonce, fee × 1.25, ≤ 3 bumps"
    sw_sweep_confirming --> sw_rebuild : "TRON tx expired"
    sw_rebuild --> sw_sweep_signing : "fresh ref block"
    sw_swept --> sw_undelegate : "TRON: release energy"
    sw_undelegate --> [*]
    sw_swept --> [*]
    sw_gas_topup_broadcast --> sw_failed_operator : "max attempts (5) exhausted"
    sw_sweep_broadcast --> sw_failed_operator : "max attempts (5) exhausted"
    sw_failed_operator --> sw_eligible : "operator retry (runbook, LLD-E)"
```

Notes — **1** Canonical-state mapping: `sw_eligible…sw_energy_ready` on TRON = payment `energy_provisioning` (charter §2.7); everything from `sw_gas_topup_signing` (EVM) / `sw_sweep_signing` to `sw_swept` = payment `sweeping`; `sw_swept` triggers the settlement transaction (`settled` + `payment.completed` webhook, charter §2.9), executed by **`confirmator`** per CR-11 when the collect tx reaches the final basis — conveyed via the `sweeps.finality` event (§6.7a); the sweeper never writes `settled`. `sw_deferred` keeps the payment in `confirmed` — dwell SLO clock is running, so deferral windows are bounded (note 5). **2** The two-step *top-up → transfer* is exactly the teardown §5 E1 pipeline with the destination corrected to the merchant (Option B). **3** `sw_failed_operator` never auto-abandons: funds sit on a platform-controlled deposit address, so failure is an ops queue (alert + runbook), not a terminal payment state; payment stays `sweeping` with an incident flag surfaced per LLD-E. **4** Bumps are EVM-only; TRON retries rebuild `raw_data` (no replace-by-fee). **5** `sw_deferred` max age = 24 h (config) after which the sweep runs regardless of fee ratio — the published dwell SLO (charter §2.1) outranks gas thrift. **6** All transitions are CAS updates on `sweeps.state` (optimistic concurrency); exactly one worker owns a job via BullMQ job id = `swp:{sweep_id}` (P-03 scheme).

### 6.3 Funding math (EVM)

- Needed native for a token sweep: `gas_limit(erc20 transfer) × maxFeePerGas`. `gas_limit` = `eth_estimateGas × 1.2` (fallback 65,000 if estimate unavailable — covers USDT's non-standard implementations ⚠ verify per-token at implementation).
- `maxFeePerGas = baseFee × 2 + priorityP50`, `maxPriorityFeePerGas = priorityP50` (bump path raises both ×1.25 per attempt). Headroom factor on the top-up amount: ×1.10 — deliberately small so residual dust on the deposit address stays negligible.
- If the deposit address already holds native ≥ needed (payer overfunded, prior top-up residue): skip top-up (`funding_fork` → direct to signing).
- Native-asset sweeps: amount = `balance − gas_limit(21000) × maxFeePerGas`; no top-up leg by definition; if that difference ≤ dust floor (`chain_policy.dust_floor_base_units` — P-07), defer (sweeping would burn the payment).
- Residual native after a token sweep (`residual_native`) is recorded on the job; it is operator property (we fronted it) and is recovered opportunistically: the *next* sweep from that address skips its top-up to the extent of the residue. No standalone dust-recovery txs (negative-EV).

### 6.4 Thresholds, dust, batching window

| Chain | Min-sweep (default) | Fee-ratio gate | Batching window |
|---|---|---|---|
| `ethereum` | $25 USD-equiv | est. gas ≤ 10% of amount | yes — 4 windows/day, release early if `baseFee` ≤ 30-day p35 ⚠ verify percentile source at implementation |
| `arbitrum` / `optimism` / `base` | $1 | ≤ 10% | no (fees negligible) |
| `bsc` / `polygon` | $1 | ≤ 10% | no |
| `tron` | $2 | ≤ 10% (with staked energy, marginal cost ≈ bandwidth only) | no |

Min-sweep floors (`min_sweep_usd_minor`), fee-ratio gates (`fee_cap_ratio_bps`), and dust floors are rows of the `chain_policy` config table (P-07; DDL: LLD-D 04 — reference only); the values above are seed defaults ⚠ verify at implementation. Below min-sweep, the job parks in `sw_deferred`; further payer txs to the same address (accumulation, §4.3) can lift it. Deferral is bounded by the 24 h dwell cap (diagram note 5). "Sweep-per-payment marginal at L1 fees" is the teardown's own ETH assessment (§9) — the window + ratio gate is the answer, and per-payment addresses mean batching here = *scheduling*, not tx-merging (one input address per tx on EOAs; true aggregation would need forwarder contracts — rejected pattern H3 at Cryptrum, phase-2-never for us unless economics force it; see Open decisions).

### 6.5 Retry / bump / stuck policy

`T_stuck` = 3 × chain target block interval × 10 (e.g., ETH ~6 min, L2s ~90 s, config per chain). On stuck: EVM fee-bump ≥ +12.5% (we use +25%) same nonce, max 3 bumps; then attempt counter++ and rebuild (new estimate); max 5 attempts total → `sw_failed_operator` + P2 alert. Cancel txs (self-transfer 0) are used only by the nonce reaper (§9.9), never by sweep retry — a sweep we no longer want is a contradiction (the funds must still move). TRON: expiration 10 min; on expiry rebuild with fresh ref block; same attempt cap.

### 6.6 Gas re-billing hook (CR-09 — no gas queue)

There is no gas queue at MVP (CR-09 retired the formerly dedicated gas re-bill queue). At `sw_swept`, `sweeper` assembles the §7.3 `gas_cost` DTO with the **sum of all native spent** across top-ups and bumps for the job (cost basis at execution), tagged `payment_id`/`merchant_id`, persists it with the sweep row, and conveys its summary in the `sweeps.finality` payload's `gas_cost` field (§6.7a). `confirmator` hands the DTO to `billing`'s shared posting library inside the settlement transaction (R3 gas re-bill — P-01/CR-09). Re-billed at cost to the merchant's fee ledger (charter §2.1; teardown §13 Adapt "front gas and re-bill at cost").

### 6.7 Tx tracking, idempotency & crash recovery

- **Tx tracking (mechanism kept — P-01):** `sweeper` tracks its own collect/gas txs via chain-adapter `getTxStatus` polling; watchers do NOT watch merchant payout addresses, so the sweep leg never rides the watcher plane. When the collect tx reaches the final basis (§4.1), the job flips to `sw_swept` and the sweeper emits the pinned `sweeps.finality` event (§6.7a); `confirmator` — the sole writer of `settled` (CR-11) — executes the settlement transaction.
- Job creation idempotent on `(payment_id, asset)` unique index.
- Signing idempotent: signer caches by `idempotency_key` (= `sweep_id` + leg + attempt) and returns the identical signed payload on replay (§9.7); EVM broadcasts are naturally idempotent (same nonce+payload ⇒ same hash; `already known`/`nonce too low` + hash-found ⇒ success).
- Crash mid-leg: worker resumes from `sweeps.state`; `sw_*_broadcast` states re-poll `getTxStatus(txid)` before re-broadcasting — never blind re-send.
- The broadcast-then-crash-before-recording window is closed by signer-side audit: on recovery, `sweeper` reconciles any audit rows (§9.10) with missing job txids before taking new actions on that address.

### 6.7a Sweep-leg finality conveyance — `sweeps.finality` (FROZEN — P-01, CR-11)

New queue `sweeps.finality`. Producer: `sweeper` (it already tracks its own collect/gas txs via chain-adapter `getTxStatus` polling per §6.7 — keep that mechanism; watchers do NOT watch merchant payout addresses). Consumer: `confirmator` (sole writer of `settled`, per CR-11). BullMQ jobId: `swp:{sweep_id}:fin`. Payload v1:

```json
{"v":1,"sweep_id":"swp_…","payment_id":"pay_…","chain_id":"ethereum","collect_txid":"0x…","status":"final","basis":"finalized","block_height":123,"gas_cost":{"native_base_units":"…","usd_minor":"…","quoted_at":"…"},"observed_at":"…"}
```

`status`: `"final" | "failed"`. On `"final"`, confirmator executes the settled transition in ONE Postgres tx: payment → `settled`, `events` + `webhook_outbox` insert (`payment.completed`), ledger postings via D's posting library (R2 overage, R2b value-cap, R3 gas re-bill using the `gas_cost` DTO per CR-09); after commit, runs the metering Lua (04 §4.3). On `"failed"`, confirmator routes to the sweep-retry/operator path defined in §6; payment stays pre-settled.

---

## 7. Gas management (EVM + TRON native float)

### 7.1 Wallets

Per-chain operator gas wallets on the operator plane (§5.1): `gas-ethereum` (CR-02a), `gas-bsc`, `gas-polygon`, `gas-arbitrum`, `gas-optimism`, `gas-base`, `gas-tron` (TRX for burn-fallback + bandwidth), plus `energy-stake-tron` (§8). Keys live in `signer` like everything else; funding them is a **treasury→gas-wallet transfer executed manually from treasury custody** (cold wallet, outside this design's signing plane) per the LLD-E funding runbook — the runbook interface from this side is just: alert payload → human sends `X` native to address `Y` → watcher sees it → alert clears. No signer op exists for "receive".

### 7.2 Float sizing math

`float(chain) = sweeps_per_day(chain) × avg_gas_per_sweep × price_headroom × days_of_float`

where `avg_gas_per_sweep` = top-up tx (21,000 gas) + token transfer (~65,000) at p75 `maxFeePerGas`, `price_headroom = 2.0` (fee spikes), `days_of_float = 3` (covers a weekend without treasury access). Worked example, `ethereum` at 100 sweeps/day: `100 × 86,000 gas × 30 gwei(p75) × 2 × 3 ≈ 1.55 ETH` ⚠ verify live fee percentiles at implementation; the formula, not the number, is the design. Per-chain floats are recomputed weekly from actuals by a report job (LLD-E observability).

- **Low-balance alerts:** warn at `< 1.5 days` of trailing-7-day consumption, page at `< 0.5 day` or `< 2 × largest single sweep cost`, hard-stop new top-ups at dust (sweeps park in `sw_deferred`, payments stay `confirmed` — degraded but safe).

### 7.3 `gas_cost` DTO (FROZEN — input to `billing`'s shared posting library, LLD-D; CR-09)

Formerly a standalone gas-queue event; per CR-09 there is **no gas queue at MVP** — this schema survives intact as the posting-library input DTO, persisted with the sweep and applied by `confirmator` inside the settlement transaction (§4.2, §6.6, §6.7a).

```jsonc
{
  "v": 1,
  "event_id": "evt_01JD…",
  "kind": "gas.rebill",
  "payment_id": "pay_01JD…",
  "merchant_id": "mer_01JD…",
  "sweep_id": "swp_01JD…",
  "chain": "bsc",
  "legs": [
    { "purpose": "gas_topup", "txid": "0x…", "native_base_units": "310000000000000" },
    { "purpose": "collect",   "txid": "0x…", "native_base_units": "0" }   // collect gas paid from topped-up balance; informational
  ],
  "native_code": "BNB",
  "native_total_base_units": "310000000000000",
  "usd_quote": { "price_minor_units": "61023", "currency": "USD", "source": "pricing", "quoted_at": "2026-10-01T12:03:04Z" },
  "cost_basis": "execution",          // pinned: priced at execution time, not invoice time
  "dedupe_key": "gasrebill:swp_01JD…"
}
```

USD quote comes from `pricing` at execution; the posting library books both native and fiat legs (double-entry, LLD-D). TRON jobs report `legs[].purpose: 'energy_delegation'` with `native_base_units` = amortized staking cost **0 at MVP** (see §8.3 — delegation is capital, not spend; burn-fallback legs report real TRX burned). Per-merchant attribution: every spend carries `payment_id → merchant_id`; operator-overhead spends (wallet consolidation, staking ops) deliberately produce **no** DTO/re-bill — they are treasury opex, not re-billable (prevents cost-shifting bugs from ever billing a merchant for platform ops).

---

## 8. TRON energy manager

TRC-20 transfers consume energy; **there is no free energy quota — stake/delegate or burn TRX** (teardown §9, TRON row). Burning on every sweep is the naive path; staking turns a per-sweep opex into locked capital. Module lives inside `sweeper` (same deployment), with its own wallet (`energy-stake-tron`, §5.1).

### 8.1 Mechanics

1. Operator stakes TRX (Stake 2.0, `FreezeBalanceV2`) on `energy-stake-tron` for **energy**.
2. Per sweep: just-in-time `DelegateResourceContract(ENERGY)` from the pool to the **deposit address** (the sweep tx sender), amount = `estEnergyForTrc20 × 1.3` headroom; wait 1 solidified confirmation ⇒ `sw_energy_ready`.
3. After `sw_swept`: `UnDelegateResourceContract` returns capacity to the pool (`sw_undelegate`, fire-and-forget with retry; stuck undelegations only strand *capacity*, not funds).
4. **Bandwidth:** each account gets a small free daily bandwidth quota; sweep txs that exceed it burn trivial TRX from the delegated... bandwidth is not delegated at MVP — the burn (≈ 0.35 TRX/tx ⚠ verify) rides the deposit address's TRX only if present; otherwise the fee_limit covers it. Simplification accepted: fold expected bandwidth cost into the fee_limit budget.
5. **Fallback to burn:** if pool capacity < requested, or delegation not confirmed within 120 s ⇒ classic top-up path: `SignGasTopup(kind: 'tron_burn_topup')` sends TRX to the deposit address sized `estEnergy × energyPriceSun × 1.2 + bandwidth`; sweep then burns it via `fee_limit`.

### 8.2 State hooks

Payment `energy_provisioning` (charter §2.7) spans `sw_eligible → sw_energy_ready|sw_gas_topup_*` on TRON (§6.2 note 1). The explicit state is adopted deliberately (§13 Adopt: "TRON's resource model deserves a first-class state", mirroring Cryptrum's observed `Energy Transferred` status E2 — renamed to our canonical vocabulary).

### 8.3 Budget math sketch (all figures ⚠ verify at implementation — they drift with network totals and price)

- Energy per USDT TRC-20 transfer: ≈ 65k (recipient has no USDT balance) / ≈ 32k (recipient already holds USDT). Plan on 65k: deposit→merchant payout destinations usually hold USDT, but first payouts won't.
- Burn cost at energy price 420 sun: `65,000 × 420 = 27.3 TRX` per sweep (≈ dollars per sweep at typical TRX prices — the teardown's "sweep-cost reality").
- Staking yield: daily network energy pool ÷ total TRX staked for energy ⇒ roughly order-of-10 energy per staked TRX per day. At ~10.5 e/TRX/day, one sweep/day needs ≈ 6,200 TRX staked.
- Breakeven: 6,200 TRX locked saves ~27 TRX/day of burn ⇒ capital "pays for itself" in ~230 days of daily use — but staked TRX is not spent, so the real comparison is burn opex vs cost-of-capital on the stake: at any plausible cost of capital, staking dominates once volume is steady (≥ ~1 sweep/day). Policy: size the stake for p50 daily sweep count; burn-fallback absorbs p95 days; re-billing (§7.3) charges burn legs at cost and delegation legs at 0 at MVP (fairness refinement — amortized delegation pricing — is an open decision, §12).
- Stake sizing op (`FreezeBalanceV2` / `UnfreezeBalanceV2`) is a treasury runbook action with step-up approval (LLD-E), executed as `SignGasTopup(kind: 'tron_stake' | 'tron_unstake')` restricted to `energy-stake-tron` self-ops.

---

## 9. `signer` service

The only service that touches key material (charter §2.6). **Transport pinned: mTLS HTTP/1.1 + JSON** (NestJS), not gRPC — rationale: single-language monorepo, signing QPS is low (tens/min at 10k payments/day), JSON bodies are directly auditable in the append-only log, no HTTP/2 LB quirks in the private subnet, and zod-validated schemas live beside the OpenAPI toolchain the repo already uses. *Design note — alternative considered:* gRPC+proto gives codegen'd clients and streaming; nothing here streams, and the proto toolchain would be this one service's special case.

Network posture (charter §2.14): private subnet, **no outbound internet except the KMS VPC endpoint**; inbound only from allow-listed service identities over mTLS. Consequence designed-in: the signer has **no RPC access** — chain context (nonces excepted, §9.9; TRON ref blocks §9.8) is supplied and validated, never fetched.

### 9.1 API surface (FROZEN)

All requests carry `X-Idempotency-Key`; all responses include `audit_id`. Errors: RFC 9457.

| Op | Route | Callers (mTLS CN allow-list) |
|---|---|---|
| DeriveAddress | `POST /v1/derive-address` | `api` (address-service module) |
| SignSweep | `POST /v1/sign/sweep` | `sweeper` |
| SignGasTopup | `POST /v1/sign/gas-topup` | `sweeper` |
| SignPayout | `POST /v1/sign/payout` | `payout` (phase-2 wiring, §10) |
| NonceObservation | `POST /v1/nonce/observations` | `sweeper`, `payout` |
| Health/attest | `GET /v1/health` | all internal |

**There is no export, no raw-key read, no generic "sign blob" op — permanently** (charter §2.1/§2.6; teardown §13 **Avoid E5**: Cryptrum's 2FA-gated plaintext private-key export proved the server holds spendable keys and moved them over the wire — the single clearest anti-pattern this design deletes). There is also no admin route: rotation and ceremony actions are deploy-time procedures (§9.6), not API.

```ts
// Requests (zod-validated; amounts are base-unit strings)
type DeriveAddressReq = { plane: 'evm-deposit'|'tron-deposit'|'evm-operator'|'tron-operator'; index: number };
type DeriveAddressRes = { address: string; plane: string; index: number; key_version: number; audit_id: string };

type SignSweepReq = {
  idempotency: string;                   // sweep_id:leg:attempt
  payment_id: string; sweep_id: string;
  chain: ChainKey;
  from: { plane: 'evm-deposit'|'tron-deposit'; index: number; address: string };   // address double-entered; must re-derive equal
  asset: AssetRef;
  to: string;                            // DESTINATION — policy-checked, see §9.5
  amount_base_units: string;
  fees: { evm?: { gasLimit: string; maxFeePerGas: string; maxPriorityFeePerGas: string }; tron?: { feeLimitSun: number } };
  tron_raw?: { rawDataHex: string; txID: string };   // TRON only; §9.8
};
type SignRes = { signed_raw_hex: string; tx_hash: string; nonce?: number; audit_id: string };

type SignGasTopupReq = {
  idempotency: string;
  kind: 'native_transfer' | 'tron_delegate' | 'tron_undelegate' | 'tron_burn_topup' | 'tron_stake' | 'tron_unstake';
  chain: ChainKey;
  from: { plane: 'evm-operator'|'tron-operator'; index: number; address: string };
  to: string;                            // MUST be a platform deposit address (or self for stake ops) — §9.5
  amount_base_units: string;             // native amount, or energy units for delegate kinds
  payment_id?: string;                   // required for all kinds except stake/unstake
  fees: SignSweepReq['fees'];
  tron_raw?: { rawDataHex: string; txID: string };
};

type SignPayoutReq = {
  idempotency: string;
  payout_id: string; batch_id?: string;
  chain: ChainKey;
  from: { plane: string; index: number; address: string };
  asset: AssetRef; to: string; amount_base_units: string;
  approval_ref?: string;                 // step-up / maker-checker record id — §9.5(c)
  fees: SignSweepReq['fees'];
  tron_raw?: { rawDataHex: string; txID: string };
};
```

### 9.2 Component diagram (trust boundary)

```mermaid
flowchart LR
    subgraph CALLERS["Internal VPC — calling services"]
        SW[sweeper]
        PO[payout]:::p2
        AS["api (address service)"]
    end
    subgraph TB["signer trust boundary — private subnet, no internet egress"]
        GW["mTLS terminator + CN allow-list"]
        VAL["schema validation (zod) + idempotency cache"]
        POL["policy engine (per-op guards §9.5)"]
        HD["HD module (BIP-32, planes §5.1)"]
        MEM["seed buffer: mlock'd, zeroized on exit"]
        NONCE["nonce allocator (§9.9)"]
        AUD["append-only audit writer (hash-chained)"]
        TRP["TRON raw_data re-validator (§9.8)"]
    end
    subgraph DEPS["Signer-reachable dependencies (no other egress)"]
        KMS["AWS KMS (VPC endpoint): unwrap DEK"]
        PGR["postgres — restricted role: read bindings/addresses/approvals; write nonces+audit ONLY"]
    end
    SW -- mTLS --> GW
    PO -. mTLS .-> GW
    AS -- mTLS --> GW
    GW --> VAL --> POL
    POL --> PGR
    POL --> TRP
    POL --> NONCE --> PGR
    POL --> HD --> MEM
    MEM -. "boot-time unwrap only" .-> KMS
    POL --> AUD --> PGR
    classDef p2 stroke-dasharray: 5 5
    style PO stroke-dasharray: 5 5
```

Notes — **1 (GW)** Caller identity = mTLS client CN; op allow-list per CN (§9.1 table): `sweeper` can never sign payouts, `payout` can never derive deposit addresses. **2 (POL→PGR)** Policy reads bindings from Postgres via a role that can *read* `payout_destinations` (CR-07), `deposit_addresses`, `payout_approvals` and *write only* `chain_nonces`, `signing_audit` — the signer cannot alter the policy data it enforces. **3 (MEM/KMS)** Seed plaintext exists only in the mlock'd buffer; KMS is touched at boot and rotation, never per-request. **4 (AUD)** Every decision — approvals *and refusals* — lands in the hash-chained audit log before the response leaves. **5 (TRP)** TRON's node-built `raw_data` is parsed and must semantically equal the declared intent — the signer never signs bytes it hasn't decoded. **6** No node in this diagram exports a key, by construction (teardown §13 Avoid E5); the box simply has no such edge. **7 (PO)** Dashed = phase-2 wiring (§10).

### 9.3 Key hierarchy & KMS envelope flow

- **Generate (ceremony, per environment):** on a signer host in the private subnet: 256-bit seed from CSPRNG → derive + record the first address per plane (verification vector) → `kms:GenerateDataKey` (AES-256-GCM DEK) → seed encrypted under DEK → wrapped DEK + ciphertext + `key_version` stored in Postgres `signer_keys` (LLD-D) → plaintext seed and DEK zeroized. Two-operator ceremony with step-up (LLD-E); no component of the seed is ever displayed, printed, or exported — **disaster recovery relies on KMS durability + ciphertext backups, not paper shards** (explicitly: no mnemonic is shown to anyone; an operator who can read the seed is the vulnerability Cryptrum shipped). *Design note — alternative considered:* Shamir-split offline backup of the seed; rejected at MVP for human-exfiltration surface, revisit if KMS-region loss enters the threat model.
- **Store:** ciphertext in Postgres; KMS key policy restricts `Decrypt` to the signer task role only; CloudTrail on every KMS call (LLD-E observability).
- **Load (boot):** fetch ciphertext → `kms:Decrypt` wrapped DEK → decrypt seed into an mlock'd sodium buffer → self-test: re-derive verification vectors for every `key_version`, refuse to serve on mismatch.
- **Rotate:** new `key_version` seed via the same ceremony. New derivations use the latest version; every `deposit_addresses` row stores its `key_version`, so old addresses keep signing under their version until their balances drain naturally (addresses are short-dwell by design — rotation converges in days). Compromise-triggered rotation adds: freeze `DeriveAddress` on old versions + priority-sweep all old-version addresses (runbook, LLD-E).
- **Memory handling:** seed + derived privkeys in guarded buffers (`sodium.sodium_malloc`/`mprotect`), zeroized on drop and on SIGTERM; core dumps disabled; swap off (task-level); derived child keys are transient per request, never cached. Node's GC can't move guarded buffers; raw key bytes never enter V8 strings ⚠ verify chosen BIP-32 lib supports external-buffer keys at implementation (else vendor a thin HMAC-SHA512 derivation over sodium buffers).

### 9.4 Caller authn

mTLS with a private CA (short-lived certs via the service mesh / ACM-PCA, LLD-E owns PKI); CN→op allow-list in signer config (not DB — config changes ride deploys, reviewed). Defense-in-depth: per-caller token bucket (sign ops are rare; a caller suddenly signing 100×/min trips a circuit breaker + P1 even if every individual request is policy-valid).

### 9.5 Policy guards (the heart of the service)

Evaluated inside the trust boundary against the signer's own DB replica reads; a failed guard = refusal + audit row + alert counter.

**(a) SignSweep:**
1. `from.address` re-derives from `(plane, index)` exactly (prevents index-swap confusion), plane ∈ deposit planes, row exists in `deposit_addresses`, not `merchant-xpub` plane (§5.5).
2. `from` is bound to `payment_id` (live binding in DB).
3. **`to` MUST equal the merchant's registered payout address binding** for `(merchant, chain-family, asset)` — the live `payout_destinations` row (CR-07), which also must equal the job-snapshot the request carries implicitly (sweeper passes `to`; signer compares against DB; mismatch = refusal). Binding mutations themselves are step-up-guarded + activation-delayed (**24 h** — CR-06) per LLD-E §auth — the signer trusts rows only because that flow owns writes. This is the control that makes "direct sweep" un-redirectable even by a fully compromised `sweeper`.
4. `amount ≤` recorded confirmed deposit total for `(payment, asset)`; asset/chain consistency; fee fields ≤ per-chain caps (e.g., `maxFeePerGas ≤ cap(chain)` — a fat-finger/fee-griefing stop).
5. Payment state ∈ {`confirmed`, `energy_provisioning`, `sweeping`} (replays/retries), read from DB.

**(b) SignGasTopup:** `from` ∈ operator plane; `kind`-specific: `native_transfer`/`tron_burn_topup` → `to` MUST be a row in `deposit_addresses` (ours) and `payment_id` bound to it; amount ≤ per-tx cap (config: 2 × p99 top-up for the chain); `tron_delegate`/`tron_undelegate` → target must be a platform deposit address, resource = ENERGY only; `tron_stake`/`tron_unstake` → self-op on `energy-stake-tron` only + `approval_ref` to an LLD-E treasury approval. Gas wallets can therefore pay *only into our own deposit addresses or themselves* — a compromised sweeper cannot drain gas floats to an external address.

**(c) SignPayout (phase-2 active, API frozen now):** destination must be (i) a pre-registered, activation-delay-elapsed address-book entry for the merchant, **or** (ii) carry `approval_ref` to a step-up-approved (and, for batches, maker-checker-completed) approval row — flow owned by LLD-E (charter §2.7 payout states: `approved` precedes `queued`). Amount ≤ approval amount; batch items bind to `batch_id`.

**(d) DeriveAddress:** plane allow-list per caller; `index` must equal a row the address service pre-recorded (`status='fresh'` insert happens *before* the derive call — CR-19; DB-first, so the signer never derives an index Postgres hasn't allocated).

### 9.6 No-export invariant

Restated once, as the contract: the API has no operation whose response contains private-key material, derived or master, under any authentication whatsoever. Code-review + CI grep-gates on the signer package enforce that no route handler can serialize the key types (type-level: key buffers are opaque handles, not serializable). Cite: teardown §13 Avoid E5; charter §2.1 "no private-key export endpoint, ever."

### 9.7 Idempotency

`X-Idempotency-Key` → response cache (Postgres, 48 h): same key ⇒ byte-identical prior response (including the same signed tx — critical: a replayed EVM sign must not burn a second nonce). Key collision with different body hash ⇒ 409 + audit.

### 9.8 TRON reference-block handling

TRON txs embed `ref_block_bytes/hash` + `expiration`, which require chain access the signer doesn't have. Contract: **caller builds `raw_data` via the chain-adapter; signer decodes the protobuf and refuses unless** (1) contract type ∈ {TriggerSmartContract with `a9059cbb` transfer selector, TransferContract, DelegateResource/UnDelegateResource/FreezeV2/UnfreezeV2 per op kind}; (2) decoded token contract / `to` / amount / owner each equal the request's declared fields; (3) `expiration − now ≤ 10 min` and `fee_limit ≤ request.fees.tron.feeLimitSun ≤ cap(chain)`. The signer signs *its own understanding* of the bytes, never opaque bytes. (EVM is stricter still: the signer **constructs** the tx from typed fields; callers never submit EVM bytes.)

### 9.9 Nonce-management contract (FROZEN — EVM only)

Owner of allocation: **signer** (it is the only place a signature can be minted, so it is the only place a nonce can be spent — allocation anywhere else would be a distributed-consistency bug by construction).

- Table `chain_nonces(chain, address, next_nonce, max_observed_pending, updated_at)` (DDL: LLD-D; P-05 — `max_observed_pending BIGINT NOT NULL DEFAULT 0`). At sign time, inside one Postgres tx: `SELECT … FOR UPDATE` → use `n = max(next_nonce, max_observed_pending)` → write `next_nonce = n + 1` → append audit row → commit → sign with `n`. Row lock serializes concurrent signs per address; deposit addresses see ~2 txs lifetime (contention nil); operator gas wallets are the hot rows — acceptable because signing is the rare, cheap step (ms-level hold).
- **Observations feed:** callers report what the chain says via `POST /v1/nonce/observations` `{chain, address, latest_count, pending_count, observed_at}` after broadcasts/confirmations and on a 60 s reconciler. Rules: observations may only *raise* `next_nonce` (to `latest_count` when `latest_count > next_nonce` — means someone external spent nonces: P1 alert, that must be impossible) and feed the reaper below. They never lower it. Observations persist into `max_observed_pending` by `GREATEST()` update (can only raise — P-05). NonceObservation response schema (P-05): `{"accepted": true, "next_nonce": 7}`.
- **Bump = same nonce:** bump requests carry `{reuse_nonce: n}` from the prior response; signer verifies `n` is the job's allocated nonce (audit lookup) and does not advance the counter.
- **Stuck-nonce recovery (reaper, runs in signer):** a nonce allocated (audit row exists) but `latest_count ≤ n` with no pending tx observed for > 30 min ⇒ gap candidate. Resolution order: (1) if the owning job is alive → its bump path handles it; (2) if the job is dead/abandoned → sign a self-transfer of 0 at nonce `n` with fresh fees ("cancel"), audit-tagged `reaper`; (3) gaps *behind* `latest_count` are self-healed by definition. Operator page if a cancel itself sticks for > 3 bumps.
- TRON: no nonces; the analogue is expiration-based rebuild (§6.5) — `NonceObservation` is a no-op for TRON chains and the allocator refuses them.

### 9.10 Signing audit record (FROZEN schema; storage append-only, LLD-D)

```jsonc
{
  "audit_id": "aud_01JD…",            // ULID
  "ts": "2026-10-01T12:03:04.123Z",
  "caller_cn": "sweeper.prod.internal",
  "op": "sign-sweep",
  "decision": "approved",             // approved | refused
  "refusal_code": null,               // null when approved; else one of the P-06 canonical enum below
  "request_sha256": "…",              // canonical-JSON digest of the full request
  "policy_checks": [ { "guard": "dest-binding", "ok": true }, … ],
  "key_version": 3,
  "plane": "evm-deposit", "index": 48112,
  "tx_hash": "0x…", "nonce": 2,
  "idempotency_key": "swp_01JD…:collect:1",
  "prev_hash": "…", "row_hash": "…"   // hash chain: row_hash = H(prev_hash ‖ canonical row)
}
```

**Refusal-code enum (P-06 — canonical, extendable ⚠):** `REFUSED_DESTINATION_NOT_ACTIVE`, `REFUSED_AMOUNT_EXCEEDS_CONFIRMED`, `REFUSED_CALLER_NOT_ALLOWED`, `REFUSED_OP_NOT_ALLOWED`, `REFUSED_STALE_BINDING`, `REFUSED_NONCE_CONFLICT`, `REFUSED_MALFORMED_TX`.

Hash-chaining makes post-hoc tampering evident; a daily anchor job publishes the day's head hash into the LLD-E audit log. Refusals are first-class rows — a spike in refusals is the intrusion signal.

---

## 10. `payout` sender (phase-2 wiring note — architecture level, dashed)

`payout` (single + batch, maker-checker per charter §2.7 payout states) reuses this document's primitives rather than re-implementing them (teardown §12 row 5: "reuse send pipeline from sweeps"): the **tx-pipeline library** extracted from `sweeper` (fee estimation §6.3, broadcast/bump/stuck policy §6.5, status tracking via `chain.events.{chain_id}` + `getTxStatus`, TRON rebuild + energy manager §8), the **nonce contract** §9.9, and `SignPayout` §9.1/§9.5(c) — frozen now so phase-2 adds a caller, not an interface. Source of payout funds (merchant-funded payout float vs settled-balance model) is an HLD/LLD-D phase-2 decision; nothing chain-side changes except a third plane account (§5.1 reserved `2'`). Per-item idempotency keys from client references (§12 row 5), per-item webhooks via the pinned catalog (charter §2.9).

---

## 11. Failure modes & invariants

### 11.1 System invariants (testable; monitors in LLD-E observability)

1. **I-1:** A payment never reaches `settled` without a `collect_txid` whose tx is final per §4.1 on its chain. (xpub tier exempt by §5.5 short-circuit — its invariant: never enters `sweeping` at all.)
2. **I-2:** `signer` refuses any sweep whose destination ≠ the live registered payout-address binding (§9.5a-3) — even from an authenticated caller.
3. **I-3:** `confirmed` is entered only on the final basis; therefore no state ≥ `confirmed` ever reverts via reorg handling (§4.4-3). Finalized-divergence freezes rather than heals.
4. **I-4:** No service other than `signer` can produce a signature; `signer` has no operation that emits key material (§9.6).
5. **I-5:** Every gas-wallet outflow lands on a platform deposit address or a self/stake op (§9.5b) — operator float is not externally drainable through the signing plane.
6. **I-6:** An EVM nonce is allocated at most once per (chain, address) except documented same-nonce bumps/cancels (§9.9).
7. **I-7:** Every derivation index is used for at most one address row per plane, and every signed `from` re-derives to its claimed address (§5.2, §9.5a-1).
8. **I-8:** Every detected credit is recorded under exactly one dedupe key (§2.5); ledger effects are applied at most once per key (LLD-D enforces the ledger side).
9. **I-9:** A sweep job exists for every `(payment, asset)` that reached `confirmed` on a custody plane, and no job auto-terminates with funds still on the deposit address (§6.2 note 3).
10. **I-10:** `finalized` cursors are monotonic per chain (§2.3).
11. **I-11:** Every money-moving signature has an audit row written before the response is released; audit hash chain is contiguous (§9.10).
12. **I-12:** Gas re-billed to a merchant ≤ gas actually spent on that merchant's payments, priced at execution (§7.3 — no operator-overhead leakage).

### 11.2 Crash recovery per worker

| Worker | Durable anchor | Recovery behavior |
|---|---|---|
| `watcher-evm` / `watcher-tron` | `chain_cursors` + outbox (same tx) | resume scan at `last_scanned+1`; replays absorbed by dedupe keys; heartbeat staleness pages at 60 s |
| `confirmator` | payment rows + processed `event_id` log | reprocess queue backlog; transitions are CAS on `(payment_id, state)` — stale double-delivery is a no-op |
| `sweeper` | `sweeps.state` CAS + BullMQ job id = `swp:{sweep_id}` (P-03) | re-poll `getTxStatus` before any re-broadcast (§6.7); reconcile signer audit rows for signed-but-unrecorded legs; re-emit `sweeps.finality` for `sw_swept` jobs whose payment is not yet `settled` (§6.7a; consumer-side CAS absorbs replays) |
| `signer` | stateless over seed ciphertext + `chain_nonces` + audit | reboot = reload seed (§9.3), self-test vectors; idempotency cache replays in-flight responses |
| energy manager | delegation rows per sweep | orphaned delegations found by sweep-state scan → undelegate reaper |
| outbox relay | outbox `published_at` watermark | at-least-once republish; consumers dedupe |

### 11.3 Delivery semantics (pinned choices)

- **At-least-once everywhere on the message plane** (`chain.events.{chain_id}` — CR-08, `sweeps.finality` — P-01, watch-set deltas; the dedicated gas re-bill queue is retired per CR-09), with **exactly-once *effect*** at these dedupe points: event ingestion (`dedupe_key` unique index), ledger postings (LLD-D on `event_id`), payment transitions (CAS), sign operations (idempotency key), broadcasts (nonce/tx-hash identity). Rationale: true exactly-once delivery is a distributed-systems fiction; every consumer in this design is idempotent instead.
- Watch-set deltas are additionally self-healing via the 60 s full reconcile (§2.7.2) — correctness never depends on pub/sub delivery.
- Ordering: consumers order by `(block.number, log_index)` within a chain, never by arrival time (catch-up mode shuffles arrival order by design, §2.4).

### 11.4 Notable failure modes & responses

| Failure | Blast radius | Response |
|---|---|---|
| Both RPC vendors down (one chain) | detection + sweeps stall on that chain | cursors freeze (no data loss); payments keep accumulating on-chain; status page per LLD-E; catch-up mode on recovery (§2.4) |
| Vendor serves divergent finalized hash | chain frozen | §4.4 catastrophic path; manual two-human resume |
| Gas float exhausted | sweeps park (`sw_deferred`); dwell SLO at risk | §7.2 paging well before; payments remain `confirmed` (funds safe on deposit addresses) |
| TRON energy pool exhausted | sweep cost spikes | burn fallback automatic (§8.1-5); budget alert |
| Signer down | no new sweeps/derives; detection unaffected | pool of pre-derived addresses (§5.2) rides out short outages for payment creation; alert P1 |
| KMS unavailable at signer boot | signer can't start | existing process keeps serving (seed in memory); rolling restarts blocked — deploy freeze alarm |
| Postgres failover | all workers pause on anchors | RDS multi-AZ (charter §2.14); workers are crash-recoverable by table above |
| Stuck sweep past attempts | one payment's settlement delayed | `sw_failed_operator` ops queue + runbook; payment visibly `sweeping` with incident flag (honest status beats silent retry — §13 Adopt: operationally honest pipelines) |

---

## 12. Open decisions (for Agent F's register)

1. **Trace-based internal-transfer detection** (EVM): adopt where both vendors support `trace_block`/`debug` at acceptable cost, or keep balance-backstop-only? (§2.2) — phase-2 candidate, affects native-coin completeness.
2. **Vendor topic-array and range caps**: exact per-vendor `eth_getLogs` limits set the topic2 chunking constants (§2.1) ⚠ verify at implementation.
3. **BSC fast-finality + Polygon milestone tags** across both chosen vendors (§4.1) ⚠ verify; fallback depths are pinned if absent.
4. **Ethereum batching window parameters** (4/day? basefee percentile trigger?) vs the published dwell SLO — product owns the SLO number; chain side exposes the config (§6.4).
5. **Amortized energy-delegation pricing** in gas re-billing (currently delegation legs bill at 0; burn legs at cost — slightly favors TRON merchants) (§8.3).
6. **Forwarder contracts (CREATE2) for ETH-L1 aggregation** if L1 sweep economics worsen — rejected for MVP (teardown H3 shows EOA model is viable and simpler), revisit only with real fee data (§6.4).
7. **Shamir/offline seed backup** vs KMS-durability-only DR posture (§9.3) — security-posture tradeoff for LLD-E/leadership.
8. **TRON xpub support** in the phase-2 watch-only tier (wallet ecosystem support is thin) (§5.5).
9. **Payout funding model** for phase-2 (merchant payout float vs settle-and-send) — owned by HLD/LLD-D; chain side is ready either way (§10).
10. **Per-token `gas_limit` table** (USDT non-standard returns) and TRON energy constants — numbers drift; config with weekly recalibration job (§6.3, §8.3) ⚠ verify at implementation.

---

*End of 02-lld-chain.md. Interfaces frozen here: `chain-adapter` (§1.2), chain-event schema (§2.6), `sweeps.finality` payload (§6.7a), `gas_cost` DTO (§7.3), `signer` API + policy guards (§9), nonce contract (§9.9). Consumers: LLD-C (status/webhooks vocabulary), LLD-D (tables, queues, ledger postings), LLD-E (runbooks, alerts, approval flows referenced throughout).*
