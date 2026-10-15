/**
 * The closed RFC 9457 problem catalog — exactly 20 slugs (P-02; RULES.md §5.5;
 * 03-lld §4.3; DESIGN II.2.4). The slug is the stable contract; the `type` URL
 * resolves to the slug's docs page. Adding a slug is an additive API change
 * recorded in packages/api-contract/CHANGELOG.md, never a convenience.
 *
 * Vocabulary only (this package is the one source, 03-graph §72). The problem
 * document builder lives in @gateway/auth; the wire schema in
 * packages/api-contract/openapi.yaml mirrors this list and the contract tests
 * assert the two are identical.
 *
 * `title` strings: the design pins slug + HTTP status; the `idempotency_conflict`
 * title is the 03-lld §4.3 example verbatim, the rest are the P1.T7 draft and
 * may be reworded without a contract change (titles are advisory per RFC 9457).
 */
export const PROBLEM_CATALOG = {
  validation: { status: 400, title: 'Request failed validation' },
  chain_unsupported: { status: 400, title: 'Unsupported asset and chain pair' },
  authentication_error: { status: 401, title: 'Unknown, revoked or expired API key' },
  timestamp_out_of_range: { status: 401, title: 'X-Timestamp is outside the accepted window' },
  signature_invalid: { status: 401, title: 'Request signature does not verify' },
  billing_suspended: { status: 402, title: 'Account suspended for unpaid platform fees' },
  daily_limit_reached: { status: 402, title: "Today's payment limit for the plan is reached" },
  permission_denied: { status: 403, title: 'API key lacks the required scope' },
  ip_not_allowed: { status: 403, title: 'Source IP is not on the key allowlist' },
  account_suspended: { status: 403, title: 'Account suspended' },
  feature_not_available: { status: 403, title: 'Feature not available on this account' },
  insufficient_plan: { status: 403, title: 'Plan does not include this feature' },
  not_found: { status: 404, title: 'Resource not found' },
  idempotency_conflict: { status: 409, title: 'Idempotency key reused with a different body' },
  idempotency_in_flight: {
    status: 409,
    title: 'A request with this idempotency key is still in progress',
  },
  state_conflict: { status: 409, title: 'Action not allowed in the current state' },
  quote_expired: { status: 409, title: 'Quote expired' },
  rate_limited: { status: 429, title: 'Rate limit exceeded' },
  internal_error: { status: 500, title: 'Internal error' },
  service_unavailable: { status: 503, title: 'Service unavailable' },
} as const;

export type ProblemSlug = keyof typeof PROBLEM_CATALOG;
export type ProblemStatus = (typeof PROBLEM_CATALOG)[ProblemSlug]['status'];

export const PROBLEM_SLUGS = Object.keys(PROBLEM_CATALOG) as readonly ProblemSlug[];

/** P-02: the catalog closes at 20. Tested, so a 21st entry cannot slip in. */
export const PROBLEM_CATALOG_SIZE = 20;

export function isProblemSlug(value: string): value is ProblemSlug {
  return Object.prototype.hasOwnProperty.call(PROBLEM_CATALOG, value);
}

/**
 * The P-02 three-way suspension distinction — which of the three "you may not"
 * slugs blocks what. Kept beside the catalog because the design requires the
 * table wherever the catalog appears.
 */
export const SUSPENSION_SCOPE = {
  /** New payment creation only (`POST /v1/payments`); everything else unaffected. */
  daily_limit_reached: 'new_payments',
  /** Creating payments/links/invoices; NEVER sweeps, confirmations or reads. */
  billing_suspended: 'new_payments_links_invoices',
  /** All non-read API. */
  account_suspended: 'all_writes',
} as const;
