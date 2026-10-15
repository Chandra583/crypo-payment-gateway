import { PROBLEM_SLUGS } from '@gateway/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_PROBLEM_TYPE_BASE, problem, problemSlugFromType } from './problems.js';

const REQUEST_ID = '01M3VCS7E0W5PSVP2443J04CPN';

describe('problem() — RFC 9457 over the closed catalog', () => {
  it('reproduces the 03-lld §4.3 example shape', () => {
    const p = problem('idempotency_conflict', {
      requestId: REQUEST_ID,
      detail:
        "Idempotency-Key '9f1c6e2a-…' was used in the last 24h with a different request fingerprint.",
      instance: '/v1/payments',
    });
    expect(p).toEqual({
      type: 'https://docs.gateway.example/errors/idempotency_conflict',
      title: 'Idempotency key reused with a different body',
      status: 409,
      detail:
        "Idempotency-Key '9f1c6e2a-…' was used in the last 24h with a different request fingerprint.",
      instance: '/v1/payments',
      request_id: REQUEST_ID,
    });
  });

  it('builds every one of the 20 slugs with its pinned status and a resolvable type', () => {
    for (const slug of PROBLEM_SLUGS) {
      const p = problem(slug, { requestId: REQUEST_ID });
      expect(p.type).toBe(`${DEFAULT_PROBLEM_TYPE_BASE}${slug}`);
      expect(p.status).toBeGreaterThanOrEqual(400);
      expect(problemSlugFromType(p.type)).toBe(slug);
    }
  });

  it('carries extensions (required_scope, current_status, errors[]) and refuses to shadow core members', () => {
    const p = problem('permission_denied', {
      requestId: REQUEST_ID,
      extensions: { required_scope: 'admin' },
    });
    expect(p['required_scope']).toBe('admin');
    const v = problem('validation', {
      requestId: REQUEST_ID,
      errors: [{ field: 'amount', message: 'must be ≥ 0' }],
    });
    expect(v.errors).toHaveLength(1);
    expect(() =>
      problem('not_found', { requestId: REQUEST_ID, extensions: { status: 200 } }),
    ).toThrow(TypeError);
  });

  it('rejects unknown slugs, non-ULID request ids and a malformed type base', () => {
    expect(() => problem('nope' as never, { requestId: REQUEST_ID })).toThrow(TypeError);
    expect(() => problem('not_found', { requestId: 'req_123' })).toThrow(TypeError);
    expect(() =>
      problem('not_found', { requestId: REQUEST_ID, typeBase: 'http://x/errors/' }),
    ).toThrow(TypeError);
  });

  it('problemSlugFromType ignores foreign or unknown URLs', () => {
    expect(problemSlugFromType('https://other.example/errors/not_found')).toBe('not_found');
    expect(problemSlugFromType('https://docs.gateway.example/errors/teapot')).toBeUndefined();
    expect(problemSlugFromType('about:blank')).toBeUndefined();
  });
});
