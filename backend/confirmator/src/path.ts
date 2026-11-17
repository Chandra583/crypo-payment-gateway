/**
 * From the payment's state to the target the facts call for, along legal
 * edges only (charter §2.7; `@gateway/shared` PAYMENT_TRANSITIONS):
 *   - forward, one edge at a time (pending → detected → confirming →
 *     confirmed | overpaid), each its own CAS and, where the state has one,
 *     its own webhook;
 *   - back, in exactly one of the three reorg reverts (RULES.md §3.3).
 * A state at or past `confirmed` is never moved back: the confirmator only
 * evaluates `pending`, `detected` and `confirming` payments.
 */
import {
  findPaymentTransition,
  type ChainFamily,
  type PaymentState,
  type PaymentTransition,
} from '@gateway/shared';
import type { Target } from './classify.js';

/** The states the confirmator moves a payment out of. */
export const LIVE_STATES = ['pending', 'detected', 'confirming'] as const;
export type LiveState = (typeof LIVE_STATES)[number];

const RANK: Readonly<Record<Target, number>> = {
  pending: 0,
  detected: 1,
  confirming: 2,
  confirmed: 3,
  overpaid: 3,
};

const FORWARD: readonly Target[] = ['pending', 'detected', 'confirming'];

export class IllegalTransition extends Error {
  readonly code = 'illegal_transition';
}

export function isLiveState(state: string): state is LiveState {
  return (LIVE_STATES as readonly string[]).includes(state);
}

/** The edges to take, in order; empty when the payment is already where it belongs. */
export function pathTo(
  from: LiveState,
  target: Target,
  family: ChainFamily,
): readonly PaymentTransition[] {
  if (from === target) return [];
  const states: PaymentState[] =
    RANK[target] > RANK[from] ? [...FORWARD.slice(RANK[from] + 1, RANK[target]), target] : [target];
  const edges: PaymentTransition[] = [];
  let at: PaymentState = from;
  for (const to of states) {
    const edge = findPaymentTransition(at, to, family);
    if (edge === undefined) throw new IllegalTransition(`${at} → ${to} is not a legal edge`);
    edges.push(edge);
    at = to;
  }
  return edges;
}
