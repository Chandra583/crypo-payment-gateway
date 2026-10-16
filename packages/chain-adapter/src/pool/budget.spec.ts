import { describe, expect, it } from 'vitest';
import { ManualClock } from '../testing/manual-clock.js';
import { DEFAULT_SHARES_BP, VendorBudget } from './budget.js';

// A high per-second allowance, so these tests exercise the daily shares alone.
const config = { cuPerSecond: 10n ** 9n, cuPerDay: 10_000n, sharesBp: DEFAULT_SHARES_BP };

describe('VendorBudget (02-lld §1.3: 70/20/10, degrade at 20 % and 5 %)', () => {
  it('splits the daily budget into shares that do not borrow from each other', () => {
    const b = new VendorBudget(new ManualClock(0), config);
    b.charge('reconciliation', 1_000n); // the whole 10 %
    expect(() => b.charge('reconciliation', 1n)).toThrow(
      expect.objectContaining({ code: 'budget_exhausted' }) as Error,
    );
    expect(() => b.charge('detection', 100n)).not.toThrow();
  });

  it('under 20 % of detection: poll ×2 and half ranges', () => {
    const b = new VendorBudget(new ManualClock(0), config);
    expect(b.advice()).toEqual({ pollIntervalMultiplier: 1, rangeDivisor: 1 });
    b.charge('detection', 5_700n); // 7 000 → 1 300 left, 18.6 %
    expect(b.advice()).toEqual({ pollIntervalMultiplier: 2, rangeDivisor: 2 });
  });

  it('under 5 %: only head polling and broadcasts may draw', () => {
    const b = new VendorBudget(new ManualClock(0), config);
    b.charge('detection', 6_700n); // 300 left of 7 000, 4.3 %
    expect(() => b.charge('detection', 1n)).toThrow(
      expect.objectContaining({ code: 'budget_exhausted' }) as Error,
    );
    expect(() => b.charge('head', 1n)).not.toThrow();
    b.charge('sweep', 1_950n); // 50 left of 2 000, 2.5 %
    expect(() => b.charge('sweep', 1n)).toThrow(
      expect.objectContaining({ code: 'budget_exhausted' }) as Error,
    );
    expect(() => b.charge('broadcast', 1n)).not.toThrow(); // RULES.md §3.10 re-polls and re-sends survive
  });

  it('the per-second throttle, with a retry hint', () => {
    const clock = new ManualClock(0);
    const b = new VendorBudget(clock, { ...config, cuPerSecond: 10n, cuPerDay: 10n ** 9n });
    b.charge('detection', 10n);
    try {
      b.charge('detection', 5n);
      expect.unreachable();
    } catch (error) {
      expect(error).toMatchObject({ code: 'budget_exhausted', retryAfterMs: 500 });
    }
    clock.advance(500);
    expect(() => b.charge('detection', 5n)).not.toThrow();
  });

  it('refills continuously over the day', () => {
    const clock = new ManualClock(0);
    const b = new VendorBudget(clock, config);
    b.charge('detection', 7_000n);
    expect(b.remainingBp('detection')).toBe(0);
    clock.advance(43_200_000); // half a day
    expect(b.remainingBp('detection')).toBe(5_000);
  });

  it('a clock that moves backwards refills nothing twice (verifier V8)', () => {
    const clock = new ManualClock(10_000_000);
    const b = new VendorBudget(clock, config);
    b.charge('detection', 7_000n);
    (clock as unknown as { now: number }).now = 0; // jump back
    expect(b.remainingBp('detection')).toBe(0);
    (clock as unknown as { now: number }).now = 10_000_000; // and forward to where it was
    expect(b.remainingBp('detection')).toBe(0);
  });

  it('shares must sum to 100 %', () => {
    expect(
      () =>
        new VendorBudget(new ManualClock(0), {
          ...config,
          sharesBp: { detection: 7_000, sweepBroadcast: 2_000, reconciliation: 999 },
        }),
    ).toThrow(RangeError);
  });
});
