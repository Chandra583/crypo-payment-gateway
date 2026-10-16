/**
 * Per-vendor health (02-lld §1.3): over a 60 s window, (a) error rate, (b) p95
 * latency, (c) head lag against the best vendor head, (d) rate-limit (429)
 * incidence, folded into a score in [0, 1]. Error, 429 and latency come from
 * the calls inside the window (samples age out, so a vendor recovers as time
 * passes); head lag is a time-decayed EWMA with τ = the window.
 *
 * The weights and the points at which each factor counts in full are not in
 * the design: they are defaults here, to be ruled (GD-89).
 */
import type { Clock } from './clock.js';

export interface HealthConfig {
  windowMs: number;
  weights: { error: number; rateLimit: number; latency: number; headLag: number };
  /** Error rate at which the error factor counts in full. */
  errorRateFull: number;
  rateLimitRateFull: number;
  /** p95 latency up to this costs nothing; the factor is full this far above it. */
  latencyFloorMs: number;
  latencySpanMs: number;
  /** Head lag (blocks) at which the factor counts in full. */
  headLagFullBlocks: number;
}

export const DEFAULT_HEALTH: HealthConfig = {
  windowMs: 60_000,
  weights: { error: 0.35, rateLimit: 0.15, latency: 0.25, headLag: 0.25 },
  errorRateFull: 0.2,
  rateLimitRateFull: 0.2,
  latencyFloorMs: 500,
  latencySpanMs: 2_500,
  headLagFullBlocks: 5,
};

interface CallSample {
  atMs: number;
  ok: boolean;
  rateLimited: boolean;
  latencyMs: number;
}

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

export class HealthTracker {
  private samples: CallSample[] = [];
  private lag: { value: number; atMs: number } | undefined;

  constructor(
    private readonly clock: Clock,
    private readonly config: HealthConfig = DEFAULT_HEALTH,
  ) {}

  record(sample: { ok: boolean; rateLimited: boolean; latencyMs: number }): void {
    this.samples.push({ ...sample, atMs: this.clock.nowMs() });
    this.prune();
  }

  /** `lagBlocks` = best known head − this vendor's head (≥ 0). */
  recordHead(lagBlocks: number): void {
    const now = this.clock.nowMs();
    const x = Math.max(0, lagBlocks);
    if (this.lag === undefined) {
      this.lag = { value: x, atMs: now };
      return;
    }
    const alpha = 1 - Math.exp(-(now - this.lag.atMs) / this.config.windowMs);
    this.lag = { value: this.lag.value + alpha * (x - this.lag.value), atMs: now };
  }

  /** The score in [0, 1], or null when nothing was observed in the window (never a failover target). */
  score(): number | null {
    this.prune();
    const now = this.clock.nowMs();
    const lagFresh = this.lag !== undefined && now - this.lag.atMs <= this.config.windowMs;
    if (this.samples.length === 0 && !lagFresh) return null;
    const c = this.config;
    let penalty = 0;
    if (this.samples.length > 0) {
      const n = this.samples.length;
      const errors = this.samples.filter((s) => !s.ok).length;
      const limited = this.samples.filter((s) => s.rateLimited).length;
      penalty += c.weights.error * clamp01(errors / n / c.errorRateFull);
      penalty += c.weights.rateLimit * clamp01(limited / n / c.rateLimitRateFull);
      penalty += c.weights.latency * clamp01((this.p95() - c.latencyFloorMs) / c.latencySpanMs);
    }
    if (lagFresh && this.lag !== undefined) {
      penalty += c.weights.headLag * clamp01(this.lag.value / c.headLagFullBlocks);
    }
    return clamp01(1 - penalty);
  }

  private p95(): number {
    const sorted = this.samples.map((s) => s.latencyMs).sort((a, b) => a - b);
    const index = Math.min(sorted.length - 1, Math.ceil(0.95 * sorted.length) - 1);
    return sorted[Math.max(0, index)] ?? 0;
  }

  private prune(): void {
    const cutoff = this.clock.nowMs() - this.config.windowMs;
    this.samples = this.samples.filter((s) => s.atMs > cutoff);
  }
}
