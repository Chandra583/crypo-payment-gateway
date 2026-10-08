/**
 * State-machine tests (RULES.md §8.3): every legal AND illegal transition, per
 * chain family. The machine is finite (12 × 12 × 2 = 288 cases), so the legal
 * set is checked exhaustively against an independently written oracle — strictly
 * stronger than sampled property tests — and then structural invariants plus
 * seeded random walks run over the encoded table.
 */
import { describe, expect, it } from 'vitest';
import type { ChainFamily } from './chains.js';
import {
  PAYMENT_STATES,
  PAYMENT_STATUS,
  PAYMENT_TRANSITIONS,
  RESERVED_PAYMENT_STATUS_CODES,
  isLegalPaymentTransition,
  isTerminalPaymentState,
  nextPaymentStates,
  paymentStateFromCode,
  type PaymentState,
} from './payment-states.js';

const FAMILIES: readonly ChainFamily[] = ['evm', 'tron'];

// Oracle, written out by hand from docs/flow/payment-lifecycle.md + GD-60
// rulings — deliberately NOT derived from PAYMENT_TRANSITIONS.
const COMMON = [
  'created>pending',
  'pending>detected',
  'detected>confirming',
  'confirming>confirmed',
  'sweeping>settled',
  'confirming>underpaid',
  'confirming>overpaid',
  'underpaid>confirming',
  'underpaid>failed',
  'created>expired',
  'pending>expired',
  'detected>pending',
  'confirming>detected',
  'confirming>pending',
];
const ORACLE: Record<ChainFamily, ReadonlySet<string>> = {
  evm: new Set([...COMMON, 'confirmed>sweeping', 'underpaid>sweeping', 'overpaid>sweeping']),
  tron: new Set([
    ...COMMON,
    'confirmed>energy_provisioning',
    'energy_provisioning>sweeping',
    'underpaid>energy_provisioning',
    'overpaid>energy_provisioning',
  ]),
};

describe('payment states — vocabulary (charter §2.7, DESIGN II.2.3)', () => {
  it('names are the charter set, verbatim', () => {
    expect(PAYMENT_STATES).toEqual([
      'created',
      'pending',
      'detected',
      'confirming',
      'confirmed',
      'energy_provisioning',
      'sweeping',
      'settled',
      'underpaid',
      'overpaid',
      'expired',
      'failed',
    ]);
  });

  it('numeric codes are the frozen II.2.3 table', () => {
    const codes = Object.fromEntries(PAYMENT_STATES.map((s) => [s, PAYMENT_STATUS[s].code]));
    expect(codes).toEqual({
      created: 0,
      pending: 1,
      detected: 2,
      confirming: 3,
      confirmed: 4,
      energy_provisioning: 5,
      sweeping: 6,
      settled: 7,
      underpaid: 10,
      overpaid: 11,
      expired: 12,
      failed: 13,
    });
  });

  it('codes 8–9 are reserved: unassigned and not decodable', () => {
    expect(RESERVED_PAYMENT_STATUS_CODES).toEqual([8, 9]);
    for (const code of RESERVED_PAYMENT_STATUS_CODES) {
      expect(paymentStateFromCode(code)).toBeUndefined();
    }
  });

  it('code ↔ state round-trips for every state; unknown codes decode to undefined', () => {
    for (const s of PAYMENT_STATES) expect(paymentStateFromCode(PAYMENT_STATUS[s].code)).toBe(s);
    for (const bad of [-1, 14, 1.5, Number.NaN]) expect(paymentStateFromCode(bad)).toBeUndefined();
  });

  it('status ↔ event mapping is the frozen table, incl. settled → payment.completed', () => {
    const events = Object.fromEntries(PAYMENT_STATES.map((s) => [s, PAYMENT_STATUS[s].event]));
    expect(events).toEqual({
      created: 'payment.created',
      pending: null,
      detected: 'payment.detected',
      confirming: null,
      confirmed: 'payment.confirmed',
      energy_provisioning: null,
      sweeping: null,
      settled: 'payment.completed',
      underpaid: 'payment.underpaid',
      overpaid: 'payment.overpaid',
      expired: 'payment.expired',
      failed: 'payment.failed',
    });
  });

  it('terminal set is exactly settled, expired, failed', () => {
    expect(PAYMENT_STATES.filter(isTerminalPaymentState)).toEqual(['settled', 'expired', 'failed']);
  });

  it('keeps the two design-sourced labels verbatim', () => {
    expect(PAYMENT_STATUS.confirmed.label).toBe('Confirmed');
    expect(PAYMENT_STATUS.underpaid.label).toBe('Underpaid — awaiting top-up');
  });
});

describe('payment states — exhaustive legal/illegal transitions', () => {
  for (const family of FAMILIES) {
    it(`all 144 (from, to) pairs on ${family} match the oracle`, () => {
      const mismatches: string[] = [];
      for (const from of PAYMENT_STATES) {
        for (const to of PAYMENT_STATES) {
          const expected = ORACLE[family].has(`${from}>${to}`);
          if (isLegalPaymentTransition(from, to, family) !== expected) {
            mismatches.push(`${from}>${to} expected ${expected ? 'legal' : 'illegal'}`);
          }
        }
      }
      expect(mismatches).toEqual([]);
    });
  }

  it('the encoded table has no duplicate (from, to, family) edges', () => {
    const seen = new Set<string>();
    for (const t of PAYMENT_TRANSITIONS) {
      for (const f of t.families) {
        const key = `${t.from}>${t.to}@${f}`;
        expect(seen.has(key), key).toBe(false);
        seen.add(key);
      }
    }
  });
});

describe('payment states — invariants', () => {
  const allEdges = (family: ChainFamily) =>
    PAYMENT_TRANSITIONS.filter((t) => t.families.includes(family));

  it('no self-loops', () => {
    for (const t of PAYMENT_TRANSITIONS) expect(t.from).not.toBe(t.to);
  });

  it('terminal states have no exits', () => {
    for (const family of FAMILIES) {
      for (const s of PAYMENT_STATES.filter(isTerminalPaymentState)) {
        expect(nextPaymentStates(s, family)).toEqual([]);
      }
    }
  });

  it('confirmed/energy_provisioning/sweeping/settled never revert to a pre-confirmed state (I-3, RULES §3.2)', () => {
    const post = new Set<PaymentState>(['confirmed', 'energy_provisioning', 'sweeping', 'settled']);
    const pre = new Set<PaymentState>(['created', 'pending', 'detected', 'confirming']);
    for (const t of PAYMENT_TRANSITIONS) {
      if (post.has(t.from)) expect(pre.has(t.to), `${t.from}>${t.to}`).toBe(false);
    }
  });

  it('reorg reverts are exactly the three permitted (RULES §3.3)', () => {
    const reverts = PAYMENT_TRANSITIONS.filter((t) => t.kind === 'reorg_revert').map(
      (t) => `${t.from}>${t.to}`,
    );
    expect(reverts.sort()).toEqual([
      'confirming>detected',
      'confirming>pending',
      'detected>pending',
    ]);
  });

  it('settled is entered only from sweeping (I-1; settlement is confirmator-only, RULES §2.5)', () => {
    expect(PAYMENT_TRANSITIONS.filter((t) => t.to === 'settled').map((t) => t.from)).toEqual([
      'sweeping',
    ]);
  });

  it('GD-60(i): sweeping never reaches failed, on any family', () => {
    for (const family of FAMILIES) {
      expect(isLegalPaymentTransition('sweeping', 'failed', family)).toBe(false);
    }
  });

  it('GD-60(ii): overpaid is entered only from confirming', () => {
    expect(PAYMENT_TRANSITIONS.filter((t) => t.to === 'overpaid').map((t) => t.from)).toEqual([
      'confirming',
    ]);
  });

  it('GD-60(iii): on TRON, sweeping is entered only from energy_provisioning', () => {
    const sources = allEdges('tron')
      .filter((t) => t.to === 'sweeping')
      .map((t) => t.from);
    expect(sources).toEqual(['energy_provisioning']);
  });

  it('cancel/expiry leaves only created|pending', () => {
    expect(
      PAYMENT_TRANSITIONS.filter((t) => t.to === 'expired')
        .map((t) => t.from)
        .sort(),
    ).toEqual(['created', 'pending']);
  });

  for (const family of FAMILIES) {
    it(`reachability on ${family}: from created, every state but the other family's is reachable, and a terminal is always reachable`, () => {
      const reach = (start: PaymentState) => {
        const seen = new Set<PaymentState>([start]);
        const queue: PaymentState[] = [start];
        for (let s = queue.shift(); s !== undefined; s = queue.shift()) {
          for (const n of nextPaymentStates(s, family)) {
            if (!seen.has(n)) {
              seen.add(n);
              queue.push(n);
            }
          }
        }
        return seen;
      };
      const fromCreated = reach('created');
      const expected = PAYMENT_STATES.filter(
        (s) => !(family === 'evm' && s === 'energy_provisioning'),
      );
      expect([...fromCreated].sort()).toEqual([...expected].sort());
      for (const s of fromCreated) {
        expect([...reach(s)].some(isTerminalPaymentState), `${s} can reach a terminal state`).toBe(
          true,
        );
      }
    });
  }
});

describe('payment states — seeded random walks', () => {
  // mulberry32: tiny deterministic PRNG so failures reproduce from the seed.
  const prng = (seed: number) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  it('2,000 walks per family: once confirmed is reached, no pre-confirmed state ever recurs; walks end only in terminals', () => {
    const pre = new Set<PaymentState>(['created', 'pending', 'detected', 'confirming']);
    for (const family of FAMILIES) {
      const rand = prng(family === 'evm' ? 0xc0ffee : 0x7e0);
      for (let walk = 0; walk < 2000; walk++) {
        let state: PaymentState = 'created';
        let pastConfirmed = false;
        for (let step = 0; step < 200; step++) {
          const next = nextPaymentStates(state, family);
          if (next.length === 0) break;
          const to = next[Math.floor(rand() * next.length)] as PaymentState;
          expect(isLegalPaymentTransition(state, to, family)).toBe(true);
          if (to === 'confirmed') pastConfirmed = true;
          if (pastConfirmed) expect(pre.has(to), `walk ${walk}: ${state}>${to}`).toBe(false);
          state = to;
        }
        if (nextPaymentStates(state, family).length === 0) {
          expect(isTerminalPaymentState(state)).toBe(true);
        }
      }
    }
  });
});
