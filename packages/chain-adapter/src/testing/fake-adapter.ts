/**
 * A `ChainAdapter` over a `FakeChain`, for both families, behaving as the
 * frozen interface and its notes pin (02-lld §1.2):
 * - TRON has no 'safe' tag: it aliases 'finalized'; `getTransactionCount`
 *   rejects with `UnsupportedOnChain`.
 * - A tag the "vendor" lacks is synthesised as head − depth and reported to
 *   `onSynthetic` (the adapter's metrics hook).
 * - Logs come back ordered by (block, logIndex) (RULES.md §3.18).
 * - Addresses are emitted in normal form (EVM lower-case, GD-10 Q4 / GD-87).
 *
 * Faults (errors, 429s, timeouts, latency, head lag) come from a `FaultPlan`.
 * `buildTransfer` and `broadcast` are deterministic stand-ins: nothing is
 * signed, and a broadcast the fake cannot decode is mined as a no-op.
 */
import { createHash } from 'node:crypto';
import type { ChainFamily, ChainKey } from '@gateway/shared';
import { BlockNotFound, InvalidQuery, UnsupportedOnChain } from '../errors.js';
import type { Clock } from '../pool/clock.js';
import type {
  BlockRef,
  BroadcastResult,
  ChainAdapter,
  ChainIdProbe,
  FeeEstimate,
  FinalityTag,
  LogQuery,
  NativeTx,
  TransferIntent,
  TransferLog,
  TxStatus,
  UnsignedTx,
} from '../types.js';
import type { FakeChain } from './fake-chain.js';
import { FaultPlan } from './faults.js';
import { ManualClock } from './manual-clock.js';

/**
 * The fake's Transfer topic0: a marker, NOT the real keccak hash (that comes
 * from configuration with the real implementations). Built at run time.
 */
export const FAKE_TRANSFER_TOPIC0 = `0x${'fe'.repeat(32)}`;

export interface FakeAdapterOptions {
  vendorId?: string;
  clock?: Clock & { advance?(ms: number): void };
  faults?: FaultPlan;
  transferTopic0?: string;
  /** Tags this "vendor" serves natively; defaults: EVM all three, TRON latest + finalized. */
  nativeTags?: FinalityTag[];
  topicArrayMax?: number;
  /** Depth used to synthesise a missing tag below head. */
  syntheticDepth?: { safe: bigint; finalized: bigint };
  onSynthetic?: (tag: FinalityTag) => void;
  /** Report a different chain id (misconfiguration fixtures). */
  chainIdOverride?: bigint;
}

export class FakeChainAdapter implements ChainAdapter, ChainIdProbe {
  readonly chain: ChainKey;
  readonly family: ChainFamily;
  readonly caps: { nativeTags: FinalityTag[]; traces: boolean; topicArrayMax: number };
  readonly vendorId: string;
  readonly faults: FaultPlan;
  readonly calls = new Map<string, number>();
  private readonly clock: Clock & { advance?(ms: number): void };
  private readonly topic0: string;
  private readonly syntheticDepth: { safe: bigint; finalized: bigint };
  private readonly onSynthetic: ((tag: FinalityTag) => void) | undefined;
  private readonly chainIdOverride: bigint | undefined;

  constructor(
    readonly fake: FakeChain,
    options: FakeAdapterOptions = {},
  ) {
    this.chain = fake.chain;
    this.family = fake.family;
    this.vendorId = options.vendorId ?? 'fake';
    this.clock = options.clock ?? new ManualClock();
    this.faults = options.faults ?? new FaultPlan();
    this.topic0 = (options.transferTopic0 ?? FAKE_TRANSFER_TOPIC0).toLowerCase();
    const defaultTags: FinalityTag[] =
      this.family === 'tron' ? ['latest', 'finalized'] : ['latest', 'safe', 'finalized'];
    // TRON never lists 'safe': it is an alias, not a tag (02-lld §1.1).
    const tags = options.nativeTags ?? defaultTags;
    this.caps = {
      nativeTags: this.family === 'tron' ? tags.filter((t) => t !== 'safe') : [...tags],
      traces: false,
      topicArrayMax: options.topicArrayMax ?? 200,
    };
    this.syntheticDepth = options.syntheticDepth ?? { safe: 3n, finalized: 12n };
    this.onSynthetic = options.onSynthetic;
    this.chainIdOverride = options.chainIdOverride;
  }

  async getChainId(): Promise<bigint> {
    await this.gate('getChainId');
    return this.chainIdOverride ?? this.fake.numericChainId;
  }

  async getBlockRef(at: FinalityTag | bigint): Promise<BlockRef> {
    await this.gate('getBlockRef');
    return this.blockAt(at);
  }

  async getBlockWithTxs(n: bigint): Promise<{ ref: BlockRef; txs: NativeTx[] }> {
    await this.gate('getBlockWithTxs');
    const ref = this.blockAt(n);
    return { ref, txs: this.fake.nativeTxs(n) };
  }

  async getLogsRange(q: LogQuery): Promise<TransferLog[]> {
    await this.gate('getLogsRange');
    if (q.fromBlock > q.toBlock)
      throw new InvalidQuery(`fromBlock ${q.fromBlock} > toBlock ${q.toBlock}`);
    if (q.contracts.length === 0)
      throw new InvalidQuery('no contracts: an empty filter would mean every contract');
    if (q.toAddresses !== undefined && q.toAddresses.length > this.caps.topicArrayMax) {
      throw new InvalidQuery(
        `${q.toAddresses.length} topic2 addresses > topicArrayMax ${this.caps.topicArrayMax}`,
      );
    }
    if (q.toBlock > this.visibleHead()) throw new BlockNotFound(`block ${q.toBlock} is above head`);
    if (q.topic0.toLowerCase() !== this.topic0) return [];
    const contracts = new Set(q.contracts.map((c) => this.fake.addr(c)));
    const recipients =
      q.toAddresses === undefined
        ? undefined
        : new Set(q.toAddresses.map((a) => this.fake.addr(a)));
    return this.fake
      .transferLogs(q.fromBlock, q.toBlock)
      .filter(
        (l) => contracts.has(l.contract) && (recipients === undefined || recipients.has(l.to)),
      );
  }

  async getNativeBalance(addr: string, at: FinalityTag = 'latest'): Promise<bigint> {
    await this.gate('getNativeBalance');
    return this.fake.nativeBalance(addr, this.blockAt(at).number);
  }

  async getTokenBalance(
    contract: string,
    addr: string,
    at: FinalityTag = 'latest',
  ): Promise<bigint> {
    await this.gate('getTokenBalance');
    return this.fake.tokenBalance(contract, addr, this.blockAt(at).number);
  }

  async getTxStatus(txHash: string): Promise<TxStatus> {
    await this.gate('getTxStatus');
    const status = this.fake.txStatus(txHash);
    if (status.state === 'included' && status.block.number > this.visibleHead())
      return { state: 'pending' };
    return status;
  }

  async getTransactionCount(addr: string, at: 'latest' | 'pending'): Promise<number> {
    await this.gate('getTransactionCount');
    if (this.family === 'tron') throw new UnsupportedOnChain('TRON has no account nonces');
    return this.fake.sentCount(addr, at === 'pending');
  }

  async feeEstimate(): Promise<FeeEstimate> {
    await this.gate('feeEstimate');
    if (this.family === 'tron')
      return { tron: { energyPriceSun: 210, bandwidthPriceSun: 1_000, estEnergyForTrc20: 65_000 } };
    return {
      evm: {
        baseFee: '1000000000',
        priorityP50: '1000000',
        priorityP90: '2000000',
        suggestedMaxFee: '2002000000',
      },
    };
  }

  async buildTransfer(i: TransferIntent, opts?: { feeLimitSun?: number }): Promise<UnsignedTx> {
    await this.gate('buildTransfer');
    const to = this.fake.addr(i.to);
    if (this.family === 'evm') {
      const chainId = Number(this.chainIdOverride ?? this.fake.numericChainId);
      if (i.kind === 'native') {
        return {
          family: 'evm',
          evm: { to, data: '0x', value: i.amountBaseUnits, gasLimit: '21000', chainId },
        };
      }
      // transfer(address,uint256): selector + 32-byte address + 32-byte amount.
      const data = `0xa9059cbb${to.slice(2).padStart(64, '0')}${BigInt(i.amountBaseUnits).toString(16).padStart(64, '0')}`;
      return {
        family: 'evm',
        evm: { to: this.fake.addr(i.contract), data, value: '0', gasLimit: '65000', chainId },
      };
    }
    const expiresAt = this.clock.nowMs() + 10 * 60_000;
    const raw = Buffer.from(JSON.stringify({ ...i, to, expiresAt })).toString('hex');
    return {
      family: 'tron',
      tron: {
        rawDataHex: raw,
        txID: createHash('sha256').update(Buffer.from(raw, 'hex')).digest('hex'),
        expiresAt,
        feeLimitSun: opts?.feeLimitSun ?? (i.kind === 'native' ? 0 : 100_000_000),
      },
    };
  }

  async broadcast(signed: {
    family: ChainFamily;
    rawHex: string;
    txHash: string;
  }): Promise<BroadcastResult> {
    await this.gate('broadcast');
    if (signed.family !== this.family) {
      return {
        accepted: false,
        txHash: signed.txHash,
        providerError: `a ${signed.family} transaction on ${this.chain}`,
      };
    }
    // Already known (mempool or chain) is success: "already known" / "nonce too low" when the hash is found (02-lld §1.2).
    this.fake.submitOpaque(signed.txHash);
    return { accepted: true, txHash: signed.txHash };
  }

  private visibleHead(): bigint {
    const lag = this.faults.headLag;
    return this.fake.head > lag ? this.fake.head - lag : 0n;
  }

  private blockAt(at: FinalityTag | bigint): BlockRef {
    const head = this.visibleHead();
    let n: bigint;
    if (typeof at === 'bigint') {
      n = at;
    } else if (at === 'latest') {
      n = head;
    } else if (this.family === 'tron' && at === 'safe') {
      n = this.tagHeight('finalized', head);
    } else {
      n = this.tagHeight(at, head);
    }
    if (n > head || n < 0n) throw new BlockNotFound(`block ${n} is outside 0..${head}`);
    const b = this.fake.block(n);
    if (b === undefined) throw new BlockNotFound(`block ${n} not found`);
    return b.ref;
  }

  private tagHeight(tag: 'safe' | 'finalized', head: bigint): bigint {
    if (this.caps.nativeTags.includes(tag)) {
      const real = tag === 'safe' ? this.fake.safe : this.fake.finalized;
      return real < head ? real : head;
    }
    this.onSynthetic?.(tag);
    const depth = this.syntheticDepth[tag];
    return head > depth ? head - depth : 0n;
  }

  private async gate(method: string): Promise<void> {
    this.calls.set(method, (this.calls.get(method) ?? 0) + 1);
    if (this.faults.latencyMs > 0) this.clock.advance?.(this.faults.latencyMs);
    const failure = this.faults.next(method);
    if (failure !== undefined) throw failure;
    await Promise.resolve();
  }
}
