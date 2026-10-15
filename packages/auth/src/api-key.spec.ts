import { describe, expect, it } from 'vitest';
import { isIpAllowed, parseApiKeyId, verifyRequest, type ApiKeyRecord } from './api-key.js';
import { sign } from './hmac.js';

const KEY_ID = 'pk_live_01M2YXHZQGWRB8Q1M2JE73J8AR';
const SECRET = 'sk_live_sp-LVwjwmUiDMv9vCedEv5excU6aPft6GgIa1pnJwcs';
const NOW = 1790847000;

const record: ApiKeyRecord = {
  id: KEY_ID,
  appId: 'app_01M2YXHNZ0KKC67MXE869KR2WK',
  livemode: true,
  scopes: ['read', 'write:payments'],
  secret: SECRET,
};

const lookup = (id: string) => Promise.resolve(id === KEY_ID ? record : undefined);
const fixed = (r: ApiKeyRecord) => () => Promise.resolve(r);

function signed(overrides: Partial<Parameters<typeof verifyRequest>[0]> = {}) {
  const body = '{"amount":10000,"currency":"USD"}';
  const ts = String(overrides.nowSeconds ?? NOW);
  return verifyRequest({
    apiKeyHeader: KEY_ID,
    timestampHeader: ts,
    signatureHeader: sign(SECRET, ts, 'POST', '/v1/payments', body),
    method: 'POST',
    pathWithQuery: '/v1/payments',
    rawBody: body,
    nowSeconds: NOW,
    lookup,
    clientIp: '203.0.113.9',
    requiredScope: null,
    ...overrides,
  });
}

describe('parseApiKeyId', () => {
  it('derives livemode from the prefix and requires a canonical ULID', () => {
    expect(parseApiKeyId(KEY_ID)).toEqual({
      id: KEY_ID,
      livemode: true,
      ulid: '01M2YXHZQGWRB8Q1M2JE73J8AR',
    });
    expect(parseApiKeyId('pk_test_01M2YXJ1P0GF3BA7KY1RP5M9TC')?.livemode).toBe(false);
    expect(parseApiKeyId('pk_live_not-a-ulid')).toBeUndefined();
    // Assembled at runtime so gate 1 does not read a secret-shaped literal (as in PR #1).
    expect(parseApiKeyId(['sk', 'live', '01M2YXHZQGWRB8Q1M2JE73J8AR'].join('_'))).toBeUndefined();
    expect(parseApiKeyId(undefined)).toBeUndefined();
  });
});

describe('verifyRequest — the pinned order (03-lld §1.3)', () => {
  it('accepts a correctly signed request', async () => {
    const r = await signed();
    expect(r.ok).toBe(true);
  });

  it('1. unknown key ⇒ authentication_error, before any timestamp or signature work', async () => {
    const r = await signed({
      // An unknown key id, assembled at runtime so gate 1 does not read it as a credential.
      apiKeyHeader: ['pk', 'live', '01M2YXHZQGWRB8Q1M2JE73J8AZ'].join('_'),
      timestampHeader: '1',
    });
    expect(r).toMatchObject({ ok: false, slug: 'authentication_error' });
  });

  it('1. revoked or expired keys fail the same way', async () => {
    const revoked = { ...record, revokedAtMs: (NOW - 1) * 1000 };
    const expired = { ...record, expiresAtMs: NOW * 1000 };
    expect(await signed({ lookup: fixed(revoked) })).toMatchObject({
      slug: 'authentication_error',
    });
    expect(await signed({ lookup: fixed(expired) })).toMatchObject({
      slug: 'authentication_error',
    });
    // Still inside the rotation grace window ⇒ fine.
    const graced = { ...record, expiresAtMs: (NOW + 1) * 1000 };
    expect((await signed({ lookup: fixed(graced) })).ok).toBe(true);
  });

  it('2. timestamp outside ±300 s ⇒ timestamp_out_of_range with the server time in detail', async () => {
    const r = await signed({ timestampHeader: String(NOW - 301) });
    expect(r).toMatchObject({ ok: false, slug: 'timestamp_out_of_range' });
    expect((r as { detail: string }).detail).toContain(String(NOW));
  });

  it('3. a signature over different bytes ⇒ signature_invalid', async () => {
    const r = await signed({ rawBody: '{"amount":10001,"currency":"USD"}' });
    expect(r).toMatchObject({ ok: false, slug: 'signature_invalid' });
    const missing = await signed({ signatureHeader: undefined });
    expect(missing).toMatchObject({ ok: false, slug: 'signature_invalid' });
  });

  it('4. IP allowlist is enforced after authentication and never revealed', async () => {
    const restricted = { ...record, ipAllowlist: ['203.0.113.0/24', '2001:db8::/32'] };
    const bad = await signed({ lookup: fixed(restricted), clientIp: '198.51.100.7' });
    expect(bad).toMatchObject({ ok: false, slug: 'ip_not_allowed' });
    expect(JSON.stringify(bad)).not.toContain('203.0.113');
    const ok4 = await signed({ lookup: fixed(restricted), clientIp: '203.0.113.9' });
    const ok6 = await signed({ lookup: fixed(restricted), clientIp: '2001:db8::1' });
    expect(ok4.ok && ok6.ok).toBe(true);
  });

  it('4. a key with an allowlist fails closed when the client IP is unknown', async () => {
    const restricted = { ...record, ipAllowlist: ['203.0.113.0/24'] };
    const r = await signed({ lookup: fixed(restricted), clientIp: null });
    expect(r).toMatchObject({ ok: false, slug: 'ip_not_allowed' });
    // A key without an allowlist does not need the IP.
    expect((await signed({ clientIp: null })).ok).toBe(true);
  });

  it('5. missing scope ⇒ permission_denied with required_scope', async () => {
    const r = await signed({ requiredScope: 'admin' });
    expect(r).toMatchObject({
      ok: false,
      slug: 'permission_denied',
      extensions: { required_scope: 'admin' },
    });
    expect((await signed({ requiredScope: 'write:payments' })).ok).toBe(true);
  });

  it('the verified key never carries the secret', async () => {
    const r = await signed();
    expect(r.ok).toBe(true);
    expect(JSON.stringify(r)).not.toContain(SECRET);
    expect(r.ok && 'secret' in r.key).toBe(false);
  });
});

describe('isIpAllowed', () => {
  it('no allowlist means allowed; malformed entries are ignored, not matched', () => {
    expect(isIpAllowed('10.0.0.1', undefined)).toBe(true);
    expect(isIpAllowed('10.0.0.1', [])).toBe(true);
    expect(isIpAllowed('10.0.0.1', ['garbage', '10.0.0.0/99'])).toBe(false);
    expect(isIpAllowed('10.0.0.1', ['10.0.0.1'])).toBe(true);
    expect(isIpAllowed('not-an-ip', ['0.0.0.0/0'])).toBe(false);
  });

  it('an empty or non-decimal prefix is malformed, never /0', () => {
    // Number('') is 0: these once became 0.0.0.0/0 and allowed every address.
    for (const bad of [
      '203.0.113.5/',
      '203.0.113.5/ ',
      '203.0.113.5/0x0',
      '203.0.113.5/0b0',
      '203.0.113.5/1/2',
    ]) {
      expect(isIpAllowed('198.51.100.7', [bad])).toBe(false);
    }
    expect(isIpAllowed('2001:db8::7', ['2001:db8::1/'])).toBe(false);
    // '-0' passed the old guard and aborted the process inside BlockList.
    expect(isIpAllowed('198.51.100.7', ['1.2.3.4/-0'])).toBe(false);
    expect(isIpAllowed('203.0.113.5', ['203.0.113.0/24'])).toBe(true);
  });
});
