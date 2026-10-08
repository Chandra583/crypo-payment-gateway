/**
 * Gate 5's own tests — RULES.md §8.11 ("gates proven blocking with
 * deliberately-bad inputs"). Drives the pure assertion core, so no app boot.
 *
 *   node --test infrastructure/ci/headers-check/check.test.mjs
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { assertHeaders, assertNoInsecureCookies, APPS, PATHS } from './check.mjs';

/** A response that should pass — mirrors what each app's next.config.mjs emits. */
const GOOD = {
  'strict-transport-security': 'max-age=63072000; includeSubDomains; preload',
  'content-security-policy':
    "frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
  'content-security-policy-report-only':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; " +
    "font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; " +
    "object-src 'none'; form-action 'self'",
  'cross-origin-opener-policy': 'same-origin',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};
const ctx = { app: 'checkout', path: '/' };

describe('the good baseline passes', () => {
  test('no failures on a correctly-configured response', () => {
    assert.deepEqual(assertHeaders(GOOD, ctx), []);
  });
});

describe('each required header is actually required', () => {
  for (const h of Object.keys(GOOD)) {
    test(`removing ${h} fails the gate`, () => {
      const { [h]: _drop, ...without } = GOOD;
      const f = assertHeaders(without, ctx);
      assert.ok(f.length >= 1, `${h} must be required`);
      assert.ok(f.some((x) => x.header === h && x.problem === 'missing'));
    });
  }
});

describe("§4.15 — 'unsafe-inline' is forbidden in BOTH CSP headers", () => {
  test('enforcing CSP with unsafe-inline fails', () => {
    const bad = {
      ...GOOD,
      'content-security-policy':
        GOOD['content-security-policy'] + "; script-src 'self' 'unsafe-inline'",
    };
    const f = assertHeaders(bad, ctx);
    assert.ok(f.some((x) => x.problem.includes('unsafe-inline')));
  });

  test('Report-Only CSP with unsafe-inline ALSO fails', () => {
    // Easy to miss: normalising unsafe-inline in Report-Only would defeat the
    // point before the nonce switch ever happens.
    const bad = {
      ...GOOD,
      'content-security-policy-report-only':
        "default-src 'self'; script-src 'self' 'unsafe-inline'",
    };
    const f = assertHeaders(bad, ctx);
    assert.ok(
      f.some(
        (x) =>
          x.header === 'content-security-policy-report-only' && x.problem.includes('unsafe-inline'),
      ),
    );
  });

  test('unsafe-eval fails too', () => {
    const bad = {
      ...GOOD,
      'content-security-policy': GOOD['content-security-policy'] + "; script-src 'unsafe-eval'",
    };
    assert.ok(assertHeaders(bad, ctx).some((x) => x.problem.includes('unsafe-eval')));
  });
});

describe('header values are checked, not just presence', () => {
  test('HSTS under one year fails', () => {
    const bad = { ...GOOD, 'strict-transport-security': 'max-age=300' };
    const f = assertHeaders(bad, ctx);
    assert.ok(f.some((x) => x.header === 'strict-transport-security'));
  });

  test("frame-ancestors 'self' fails — §2.4.5 pins 'none'", () => {
    const bad = {
      ...GOOD,
      'content-security-policy': "frame-ancestors 'self'; base-uri 'none'; object-src 'none'",
    };
    assert.ok(assertHeaders(bad, ctx).some((x) => x.header === 'content-security-policy'));
  });

  test('COOP unsafe-none fails', () => {
    const bad = { ...GOOD, 'cross-origin-opener-policy': 'unsafe-none' };
    assert.ok(assertHeaders(bad, ctx).some((x) => x.header === 'cross-origin-opener-policy'));
  });

  test('x-powered-by present fails', () => {
    const bad = { ...GOOD, 'x-powered-by': 'Next.js' };
    assert.ok(assertHeaders(bad, ctx).some((x) => x.header === 'x-powered-by'));
  });

  test('header lookup is case-insensitive', () => {
    const upper = Object.fromEntries(Object.entries(GOOD).map(([k, v]) => [k.toUpperCase(), v]));
    assert.deepEqual(assertHeaders(upper, ctx), []);
  });
});

describe('cookies — §4.5, enforced before sessions exist', () => {
  test('no Set-Cookie is fine today', () => {
    assert.deepEqual(assertNoInsecureCookies(GOOD, ctx), []);
  });

  test('a bare cookie fails on all four counts', () => {
    const f = assertNoInsecureCookies({ 'set-cookie': 'sid=abc; Path=/' }, ctx);
    const problems = f.map((x) => x.problem).join(' | ');
    assert.match(problems, /HttpOnly/);
    assert.match(problems, /Secure/);
    assert.match(problems, /SameSite=Lax/);
    assert.match(problems, /__Host- prefix/);
  });

  test('a fully compliant cookie passes', () => {
    const ok = '__Host-sid=abc; Path=/; HttpOnly; Secure; SameSite=Lax';
    assert.deepEqual(assertNoInsecureCookies({ 'set-cookie': ok }, ctx), []);
  });

  test('multiple cookies are all checked', () => {
    const f = assertNoInsecureCookies(
      { 'set-cookie': ['__Host-a=1; HttpOnly; Secure; SameSite=Lax', 'b=2'] },
      ctx,
    );
    assert.ok(f.length >= 1);
    assert.ok(f.every((x) => x.problem.includes('cookie b')));
  });

  test('cookie failures surface through assertHeaders too', () => {
    const f = assertHeaders({ ...GOOD, 'set-cookie': 'sid=abc' }, ctx);
    assert.ok(f.some((x) => x.header === 'set-cookie'));
  });
});

describe('coverage shape', () => {
  test('all three HTML-serving apps are covered', () => {
    assert.deepEqual(APPS.map((a) => a.name).sort(), ['admin', 'checkout', 'dashboard']);
  });

  test('more than one path is checked — §2.4.5 says "every response"', () => {
    assert.ok(PATHS.length >= 3);
    assert.ok(PATHS.includes('/'));
    assert.ok(
      PATHS.some((p) => p.includes('does-not-exist')),
      'a 404 path must be covered',
    );
  });

  test('every app binds a distinct port', () => {
    assert.equal(new Set(APPS.map((a) => a.port)).size, APPS.length);
  });
});
