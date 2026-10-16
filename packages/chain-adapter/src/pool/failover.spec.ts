import { describe, expect, it } from 'vitest';
import { FailoverPolicy } from './failover.js';

const MIN = 60_000;

describe('FailoverPolicy (02-lld §1.3: < 0.5 and ≥ 0.7, 5-minute hysteresis)', () => {
  it('fails over only when the primary is under 0.5 AND the secondary is at least 0.7', () => {
    const p = new FailoverPolicy();
    expect(p.evaluate(0.49, 0.69, 0)).toBe(false);
    expect(p.evaluate(0.5, 0.9, 0)).toBe(false);
    expect(p.evaluate(0.49, null, 0)).toBe(false);
    expect(p.evaluate(0.49, 0.7, 0)).toBe(true);
    expect(p.active).toBe('secondary');
    expect(p.epoch).toBe(1);
  });

  it('returns to the primary only after 5 unbroken minutes at ≥ 0.7', () => {
    const p = new FailoverPolicy();
    p.evaluate(0.1, 0.9, 0);
    expect(p.evaluate(0.8, 0.9, 0)).toBe(false);
    expect(p.evaluate(0.8, 0.9, 5 * MIN - 1)).toBe(false);
    expect(p.evaluate(0.8, 0.9, 5 * MIN)).toBe(true);
    expect(p.active).toBe('primary');
    expect(p.epoch).toBe(2);
  });

  it('a dip resets the recovery timer', () => {
    const p = new FailoverPolicy();
    p.evaluate(0.1, 0.9, 0);
    p.evaluate(0.8, 0.9, 0);
    p.evaluate(0.6, 0.9, 4 * MIN);
    expect(p.evaluate(0.8, 0.9, 5 * MIN)).toBe(false);
    expect(p.evaluate(0.8, 0.9, 10 * MIN)).toBe(true);
  });

  it('leaves a failing secondary at once when the primary is good again', () => {
    const p = new FailoverPolicy();
    p.evaluate(0.1, 0.9, 0);
    expect(p.evaluate(0.75, 0.2, MIN)).toBe(true);
    expect(p.active).toBe('primary');
  });

  it('an oscillating primary causes at most one switch inside the hold', () => {
    const p = new FailoverPolicy();
    p.evaluate(0.1, 0.9, 0);
    let switches = 0;
    for (let i = 1; i <= 8; i += 1)
      if (p.evaluate(i % 2 === 0 ? 0.9 : 0.4, 0.9, i * 30_000)) switches += 1;
    expect(switches).toBe(0);
  });
});
