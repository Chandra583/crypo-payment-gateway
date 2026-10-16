import { describe, expect, it } from 'vitest';
import { ManualClock } from '../testing/manual-clock.js';
import { Prng } from '../testing/prng.js';
import { HealthTracker } from './health.js';

const ok = { ok: true, rateLimited: false, latencyMs: 100 };

describe('HealthTracker (02-lld §1.3)', () => {
  it('nothing observed is null (never a failover target); all good is 1', () => {
    const clock = new ManualClock(0);
    const h = new HealthTracker(clock);
    expect(h.score()).toBeNull();
    for (let i = 0; i < 10; i += 1) h.record(ok);
    expect(h.score()).toBe(1);
  });

  it('each factor lowers the score on its own', () => {
    const make = () => new HealthTracker(new ManualClock(0));
    const errors = make();
    for (let i = 0; i < 10; i += 1) errors.record({ ...ok, ok: i % 2 === 0 });
    const limited = make();
    for (let i = 0; i < 10; i += 1)
      limited.record({ ok: false, rateLimited: true, latencyMs: 100 });
    const slow = make();
    for (let i = 0; i < 10; i += 1) slow.record({ ...ok, latencyMs: 2_000 });
    const lagging = make();
    lagging.record(ok);
    lagging.recordHead(5);
    for (const h of [errors, limited, slow, lagging]) expect(h.score()).toBeLessThan(1);
    expect(limited.score()).toBeLessThan(errors.score() ?? 1); // 429s count as errors too
  });

  it('recovers as bad samples age out of the 60 s window', () => {
    const clock = new ManualClock(0);
    const h = new HealthTracker(clock);
    for (let i = 0; i < 10; i += 1) h.record({ ...ok, ok: false });
    const bad = h.score() ?? 1;
    clock.advance(61_000);
    h.record(ok);
    expect(h.score()).toBeGreaterThan(bad);
    expect(h.score()).toBe(1);
  });

  it('default weights: half the calls failing (rate ≥ 0.2) costs the full error weight', () => {
    const h = new HealthTracker(new ManualClock(0));
    for (let i = 0; i < 10; i += 1) h.record({ ...ok, ok: i % 2 === 0 });
    expect(h.score()).toBeCloseTo(0.65, 10);
  });

  it('stays within [0, 1] over 1,000 random streams', () => {
    const prng = new Prng('health');
    for (let s = 0; s < 1_000; s += 1) {
      const clock = new ManualClock(0);
      const h = new HealthTracker(clock);
      for (let i = 0; i < 20; i += 1) {
        clock.advance(prng.int(5_000));
        h.record({
          ok: prng.int(3) > 0,
          rateLimited: prng.int(5) === 0,
          latencyMs: prng.int(5_000),
        });
        if (prng.int(4) === 0) h.recordHead(prng.int(20));
      }
      const score = h.score();
      expect(score === null || (score >= 0 && score <= 1)).toBe(true);
    }
  });
});
