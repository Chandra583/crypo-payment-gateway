/**
 * HMAC request signing — frozen interface F2 (03-lld §1.3–§1.4; DESIGN II.2.2;
 * RULES.md §5.2). The canonical string is EXACTLY four `\n`-joined lines, no
 * trailing newline:
 *
 *   1. X-Timestamp value, as sent
 *   2. HTTP method, upper case
 *   3. path + "?" + raw query (byte-for-byte as sent; no re-ordering, no re-encoding)
 *   4. lowercase hex SHA-256 of the raw request body bytes (empty body = the
 *      well-known e3b0c442… digest)
 *
 * `X-Signature: v1=` + lowercase hex HMAC-SHA256(secret, canonical). The HMAC
 * key is the ENTIRE secret string as displayed (`sk_live_…` prefix included),
 * UTF-8, no decoding. The 03-lld §1.4 worked examples are the golden vectors in
 * ../fixtures/hmac-vectors.json; hmac.spec.ts validates sign AND verify
 * against them (RULES.md §8.5).
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const SIGNATURE_VERSION = 'v1';
export const SIGNATURE_HEADER = 'X-Signature';
export const TIMESTAMP_HEADER = 'X-Timestamp';
export const API_KEY_HEADER = 'X-Api-Key';

/** Charter §2.10: ±5 min. */
export const TIMESTAMP_WINDOW_SECONDS = 300;

/** SHA-256 of zero bytes — line 4 of the canonical string for an empty body. */
export const EMPTY_BODY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

const HEX64 = /^[0-9a-f]{64}$/;
const SIGNATURE_RE = /^v1=([0-9a-f]{64})$/;
const TIMESTAMP_RE = /^[0-9]{1,12}$/;
const METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']);

export type RawBody = string | Uint8Array;

/** Lowercase hex SHA-256 of the raw body bytes (strings are UTF-8). */
export function sha256Hex(body: RawBody): string {
  return createHash('sha256').update(body).digest('hex');
}

/**
 * Builds the frozen four-line canonical string. `pathWithQuery` is the request
 * target exactly as sent (`/v1/payments?status=settled&limit=20`); it must start
 * with `/` and must never be re-encoded or re-ordered by the caller.
 */
export function canonicalString(
  timestamp: string | number,
  method: string,
  pathWithQuery: string,
  body: RawBody = '',
): string {
  const ts = String(timestamp);
  if (!TIMESTAMP_RE.test(ts)) {
    throw new TypeError(`X-Timestamp must be unix seconds as digits: ${JSON.stringify(ts)}`);
  }
  const upper = method.toUpperCase();
  if (!METHODS.has(upper))
    throw new TypeError(`unsupported HTTP method: ${JSON.stringify(method)}`);
  if (!pathWithQuery.startsWith('/')) {
    throw new TypeError(`path must start with "/": ${JSON.stringify(pathWithQuery)}`);
  }
  return `${ts}\n${upper}\n${pathWithQuery}\n${sha256Hex(body)}`;
}

/** `v1=<hex>` over the canonical string, keyed with the whole secret as UTF-8. */
export function signCanonical(secret: string, canonical: string): string {
  if (secret.length === 0) throw new TypeError('secret must not be empty');
  return `${SIGNATURE_VERSION}=${createHmac('sha256', secret).update(canonical, 'utf8').digest('hex')}`;
}

/** The reference client: sign a request in one call (03-lld §1.4 snippet). */
export function sign(
  secret: string,
  timestamp: string | number,
  method: string,
  pathWithQuery: string,
  body: RawBody = '',
): string {
  return signCanonical(secret, canonicalString(timestamp, method, pathWithQuery, body));
}

/**
 * Parses an `X-Signature` header into its hex candidates. The header is a
 * space-separated list of `v1=<hex>` values (two when a client holds both
 * secrets mid-rotation). Malformed entries are dropped, never guessed at.
 */
export function parseSignatureHeader(header: string | undefined): string[] {
  if (!header) return [];
  const out: string[] = [];
  for (const part of header.trim().split(/\s+/)) {
    const m = SIGNATURE_RE.exec(part);
    if (m && m[1] !== undefined) out.push(m[1]);
  }
  return out;
}

/** Constant-time equality of two lowercase-hex digests of equal length. */
export function hexEqual(a: string, b: string): boolean {
  if (!HEX64.test(a) || !HEX64.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

/**
 * True iff ANY `v1=` candidate in `header` equals the HMAC of `canonical` under
 * ANY of `secrets` (a key has one secret; several are accepted so a server can
 * honour a webhook-style dual-validity window without a second code path).
 * Every candidate is compared in constant time; the loop does not short-circuit
 * on the first failure in a way that leaks which candidate was wrong.
 */
export function verifySignature(
  secrets: readonly string[],
  header: string | undefined,
  canonical: string,
): boolean {
  const candidates = parseSignatureHeader(header);
  if (candidates.length === 0 || secrets.length === 0) return false;
  let matched = false;
  for (const secret of secrets) {
    const expected = signCanonical(secret, canonical).slice(SIGNATURE_VERSION.length + 1);
    for (const candidate of candidates) {
      if (hexEqual(expected, candidate)) matched = true;
    }
  }
  return matched;
}

/** `|now − ts| ≤ window`; a non-numeric timestamp is out of range by definition. */
export function isTimestampWithinWindow(
  timestamp: string | number | undefined,
  nowSeconds: number,
  windowSeconds: number = TIMESTAMP_WINDOW_SECONDS,
): boolean {
  if (timestamp === undefined) return false;
  const ts = String(timestamp);
  if (!TIMESTAMP_RE.test(ts)) return false;
  return Math.abs(nowSeconds - Number(ts)) <= windowSeconds;
}
