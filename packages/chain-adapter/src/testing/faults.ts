/**
 * Scripted vendor misbehaviour for the fake adapter: errors, 429s, timeouts,
 * latency and head lag. Counter-based, so a test reads exactly what happens.
 */
import { VendorError, VendorRateLimited, VendorTimeout } from '../errors.js';

export type FaultKind = 'error' | 'rateLimit' | 'timeout';

interface Planned {
  remaining: number;
  kind: FaultKind;
  method: string | undefined;
}

export class FaultPlan {
  private planned: Planned[] = [];
  private every: { k: number; kind: FaultKind; count: number } | undefined;
  latencyMs = 0;
  headLag = 0n;

  /** The next `n` calls (of `method`, if given) fail with `kind`. */
  failNext(n: number, kind: FaultKind, method?: string): this {
    this.planned.push({ remaining: n, kind, method });
    return this;
  }

  /** Every `k`-th call fails with `kind`. */
  failEvery(k: number, kind: FaultKind): this {
    this.every = { k, kind, count: 0 };
    return this;
  }

  setLatencyMs(ms: number): this {
    this.latencyMs = ms;
    return this;
  }

  /** The vendor's visible head trails the real one by `blocks`. */
  setHeadLag(blocks: bigint): this {
    this.headLag = blocks;
    return this;
  }

  clear(): this {
    this.planned = [];
    this.every = undefined;
    this.latencyMs = 0;
    this.headLag = 0n;
    return this;
  }

  /** The error the next call of `method` must fail with, if any (consumes the plan). */
  next(method: string): Error | undefined {
    const plan = this.planned.find(
      (p) => p.remaining > 0 && (p.method === undefined || p.method === method),
    );
    if (plan !== undefined) {
      plan.remaining -= 1;
      return errorFor(plan.kind, method);
    }
    if (this.every !== undefined) {
      this.every.count += 1;
      if (this.every.count % this.every.k === 0) return errorFor(this.every.kind, method);
    }
    return undefined;
  }
}

function errorFor(kind: FaultKind, method: string): Error {
  if (kind === 'rateLimit') return new VendorRateLimited(`429 on ${method}`);
  if (kind === 'timeout') return new VendorTimeout(`timeout on ${method}`);
  return new VendorError(`vendor error on ${method}`);
}
