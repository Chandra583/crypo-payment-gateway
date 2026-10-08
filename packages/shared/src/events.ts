/**
 * The closed webhook event catalog — charter §2.9, verbatim (RULES.md §7.1).
 * Adding a name here is a design change, not a code change.
 *
 * Internal, non-webhook signals (e.g. `payment.detection_reverted`, 02-lld
 * §4.4) are deliberately NOT in this list: the pinned catalog has no revert
 * event by design.
 */
export const WEBHOOK_EVENTS = [
  'payment.created',
  'payment.detected',
  'payment.confirmed',
  'payment.completed',
  'payment.underpaid',
  'payment.overpaid',
  'payment.expired',
  'payment.failed',
  'payout.created',
  'payout.sent',
  'payout.confirmed',
  'payout.failed',
  'batch.completed',
] as const;

export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export function isWebhookEvent(value: string): value is WebhookEvent {
  return (WEBHOOK_EVENTS as readonly string[]).includes(value);
}
