/**
 * The chain-adapter layer's types: 02-lld §1.1 (pinned identifiers) and §1.2
 * (the FROZEN interface), verbatim apart from formatting. Change nothing here
 * without a design change request: every watcher, the confirmator, the sweeper
 * and payout code against these shapes.
 *
 * `ChainKey` and `ChainFamily` are imported from @gateway/shared, the one
 * source of vocabulary; they are not re-declared or re-exported here.
 *
 * Additions (outside the frozen text): `FINALITY_TAGS`, `ASSET_KINDS`,
 * `isBaseUnitString`, and the side interface `ChainIdProbe` (the pool must
 * verify the chain id at init, 02-lld §1.3, and the frozen interface has no
 * method for it).
 */
import type { ChainFamily, ChainKey } from '@gateway/shared';

// ── 02-lld §1.1 ──────────────────────────────────────────────────────────────

// Mapping: EVM chains use native tags where the node supports them (see §4 policy table).
// TRON: 'latest' = head block, 'finalized' = solidified block; 'safe' aliases 'finalized'.
export type FinalityTag = 'latest' | 'safe' | 'finalized';

export type AssetKind = 'native' | 'erc20' | 'trc20';

export interface AssetRef {
  chain: ChainKey;
  kind: AssetKind;
  /**
   * Checksummed 0x… / TRON base58 T…; null for native (02-lld §1.1, verbatim).
   * Repo rule (GD-10 Q4, GD-87): EVM addresses are stored and emitted
   * lower-case; the adapter boundary normalises any case.
   */
  contract: string | null;
  /** Display code from LLD-D asset reference table: 'ETH','BNB','POL','TRX','USDT','USDC'. */
  code: string;
  /** From the reference table, never trusted from chain at runtime. */
  decimals: number;
}

// ── 02-lld §1.2 (FROZEN) ─────────────────────────────────────────────────────

export interface BlockRef {
  number: bigint;
  hash: string;
  parentHash: string;
  timestamp: number;
}

export interface LogQuery {
  /** Inclusive. */
  fromBlock: bigint;
  /** Inclusive. */
  toBlock: bigint;
  /** Token contracts to filter on. */
  contracts: string[];
  /** Transfer(address,address,uint256) signature hash. */
  topic0: string;
  /** Optional topic2 filter chunk (≤ topicChunkMax). */
  toAddresses?: string[];
}

export interface TransferLog {
  txHash: string;
  logIndex: number;
  block: BlockRef;
  contract: string;
  from: string;
  to: string;
  amountBaseUnits: string;
}

export interface NativeTx {
  txHash: string;
  block: BlockRef;
  from: string;
  to: string;
  valueBaseUnits: string;
  success: boolean;
}

export type TxStatus =
  /** Not in mempool or chain. */
  | { state: 'unknown' }
  /** Seen, not yet included. */
  | { state: 'pending' }
  | { state: 'included'; block: BlockRef; success: boolean; feePaidBaseUnits: string }
  /** Previously included, now absent (reorg). */
  | { state: 'dropped' };

export interface FeeEstimate {
  /** EVM (EIP-1559): all base-unit strings. */
  evm?: { baseFee: string; priorityP50: string; priorityP90: string; suggestedMaxFee: string };
  /** TRON. */
  tron?: { energyPriceSun: number; bandwidthPriceSun: number; estEnergyForTrc20: number | null };
}

export type TransferIntent =
  | { kind: 'native'; to: string; amountBaseUnits: string }
  | { kind: 'erc20' | 'trc20'; contract: string; to: string; amountBaseUnits: string };

export interface UnsignedTx {
  family: ChainFamily;
  /** EVM: fully-typed EIP-1559 fields, nonce and fee fields left null — signer fills (see §9). */
  evm?: { to: string; data: string; value: string; gasLimit: string; chainId: number };
  /** TRON: raw_data built node-side (carries ref_block_bytes/hash + expiration); signer re-validates (see §9.8). */
  tron?: { rawDataHex: string; txID: string; expiresAt: number; feeLimitSun: number };
}

export interface BroadcastResult {
  accepted: boolean;
  txHash: string;
  providerError?: string;
}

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
  /** EVM only; TRON throws. */
  getTransactionCount(addr: string, at: 'latest' | 'pending'): Promise<number>;
  feeEstimate(): Promise<FeeEstimate>;
  buildTransfer(i: TransferIntent, opts?: { feeLimitSun?: number }): Promise<UnsignedTx>;
  broadcast(signed: {
    family: ChainFamily;
    rawHex: string;
    txHash: string;
  }): Promise<BroadcastResult>;
}

// ── Additions (not part of the frozen text) ──────────────────────────────────

export const FINALITY_TAGS = [
  'latest',
  'safe',
  'finalized',
] as const satisfies readonly FinalityTag[];
export const ASSET_KINDS = ['native', 'erc20', 'trc20'] as const satisfies readonly AssetKind[];

/** An integer amount in base units, as the interface carries it: no sign, no leading zeros, no decimals. */
export function isBaseUnitString(value: string): boolean {
  return /^(0|[1-9][0-9]*)$/.test(value);
}

/**
 * The pool verifies each vendor's chain id at init (02-lld §1.3). The frozen
 * interface has no method for it, so implementations also provide this.
 */
export interface ChainIdProbe {
  getChainId(): Promise<bigint>;
}
