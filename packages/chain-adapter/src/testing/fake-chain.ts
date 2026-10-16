/**
 * A deterministic in-memory chain for tests (RULES.md §8.7 chain simulation):
 * blocks linked by hash, a mempool, a finalized height that never moves
 * backwards (§3.15) and a safe height that follows the canonical branch (a
 * reorg may lower it), token Transfer logs with block-level indexes, native
 * transfers, and reorgs. Balances are replayed from the canonical branch, so
 * they are correct after any reorg by construction.
 *
 * Addresses are kept in normal form: EVM lower-case, TRON base58. Hashes are
 * SHA-256 over the block or transaction contents, computed at run time.
 */
import { createHash } from 'node:crypto';
import { CHAIN_FAMILY, type ChainFamily, type ChainKey } from '@gateway/shared';
import { normaliseEvmAddress } from '../evm-address.js';
import { normaliseTronAddress } from '../tron-address.js';
import type { BlockRef, NativeTx, TransferLog, TxStatus } from '../types.js';

export interface FakeTx {
  readonly hash: string;
  readonly kind: 'native' | 'token' | 'opaque';
  readonly from: string;
  readonly to: string;
  readonly amount: bigint;
  readonly contract: string | null;
  /** What the sender asked for; mining may still fail it (insufficient balance). */
  readonly wantSuccess: boolean;
}

interface Included {
  readonly tx: FakeTx;
  readonly success: boolean;
  readonly fee: bigint;
  /** Block-level log index, for a successful token transfer. */
  readonly logIndex: number | null;
}

interface FakeBlock {
  readonly ref: BlockRef;
  readonly txs: readonly Included[];
}

export interface FakeChainOptions {
  chain: ChainKey;
  numericChainId: bigint;
  /** Distinguishes branches (and chains cloned to play two vendors). */
  branchSalt?: string;
  genesisTimestampSec?: number;
  blockTimeSec?: number;
  /** When set, mining moves safe/finalized to head − lag. */
  autoLag?: { safe: bigint; finalized: bigint };
  /** Starting balances: `native[addr]`, `tokens[contract][addr]`. */
  genesis?: { native?: Record<string, bigint>; tokens?: Record<string, Record<string, bigint>> };
}

const EVM_FEE = 21_000n * 1_000_000_000n;
const TRON_FEE = 1_000_000n;

export class FakeChain {
  readonly chain: ChainKey;
  readonly family: ChainFamily;
  readonly numericChainId: bigint;
  private salt: string;
  private readonly blockTimeSec: number;
  private readonly autoLag: { safe: bigint; finalized: bigint } | undefined;
  private readonly genesisNative = new Map<string, bigint>();
  private readonly genesisTokens = new Map<string, Map<string, bigint>>();
  private blocks: FakeBlock[] = [];
  private mempool: FakeTx[] = [];
  private readonly dropped = new Set<string>();
  private safeN = 0n;
  private finalizedN = 0n;
  private txCounter = 0;

  constructor(options: FakeChainOptions) {
    this.chain = options.chain;
    this.family = CHAIN_FAMILY[options.chain];
    this.numericChainId = options.numericChainId;
    this.salt = options.branchSalt ?? 'main';
    this.blockTimeSec = options.blockTimeSec ?? 2;
    this.autoLag = options.autoLag;
    for (const [addr, value] of Object.entries(options.genesis?.native ?? {})) {
      this.genesisNative.set(this.addr(addr), value);
    }
    for (const [contract, holders] of Object.entries(options.genesis?.tokens ?? {})) {
      const m = new Map<string, bigint>();
      for (const [addr, value] of Object.entries(holders)) m.set(this.addr(addr), value);
      this.genesisTokens.set(this.addr(contract), m);
    }
    const genesis: BlockRef = Object.freeze({
      number: 0n,
      hash: this.hash(`block:0:${this.salt}`),
      parentHash: this.hash('genesis-parent'),
      timestamp: options.genesisTimestampSec ?? 1_767_225_600,
    });
    // Blocks and refs are frozen: a clone shares them, so nothing may mutate one (verifier).
    this.blocks.push(Object.freeze({ ref: genesis, txs: Object.freeze([]) }));
  }

  /** The address in this chain's normal form (EVM lower-case; TRON base58, validated). */
  addr(value: string): string {
    return this.family === 'evm' ? normaliseEvmAddress(value) : normaliseTronAddress(value);
  }

  get head(): bigint {
    return BigInt(this.blocks.length - 1);
  }

  get safe(): bigint {
    return this.safeN;
  }

  get finalized(): bigint {
    return this.finalizedN;
  }

  block(n: bigint): { ref: BlockRef; txs: readonly Included[] } | undefined {
    if (n < 0n || n > this.head) return undefined;
    return this.blocks[Number(n)];
  }

  submitNative(t: { from: string; to: string; amount: bigint; success?: boolean }): string {
    return this.enqueue('native', t.from, t.to, t.amount, null, t.success ?? true);
  }

  submitTokenTransfer(t: {
    contract: string;
    from: string;
    to: string;
    amount: bigint;
    success?: boolean;
  }): string {
    return this.enqueue('token', t.from, t.to, t.amount, this.addr(t.contract), t.success ?? true);
  }

  /** A broadcast the fake cannot decode: it is mined as a no-op transaction. */
  submitOpaque(hash: string): string {
    if (this.find(hash) === undefined) {
      this.mempool.push({
        hash,
        kind: 'opaque',
        from: '',
        to: '',
        amount: 0n,
        contract: null,
        wantSuccess: true,
      });
      this.dropped.delete(hash);
    }
    return hash;
  }

  isKnown(hash: string): boolean {
    return this.find(hash) !== undefined;
  }

  /** Mines `n` blocks; the first includes the whole mempool. */
  mine(n = 1): BlockRef[] {
    const out: BlockRef[] = [];
    for (let i = 0; i < n; i += 1) {
      const parent = this.blocks[this.blocks.length - 1];
      if (parent === undefined) throw new Error('no parent block');
      const number = parent.ref.number + 1n;
      const included: Included[] = [];
      let logIndex = 0;
      for (const tx of this.mempool) {
        const fee = tx.kind === 'opaque' ? 0n : this.family === 'evm' ? EVM_FEE : TRON_FEE;
        const funded = this.affordable(tx, fee, included);
        const success = tx.wantSuccess && funded;
        const index = success && tx.kind === 'token' ? logIndex++ : null;
        included.push({ tx, success, fee: funded ? fee : 0n, logIndex: index });
      }
      this.mempool = [];
      const ref: BlockRef = Object.freeze({
        number,
        hash: this.hash(
          `block:${number}:${this.salt}:${parent.ref.hash}:${included.map((t) => t.tx.hash).join(',')}`,
        ),
        parentHash: parent.ref.hash,
        timestamp: parent.ref.timestamp + this.blockTimeSec,
      });
      this.blocks.push(
        Object.freeze({ ref, txs: Object.freeze(included.map((t) => Object.freeze(t))) }),
      );
      out.push(ref);
      if (this.autoLag !== undefined) {
        const lagged = (lag: bigint) => (this.head > lag ? this.head - lag : 0n);
        if (lagged(this.autoLag.safe) > this.safeN) this.safeN = lagged(this.autoLag.safe);
        if (lagged(this.autoLag.finalized) > this.finalizedN)
          this.finalizedN = lagged(this.autoLag.finalized);
      }
    }
    return out;
  }

  /** Moves the safe height (it may only rise, and never past head). */
  setSafe(n: bigint): void {
    if (n < this.safeN) throw new RangeError(`safe may not move backwards (${this.safeN} → ${n})`);
    if (n > this.head) throw new RangeError('safe may not pass head');
    if (n < this.finalizedN) throw new RangeError('safe may not be below finalized');
    this.safeN = n;
  }

  /** Moves the finalized height: monotonic (RULES.md §3.15), never past safe. */
  setFinalized(n: bigint): void {
    if (n < this.finalizedN)
      throw new RangeError(`finalized may not move backwards (${this.finalizedN} → ${n})`);
    if (n > this.safeN) throw new RangeError('finalized may not pass safe');
    this.finalizedN = n;
  }

  /**
   * Replaces the top `depth` blocks with a new branch of `newLength` blocks.
   * Orphaned transactions return to the mempool (and land in the new branch's
   * first block) unless listed in `drop`, which makes them `dropped`. A fork
   * at or below finalized is refused unless `unsafeBelowFinalized` is set
   * (vendor-divergence fixtures only).
   */
  reorg(
    depth: number,
    options: {
      newLength?: number;
      salt?: string;
      drop?: readonly string[];
      unsafeBelowFinalized?: boolean;
      /** Put orphaned transactions after the current mempool, so they land at new log indexes. */
      orphansLast?: boolean;
    } = {},
  ): { forkPoint: bigint; orphaned: string[] } {
    if (!Number.isSafeInteger(depth) || depth < 1 || BigInt(depth) > this.head) {
      throw new RangeError(`reorg depth ${depth} is outside 1..${this.head}`);
    }
    const forkPoint = this.head - BigInt(depth);
    if (forkPoint < this.finalizedN && options.unsafeBelowFinalized !== true) {
      throw new RangeError(
        `a reorg below finalized ${this.finalizedN} (fork point ${forkPoint}) is refused`,
      );
    }
    const orphanedBlocks = this.blocks.splice(Number(forkPoint) + 1);
    const orphaned = orphanedBlocks.flatMap((b) => b.txs.map((t) => t.tx));
    const drop = new Set(options.drop ?? []);
    for (const tx of orphaned) {
      if (drop.has(tx.hash)) this.dropped.add(tx.hash);
    }
    const back = orphaned.filter((t) => !drop.has(t.hash));
    this.mempool =
      options.orphansLast === true ? [...this.mempool, ...back] : [...back, ...this.mempool];
    if (this.safeN > forkPoint) this.safeN = forkPoint;
    this.salt = options.salt ?? `${this.salt}/reorg@${forkPoint}`;
    this.mine(options.newLength ?? depth);
    return { forkPoint, orphaned: orphaned.map((t) => t.hash) };
  }

  /** An independent copy (for a second vendor that can diverge). */
  clone(salt?: string): FakeChain {
    const copy = Object.create(FakeChain.prototype) as FakeChain;
    Object.assign(copy, this, {
      blocks: [...this.blocks],
      mempool: [...this.mempool],
      dropped: new Set(this.dropped),
      salt: salt ?? this.salt,
    });
    return copy;
  }

  txStatus(hash: string): TxStatus {
    for (const b of this.blocks) {
      const t = b.txs.find((x) => x.tx.hash === hash);
      if (t !== undefined)
        return {
          state: 'included',
          block: b.ref,
          success: t.success,
          feePaidBaseUnits: t.fee.toString(),
        };
    }
    if (this.mempool.some((t) => t.hash === hash)) return { state: 'pending' };
    if (this.dropped.has(hash)) return { state: 'dropped' };
    return { state: 'unknown' };
  }

  /** Native transfers of block `n` as the interface reports them. */
  nativeTxs(n: bigint): NativeTx[] {
    const b = this.block(n);
    if (b === undefined) return [];
    return b.txs
      .filter((t) => t.tx.kind === 'native')
      .map((t) => ({
        txHash: t.tx.hash,
        block: b.ref,
        from: t.tx.from,
        to: t.tx.to,
        valueBaseUnits: t.tx.amount.toString(),
        success: t.success,
      }));
  }

  /** Successful token transfers in blocks [from, to], ordered by (block, logIndex). */
  transferLogs(from: bigint, to: bigint): TransferLog[] {
    const out: TransferLog[] = [];
    for (let n = from; n <= to && n <= this.head; n += 1n) {
      const b = this.block(n);
      if (b === undefined) continue;
      for (const t of b.txs) {
        if (t.tx.kind !== 'token' || t.logIndex === null || t.tx.contract === null) continue;
        out.push({
          txHash: t.tx.hash,
          logIndex: t.logIndex,
          block: b.ref,
          contract: t.tx.contract,
          from: t.tx.from,
          to: t.tx.to,
          amountBaseUnits: t.tx.amount.toString(),
        });
      }
    }
    return out;
  }

  /** Native balance at height `n` (canonical branch). */
  nativeBalance(addr: string, n: bigint): bigint {
    const a = this.addr(addr);
    let bal = this.genesisNative.get(a) ?? 0n;
    for (let i = 1n; i <= n && i <= this.head; i += 1n) {
      for (const t of this.block(i)?.txs ?? []) {
        if (t.tx.from === a)
          bal -= t.fee + (t.success && t.tx.kind === 'native' ? t.tx.amount : 0n);
        if (t.success && t.tx.kind === 'native' && t.tx.to === a) bal += t.tx.amount;
      }
    }
    return bal;
  }

  /** Token balance at height `n` (canonical branch). */
  tokenBalance(contract: string, addr: string, n: bigint): bigint {
    const c = this.addr(contract);
    const a = this.addr(addr);
    let bal = this.genesisTokens.get(c)?.get(a) ?? 0n;
    for (let i = 1n; i <= n && i <= this.head; i += 1n) {
      for (const t of this.block(i)?.txs ?? []) {
        if (!t.success || t.tx.kind !== 'token' || t.tx.contract !== c) continue;
        if (t.tx.from === a) bal -= t.tx.amount;
        if (t.tx.to === a) bal += t.tx.amount;
      }
    }
    return bal;
  }

  /** Transactions sent from `addr`, included (and optionally pending). */
  sentCount(addr: string, includePending: boolean): number {
    const a = this.addr(addr);
    let n = 0;
    for (const b of this.blocks) n += b.txs.filter((t) => t.tx.from === a).length;
    if (includePending) n += this.mempool.filter((t) => t.from === a).length;
    return n;
  }

  /** A transaction hash in this chain's format: EVM 0x + 64 hex, TRON 64 hex. */
  hash(material: string): string {
    const hex = createHash('sha256').update(`${this.chain}|${material}`).digest('hex');
    return this.family === 'evm' ? `0x${hex}` : hex;
  }

  private enqueue(
    kind: 'native' | 'token',
    from: string,
    to: string,
    amount: bigint,
    contract: string | null,
    wantSuccess: boolean,
  ): string {
    if (amount < 0n) throw new RangeError('amounts are non-negative');
    this.txCounter += 1;
    const tx: FakeTx = {
      hash: this.hash(
        `tx:${this.txCounter}:${this.salt}:${kind}:${from}:${to}:${amount}:${contract ?? ''}`,
      ),
      kind,
      from: this.addr(from),
      to: this.addr(to),
      amount,
      contract,
      wantSuccess,
    };
    this.mempool.push(tx);
    return tx.hash;
  }

  /** Whether the sender can pay, given everything already included in this block. */
  private affordable(tx: FakeTx, fee: bigint, sameBlock: readonly Included[]): boolean {
    if (tx.kind === 'opaque') return true;
    const pendingNative = sameBlock
      .filter((t) => t.tx.from === tx.from)
      .reduce((s, t) => s + t.fee + (t.success && t.tx.kind === 'native' ? t.tx.amount : 0n), 0n);
    const native = this.nativeBalance(tx.from, this.head) - pendingNative;
    if (tx.kind === 'native') return native >= fee + tx.amount;
    if (native < fee || tx.contract === null) return false;
    const pendingToken = sameBlock
      .filter(
        (t) =>
          t.success &&
          t.tx.kind === 'token' &&
          t.tx.contract === tx.contract &&
          t.tx.from === tx.from,
      )
      .reduce((s, t) => s + t.tx.amount, 0n);
    return this.tokenBalance(tx.contract, tx.from, this.head) - pendingToken >= tx.amount;
  }

  private find(hash: string): FakeTx | undefined {
    for (const b of this.blocks) {
      const t = b.txs.find((x) => x.tx.hash === hash);
      if (t !== undefined) return t.tx;
    }
    return this.mempool.find((t) => t.hash === hash);
  }
}
