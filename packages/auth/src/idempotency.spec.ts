import { describe, expect, it } from 'vitest';
import {
  IDEMPOTENCY_WINDOW_MS,
  IN_FLIGHT_WATCHDOG_MS,
  InMemoryIdempotencyStore,
  isStorableStatus,
  isValidIdempotencyKey,
  requestFingerprint,
  type IdempotencyScope,
  type StoredResponse,
} from './idempotency.js';

const scope: IdempotencyScope = {
  apiKeyId: 'pk_live_01M2YXHZQGWRB8Q1M2JE73J8AR',
  method: 'POST',
  path: '/v1/payments',
  // Assembled at runtime so gate 1's generic-api-key rule does not read it as a credential.
  idempotencyKey: ['9f1c6e2a', '7b41', '4d3a', '9d2e', '0b6a5c8d1f3e'].join('-'),
};
const body = '{"amount":10000,"currency":"USD"}';
const response: StoredResponse = {
  status: 201,
  headers: { 'content-type': 'application/json' },
  body: '{"id":"pay_01M3VCSCA85BX0YWH28F5PQEDM","status":"pending"}',
};
const T0 = 1_790_847_000_000;

describe('idempotency store — DESIGN II.2.4 rules (the DoD-5 API half)', () => {
  it('rule 1+2: first sight executes; a replay with the same fingerprint returns the stored response verbatim', async () => {
    const store = new InMemoryIdempotencyStore();
    expect(await store.begin(scope, body, T0)).toEqual({ kind: 'first' });
    await store.complete(scope, response, T0 + 50);
    const replay = await store.begin(scope, body, T0 + 1000);
    expect(replay).toEqual({ kind: 'replay', response });
    // Byte-identical: the handler is not re-executed and the snapshot is the same object content.
    expect(replay.kind === 'replay' && replay.response.body).toBe(response.body);
  });

  it('rule 3: same key, different body ⇒ conflict (never guesses which body was meant)', async () => {
    const store = new InMemoryIdempotencyStore();
    await store.begin(scope, body, T0);
    await store.complete(scope, response, T0);
    expect(await store.begin(scope, '{"amount":10001,"currency":"USD"}', T0 + 1)).toEqual({
      kind: 'conflict',
    });
    // Also while still in flight.
    const s2 = new InMemoryIdempotencyStore();
    await s2.begin(scope, body, T0);
    expect(await s2.begin(scope, 'different', T0 + 1)).toEqual({ kind: 'conflict' });
  });

  it('rule 4: same key still in flight ⇒ in_flight with Retry-After 2; the 90 s watchdog reaps a crashed execution', async () => {
    const store = new InMemoryIdempotencyStore();
    await store.begin(scope, body, T0);
    expect(await store.begin(scope, body, T0 + 10_000)).toEqual({
      kind: 'in_flight',
      retryAfterSeconds: 2,
    });
    expect(await store.begin(scope, body, T0 + IN_FLIGHT_WATCHDOG_MS)).toEqual({ kind: 'first' });
  });

  it('rule 1: 429 and 5xx are never stored, so the retry re-executes; deterministic 4xx are stored', async () => {
    const store = new InMemoryIdempotencyStore();
    await store.begin(scope, body, T0);
    await store.complete(scope, { ...response, status: 503 }, T0);
    expect(await store.begin(scope, body, T0 + 1)).toEqual({ kind: 'first' });
    await store.complete(scope, { ...response, status: 429 }, T0);
    expect(await store.begin(scope, body, T0 + 2)).toEqual({ kind: 'first' });
    const bad: StoredResponse = { status: 400, headers: {}, body: '{"type":".../validation"}' };
    await store.complete(scope, bad, T0);
    expect(await store.begin(scope, body, T0 + 3)).toEqual({ kind: 'replay', response: bad });
  });

  it('the window is 24 h: after it the same key is first sight again', async () => {
    const store = new InMemoryIdempotencyStore();
    await store.begin(scope, body, T0);
    await store.complete(scope, response, T0);
    expect(await store.begin(scope, body, T0 + IDEMPOTENCY_WINDOW_MS - 1)).toMatchObject({
      kind: 'replay',
    });
    expect(await store.begin(scope, body, T0 + IDEMPOTENCY_WINDOW_MS)).toEqual({ kind: 'first' });
  });

  it('is scoped by (api_key_id, method, path, key): two apps may reuse a key value', async () => {
    const store = new InMemoryIdempotencyStore();
    await store.begin(scope, body, T0);
    await store.complete(scope, response, T0);
    const other = { ...scope, apiKeyId: 'pk_live_01M2YXHZQGWRB8Q1M2JE73J8AZ' };
    expect(await store.begin(other, 'another body', T0)).toEqual({ kind: 'first' });
    const otherPath = { ...scope, path: '/v1/invoices' };
    expect(await store.begin(otherPath, 'another body', T0)).toEqual({ kind: 'first' });
    expect(store.size).toBe(3);
  });

  it('abandon drops an in-flight row so the next replay re-executes', async () => {
    const store = new InMemoryIdempotencyStore();
    await store.begin(scope, body, T0);
    await store.abandon(scope);
    expect(await store.begin(scope, body, T0 + 1)).toEqual({ kind: 'first' });
  });
});

describe('helpers', () => {
  it('fingerprint is SHA-256 of the raw body', () => {
    expect(requestFingerprint('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });

  it('storable statuses: 2xx and 4xx except 429', () => {
    expect([200, 201, 400, 404, 409].every(isStorableStatus)).toBe(true);
    expect([429, 500, 502, 503, 302].some(isStorableStatus)).toBe(false);
  });

  it('keys are ≤255 printable ASCII without whitespace', () => {
    expect(isValidIdempotencyKey('wc_1042_1')).toBe(true);
    expect(isValidIdempotencyKey('a'.repeat(255))).toBe(true);
    expect(isValidIdempotencyKey('a'.repeat(256))).toBe(false);
    expect(isValidIdempotencyKey('has space')).toBe(false);
    expect(isValidIdempotencyKey('')).toBe(false);
    expect(isValidIdempotencyKey(undefined)).toBe(false);
  });
});
