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
    expect(limited.score()).toBe(errors.score() === null ? null : 0); // 429s count as failures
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

  it('the score is the worst factor: a dead vendor fails over on errors alone (verifier V1)', () => {
    const dead = new HealthTracker(new ManualClock(0));
    for (let i = 0; i < 10; i += 1) dead.record({ ok: false, rateLimited: false, latencyMs: 1 }); // fast errors
    expect(dead.score()).toBe(0);
    const limited = new HealthTracker(new ManualClock(0));
    for (let i = 0; i < 10; i += 1) limited.record({ ok: false, rateLimited: true, latencyMs: 1 });
    expect(limited.score()).toBe(0);
    const stuck = new HealthTracker(new ManualClock(0));
    stuck.record(ok);
    stuck.recordHead(50); // fast, error-free, but its head is far behind
    expect(stuck.score()).toBe(0);
    const slow = new HealthTracker(new ManualClock(0));
    for (let i = 0; i < 10; i += 1) slow.record({ ...ok, latencyMs: 60_000 });
    expect(slow.score()).toBe(0.5); // latency alone degrades but never fails over
    const someErrors = new HealthTracker(new ManualClock(0));
    for (let i = 0; i < 20; i += 1) someErrors.record({ ...ok, ok: i !== 0 }); // 5 % < 20 %
    expect(someErrors.score()).toBeCloseTo(0.75, 10);
  });

  it('non-finite inputs are the worst case, never NaN; a backwards clock does not break it', () => {
    const clock = new ManualClock(100_000);
    const h = new HealthTracker(clock);
    h.record({ ok: true, rateLimited: false, latencyMs: Number.NaN });
    h.recordHead(Number.POSITIVE_INFINITY);
    expect(Number.isNaN(h.score())).toBe(false);
    const back = new HealthTracker(new ManualClock(100_000_000));
    back.recordHead(1);
    (back as unknown as { clock: ManualClock }).clock = new ManualClock(0); // jump back ~28 h
    back.recordHead(2);
    expect(Number.isNaN(back.score() ?? 0)).toBe(false);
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
