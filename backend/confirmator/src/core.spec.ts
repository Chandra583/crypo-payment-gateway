/**
 * The confirmator's pure core: amount classification (§4.3), the bases
 * (§4.1), the target (§4.2) and the legal path to it (charter §2.7), with
 * property tests over random credit sets and cursors.
 */
import { describe, expect, it } from 'vitest';
import { CONFIRMATION_POLICY } from '@gateway/config';
import { isLegalPaymentTransition, type PaymentState } from '@gateway/shared';
import {
  classifyAmount,
  depthOf,
  evaluate,
  meetsBasis,
  type ChainCursor,
  type Credit,
  type PaymentTerms,
  type Target,
} from './classify.js';
import { LIVE_STATES, pathTo } from './path.js';

const terms = (amountDue: bigint, under = 50, over = 100): PaymentTerms => ({
  amountDue,
  underToleranceBp: under,
  overToleranceBp: over,
});
const cursor = (lastScanned: bigint, safe: bigint | null, finalized: bigint): ChainCursor => ({
  lastScanned,
  safe,
  finalized,
});
const credit = (block: bigint, amount: bigint, key = `k${block}:${amount}`): Credit => ({
  dedupeKey: key,
  block,
  amount,
});

/** Deterministic xorshift, so a failure replays. */
function rng(seed: number): (max: number) => number {
  let x = seed >>> 0 || 1;
  return (max) => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) % max;
  };
}

describe('amount policy (§4.3)', () => {
  it('under 50 bp and over max(100 bp, dust) at their exact boundaries', () => {
    const t = terms(1_000_000n);
    expect(classifyAmount(0n, t, 1n)).toBe('none');
    expect(classifyAmount(994_999n, t, 1n)).toBe('under');
    expect(classifyAmount(995_000n, t, 1n)).toBe('paid');
    expect(classifyAmount(1_010_000n, t, 1n)).toBe('paid');
    expect(classifyAmount(1_010_001n, t, 1n)).toBe('over');
    // A dust floor above 100 bp widens the over tolerance.
    expect(classifyAmount(1_020_000n, t, 20_000n)).toBe('paid');
    expect(classifyAmount(1_020_001n, t, 20_000n)).toBe('over');
  });

  it('rounds in the payer-safe direction: ⌈Q × (1 − u)⌉', () => {
    // 999 × 0.995 = 994.005, so 994 is short and 995 is enough.
    expect(classifyAmount(994n, terms(999n), 0n)).toBe('under');
    expect(classifyAmount(995n, terms(999n), 0n)).toBe('paid');
  });

  it('zero tolerances mean exact', () => {
    expect(classifyAmount(99n, terms(100n, 0, 0), 0n)).toBe('under');
    expect(classifyAmount(100n, terms(100n, 0, 0), 0n)).toBe('paid');
    expect(classifyAmount(101n, terms(100n, 0, 0), 0n)).toBe('over');
  });

  it('refuses nonsense terms instead of guessing', () => {
    const p = CONFIRMATION_POLICY['base-sepolia'];
    const c = cursor(10n, 10n, 10n);
    expect(() => evaluate(terms(0n), [], c, p, 0n)).toThrow(RangeError);
    expect(() => evaluate(terms(10n, -1), [], c, p, 0n)).toThrow(RangeError);
    expect(() => evaluate(terms(10n, 50, 10_001), [], c, p, 0n)).toThrow(RangeError);
    expect(() => evaluate(terms(10n, 0.5), [], c, p, 0n)).toThrow(RangeError);
    expect(() => evaluate(terms(10n), [], c, p, -1n)).toThrow(RangeError);
  });
});

describe('bases (§4.1)', () => {
  it('depth counts the block itself; an unscanned block has none', () => {
    expect(depthOf(10n, cursor(10n, null, 0n))).toBe(1n);
    expect(depthOf(8n, cursor(10n, null, 0n))).toBe(3n);
    expect(depthOf(11n, cursor(10n, null, 0n))).toBe(0n);
  });

  it('safe, finalized, finalized + 32, and TRON depth ≥ 19', () => {
    const c = cursor(200n, 150n, 100n);
    expect(meetsBasis(150n, c, { tag: 'safe', belowTag: 0n, minDepth: 0n })).toBe(true);
    expect(meetsBasis(151n, c, { tag: 'safe', belowTag: 0n, minDepth: 0n })).toBe(false);
    expect(meetsBasis(100n, c, { tag: 'finalized', belowTag: 0n, minDepth: 0n })).toBe(true);
    expect(meetsBasis(101n, c, { tag: 'finalized', belowTag: 0n, minDepth: 0n })).toBe(false);
    expect(meetsBasis(68n, c, CONFIRMATION_POLICY.ethereum.highValueFinal)).toBe(true);
    expect(meetsBasis(69n, c, CONFIRMATION_POLICY.ethereum.highValueFinal)).toBe(false);
    const tron = CONFIRMATION_POLICY.tron.final;
    expect(meetsBasis(100n, cursor(118n, null, 100n), tron)).toBe(true); // depth 19
    expect(meetsBasis(100n, cursor(117n, null, 100n), tron)).toBe(false); // depth 18
  });

  it('a safe-tag chain with no safe height yet is never final', () => {
    expect(
      meetsBasis(1n, cursor(100n, null, 0n), { tag: 'safe', belowTag: 0n, minDepth: 0n }),
    ).toBe(false);
  });
});

describe('the target (§4.2) on base-sepolia (provisional 3; final = the high-value basis: finalized)', () => {
  const p = CONFIRMATION_POLICY['base-sepolia'];
  const t = terms(1_000_000n);
  const at = (credits: Credit[], c: ChainCursor) => evaluate(t, credits, c, p, 10n).target;

  it('walks pending → detected → confirming → confirmed as the cursor moves', () => {
    const one = [credit(100n, 1_000_000n)];
    expect(at([], cursor(100n, 100n, 90n))).toBe('pending');
    expect(at(one, cursor(101n, 101n, 90n))).toBe('detected'); // depth 2
    expect(at(one, cursor(102n, 102n, 90n))).toBe('confirming'); // depth 3
    expect(at(one, cursor(120n, 120n, 99n))).toBe('confirming'); // safe, not finalized
    expect(at(one, cursor(120n, 120n, 100n))).toBe('confirmed');
  });

  it('dust is not a credit; overpaid and a final partial', () => {
    expect(at([credit(100n, 10n)], cursor(200n, 200n, 200n))).toBe('pending');
    expect(at([credit(100n, 1_010_001n)], cursor(200n, 200n, 200n))).toBe('overpaid');
    expect(at([credit(100n, 994_999n)], cursor(200n, 200n, 200n))).toBe('confirming');
  });

  it('several credits: the sum counts, and every one must be final', () => {
    const two = [credit(100n, 600_000n), credit(150n, 400_000n)];
    expect(at(two, cursor(200n, 200n, 149n))).toBe('confirming');
    expect(at(two, cursor(200n, 200n, 150n))).toBe('confirmed');
  });

  it('property: confirmed/overpaid only when every counted credit is final and the amount says so', () => {
    const next = rng(20261016);
    for (let i = 0; i < 3_000; i += 1) {
      const last = BigInt(50 + next(200));
      const fin = last - BigInt(next(60));
      const safe = next(5) === 0 ? null : fin + BigInt(next(Number(last - fin) + 1));
      const credits = Array.from({ length: next(4) }, (_, k) =>
        credit(BigInt(next(Number(last) + 5)), BigInt(next(700_000)), `c${i}:${k}`),
      );
      const c = cursor(last, safe, fin);
      const e = evaluate(t, credits, c, p, 10n);
      const counted = credits.filter((x) => x.amount > 10n);
      const sum = counted.reduce((s, x) => s + x.amount, 0n);
      expect(e.received).toBe(sum);
      if (e.target === 'confirmed' || e.target === 'overpaid') {
        expect(counted.every((x) => x.block <= fin)).toBe(true);
        expect(sum >= 995_000n).toBe(true);
        expect(e.target === 'overpaid').toBe(sum > 1_010_000n);
      }
      if (counted.length === 0) expect(e.target).toBe('pending');
    }
  });
});

describe('the path (charter §2.7)', () => {
  const targets: Target[] = ['pending', 'detected', 'confirming', 'confirmed', 'overpaid'];

  it('every path from a live state is legal, contiguous and ends at the target', () => {
    for (const from of LIVE_STATES) {
      for (const target of targets) {
        const edges = pathTo(from, target, 'evm');
        let at: PaymentState = from;
        for (const e of edges) {
          expect(e.from).toBe(at);
          expect(isLegalPaymentTransition(e.from, e.to, 'evm')).toBe(true);
          at = e.to;
        }
        expect(at).toBe(target);
      }
    }
  });

  it('forward one edge at a time; back in exactly one allowed revert', () => {
    expect(pathTo('pending', 'confirmed', 'evm').map((e) => e.to)).toEqual([
      'detected',
      'confirming',
      'confirmed',
    ]);
    expect(pathTo('pending', 'overpaid', 'evm').map((e) => e.kind)).toEqual([
      'forward',
      'forward',
      'branch',
    ]);
    expect(pathTo('confirming', 'pending', 'evm')).toEqual([
      { from: 'confirming', to: 'pending', kind: 'reorg_revert', families: ['evm', 'tron'] },
    ]);
    expect(pathTo('detected', 'pending', 'evm').map((e) => e.kind)).toEqual(['reorg_revert']);
    expect(pathTo('confirming', 'confirming', 'evm')).toEqual([]);
  });
});
