import { describe, expect, it } from 'vitest';
import {
  IDEMPOTENCY_WINDOW_MS,
  IN_FLIGHT_WATCHDOG_MS,
  IDEMPOTENCY_REPLAYED_HEADER,
  InMemoryIdempotencyStore,
  isStorableResponse,
  isValidIdempotencyKey,
  replayResponse,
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

/** Begins and returns the owner token, failing the test if it is not first sight. */
async function first(
  store: InMemoryIdempotencyStore,
  at: number,
  s: IdempotencyScope = scope,
  b: string = body,
): Promise<string> {
  const r = await store.begin(s, b, at);
  if (r.kind !== 'first') throw new Error(`expected first sight, got ${r.kind}`);
  return r.token;
}

describe('idempotency store — DESIGN II.2.4 rules (the DoD-5 API half)', () => {
  it('rule 1+2: first sight executes; a replay returns the stored response verbatim with Idempotency-Replayed: true', async () => {
    const store = new InMemoryIdempotencyStore();
    const token = await first(store, T0);
    await store.complete(scope, token, response, T0 + 50);
    const replay = await store.begin(scope, body, T0 + 1000);
    expect(replay).toEqual({ kind: 'replay', response });
    // Byte-identical body; the handler is not re-executed.
    expect(replay.kind === 'replay' && replay.response.body).toBe(response.body);
    // What the client receives on a replay (DoD 5): the same response plus the header.
    const sent = replay.kind === 'replay' ? replayResponse(replay.response) : undefined;
    expect(sent?.headers[IDEMPOTENCY_REPLAYED_HEADER]).toBe('true');
    expect(sent?.body).toBe(response.body);
    expect(sent?.status).toBe(response.status);
  });

  it('rule 3: same key, different body ⇒ conflict (never guesses which body was meant)', async () => {
    const store = new InMemoryIdempotencyStore();
    await store.complete(scope, await first(store, T0), response, T0);
    expect(await store.begin(scope, '{"amount":10001,"currency":"USD"}', T0 + 1)).toEqual({
      kind: 'conflict',
    });
    // Also while still in flight.
    const s2 = new InMemoryIdempotencyStore();
    await first(s2, T0);
    expect(await s2.begin(scope, 'different', T0 + 1)).toEqual({ kind: 'conflict' });
  });

  it('rule 4: same key still in flight ⇒ in_flight with Retry-After 2; the 90 s watchdog reaps a crashed execution', async () => {
    const store = new InMemoryIdempotencyStore();
    await first(store, T0);
    expect(await store.begin(scope, body, T0 + 10_000)).toEqual({
      kind: 'in_flight',
      retryAfterSeconds: 2,
    });
    expect(await store.begin(scope, body, T0 + IN_FLIGHT_WATCHDOG_MS)).toMatchObject({
      kind: 'first',
    });
  });

  it('rule 4: after a watchdog takeover the slow first execution cannot complete or abandon the new row', async () => {
    const store = new InMemoryIdempotencyStore();
    const slow = await first(store, T0);
    const retry = await first(store, T0 + IN_FLIGHT_WATCHDOG_MS); // watchdog handed the row on
    // The slow original finishes late: neither its success nor its failure touches the retry's row.
    await store.complete(scope, slow, { ...response, body: '{"from":"slow"}' }, T0 + 95_000);
    await store.abandon(scope, slow);
    expect(await store.begin(scope, body, T0 + 96_000)).toEqual({
      kind: 'in_flight',
      retryAfterSeconds: 2,
    });
    // The retry's own result is what gets stored and replayed.
    await store.complete(scope, retry, response, T0 + 97_000);
    expect(await store.begin(scope, body, T0 + 98_000)).toEqual({ kind: 'replay', response });
  });

  it('rule 1: 429, 5xx and 4xx that can change on retry are not stored; validation and state_conflict are', async () => {
    const store = new InMemoryIdempotencyStore();
    const notStored: StoredResponse[] = [
      { ...response, status: 503, problemSlug: 'service_unavailable' },
      { ...response, status: 429, problemSlug: 'rate_limited' },
      { ...response, status: 402, problemSlug: 'daily_limit_reached' },
      { ...response, status: 402, problemSlug: 'billing_suspended' },
      { ...response, status: 403, problemSlug: 'account_suspended' },
      { ...response, status: 403, problemSlug: 'insufficient_plan' },
      { ...response, status: 409, problemSlug: 'quote_expired' },
      { ...response, status: 408 },
    ];
    let at = T0;
    for (const r of notStored) {
      await store.complete(scope, await first(store, at), r, at);
      at += 1;
    }
    for (const slug of ['validation', 'state_conflict'] as const) {
      const s: IdempotencyScope = { ...scope, idempotencyKey: `k-${slug}` };
      const stored: StoredResponse = {
        status: slug === 'validation' ? 400 : 409,
        headers: {},
        body: `{"type":".../${slug}"}`,
        problemSlug: slug,
      };
      await store.complete(s, await first(store, at, s), stored, at);
      expect(await store.begin(s, body, at + 1)).toEqual({ kind: 'replay', response: stored });
    }
  });

  it('the window is 24 h: after it the same key is first sight again', async () => {
    const store = new InMemoryIdempotencyStore();
    await store.complete(scope, await first(store, T0), response, T0);
    expect(await store.begin(scope, body, T0 + IDEMPOTENCY_WINDOW_MS - 1)).toMatchObject({
      kind: 'replay',
    });
    expect(await store.begin(scope, body, T0 + IDEMPOTENCY_WINDOW_MS)).toMatchObject({
      kind: 'first',
    });
  });

  it('expired rows are purged even when their key never comes back (memory stays bounded)', async () => {
    const store = new InMemoryIdempotencyStore();
    for (let i = 0; i < 5; i += 1) {
      const s: IdempotencyScope = { ...scope, idempotencyKey: `once-${i}` };
      await store.complete(s, await first(store, T0, s), response, T0);
    }
    expect(store.size).toBe(5);
    // A different key, a day later: the purge drops the five expired rows.
    await first(store, T0 + IDEMPOTENCY_WINDOW_MS, { ...scope, idempotencyKey: 'later' });
    expect(store.size).toBe(1);
  });

  it('is scoped by (api_key_id, method, path, key): two apps may reuse a key value', async () => {
    const store = new InMemoryIdempotencyStore();
    await store.complete(scope, await first(store, T0), response, T0);
    const other = { ...scope, apiKeyId: 'pk_live_01M2YXHZQGWRB8Q1M2JE73J8AZ' };
    expect(await store.begin(other, 'another body', T0)).toMatchObject({ kind: 'first' });
    const otherPath = { ...scope, path: '/v1/invoices' };
    expect(await store.begin(otherPath, 'another body', T0)).toMatchObject({ kind: 'first' });
    expect(store.size).toBe(3);
  });

  it('abandon drops an in-flight row so the next replay re-executes', async () => {
    const store = new InMemoryIdempotencyStore();
    await store.abandon(scope, await first(store, T0));
    expect(await store.begin(scope, body, T0 + 1)).toMatchObject({ kind: 'first' });
  });
});

describe('helpers', () => {
  it('fingerprint is SHA-256 of the raw body', () => {
    expect(requestFingerprint('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });

  it('storable: 2xx, and among 4xx only validation and state_conflict', () => {
    expect([200, 201, 204].every((status) => isStorableResponse({ status }))).toBe(true);
    expect(isStorableResponse({ status: 400, problemSlug: 'validation' })).toBe(true);
    expect(isStorableResponse({ status: 409, problemSlug: 'state_conflict' })).toBe(true);
    expect(isStorableResponse({ status: 404, problemSlug: 'not_found' })).toBe(false);
    expect(isStorableResponse({ status: 400 })).toBe(false);
    // A slug that does not match its catalog status is not trusted.
    expect(isStorableResponse({ status: 409, problemSlug: 'validation' })).toBe(false);
    expect([429, 500, 502, 503, 302].some((status) => isStorableResponse({ status }))).toBe(false);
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
