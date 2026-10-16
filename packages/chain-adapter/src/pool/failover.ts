/**
 * Which vendor is active (02-lld §1.3): fail over when the active vendor's
 * score is below 0.5 and the standby's is at least 0.7; return to the primary
 * only after it has held at least 0.7 for 5 minutes without a dip (hysteresis,
 * so the pool does not flap). A null score (nothing observed) is never a
 * target. Every switch bumps `epoch`, which aborts a scan in flight.
 */
export interface FailoverConfig {
  switchBelow: number;
  standbyAtLeast: number;
  recoverAtLeast: number;
  recoverHoldMs: number;
}

export const DEFAULT_FAILOVER: FailoverConfig = {
  switchBelow: 0.5,
  standbyAtLeast: 0.7,
  recoverAtLeast: 0.7,
  recoverHoldMs: 5 * 60_000,
};

export type VendorSlot = 'primary' | 'secondary';

export class FailoverPolicy {
  private activeSlot: VendorSlot = 'primary';
  private epochCount = 0;
  private primaryHealthySince: number | null = null;

  constructor(private readonly config: FailoverConfig = DEFAULT_FAILOVER) {}

  get active(): VendorSlot {
    return this.activeSlot;
  }

  get epoch(): number {
    return this.epochCount;
  }

  /** Re-evaluates; returns true when the active vendor changed. */
  evaluate(primary: number | null, secondary: number | null, nowMs: number): boolean {
    const c = this.config;
    if (this.activeSlot === 'primary') {
      if (
        primary !== null &&
        primary < c.switchBelow &&
        secondary !== null &&
        secondary >= c.standbyAtLeast
      ) {
        return this.switchTo('secondary');
      }
      return false;
    }
    // On the secondary.
    if (
      secondary !== null &&
      secondary < c.switchBelow &&
      primary !== null &&
      primary >= c.standbyAtLeast
    ) {
      return this.switchTo('primary'); // the active vendor is failing: no hold
    }
    if (primary !== null && primary >= c.recoverAtLeast) {
      this.primaryHealthySince ??= nowMs;
      if (nowMs - this.primaryHealthySince >= c.recoverHoldMs) return this.switchTo('primary');
    } else {
      this.primaryHealthySince = null;
    }
    return false;
  }

  private switchTo(slot: VendorSlot): boolean {
    this.activeSlot = slot;
    this.epochCount += 1;
    this.primaryHealthySince = null;
    return true;
  }
}
