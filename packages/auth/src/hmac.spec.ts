import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  EMPTY_BODY_SHA256,
  canonicalString,
  hexEqual,
  isTimestampWithinWindow,
  parseSignatureHeader,
  sha256Hex,
  sign,
  signCanonical,
  verifySignature,
} from './hmac.js';

interface Vector {
  readonly name: string;
  readonly timestamp: string;
  readonly method: string;
  readonly path_with_query: string;
  readonly body: string;
  readonly body_sha256: string;
  readonly canonical: string;
  readonly signature: string;
}
interface Fixture {
  readonly key_id: string;
  readonly secret: string;
  readonly vectors: readonly Vector[];
}

// Resolved from this file, not the cwd, so the test runs the same from any
// directory (this package compiles to CommonJS, hence __dirname).
const fixture = JSON.parse(
  readFileSync(resolve(__dirname, '../fixtures/hmac-vectors.json'), 'utf8'),
) as Fixture;

describe('HMAC golden vectors — 03-lld §1.4 (RULES.md §8.5: both paths)', () => {
  it('ships exactly the two worked examples', () => {
    expect(fixture.vectors).toHaveLength(2);
    expect(fixture.secret.startsWith('sk_live_')).toBe(true);
  });

  for (const v of fixture.vectors) {
    describe(v.name, () => {
      it('SIGN path: body hash, canonical string and signature all reproduce', () => {
        expect(sha256Hex(v.body)).toBe(v.body_sha256);
        expect(canonicalString(v.timestamp, v.method, v.path_with_query, v.body)).toBe(v.canonical);
        expect(signCanonical(fixture.secret, v.canonical)).toBe(v.signature);
        expect(sign(fixture.secret, v.timestamp, v.method, v.path_with_query, v.body)).toBe(
          v.signature,
        );
      });

      it('VERIFY path: the published signature verifies against the raw bytes', () => {
        expect(verifySignature([fixture.secret], v.signature, v.canonical)).toBe(true);
      });

      it('VERIFY path: a single flipped hex digit, a wrong secret or a changed body is rejected', () => {
        const last = v.signature.slice(-1);
        const flipped = v.signature.slice(0, -1) + (last === '0' ? '1' : '0');
        expect(verifySignature([fixture.secret], flipped, v.canonical)).toBe(false);
        expect(verifySignature(['sk_live_not-the-secret'], v.signature, v.canonical)).toBe(false);
        const tampered = canonicalString(v.timestamp, v.method, v.path_with_query, v.body + ' ');
        expect(verifySignature([fixture.secret], v.signature, tampered)).toBe(false);
      });
    });
  }

  it('the empty-body digest is the well-known constant', () => {
    expect(sha256Hex('')).toBe(EMPTY_BODY_SHA256);
    expect(sha256Hex(new Uint8Array())).toBe(EMPTY_BODY_SHA256);
  });

  it('signs raw bytes identically whether given a string or a Uint8Array', () => {
    const v = fixture.vectors[0] as Vector;
    const bytes = new TextEncoder().encode(v.body);
    expect(sign(fixture.secret, v.timestamp, v.method, v.path_with_query, bytes)).toBe(v.signature);
  });
});

describe('canonical string — frozen four-line form', () => {
  it('has exactly four lines, no trailing newline, method upper-cased', () => {
    const c = canonicalString(1, 'post', '/v1/x');
    expect(c.split('\n')).toHaveLength(4);
    expect(c.endsWith('\n')).toBe(false);
    expect(c.split('\n')[1]).toBe('POST');
  });

  it('never re-orders or re-encodes the query', () => {
    const c = canonicalString(1, 'GET', '/v1/payments?z=1&a=%20b');
    expect(c.split('\n')[2]).toBe('/v1/payments?z=1&a=%20b');
  });

  it('rejects non-digit timestamps, unknown methods and relative paths', () => {
    expect(() => canonicalString('17908470.5', 'GET', '/v1/x')).toThrow(TypeError);
    expect(() => canonicalString(1, 'FETCH', '/v1/x')).toThrow(TypeError);
    expect(() => canonicalString(1, 'GET', 'v1/x')).toThrow(TypeError);
  });
});

describe('X-Signature header parsing and matching', () => {
  const hex = 'a'.repeat(64);
  const hex2 = 'b'.repeat(64);

  it('accepts a space-separated list of v1= candidates (mid-rotation)', () => {
    expect(parseSignatureHeader(`v1=${hex} v1=${hex2}`)).toEqual([hex, hex2]);
  });

  it('drops malformed candidates instead of guessing', () => {
    expect(parseSignatureHeader(`v2=${hex} v1=${hex.slice(1)} v1=${hex2}`)).toEqual([hex2]);
    expect(parseSignatureHeader(undefined)).toEqual([]);
    expect(parseSignatureHeader('')).toEqual([]);
  });

  it('matches when any candidate matches any secret, and never with no secrets', () => {
    const canonical = canonicalString(1, 'GET', '/v1/x');
    const good = signCanonical('s1', canonical).slice(3);
    expect(verifySignature(['s0', 's1'], `v1=${hex} v1=${good}`, canonical)).toBe(true);
    expect(verifySignature([], `v1=${good}`, canonical)).toBe(false);
  });

  it('hexEqual refuses anything that is not 64 lowercase hex', () => {
    expect(hexEqual(hex, hex)).toBe(true);
    expect(hexEqual(hex.toUpperCase(), hex)).toBe(false);
    expect(hexEqual(hex.slice(2), hex.slice(2))).toBe(false);
  });
});

describe('timestamp window (charter §2.10: ±300 s)', () => {
  it('accepts the boundary and rejects one second past it', () => {
    expect(isTimestampWithinWindow('1000', 1300)).toBe(true);
    expect(isTimestampWithinWindow('1000', 1301)).toBe(false);
    expect(isTimestampWithinWindow('1300', 1000)).toBe(true);
    expect(isTimestampWithinWindow('1301', 1000)).toBe(false);
  });

  it('treats a missing or non-numeric timestamp as out of range', () => {
    expect(isTimestampWithinWindow(undefined, 1000)).toBe(false);
    expect(isTimestampWithinWindow('now', 1000)).toBe(false);
    expect(isTimestampWithinWindow('-5', 1000)).toBe(false);
  });
});
