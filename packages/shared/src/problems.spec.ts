import { describe, expect, it } from 'vitest';
import {
  PROBLEM_CATALOG,
  PROBLEM_CATALOG_SIZE,
  PROBLEM_SLUGS,
  SUSPENSION_SCOPE,
  isProblemSlug,
} from './problems.js';
import { API_KEY_SCOPES, scopeForEventSelector, scopeSatisfies } from './api-scopes.js';

describe('problem catalog (P-02)', () => {
  it('closes at exactly 20 slugs', () => {
    expect(PROBLEM_SLUGS).toHaveLength(PROBLEM_CATALOG_SIZE);
    expect(PROBLEM_CATALOG_SIZE).toBe(20);
  });

  it('carries the 03-lld §4.3 slugs with their pinned HTTP statuses', () => {
    const pinned: Record<string, number> = {
      validation: 400,
      chain_unsupported: 400,
      authentication_error: 401,
      timestamp_out_of_range: 401,
      signature_invalid: 401,
      billing_suspended: 402,
      daily_limit_reached: 402,
      permission_denied: 403,
      ip_not_allowed: 403,
      account_suspended: 403,
      feature_not_available: 403,
      insufficient_plan: 403,
      not_found: 404,
      idempotency_conflict: 409,
      idempotency_in_flight: 409,
      state_conflict: 409,
      quote_expired: 409,
      rate_limited: 429,
      internal_error: 500,
      service_unavailable: 503,
    };
    expect(Object.fromEntries(PROBLEM_SLUGS.map((s) => [s, PROBLEM_CATALOG[s].status]))).toEqual(
      pinned,
    );
  });

  it('recognises slugs and rejects anything else', () => {
    expect(isProblemSlug('not_found')).toBe(true);
    expect(isProblemSlug('NotFound')).toBe(false);
    expect(isProblemSlug('toString')).toBe(false);
  });

  it('keeps the three-way suspension table beside the catalog', () => {
    expect(Object.keys(SUSPENSION_SCOPE).sort()).toEqual([
      'account_suspended',
      'billing_suspended',
      'daily_limit_reached',
    ]);
  });
});

describe('API key scopes (CR-10)', () => {
  it('is the canonical four', () => {
    expect([...API_KEY_SCOPES]).toEqual(['read', 'write:payments', 'write:payouts', 'admin']);
  });

  it('admin implies everything; otherwise exact match', () => {
    expect(scopeSatisfies(['admin'], 'write:payouts')).toBe(true);
    expect(scopeSatisfies(['read'], 'write:payments')).toBe(false);
    expect(scopeSatisfies(['read', 'write:payments'], 'write:payments')).toBe(true);
    expect(scopeSatisfies([], 'read')).toBe(false);
  });

  it('maps event selectors to the scope that may route them', () => {
    expect(scopeForEventSelector('payment.*')).toBe('write:payments');
    expect(scopeForEventSelector('payment.completed')).toBe('write:payments');
    expect(scopeForEventSelector('payout.sent')).toBe('write:payouts');
    expect(scopeForEventSelector('batch.completed')).toBe('write:payouts');
    expect(() => scopeForEventSelector('invoice.paid')).toThrow(TypeError);
  });
});
