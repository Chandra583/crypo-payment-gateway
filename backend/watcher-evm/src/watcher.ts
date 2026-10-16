/**
 * watcher-evm token detection, one step at a time (02-lld §2.1, §2.3, §2.7.3,
 * §4.4). A step: poll heads and re-evaluate failover; refresh the watch set
 * (at most every 60 s); scan the next range on one pinned vendor and commit
 * it (events, ring and cursor in one transaction) or, on a reorg, commit the
 * rewind; then advance the late-activation backfill by one window.
 *
 * The main scan always runs first and the backfill can never stop it: a
 * backfill that fails (a reorg it ran into, a vendor error) is recorded and
 * retried next step (verifier V1). Nothing is committed from a range unless
 * the pool confirms the whole range ran on one vendor with no failover
 * (`scanRange`), every header chains to the one before it, every log sits in
 * the header of its block, and the watch set the range was scanned with is
 * still the current one (verifier V2). The catastrophic path throws
 * `ChainHalted` and the watcher stays halted (an in-memory latch until the
 * durable freeze of P2.T6.S2, GD-91). Native-coin detection, catch-up mode
 * and the balance backstop are later slices.
 */
import {
  BlockNotFound,
  BudgetExhausted,
  ChainFrozen,
  isBaseUnitString,
  RangeAborted,
  ReorgSuspected,
  VendorBehind,
  VendorDivergence,
  VendorError,
  type BlockRef,
  type Clock,
  type ProviderPool,
  type ScanCursor,
  type ScanSession,
  type TransferLog,
} from '@gateway/chain-adapter';
import type { TransferDetectedEvent } from '@gateway/shared';
import { TOPIC_CHUNK_DEFAULT, TOPIC_CHUNKS_MAX, type WatcherConfig } from './config.js';
import type { BlockId, Cursor } from './cursor.js';
import {
  CursorConflict,
  StaleRing,
  WatchSetStale,
  type RingBlock,
  type TrackedAssetRow,
  type WatchKeys,
  type WatcherStore,
  type WatchRow,
} from './db/store.js';
import {
  cursorAdvanced,
  finalityOf,
  reorgDetected,
  transferDetected,
  type EmitContext,
} from './scan/events.js';
import { AdaptiveRange, isRangeTooLarge } from './scan/range.js';
import { ChainHalted, findForkPoint, RangeInconsistent } from './scan/reorg.js';
import { TrackedAssets, WatchSet, topicChunks, type WatchEntry } from './scan/watch-set.js';

export type StepResult =
  | { kind: 'idle' }
  | { kind: 'advanced'; from: bigint; to: bigint; newTransfers: number }
  | { kind: 'reorg'; forkPoint: bigint; affected: string[] }
  | { kind: 'backfill-only'; newTransfers: number }
  | { kind: 'aborted'; reason: string }
  | { kind: 'shrunk'; size: bigint }
  | { kind: 'behind' }
  | { kind: 'conflict'; reason: string }
  | { kind: 'watch-set-stale' }
  | { kind: 'vendor-error'; reason: string }
  | { kind: 'throttled'; retryAfterMs: number };

export interface WatcherDeps {
  readonly config: WatcherConfig;
  readonly pool: ProviderPool;
  readonly store: WatcherStore;
  readonly clock: Clock;
}

type Plan =
  | { kind: 'idle' }
  | { kind: 'reorg'; fork: RingBlock; oldTip: RingBlock; newTip: BlockRef }
  | {
      kind: 'range';
      headers: BlockRef[];
      safeTag: BlockRef;
      finalizedTag: BlockRef;
      transfers: (
        ctx: EmitContext,
        safe: bigint | null,
        finalized: bigint,
      ) => TransferDetectedEvent[];
    };

/** A newly watched address's history still to scan: [from, until], until = the cursor when it was first seen. */
interface PendingBackfill {
  readonly entry: WatchEntry;
  from: bigint;
  until: bigint;
}

type Accepted = {
  log: TransferLog;
  asset: NonNullable<ReturnType<TrackedAssets['get']>>;
  watch: WatchEntry;
};

const toRing = (b: BlockRef): RingBlock => ({
  number: b.number,
  hash: b.hash,
  parentHash: b.parentHash,
});

/** The assignment a watch-set row stands for; the store's freshness check compares the same text. */
const assignmentKey = (r: Pick<WatchRow, 'paymentId' | 'watchFromBlock'>): string =>
  `${r.paymentId ?? ''}|${r.watchFromBlock === null ? '' : r.watchFromBlock.toString()}`;

/** Errors a backfill window may hit that only mean "try again next step". */
function isRetryable(error: unknown): boolean {
  return (
    error instanceof ReorgSuspected ||
    error instanceof StaleRing ||
    error instanceof CursorConflict ||
    error instanceof RangeAborted ||
    error instanceof RangeInconsistent ||
    error instanceof VendorBehind ||
    error instanceof BlockNotFound ||
    error instanceof BudgetExhausted ||
    error instanceof VendorError
  );
}

export class Watcher {
  readonly range: AdaptiveRange;
  private watchSet: WatchSet = new WatchSet([]);
  private assets: TrackedAssets = new TrackedAssets([]);
  private watchLoadedAtMs: number | undefined;
  /** Every row of the last load (rejected ones too), for the commit-time freshness check. */
  private watchKeys: WatchKeys = { ids: [], keys: [] };
  /** Assignments seen at the last load: `${address id}|${assignmentKey}`. */
  private known = new Set<string>();
  /** Newly watched addresses whose history below the cursor is still to be scanned (§2.7.3). */
  private readonly pendingBackfill = new Map<string, PendingBackfill>();
  /** Watched addresses late activation cannot cover (no watch_from_block, or no payment): surfaced. */
  private skipped: string[] = [];
  private backfillError: string | undefined;
  private haltReason: string | undefined;

  constructor(private readonly deps: WatcherDeps) {
    if (deps.pool.chain !== deps.config.chain || deps.store.chain !== deps.config.chain)
      throw new RangeError('the pool, the store and the config must be for one chain');
    this.range = new AdaptiveRange(deps.config.rangeDefault);
  }

  get halted(): string | undefined {
    return this.haltReason;
  }

  /** Addresses the last watch-set load could not watch (surfaced for alerting). */
  get rejectedAddresses(): readonly { addressId: string; address: string }[] {
    return this.watchSet.rejected;
  }

  get pendingBackfills(): number {
    return this.pendingBackfill.size;
  }

  /** Address ids late activation cannot cover (verifier V8): no watch_from_block, or no payment. */
  get skippedBackfills(): readonly string[] {
    return this.skipped;
  }

  /** Why the last backfill window did not commit, until one does. */
  get lastBackfillError(): string | undefined {
    return this.backfillError;
  }

  async step(): Promise<StepResult> {
    if (this.haltReason !== undefined) throw new ChainHalted(this.haltReason);
    try {
      await this.deps.pool.pollHeads();
      this.deps.pool.tick();
      const load = await this.loadWatchSet();
      const cursor = (await this.deps.store.readCursor()) ?? (await this.bootstrap());
      if (load !== undefined) this.applyWatchSet(load, cursor.lastScanned.number);
      const result = await this.scanOnce(cursor);
      const backfilled = await this.backfillStep();
      if (result.kind === 'idle' && backfilled > 0)
        return { kind: 'backfill-only', newTransfers: backfilled };
      return result;
    } catch (error) {
      return this.classify(error);
    }
  }

  private classify(error: unknown): StepResult {
    if (error instanceof ChainHalted) return this.halt(error.message);
    if (error instanceof VendorDivergence || error instanceof ChainFrozen)
      return this.halt(`${error.code}: ${error.message}`);
    if (error instanceof RangeAborted) return { kind: 'aborted', reason: error.message };
    if (error instanceof RangeInconsistent) return { kind: 'aborted', reason: error.message };
    if (error instanceof VendorBehind) return { kind: 'behind' };
    // A block the vendor no longer serves mid-range (a lagging node behind its balancer): rescan.
    if (error instanceof BlockNotFound) return { kind: 'aborted', reason: error.message };
    if (error instanceof CursorConflict || error instanceof StaleRing)
      return { kind: 'conflict', reason: error.message };
    if (error instanceof WatchSetStale) {
      this.watchLoadedAtMs = undefined; // reload next step
      return { kind: 'watch-set-stale' };
    }
    if (error instanceof BudgetExhausted)
      return { kind: 'throttled', retryAfterMs: error.retryAfterMs };
    if (isRangeTooLarge(error)) {
      this.range.onTooLarge();
      return { kind: 'shrunk', size: this.range.size };
    }
    // Any other vendor failure (an error, a 429): retried next step (verifier V3).
    if (error instanceof VendorError) return { kind: 'vendor-error', reason: error.message };
    throw error;
  }

  private halt(reason: string): never {
    this.haltReason = `${this.deps.config.chain}: ${reason}`;
    throw new ChainHalted(this.haltReason);
  }

  private ctx(vendorId: string): EmitContext {
    return {
      chain: this.deps.config.chain,
      vendorId,
      observedAt: new Date(this.deps.clock.nowMs()).toISOString(),
    };
  }

  /** First start on this chain: cursor and ring at the vendor's finalized block (GD-91). */
  private async bootstrap(): Promise<Cursor> {
    const at = await this.deps.pool.use('detection').getBlockRef('finalized');
    await this.deps.store.bootstrap(toRing(at));
    const cursor = await this.deps.store.readCursor();
    if (cursor === undefined)
      throw new Error(`${this.deps.config.chain}: bootstrap wrote no cursor`);
    return cursor;
  }

  /** The watch set and tracked tokens, when a reload is due (§2.7.2: at least every 60 s). */
  private async loadWatchSet(): Promise<
    { rows: WatchRow[]; assets: TrackedAssetRow[]; at: number } | undefined
  > {
    const now = this.deps.clock.nowMs();
    if (
      this.watchLoadedAtMs !== undefined &&
      now - this.watchLoadedAtMs < this.deps.config.watchSetReloadMs
    )
      return undefined;
    const [rows, assets] = await Promise.all([
      this.deps.store.loadWatchSet(),
      this.deps.store.loadTrackedAssets(),
    ]);
    return { rows, assets, at: now };
  }

  /**
   * Installs a loaded watch set and queues late activation for assignments
   * not seen before, each up to `last` (the cursor read after the load: every
   * range committed later is scanned with the address, or refused by the
   * freshness check). Applied only once the cursor is known, so a failure in
   * between loses nothing: the load is simply repeated.
   */
  private applyWatchSet(
    load: { rows: WatchRow[]; assets: TrackedAssetRow[]; at: number },
    last: bigint,
  ): void {
    const set = new WatchSet(load.rows);
    const assets = new TrackedAssets(load.assets);
    const current = new Set<string>();
    const skipped: string[] = [];
    for (const row of load.rows) current.add(`${row.addressId}|${assignmentKey(row)}`);
    for (const entry of set.entries()) {
      const key = `${entry.addressId}|${assignmentKey(entry)}`;
      if (entry.watchFromBlock === null || entry.paymentId === null) {
        skipped.push(entry.addressId);
        continue;
      }
      if (this.known.has(key)) continue;
      // GD-70: watch_from_block is one number for every EVM chain, so it is
      // only meaningful on the chain of the address's payment.
      if (entry.paymentChain !== this.deps.config.chain) continue;
      if (entry.watchFromBlock <= last)
        this.pendingBackfill.set(entry.addressId, {
          entry,
          from: entry.watchFromBlock,
          until: last,
        });
    }
    this.watchSet = set;
    this.assets = assets;
    this.watchKeys = {
      ids: load.rows.map((r) => r.addressId),
      keys: load.rows.map(assignmentKey),
    };
    this.known = current;
    this.skipped = skipped;
    this.watchLoadedAtMs = load.at;
  }

  private scanCursor(c: Cursor): ScanCursor {
    return {
      lastScanned: { number: c.lastScanned.number, hash: c.lastScanned.hash },
      finalized: { number: c.finalized.number, hash: c.finalized.hash },
      vendorPinned: c.vendorPinned,
    };
  }

  private chunkMax(): number {
    const cap = this.deps.pool.use('detection').caps.topicArrayMax;
    return Math.max(1, Math.min(TOPIC_CHUNK_DEFAULT, cap));
  }

  // ── the main scan ──────────────────────────────────────────────────────────

  private async scanOnce(cursor: Cursor): Promise<StepResult> {
    let run: { vendorId: string; result: Plan };
    try {
      const chunkMax = this.chunkMax();
      run = await this.deps.pool.scanRange(this.scanCursor(cursor), (s) =>
        this.plan(s, cursor, chunkMax),
      );
    } catch (error) {
      // The anchor check found a new vendor that disagrees at last_scanned (above finalized).
      if (error instanceof ReorgSuspected) return this.reorgOnActiveVendor(cursor);
      throw error;
    }
    const plan = run.result;
    if (plan.kind === 'idle') return { kind: 'idle' };
    if (plan.kind === 'reorg') return this.commitReorg(cursor, plan, run.vendorId);
    return this.commitRange(cursor, plan, run.vendorId);
  }

  private async plan(s: ScanSession, cursor: Cursor, chunkMax: number): Promise<Plan> {
    const last = cursor.lastScanned.number;
    const head = await s.getBlockRef('latest');
    const safeTag = await s.getBlockRef('safe');
    const finalizedTag = await s.getBlockRef('finalized');
    // A vendor whose head is below our finalized block cannot be checked against it: it is behind.
    if (head.number < cursor.finalized.number)
      throw new VendorBehind(`head ${head.number} is below finalized ${cursor.finalized.number}`);
    // The block we hold as finalized must still be the vendor's at that height (§4.4 trigger 2).
    const ours = await s.getBlockRef(cursor.finalized.number);
    if (ours.hash !== cursor.finalized.hash)
      throw new ChainHalted(
        `finalized block ${cursor.finalized.number} diverged: ours ${cursor.finalized.hash}, vendor ${ours.hash}`,
      );
    if (head.number <= last) {
      // A reorg that keeps the chain's length leaves no block n+1 to trip the
      // parent check (§4.4 trigger 1): compare the head with what we hold at
      // the same height, so the rewind does not wait for the next block (GD-91).
      if (head.number === last && head.hash !== cursor.lastScanned.hash)
        return this.planReorg(s, cursor, head);
      return { kind: 'idle' };
    }

    const to = head.number < last + this.range.size ? head.number : last + this.range.size;
    const headers: BlockRef[] = [];
    for (let n = last + 1n; n <= to; n += 1n) {
      const b = await s.getBlockRef(n);
      if (b.number !== n) throw new RangeInconsistent(`asked for block ${n}, got ${b.number}`);
      headers.push(b);
    }
    const first = headers[0];
    if (first === undefined) return { kind: 'idle' };
    if (first.parentHash !== cursor.lastScanned.hash) return this.planReorg(s, cursor, head);
    for (let i = 1; i < headers.length; i += 1) {
      if (headers[i]?.parentHash !== headers[i - 1]?.hash)
        throw new RangeInconsistent(`block ${last + BigInt(i) + 1n} does not chain to its parent`);
    }
    await this.checkFinalizedTag(finalizedTag, cursor, headers);
    await this.checkSafeTag(safeTag, cursor, headers);

    const logs = await this.fetchLogs(s, last + 1n, to, this.watchSet.addresses(), chunkMax);
    const byNumber = new Map(headers.map((h) => [h.number, h]));
    const accepted = this.acceptLogs(
      logs,
      (log) => {
        const h = byNumber.get(log.block.number);
        if (h === undefined || h.hash !== log.block.hash)
          throw new RangeInconsistent(
            `a log in block ${log.block.number} is not on the scanned headers`,
          );
      },
      (address) => this.watchSet.get(address),
    );
    return {
      kind: 'range',
      headers,
      safeTag,
      finalizedTag,
      transfers: (ctx, safe, finalized) =>
        accepted.map(({ log, asset, watch }) =>
          transferDetected(ctx, log, asset, watch, finalityOf(log.block.number, safe, finalized)),
        ),
    };
  }

  /** Walks the ring on the scan's vendor to the fork point (§4.4). */
  private async planReorg(s: ScanSession, cursor: Cursor, head: BlockRef): Promise<Plan> {
    const last = cursor.lastScanned.number;
    const fork = await findForkPoint(
      (n) => s.getBlockRef(n),
      (n) => this.deps.store.ringBlock(n),
      last,
      cursor.finalized,
    );
    const oldTip = await this.deps.store.ringBlock(last);
    if (oldTip === undefined) throw new ChainHalted(`the reorg ring has no block ${last}`);
    return { kind: 'reorg', fork, oldTip, newTip: head };
  }

  /** A finalized tag at or below what we scanned must carry the hash we recorded (§4.4 trigger 2). */
  private async checkFinalizedTag(
    tag: BlockRef,
    cursor: Cursor,
    headers: readonly BlockRef[],
  ): Promise<void> {
    const last = cursor.lastScanned.number;
    let known: string | undefined;
    if (tag.number > last) known = headers.find((h) => h.number === tag.number)?.hash;
    else if (tag.number === cursor.finalized.number) known = cursor.finalized.hash;
    else if (tag.number > cursor.finalized.number)
      known = (await this.deps.store.ringBlock(tag.number))?.hash;
    else return; // the vendor's finalized lags ours; ours was re-checked above
    if (tag.number > last && known === undefined) return; // beyond this range: checked when scanned
    if (known === undefined)
      throw new ChainHalted(`the reorg ring has no block ${tag.number} above finalized`);
    if (known !== tag.hash)
      throw new ChainHalted(
        `the vendor's finalized block ${tag.number} (${tag.hash}) is not the one recorded (${known})`,
      );
  }

  /**
   * A safe tag inside what we know must carry the hash we hold there; safe is
   * provisional, so a mismatch only aborts the range (the parent and head
   * checks then find any reorg).
   */
  private async checkSafeTag(
    tag: BlockRef,
    cursor: Cursor,
    headers: readonly BlockRef[],
  ): Promise<void> {
    if (tag.number <= cursor.finalized.number) return;
    const known =
      tag.number > cursor.lastScanned.number
        ? headers.find((h) => h.number === tag.number)?.hash
        : (await this.deps.store.ringBlock(tag.number))?.hash;
    if (known !== undefined && known !== tag.hash)
      throw new RangeInconsistent(`the vendor's safe block ${tag.number} is not the one scanned`);
  }

  private async fetchLogs(
    s: ScanSession,
    fromBlock: bigint,
    toBlock: bigint,
    addresses: readonly string[],
    chunkMax: number,
  ): Promise<TransferLog[]> {
    const contracts = this.assets.contracts();
    if (contracts.length === 0) return [];
    const logs: TransferLog[] = [];
    for (const chunk of topicChunks(addresses, chunkMax, TOPIC_CHUNKS_MAX)) {
      const got = await s.getLogsRange({
        fromBlock,
        toBlock,
        contracts,
        topic0: this.deps.config.transferTopic0,
        ...(chunk === undefined ? {} : { toAddresses: chunk }),
      });
      for (const log of got) {
        if (log.block.number < fromBlock || log.block.number > toBlock)
          throw new RangeInconsistent(
            `a log in block ${log.block.number} outside ${fromBlock}..${toBlock}`,
          );
        logs.push(log);
      }
    }
    return logs;
  }

  /**
   * Membership and contract are re-checked locally whatever the vendor
   * filtered (§2.1). A zero amount moves no money and is not a deposit
   * (address-poisoning spam); a transfer below the address's watch_from_block
   * on its payment's chain predates the assignment (GD-91). Ordered by
   * (block, log index) (RULES.md §3.18), one per log.
   */
  private acceptLogs(
    logs: readonly TransferLog[],
    verify: (log: TransferLog) => void,
    lookup: (address: string) => WatchEntry | undefined,
    accept: (log: TransferLog, watch: WatchEntry) => boolean = () => true,
  ): Accepted[] {
    const sorted = [...logs].sort((a, b) =>
      a.block.number === b.block.number
        ? a.logIndex - b.logIndex
        : a.block.number < b.block.number
          ? -1
          : 1,
    );
    const seen = new Set<string>();
    const out: Accepted[] = [];
    for (const log of sorted) {
      verify(log);
      if (!isBaseUnitString(log.amountBaseUnits))
        throw new RangeInconsistent(
          `log ${log.txHash}:${log.logIndex} has amount ${log.amountBaseUnits}`,
        );
      const asset = this.assets.get(log.contract);
      const watch = lookup(log.to);
      if (asset === undefined || watch === undefined) continue;
      if (log.amountBaseUnits === '0') continue;
      if (
        watch.watchFromBlock !== null &&
        watch.paymentChain === this.deps.config.chain &&
        log.block.number < watch.watchFromBlock
      )
        continue;
      if (!accept(log, watch)) continue;
      const id = `${log.txHash}:${log.logIndex}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ log, asset, watch });
    }
    return out;
  }

  private async commitRange(
    cursor: Cursor,
    plan: Extract<Plan, { kind: 'range' }>,
    vendorId: string,
  ): Promise<StepResult> {
    const tip = plan.headers[plan.headers.length - 1];
    if (tip === undefined) return { kind: 'idle' };
    const to = tip.number;
    // finalized and safe never pass last_scanned (§2.3) and advance only to a
    // tag inside this range, whose hash the plan verified against the headers
    // or the ring (verifier V4): a tag beyond `to` proves nothing about the
    // blocks we scanned, so the previous values stand until the scan reaches it.
    const fTag = plan.finalizedTag;
    const finalized: BlockId =
      fTag.number <= to && fTag.number > cursor.finalized.number
        ? { number: fTag.number, hash: fTag.hash }
        : cursor.finalized;
    const safeTag = plan.safeTag.number <= to ? plan.safeTag.number : cursor.safe;
    const safe = safeTag !== null && safeTag > finalized.number ? safeTag : finalized.number;
    const next: Cursor = {
      lastScanned: { number: to, hash: tip.hash },
      safe,
      finalized,
      vendorPinned: vendorId,
    };
    const ctx = this.ctx(vendorId);
    const events = [
      ...plan.transfers(ctx, next.safe, next.finalized.number),
      cursorAdvanced(ctx, tip, next),
    ];
    const { newTransfers } = await this.deps.store.commitRange({
      prev: cursor,
      next,
      blocks: plan.headers.map(toRing),
      events,
      watchKeys: this.watchKeys,
    });
    this.range.onClean();
    return { kind: 'advanced', from: cursor.lastScanned.number + 1n, to, newTransfers };
  }

  // ── reorgs ─────────────────────────────────────────────────────────────────

  private async commitReorg(
    cursor: Cursor,
    plan: Extract<Plan, { kind: 'reorg' }>,
    vendorId: string,
  ): Promise<StepResult> {
    const ctx = this.ctx(vendorId);
    const { affected } = await this.deps.store.commitReorg({
      prev: cursor,
      fork: plan.fork,
      vendorId,
      event: (keys) => reorgDetected(ctx, plan.fork, plan.oldTip, plan.newTip, keys),
    });
    return { kind: 'reorg', forkPoint: plan.fork.number, affected };
  }

  /**
   * The pool refused to open a scan: the active vendor disagrees with our
   * last_scanned hash and agrees on finalized. Walk the ring on that vendor,
   * metered; a failover during the walk discards it.
   */
  private async reorgOnActiveVendor(cursor: Cursor): Promise<StepResult> {
    const pool = this.deps.pool;
    const epoch = pool.epoch;
    const vendorId = pool.activeVendorId;
    const adapter = pool.use('detection');
    const fork = await findForkPoint(
      (n) => adapter.getBlockRef(n),
      (n) => this.deps.store.ringBlock(n),
      cursor.lastScanned.number,
      cursor.finalized,
    );
    const head = await adapter.getBlockRef('latest');
    const oldTip = await this.deps.store.ringBlock(cursor.lastScanned.number);
    if (oldTip === undefined)
      throw new ChainHalted(`the reorg ring has no block ${cursor.lastScanned.number}`);
    if (pool.epoch !== epoch || pool.activeVendorId !== vendorId)
      return { kind: 'aborted', reason: 'failed over during the reorg walk' };
    return this.commitReorg(cursor, { kind: 'reorg', fork, oldTip, newTip: head }, vendorId);
  }

  // ── late activation (§2.7.3) ───────────────────────────────────────────────

  /**
   * One window of the backfill, after the main scan: the lowest pending
   * `from`, at most one range long, for every pending address it overlaps.
   * Each address's `from` advances as windows commit, so progress survives
   * failures and the work per step is bounded (verifier V3). A window that
   * fails for a retryable reason is recorded and retried next step; it never
   * fails the step (verifier V1). Finality comes from our verified cursor,
   * not the vendor's tags (verifier V9).
   */
  private async backfillStep(): Promise<number> {
    if (this.pendingBackfill.size === 0) return 0;
    try {
      const cursor = await this.deps.store.readCursor();
      if (cursor === undefined) return 0;
      const last = cursor.lastScanned.number;
      for (const [id, p] of this.pendingBackfill) {
        // Blocks above the cursor were rewound by a reorg: the main scan rescans them with the address.
        if (p.until > last) p.until = last;
        if (p.from > p.until) this.pendingBackfill.delete(id);
      }
      const pending = [...this.pendingBackfill.values()];
      if (pending.length === 0) return 0;
      let start = pending[0]?.from ?? 0n;
      let until = 0n;
      for (const p of pending) {
        if (p.from < start) start = p.from;
        if (p.until > until) until = p.until;
      }
      const windowEnd = start + this.range.size - 1n;
      const end = windowEnd < until ? windowEnd : until;
      const part = pending.filter((p) => p.from <= end);
      const byAddress = new Map(part.map((p) => [p.entry.address, p]));
      const chunkMax = this.chunkMax();
      const run = await this.deps.pool.scanRange(this.scanCursor(cursor), async (s) => {
        const logs = await this.fetchLogs(s, start, end, [...byAddress.keys()].sort(), chunkMax);
        return this.acceptLogs(
          logs,
          () => undefined,
          (address) => byAddress.get(address)?.entry,
          (log, watch) => {
            const p = byAddress.get(watch.address);
            return p !== undefined && log.block.number >= p.from && log.block.number <= p.until;
          },
        );
      });
      const ctx = this.ctx(run.vendorId);
      const blocks = new Map<bigint, BlockId>();
      for (const { log } of run.result)
        blocks.set(log.block.number, { number: log.block.number, hash: log.block.hash });
      const { newTransfers } = await this.deps.store.commitBackfill({
        expect: cursor.lastScanned,
        blocks: [...blocks.values()],
        events: run.result.map(({ log, asset, watch }) =>
          transferDetected(
            ctx,
            log,
            asset,
            watch,
            finalityOf(log.block.number, cursor.safe, cursor.finalized.number),
          ),
        ),
      });
      for (const p of part) {
        p.from = end + 1n;
        if (p.from > p.until) this.pendingBackfill.delete(p.entry.addressId);
      }
      this.backfillError = undefined;
      return newTransfers;
    } catch (error) {
      if (!isRetryable(error)) throw error;
      this.backfillError = error instanceof Error ? error.message : String(error);
      return 0;
    }
  }
}
