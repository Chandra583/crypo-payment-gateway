import type { Clock } from '../pool/clock.js';

/** A clock tests move by hand: no sleeping, fully deterministic. */
export class ManualClock implements Clock {
  constructor(private now = Date.UTC(2026, 0, 1)) {}

  nowMs(): number {
    return this.now;
  }

  advance(ms: number): void {
    if (!Number.isFinite(ms) || ms < 0) throw new RangeError('a clock only moves forward');
    this.now += ms;
  }
}
