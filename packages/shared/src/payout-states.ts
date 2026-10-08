/**
 * Payout states — charter §2.7 names verbatim; codes per DESIGN II.2.3 /
 * 03-lld §2.4: `created(0) → approved(1) → queued(2) → signed(3) →
 * broadcast(4) → confirming(5) → confirmed(6) | failed(9)`.
 *
 * Payouts are Phase-2. Only the vocabulary is frozen here; the transition set
 * (e.g. which states may reach `failed`) is not specified by the design and is
 * deliberately not encoded — nor is a terminal set. Codes 7–8 are unassigned and, per the GD-61 draft
 * default, treated as reserved. Labels are the GD-61 draft.
 */
import type { WebhookEvent } from './events.js';

export const PAYOUT_STATES = [
  'created',
  'approved',
  'queued',
  'signed',
  'broadcast',
  'confirming',
  'confirmed',
  'failed',
] as const;

export type PayoutState = (typeof PAYOUT_STATES)[number];

export interface PayoutStatusInfo {
  readonly code: number;
  /** GD-61 draft. */
  readonly label: string;
  readonly event: WebhookEvent | null;
}

export const PAYOUT_STATUS: Readonly<Record<PayoutState, PayoutStatusInfo>> = {
  created: { code: 0, label: 'Created', event: 'payout.created' },
  approved: { code: 1, label: 'Approved', event: null },
  queued: { code: 2, label: 'Queued', event: null },
  signed: { code: 3, label: 'Signed', event: null },
  // `payout.sent` is emitted at `broadcast` (03-lld §2.4).
  broadcast: { code: 4, label: 'Broadcast', event: 'payout.sent' },
  confirming: { code: 5, label: 'Confirming', event: null },
  confirmed: { code: 6, label: 'Confirmed', event: 'payout.confirmed' },
  failed: { code: 9, label: 'Failed', event: 'payout.failed' },
};

/** Unassigned in the design; reserved by the GD-61 draft default. */
export const RESERVED_PAYOUT_STATUS_CODES = [7, 8] as const;

const STATE_BY_CODE: ReadonlyMap<number, PayoutState> = new Map(
  PAYOUT_STATES.map((s) => [PAYOUT_STATUS[s].code, s]),
);

export function isPayoutState(value: string): value is PayoutState {
  return (PAYOUT_STATES as readonly string[]).includes(value);
}

export function payoutStateFromCode(code: number): PayoutState | undefined {
  return STATE_BY_CODE.get(code);
}
