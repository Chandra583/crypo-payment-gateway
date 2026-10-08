/**
 * The canonical payment state machine — charter §2.7 names verbatim (RULES.md
 * §2.13); numeric codes, terminal set and status↔event mapping per DESIGN
 * II.2.3 / 03-lld §2.1 (frozen); topology per 02-lld §4.2/§4.4, 03-lld §2.1
 * and the GD-60 operator ruling of 2026-10-08. Diagram: docs/flow/payment-lifecycle.md.
 *
 * `status_label` values are the GD-61 DRAFT default (no canonical table exists
 * in docs/design): only "Confirmed" and "Underpaid — awaiting top-up" are
 * design-sourced. They are not a contract until GD-61 closes.
 */
import type { ChainFamily } from './chains.js';
import type { WebhookEvent } from './events.js';

export const PAYMENT_STATES = [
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
] as const;

export type PaymentState = (typeof PAYMENT_STATES)[number];

export interface PaymentStatusInfo {
  readonly code: number;
  /** GD-61 draft — see module header. */
  readonly label: string;
  /** Webhook emitted on entry; `null` = no webhook (visible via GET + SSE). */
  readonly event: WebhookEvent | null;
  readonly terminal: boolean;
}

export const PAYMENT_STATUS: Readonly<Record<PaymentState, PaymentStatusInfo>> = {
  created: { code: 0, label: 'Created', event: 'payment.created', terminal: false },
  pending: { code: 1, label: 'Awaiting payment', event: null, terminal: false },
  detected: { code: 2, label: 'Payment detected', event: 'payment.detected', terminal: false },
  confirming: { code: 3, label: 'Confirming', event: null, terminal: false },
  confirmed: { code: 4, label: 'Confirmed', event: 'payment.confirmed', terminal: false },
  energy_provisioning: { code: 5, label: 'Provisioning energy', event: null, terminal: false },
  sweeping: { code: 6, label: 'Sweeping', event: null, terminal: false },
  // The one deliberate name asymmetry: state `settled`, event `payment.completed`.
  settled: { code: 7, label: 'Settled', event: 'payment.completed', terminal: true },
  underpaid: {
    code: 10,
    label: 'Underpaid — awaiting top-up',
    event: 'payment.underpaid',
    terminal: false,
  },
  overpaid: { code: 11, label: 'Overpaid', event: 'payment.overpaid', terminal: false },
  expired: { code: 12, label: 'Expired', event: 'payment.expired', terminal: true },
  failed: { code: 13, label: 'Failed', event: 'payment.failed', terminal: true },
};

/** Never assigned, never reused (II.2.3; intent unstated — GD-60(iv)). */
export const RESERVED_PAYMENT_STATUS_CODES = [8, 9] as const;

/** `expiry_reason` literals (charter §2.7; the retired `'timeout'` is gone). */
export const EXPIRY_REASONS = ['window_elapsed', 'canceled'] as const;
export type ExpiryReason = (typeof EXPIRY_REASONS)[number];

const STATE_BY_CODE: ReadonlyMap<number, PaymentState> = new Map(
  PAYMENT_STATES.map((s) => [PAYMENT_STATUS[s].code, s]),
);

export function isPaymentState(value: string): value is PaymentState {
  return (PAYMENT_STATES as readonly string[]).includes(value);
}

export function paymentStateFromCode(code: number): PaymentState | undefined {
  return STATE_BY_CODE.get(code);
}

export function isTerminalPaymentState(state: PaymentState): boolean {
  return PAYMENT_STATUS[state].terminal;
}

/**
 * - `forward`: the happy path.
 * - `branch`: amount-policy classification into `underpaid`/`overpaid`.
 * - `resolve`: leaving a branch state (top-up, `accept_partial`, `write_off`, continuation).
 * - `expire`: window elapsed or cancel (`created|pending` only).
 * - `reorg_revert`: the only three permitted reverts (RULES.md §3.3).
 */
export type PaymentTransitionKind = 'forward' | 'branch' | 'resolve' | 'expire' | 'reorg_revert';

export interface PaymentTransition {
  readonly from: PaymentState;
  readonly to: PaymentState;
  readonly kind: PaymentTransitionKind;
  /** Chain families on which the edge is legal. */
  readonly families: readonly ChainFamily[];
}

const ALL: readonly ChainFamily[] = ['evm', 'tron'];
const EVM: readonly ChainFamily[] = ['evm'];
const TRON: readonly ChainFamily[] = ['tron'];

/**
 * The complete legal edge set. Anything not listed is illegal — including
 * self-loops (a CAS on `(payment_id, state)` that finds the target state
 * already set is a no-op, not a transition).
 *
 * GD-60 rulings encoded here (operator, 2026-10-08):
 *  (i)   `sweeping → failed` is ABSENT — a stalled sweep parks in
 *        `sw_failed_operator` and the payment stays `sweeping` (02-lld §6.2
 *        note 3; RULES.md §3.14 / I-9).
 *  (ii)  `overpaid` is entered from `confirming` only (02-lld §4.2/§4.3).
 *  (iii) On TRON every entry into the sweep — from `confirmed` and from the
 *        branch re-entries — goes through `energy_provisioning`.
 */
export const PAYMENT_TRANSITIONS: readonly PaymentTransition[] = [
  { from: 'created', to: 'pending', kind: 'forward', families: ALL },
  { from: 'pending', to: 'detected', kind: 'forward', families: ALL },
  { from: 'detected', to: 'confirming', kind: 'forward', families: ALL },
  { from: 'confirming', to: 'confirmed', kind: 'forward', families: ALL },
  { from: 'confirmed', to: 'sweeping', kind: 'forward', families: EVM },
  { from: 'confirmed', to: 'energy_provisioning', kind: 'forward', families: TRON },
  { from: 'energy_provisioning', to: 'sweeping', kind: 'forward', families: TRON },
  { from: 'sweeping', to: 'settled', kind: 'forward', families: ALL },

  { from: 'confirming', to: 'underpaid', kind: 'branch', families: ALL },
  { from: 'confirming', to: 'overpaid', kind: 'branch', families: ALL },

  { from: 'underpaid', to: 'confirming', kind: 'resolve', families: ALL },
  { from: 'underpaid', to: 'failed', kind: 'resolve', families: ALL },
  { from: 'underpaid', to: 'sweeping', kind: 'resolve', families: EVM },
  { from: 'underpaid', to: 'energy_provisioning', kind: 'resolve', families: TRON },
  { from: 'overpaid', to: 'sweeping', kind: 'resolve', families: EVM },
  { from: 'overpaid', to: 'energy_provisioning', kind: 'resolve', families: TRON },

  { from: 'created', to: 'expired', kind: 'expire', families: ALL },
  { from: 'pending', to: 'expired', kind: 'expire', families: ALL },

  { from: 'detected', to: 'pending', kind: 'reorg_revert', families: ALL },
  { from: 'confirming', to: 'detected', kind: 'reorg_revert', families: ALL },
  { from: 'confirming', to: 'pending', kind: 'reorg_revert', families: ALL },
];

export function findPaymentTransition(
  from: PaymentState,
  to: PaymentState,
  family: ChainFamily,
): PaymentTransition | undefined {
  return PAYMENT_TRANSITIONS.find(
    (t) => t.from === from && t.to === to && t.families.includes(family),
  );
}

export function isLegalPaymentTransition(
  from: PaymentState,
  to: PaymentState,
  family: ChainFamily,
): boolean {
  return findPaymentTransition(from, to, family) !== undefined;
}

export function nextPaymentStates(from: PaymentState, family: ChainFamily): PaymentState[] {
  return PAYMENT_TRANSITIONS.filter((t) => t.from === from && t.families.includes(family)).map(
    (t) => t.to,
  );
}
