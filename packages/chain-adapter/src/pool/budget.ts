/**
 * A vendor's compute-unit budget (02-lld §1.3): a per-second throttle and a
 * daily budget split into shares (detection 70 %, sweep + broadcast 20 %,
 * reconciliation / backfill 10 %). Under 20 % of the detection share,
 * watchers stretch their poll interval ×2 and halve their ranges; under 5 % of
 * a share, only head polling and broadcasts may draw on it.
 *
 * Exact integer arithmetic: each bucket holds tokens × its period in ms, so a
 * continuous refill of `capacity × elapsedMs` never needs a fraction. Refill is
 * continuous and shares never borrow from each other (defaults, GD-89).
 * `getTxStatus` / `getTransactionCount` are charged as broadcast: RULES.md
 * §3.10 requires them before any re-send, so they must survive the 5 % floor.
 */
import { BudgetExhausted } from '../errors.js';
import type { Clock } from './clock.js';

export type OpClass = 'head' | 'detection' | 'broadcast' | 'sweep' | 'reconciliation';
export type BudgetShare = 'detection' | 'sweepBroadcast' | 'reconciliation';

export interface BudgetConfig {
  cuPerSecond: bigint;
  cuPerDay: bigint;
  /** Basis points of the daily budget; must sum to 10 000. */
  sharesBp: Record<BudgetShare, number>;
}

export const DEFAULT_SHARES_BP: Record<BudgetShare, number> = {
  detection: 7_000,
  sweepBroadcast: 2_000,
  reconciliation: 1_000,
};

const SHARE_OF: Record<OpClass, BudgetShare> = {
  head: 'detection',
  detection: 'detection',
  broadcast: 'sweepBroadcast',
  sweep: 'sweepBroadcast',
  reconciliation: 'reconciliation',
};
const ESSENTIAL: ReadonlySet<OpClass> = new Set(['head', 'broadcast']);
const SECOND_MS = 1_000n;
const DAY_MS = 86_400_000n;

class Bucket {
  private scaled: bigint;
  private lastMs: number;
  constructor(
    readonly capacity: bigint,
    private readonly periodMs: bigint,
    nowMs: number,
  ) {
    this.scaled = capacity * periodMs;
    this.lastMs = nowMs;
  }

  refill(nowMs: number): void {
    // A clock that moved backwards refills nothing and does not rewind the mark (verifier V8).
    const elapsed = BigInt(Math.max(0, Math.floor(nowMs - this.lastMs)));
    this.lastMs = Math.max(this.lastMs, nowMs);
    const full = this.capacity * this.periodMs;
    this.scaled = this.scaled + this.capacity * elapsed;
    if (this.scaled > full) this.scaled = full;
  }

  /** Remaining, in basis points of capacity. */
  remainingBp(): bigint {
    if (this.capacity === 0n) return 0n;
    return (this.scaled * 10_000n) / (this.capacity * this.periodMs);
  }

  /** Milliseconds until `cu` (scaled by the period) is available. */
  waitMsFor(cu: bigint): number {
    const need = cu * this.periodMs - this.scaled;
    if (need <= 0n) return 0;
    if (this.capacity === 0n) return Number.MAX_SAFE_INTEGER;
    return Number((need + this.capacity - 1n) / this.capacity);
  }

  /** Milliseconds until the bucket is back at `bp` basis points of capacity. */
  waitMsForBp(bp: bigint): number {
    const target = (this.capacity * this.periodMs * bp) / 10_000n;
    const need = target - this.scaled;
    if (need <= 0n) return 0;
    if (this.capacity === 0n) return Number.MAX_SAFE_INTEGER;
    return Number((need + this.capacity - 1n) / this.capacity);
  }

  take(cu: bigint): void {
    this.scaled -= cu * this.periodMs;
  }
}

export interface BudgetAdvice {
  /** 2 when the detection share is under 20 %. */
  pollIntervalMultiplier: 1 | 2;
  /** 2 when the detection share is under 20 %. */
  rangeDivisor: 1 | 2;
}

export class VendorBudget {
  private readonly perSecond: Bucket;
  private readonly shares: Record<BudgetShare, Bucket>;

  constructor(
    private readonly clock: Clock,
    config: BudgetConfig,
  ) {
    const bp = config.sharesBp;
    if (bp.detection + bp.sweepBroadcast + bp.reconciliation !== 10_000) {
      throw new RangeError('budget shares must sum to 10 000 basis points');
    }
    const now = clock.nowMs();
    const share = (b: number) => new Bucket((config.cuPerDay * BigInt(b)) / 10_000n, DAY_MS, now);
    this.perSecond = new Bucket(config.cuPerSecond, SECOND_MS, now);
    this.shares = {
      detection: share(bp.detection),
      sweepBroadcast: share(bp.sweepBroadcast),
      reconciliation: share(bp.reconciliation),
    };
  }

  /** Takes `cu` for an operation of class `op`, or throws `BudgetExhausted` (nothing is taken then). */
  charge(op: OpClass, cu: bigint): void {
    const now = this.clock.nowMs();
    this.perSecond.refill(now);
    const share = this.shares[SHARE_OF[op]];
    share.refill(now);
    if (!ESSENTIAL.has(op) && share.remainingBp() < 500n) {
      throw new BudgetExhausted(
        `the ${SHARE_OF[op]} share is under 5 %: only head polling and broadcasts draw on it`,
        share.waitMsForBp(500n),
        op,
      );
    }
    const wait = Math.max(this.perSecond.waitMsFor(cu), share.waitMsFor(cu));
    if (wait > 0) throw new BudgetExhausted(`no ${op} budget for ${cu} CU`, wait, op);
    this.perSecond.take(cu);
    share.take(cu);
  }

  /** Remaining share of the daily budget, in basis points. */
  remainingBp(share: BudgetShare): number {
    const bucket = this.shares[share];
    bucket.refill(this.clock.nowMs());
    return Number(bucket.remainingBp());
  }

  advice(): BudgetAdvice {
    const low = this.remainingBp('detection') < 2_000;
    return low
      ? { pollIntervalMultiplier: 2, rangeDivisor: 2 }
      : { pollIntervalMultiplier: 1, rangeDivisor: 1 };
  }
}
