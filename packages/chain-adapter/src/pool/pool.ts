/**
 * The RPC provider pool (02-lld §1.3): two managed vendors per chain, health
 * scored, with failover, a per-vendor CU budget, and the pinned consistency
 * guard. Pure logic over two `ChainAdapter`s and an injected clock.
 *
 * Consistency guard: a ranged scan pins one vendor for its whole call sequence
 * and never mixes vendors. A failover mid-scan aborts the range (nothing of it
 * may be committed). Before a scan runs on a vendor other than the one the
 * cursor recorded, that vendor must return the cursor's `last_scanned` block
 * with the same hash; otherwise the chain halts for the reorg procedure, and if
 * the vendors disagree about an already-finalized hash the pool latches a
 * freeze (P1) that only two acknowledgers can clear.
 */
import type { ChainFamily, ChainKey } from '@gateway/shared';
import {
  ChainFrozen,
  ChainIdMismatch,
  RangeAborted,
  ReorgSuspected,
  VendorBehind,
  VendorDivergence,
  VendorRateLimited,
} from '../errors.js';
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
import { VendorBudget, type BudgetConfig, type OpClass } from './budget.js';
import type { Clock } from './clock.js';
import {
  DEFAULT_FAILOVER,
  FailoverPolicy,
  type FailoverConfig,
  type VendorSlot,
} from './failover.js';
import { DEFAULT_HEALTH, HealthTracker, type HealthConfig } from './health.js';

export type AdapterMethod = Exclude<keyof ChainAdapter, 'chain' | 'family' | 'caps'>;

export interface PoolVendor {
  vendorId: string;
  /** Carried from config; the design orders vendors as primary/secondary and gives weight no rule yet. */
  weight: number;
  adapter: ChainAdapter & ChainIdProbe;
}

export interface ProviderPoolOptions {
  chain: ChainKey;
  /** The chain's numeric id (e.g. from the catalog); each vendor must report it. */
  expectedChainId: bigint;
  primary: PoolVendor;
  secondary: PoolVendor;
  clock: Clock;
  budget: BudgetConfig;
  /** CU cost per adapter method (vendor pricing, configured; ⚠ verify at implementation). */
  costOf: (method: AdapterMethod) => bigint;
  health?: HealthConfig;
  failover?: FailoverConfig;
}

/** What the watcher's cursor records (02-lld §2.3). */
export interface ScanCursor {
  lastScanned: { number: bigint; hash: string };
  finalized: { number: bigint; hash: string };
  /** The vendor the last range was scanned on; null before the first scan. */
  vendorPinned: string | null;
}

/** The calls a range scan may make, all on one pinned vendor. */
export interface ScanSession {
  readonly vendorId: string;
  readonly epoch: number;
  getBlockRef(at: FinalityTag | bigint): Promise<BlockRef>;
  getBlockWithTxs(n: bigint): Promise<{ ref: BlockRef; txs: NativeTx[] }>;
  getLogsRange(q: LogQuery): Promise<TransferLog[]>;
}

/** One vendor with its health and budget (internal to the pool and its metered adapters). */
export interface VendorState {
  readonly vendor: PoolVendor;
  readonly health: HealthTracker;
  readonly budget: VendorBudget;
}

export async function createProviderPool(options: ProviderPoolOptions): Promise<ProviderPool> {
  if (options.primary.vendorId === options.secondary.vendorId) {
    throw new ChainIdMismatch('the two vendors must be distinct');
  }
  for (const v of [options.primary, options.secondary]) {
    if (v.adapter.chain !== options.chain) {
      throw new ChainIdMismatch(`${v.vendorId} serves ${v.adapter.chain}, not ${options.chain}`);
    }
    const id = await v.adapter.getChainId();
    if (id !== options.expectedChainId) {
      throw new ChainIdMismatch(
        `${v.vendorId} reports chain id ${id}, expected ${options.expectedChainId} for ${options.chain}`,
      );
    }
  }
  return new ProviderPool(options);
}

export class ProviderPool {
  private readonly slots: Record<VendorSlot, VendorState>;
  private readonly policy: FailoverPolicy;
  private frozenReason: string | undefined;

  /** Use `createProviderPool`, which verifies both vendors first. */
  constructor(private readonly options: ProviderPoolOptions) {
    const make = (vendor: PoolVendor): VendorState => ({
      vendor,
      health: new HealthTracker(options.clock, options.health ?? DEFAULT_HEALTH),
      budget: new VendorBudget(options.clock, options.budget),
    });
    this.slots = { primary: make(options.primary), secondary: make(options.secondary) };
    this.policy = new FailoverPolicy(options.failover ?? DEFAULT_FAILOVER);
  }

  get chain(): ChainKey {
    return this.options.chain;
  }

  get activeVendorId(): string {
    return this.slots[this.policy.active].vendor.vendorId;
  }

  get epoch(): number {
    return this.policy.epoch;
  }

  get frozen(): boolean {
    return this.frozenReason !== undefined;
  }

  healthOf(vendorId: string): number | null {
    return this.stateOf(vendorId).health.score();
  }

  budgetOf(vendorId: string): VendorBudget {
    return this.stateOf(vendorId).budget;
  }

  /** The active vendor, every call metered (budget charged, health recorded). */
  use(op: OpClass): ChainAdapter {
    return new MeteredAdapter(this, this.slots[this.policy.active], op);
  }

  /** Reads both heads and records each vendor's lag behind the better one. */
  async pollHeads(): Promise<void> {
    const heads = await Promise.all(
      (['primary', 'secondary'] as const).map(async (slot) => {
        try {
          return await this.call(this.slots[slot], 'head', 'getBlockRef', (a) =>
            a.getBlockRef('latest'),
          );
        } catch {
          return undefined; // already recorded as an error
        }
      }),
    );
    const known = heads.filter((h): h is BlockRef => h !== undefined).map((h) => h.number);
    if (known.length === 0) return;
    const best = known.reduce((a, b) => (a > b ? a : b));
    (['primary', 'secondary'] as const).forEach((slot, i) => {
      const head = heads[i];
      if (head !== undefined) this.slots[slot].health.recordHead(Number(best - head.number));
    });
  }

  /** Re-evaluates failover; returns true when the active vendor changed (scans in flight abort). */
  tick(): boolean {
    return this.policy.evaluate(
      this.slots.primary.health.score(),
      this.slots.secondary.health.score(),
      this.options.clock.nowMs(),
    );
  }

  /**
   * Opens a scan on the active vendor, after the anchor check when the cursor
   * was last advanced on another vendor.
   */
  async openScan(cursor: ScanCursor): Promise<ScanSession> {
    if (this.frozenReason !== undefined)
      throw new ChainFrozen(`${this.chain} is frozen: ${this.frozenReason}`);
    const state = this.slots[this.policy.active];
    const epoch = this.policy.epoch;
    if (cursor.vendorPinned !== null && cursor.vendorPinned !== state.vendor.vendorId) {
      await this.anchorCheck(state, cursor);
    }
    const guard = <T>(run: () => Promise<T>): Promise<T> => {
      if (this.frozenReason !== undefined)
        throw new ChainFrozen(`${this.chain} is frozen: ${this.frozenReason}`);
      if (this.policy.epoch !== epoch) {
        throw new RangeAborted(
          `${this.chain}: failed over during the scan; nothing of this range may be committed`,
        );
      }
      return run();
    };
    return {
      vendorId: state.vendor.vendorId,
      epoch,
      getBlockRef: (at) =>
        guard(() => this.call(state, 'detection', 'getBlockRef', (a) => a.getBlockRef(at))),
      getBlockWithTxs: (n) =>
        guard(() => this.call(state, 'detection', 'getBlockWithTxs', (a) => a.getBlockWithTxs(n))),
      getLogsRange: (q) =>
        guard(() => this.call(state, 'detection', 'getLogsRange', (a) => a.getLogsRange(q))),
    };
  }

  /**
   * Runs `scan` on one pinned vendor. Returns only when the whole range ran
   * with no failover in between; the caller records `vendorId` as the
   * cursor's `vendor_pinned` in the same transaction as the events.
   */
  async scanRange<T>(
    cursor: ScanCursor,
    scan: (session: ScanSession) => Promise<T>,
  ): Promise<{ vendorId: string; result: T }> {
    const session = await this.openScan(cursor);
    const result = await scan(session);
    if (this.frozenReason !== undefined)
      throw new ChainFrozen(`${this.chain} is frozen: ${this.frozenReason}`);
    if (this.policy.epoch !== session.epoch) {
      throw new RangeAborted(
        `${this.chain}: failed over during the scan; nothing of this range may be committed`,
      );
    }
    return { vendorId: session.vendorId, result };
  }

  /** Clears a freeze; two distinct people must acknowledge it (the durable freeze lives with P2.T6.S2). */
  unfreeze(ack: { ackedBy: readonly string[] }): void {
    const people = new Set(ack.ackedBy.map((p) => p.trim()).filter((p) => p !== ''));
    if (people.size < 2) throw new RangeError('unfreezing needs two distinct acknowledgers');
    this.frozenReason = undefined;
  }

  /** Meters one call: charges the vendor's budget, times it, records the outcome in its health. */
  async call<T>(
    state: VendorState,
    op: OpClass,
    method: AdapterMethod,
    run: (a: ChainAdapter) => Promise<T>,
  ): Promise<T> {
    state.budget.charge(op, this.options.costOf(method));
    const started = this.options.clock.nowMs();
    try {
      const value = await run(state.vendor.adapter);
      state.health.record({
        ok: true,
        rateLimited: false,
        latencyMs: this.options.clock.nowMs() - started,
      });
      return value;
    } catch (error) {
      state.health.record({
        ok: false,
        rateLimited: error instanceof VendorRateLimited,
        latencyMs: this.options.clock.nowMs() - started,
      });
      throw error;
    }
  }

  private async anchorCheck(state: VendorState, cursor: ScanCursor): Promise<void> {
    const head = await this.call(state, 'detection', 'getBlockRef', (a) => a.getBlockRef('latest'));
    if (head.number < cursor.lastScanned.number) {
      throw new VendorBehind(
        `${state.vendor.vendorId} is at ${head.number}, behind last_scanned ${cursor.lastScanned.number}`,
      );
    }
    const anchor = await this.call(state, 'detection', 'getBlockRef', (a) =>
      a.getBlockRef(cursor.lastScanned.number),
    );
    if (anchor.hash === cursor.lastScanned.hash) return;
    // A different block at last_scanned: a reorg, unless the vendors disagree about finality itself.
    const other = this.slots[this.policy.active === 'primary' ? 'secondary' : 'primary'];
    const finalizedHere = await this.call(state, 'detection', 'getBlockRef', (a) =>
      a.getBlockRef(cursor.finalized.number),
    );
    let finalizedThere: BlockRef | undefined;
    try {
      finalizedThere = await this.call(other, 'detection', 'getBlockRef', (a) =>
        a.getBlockRef(cursor.finalized.number),
      );
    } catch {
      finalizedThere = undefined; // the other vendor cannot vouch; the cursor's own record decides
    }
    if (
      finalizedHere.hash !== cursor.finalized.hash ||
      (finalizedThere !== undefined && finalizedThere.hash !== cursor.finalized.hash)
    ) {
      this.frozenReason = `vendors disagree about finalized block ${cursor.finalized.number}`;
      throw new VendorDivergence(`${this.chain}: ${this.frozenReason}; chain frozen (P1)`);
    }
    throw new ReorgSuspected(
      `${state.vendor.vendorId} has a different block at last_scanned ${cursor.lastScanned.number}`,
      cursor.lastScanned.number,
      cursor.lastScanned.hash,
      anchor.hash,
    );
  }

  private stateOf(vendorId: string): VendorState {
    const state = [this.slots.primary, this.slots.secondary].find(
      (s) => s.vendor.vendorId === vendorId,
    );
    if (state === undefined) throw new RangeError(`no vendor ${vendorId} in this pool`);
    return state;
  }
}

/** A ChainAdapter whose every call goes through the pool's metering. */
class MeteredAdapter implements ChainAdapter {
  readonly chain: ChainKey;
  readonly family: ChainFamily;
  readonly caps: ChainAdapter['caps'];

  constructor(
    private readonly pool: ProviderPool,
    private readonly state: VendorState,
    private readonly op: OpClass,
  ) {
    const a = state.vendor.adapter;
    this.chain = a.chain;
    this.family = a.family;
    this.caps = a.caps;
  }

  private run<T>(
    method: AdapterMethod,
    fn: (a: ChainAdapter) => Promise<T>,
    op: OpClass = this.op,
  ): Promise<T> {
    return this.pool.call(this.state, op, method, fn);
  }

  getBlockRef(at: FinalityTag | bigint): Promise<BlockRef> {
    return this.run('getBlockRef', (a) => a.getBlockRef(at));
  }
  getBlockWithTxs(n: bigint): Promise<{ ref: BlockRef; txs: NativeTx[] }> {
    return this.run('getBlockWithTxs', (a) => a.getBlockWithTxs(n));
  }
  getLogsRange(q: LogQuery): Promise<TransferLog[]> {
    return this.run('getLogsRange', (a) => a.getLogsRange(q));
  }
  getNativeBalance(addr: string, at?: FinalityTag): Promise<bigint> {
    return this.run('getNativeBalance', (a) => a.getNativeBalance(addr, at));
  }
  getTokenBalance(contract: string, addr: string, at?: FinalityTag): Promise<bigint> {
    return this.run('getTokenBalance', (a) => a.getTokenBalance(contract, addr, at));
  }
  /** Charged as broadcast: RULES.md §3.10 needs it before any re-send. */
  getTxStatus(txHash: string): Promise<TxStatus> {
    return this.run('getTxStatus', (a) => a.getTxStatus(txHash), 'broadcast');
  }
  getTransactionCount(addr: string, at: 'latest' | 'pending'): Promise<number> {
    return this.run('getTransactionCount', (a) => a.getTransactionCount(addr, at), 'broadcast');
  }
  feeEstimate(): Promise<FeeEstimate> {
    return this.run('feeEstimate', (a) => a.feeEstimate());
  }
  buildTransfer(i: TransferIntent, opts?: { feeLimitSun?: number }): Promise<UnsignedTx> {
    return this.run('buildTransfer', (a) => a.buildTransfer(i, opts));
  }
  broadcast(signed: {
    family: ChainFamily;
    rawHex: string;
    txHash: string;
  }): Promise<BroadcastResult> {
    return this.run('broadcast', (a) => a.broadcast(signed), 'broadcast');
  }
}
