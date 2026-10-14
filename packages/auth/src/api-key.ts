/**
 * API-key identity, lookup contract and the pinned verification order
 * (03-lld §1.3, §1.5–§1.7):
 *
 *   1. key lookup by `X-Api-Key`      → unknown / revoked / expired ⇒ `authentication_error`
 *   2. `|now − X-Timestamp| ≤ 300 s`  → else `timestamp_out_of_range` (server time in `detail`)
 *   3. signature over the raw bytes   → mismatch ⇒ `signature_invalid`
 *   4. IP allowlist                   → `ip_not_allowed`
 *   5. scope check                    → `permission_denied` (+ `required_scope`)
 *   6. idempotency (idempotency.ts)
 *
 * The secret is the HMAC key and nothing else: it is never sent on the wire and
 * never logged. How it is stored (envelope-encrypted under KMS, 03-lld §1.5) is
 * the `api` service's concern; this module only receives it from the lookup.
 */
import { BlockList, isIP } from 'node:net';
import {
  TOKEN_PREFIXES,
  isUlid,
  scopeSatisfies,
  type ApiKeyScope,
  type ProblemSlug,
} from '@gateway/shared';
import {
  TIMESTAMP_WINDOW_SECONDS,
  canonicalString,
  isTimestampWithinWindow,
  verifySignature,
  type RawBody,
} from './hmac.js';

export interface ParsedApiKeyId {
  readonly id: string;
  readonly livemode: boolean;
  readonly ulid: string;
}

/** `pk_live_<ULID>` / `pk_test_<ULID>`; anything else is `undefined`. */
export function parseApiKeyId(value: string | undefined): ParsedApiKeyId | undefined {
  if (!value) return undefined;
  for (const [prefix, livemode] of [
    [TOKEN_PREFIXES.publicKeyLive, true],
    [TOKEN_PREFIXES.publicKeyTest, false],
  ] as const) {
    if (value.startsWith(prefix)) {
      const ulid = value.slice(prefix.length);
      return isUlid(ulid) ? { id: value, livemode, ulid } : undefined;
    }
  }
  return undefined;
}

/** What the lookup returns for a known key. */
export interface ApiKeyRecord {
  readonly id: string;
  readonly appId: string;
  readonly livemode: boolean;
  readonly scopes: readonly ApiKeyScope[];
  /** The whole secret string as displayed (`sk_…`); the HMAC key. */
  readonly secret: string;
  /** CIDR entries; empty or undefined = no restriction. */
  readonly ipAllowlist?: readonly string[];
  /** Set by rotation (now + 24 h on the predecessor); `undefined` = never. */
  readonly expiresAtMs?: number;
  readonly revokedAtMs?: number;
}

export type ApiKeyLookup = (keyId: string) => Promise<ApiKeyRecord | undefined>;

export interface VerifyRequestInput {
  readonly apiKeyHeader: string | undefined;
  readonly timestampHeader: string | undefined;
  readonly signatureHeader: string | undefined;
  readonly method: string;
  /** Request target exactly as sent, e.g. `/v1/payments?limit=20`. */
  readonly pathWithQuery: string;
  readonly rawBody: RawBody;
  readonly nowSeconds: number;
  readonly lookup: ApiKeyLookup;
  /**
   * The request's source IP, for step 4. Always pass it; `null` only when the
   * caller genuinely has none, and then a key that has an allowlist fails
   * closed with `ip_not_allowed` (an unknown IP is never "allowed").
   */
  readonly clientIp: string | null;
  /**
   * The scope the route needs, for step 5. Always pass it; `null` is the
   * explicit "this route needs no scope" (deny by default, RULES.md §4.10:
   * forgetting the argument is a type error, not a skipped check).
   */
  readonly requiredScope: ApiKeyScope | null;
  readonly windowSeconds?: number;
}

export type VerifyFailure = {
  readonly ok: false;
  readonly slug: Extract<
    ProblemSlug,
    | 'authentication_error'
    | 'timestamp_out_of_range'
    | 'signature_invalid'
    | 'ip_not_allowed'
    | 'permission_denied'
  >;
  readonly detail: string;
  readonly extensions?: Readonly<Record<string, unknown>>;
};

/** The verified key as callers see it: everything but the secret, which never leaves this module. */
export type VerifiedApiKey = Omit<ApiKeyRecord, 'secret'>;

export type VerifyResult = { readonly ok: true; readonly key: VerifiedApiKey } | VerifyFailure;

/** A prefix length: 1–3 decimal digits and nothing else (`Number('')` is 0, so never trust Number alone). */
const PREFIX_RE = /^\d{1,3}$/;

/** True iff `ip` falls inside any CIDR of `allowlist` (v4 or v6; no allowlist = allowed). */
export function isIpAllowed(ip: string, allowlist: readonly string[] | undefined): boolean {
  if (allowlist === undefined || allowlist.length === 0) return true;
  const family = isIP(ip);
  if (family === 0) return false;
  const list = new BlockList();
  for (const cidr of allowlist) {
    // Malformed entries are skipped, never widened: `10.0.0.0/` must not
    // become /0, and `-0` must not reach BlockList (it aborts the process).
    const parts = cidr.split('/');
    if (parts.length > 2) continue;
    const [net, bits] = parts;
    if (net === undefined) continue;
    const netFamily = isIP(net);
    if (netFamily === 0) continue;
    const type = netFamily === 4 ? 'ipv4' : 'ipv6';
    const max = netFamily === 4 ? 32 : 128;
    if (bits !== undefined && !PREFIX_RE.test(bits)) continue;
    const prefix = bits === undefined ? max : Number(bits);
    if (prefix > max) continue;
    list.addSubnet(net, prefix, type);
  }
  return list.check(ip, family === 4 ? 'ipv4' : 'ipv6');
}

/** Runs steps 1–5 of the pinned verification order. */
export async function verifyRequest(input: VerifyRequestInput): Promise<VerifyResult> {
  const window = input.windowSeconds ?? TIMESTAMP_WINDOW_SECONDS;

  // 1. key lookup
  const parsed = parseApiKeyId(input.apiKeyHeader);
  const key = parsed === undefined ? undefined : await input.lookup(parsed.id);
  const nowMs = input.nowSeconds * 1000;
  if (
    key === undefined ||
    (key.revokedAtMs !== undefined && key.revokedAtMs <= nowMs) ||
    (key.expiresAtMs !== undefined && key.expiresAtMs <= nowMs)
  ) {
    return {
      ok: false,
      slug: 'authentication_error',
      detail: 'Unknown, revoked or expired API key.',
    };
  }

  // 2. timestamp window — the server time goes in `detail` (clock skew is the #1 failure mode)
  if (!isTimestampWithinWindow(input.timestampHeader, input.nowSeconds, window)) {
    return {
      ok: false,
      slug: 'timestamp_out_of_range',
      detail: `X-Timestamp must be within ${window} s of server time; server time is ${input.nowSeconds}.`,
    };
  }

  // 3. signature over the received raw bytes, constant-time against every candidate
  let canonical: string;
  try {
    canonical = canonicalString(
      input.timestampHeader as string,
      input.method,
      input.pathWithQuery,
      input.rawBody,
    );
  } catch {
    return { ok: false, slug: 'signature_invalid', detail: 'Request could not be canonicalized.' };
  }
  if (!verifySignature([key.secret], input.signatureHeader, canonical)) {
    return {
      ok: false,
      slug: 'signature_invalid',
      detail: 'X-Signature does not match the canonical string.',
    };
  }

  // 4. IP allowlist (after authentication so the audit log can attribute the attempt).
  //    A key with an allowlist and no known client IP fails closed.
  const allowlist = key.ipAllowlist ?? [];
  if (
    allowlist.length > 0 &&
    (input.clientIp === null || !isIpAllowed(input.clientIp, allowlist))
  ) {
    return {
      ok: false,
      slug: 'ip_not_allowed',
      detail: 'Source IP is not on this key’s allowlist.',
    };
  }

  // 5. scope
  if (input.requiredScope !== null && !scopeSatisfies(key.scopes, input.requiredScope)) {
    return {
      ok: false,
      slug: 'permission_denied',
      detail: `This action requires the ${input.requiredScope} scope.`,
      extensions: { required_scope: input.requiredScope },
    };
  }

  const { secret, ...verified } = key;
  void secret; // dropped on purpose: the secret never leaves verification
  return { ok: true, key: verified };
}
