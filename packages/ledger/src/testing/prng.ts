/**
 * A small seeded generator for the property tests (operator decision
 * 2026-10-14: no new test dependency). mulberry32: fast, deterministic, good
 * enough for test inputs, never for anything secret. Every property test
 * prints its seed; set LEDGER_PROPERTY_SEED to replay a failure.
 */
export function seedFromEnv(): number {
  const fixed = process.env['LEDGER_PROPERTY_SEED'];
  if (fixed !== undefined && /^[0-9]+$/.test(fixed)) return Number(fixed) >>> 0;
  return (Date.now() ^ 0x5eed1e5) >>> 0;
}

export interface Prng {
  /** A uniform integer in [0, max). */
  int(max: number): number;
  /** A uniform-ish bigint in [0, max). */
  bigint(max: bigint): bigint;
  pick<T>(items: readonly T[]): T;
}

export function prng(seed: number): Prng {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (max: number): number => Math.floor(next() * max);
  return {
    int,
    bigint(max: bigint): bigint {
      if (max <= 0n) return 0n;
      let r = 0n;
      for (let i = 0; i < 5; i += 1) r = (r << 32n) + BigInt(int(4294967296));
      return r % max;
    },
    pick<T>(items: readonly T[]): T {
      const item = items[int(items.length)];
      if (item === undefined) throw new RangeError('pick from an empty list');
      return item;
    },
  };
}
