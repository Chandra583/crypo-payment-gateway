/**
 * API-key scopes — the CR-10 canonical set, verbatim (03-lld §1.6; RULES.md
 * §5.6). Scopes are additive and immutable after key creation (rotate to
 * change); `admin` implies everything. There is no unscoped credential.
 *
 * Structurally out of reach of any API key, whatever its scopes: payout
 * destinations, team, KYB, exports, org security — dashboard + step-up only
 * (DESIGN II.5.5).
 */
export const API_KEY_SCOPES = ['read', 'write:payments', 'write:payouts', 'admin'] as const;

export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

export function isApiKeyScope(value: string): value is ApiKeyScope {
  return (API_KEY_SCOPES as readonly string[]).includes(value);
}

/**
 * True iff a key holding `granted` may perform an action needing `required`.
 * `admin` grants everything; otherwise the exact scope must be present.
 */
export function scopeSatisfies(granted: readonly ApiKeyScope[], required: ApiKeyScope): boolean {
  return granted.includes('admin') || granted.includes(required);
}

/**
 * Webhook-endpoint management rides the scope of the events it subscribes to
 * (03-lld §1.6): `payment.*` needs `write:payments`, `payout.*` and
 * `batch.completed` need `write:payouts`.
 */
export function scopeForEventSelector(selector: string): ApiKeyScope {
  if (selector.startsWith('payment.')) return 'write:payments';
  if (selector.startsWith('payout.') || selector === 'batch.completed') return 'write:payouts';
  throw new TypeError(`unknown event selector: ${JSON.stringify(selector)}`);
}
