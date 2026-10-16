/**
 * Per-vendor health (02-lld §1.3): over a 60 s window, (a) error rate, (b) p95
 * latency, (c) head lag against the best vendor head, (d) rate-limit (429)
 * incidence, folded into a score in [0, 1]. Errors, 429s and latency come
 * from the calls inside the window (samples age out, so a vendor recovers as
 * time passes); head lag is a time-decayed EWMA with τ = the window.
 *
 * The score is the WORST factor, not a weighted sum: a vendor that fails
 * every call, or whose head is stuck, must fall below the 0.5 failover line
 * on that alone, however fast or current its other answers look (verifier
 * finding V1, 2026-10-16: under a weighted sum a dead vendor answering
 * instantly with errors scored 0.65 and never failed over).
 *   error  = (errors incl. 429s) / calls, full at `errorRateFull`  → score 1 − f
 *   lag    = head lag, full at `headLagFullBlocks` blocks          → score 1 − f
 *   latency= p95 above the floor, full at floor + span              → score 1 − f × `latencyMaxPenalty`
 * Latency alone degrades a vendor but cannot fail it over (its maximum
 * penalty is 0.5). These numbers are defaults pending a ruling (GD-89).
 * Inputs that are not finite are treated as worst-case, never as NaN.
 */
import type { Clock } from './clock.js';

export interface HealthConfig {
  windowMs: number;
  /** Error rate (429s included) at which the score reaches 0. */
  errorRateFull: number;
  /** Head lag (blocks) at which the score reaches 0. */
  headLagFullBlocks: number;
  /** p95 latency up to this costs nothing; the latency factor is full this far above it. */
  latencyFloorMs: number;
  latencySpanMs: number;
  /** The most latency alone can take off the score. */
  latencyMaxPenalty: number;
}

export const DEFAULT_HEALTH: HealthConfig = {
  windowMs: 60_000,
  errorRateFull: 0.2,
  headLagFullBlocks: 5,
  latencyFloorMs: 500,
  latencySpanMs: 2_500,
  latencyMaxPenalty: 0.5,
};

interface CallSample {
  atMs: number;
  ok: boolean;
  rateLimited: boolean;
  latencyMs: number;
}

const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 1);

export class HealthTracker {
  private samples: CallSample[] = [];
  private lag: { value: number; atMs: number } | undefined;

  constructor(
    private readonly clock: Clock,
    private readonly config: HealthConfig = DEFAULT_HEALTH,
  ) {}

  record(sample: { ok: boolean; rateLimited: boolean; latencyMs: number }): void {
    // A latency that is not a finite, non-negative number counts as the worst case.
    const worst = this.config.latencyFloorMs + this.config.latencySpanMs;
    const latencyMs =
      Number.isFinite(sample.latencyMs) && sample.latencyMs >= 0 ? sample.latencyMs : worst;
    this.samples.push({ ...sample, latencyMs, atMs: this.clock.nowMs() });
    this.prune();
  }

  /** `lagBlocks` = best known head − this vendor's head (≥ 0). */
  recordHead(lagBlocks: number): void {
    const now = this.clock.nowMs();
    const x = Number.isFinite(lagBlocks) ? Math.max(0, lagBlocks) : this.config.headLagFullBlocks;
    if (this.lag === undefined) {
      this.lag = { value: x, atMs: now };
      return;
    }
    // A clock that moved backwards contributes no decay (never a negative weight).
    const dt = Math.max(0, now - this.lag.atMs);
    const alpha = 1 - Math.exp(-dt / this.config.windowMs);
    this.lag = {
      value: this.lag.value + alpha * (x - this.lag.value),
      atMs: Math.max(now, this.lag.atMs),
    };
  }

  /** The score in [0, 1], or null when nothing was observed in the window (never a failover target). */
  score(): number | null {
    this.prune();
    const now = this.clock.nowMs();
    const lagFresh = this.lag !== undefined && now - this.lag.atMs <= this.config.windowMs;
    if (this.samples.length === 0 && !lagFresh) return null;
    const c = this.config;
    let score = 1;
    if (this.samples.length > 0) {
      const failures = this.samples.filter((s) => !s.ok || s.rateLimited).length;
      score = Math.min(score, 1 - clamp01(failures / this.samples.length / c.errorRateFull));
      score = Math.min(
        score,
        1 - c.latencyMaxPenalty * clamp01((this.p95() - c.latencyFloorMs) / c.latencySpanMs),
      );
    }
    if (lagFresh && this.lag !== undefined) {
      score = Math.min(score, 1 - clamp01(this.lag.value / c.headLagFullBlocks));
    }
    return Math.min(1, Math.max(0, score));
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
