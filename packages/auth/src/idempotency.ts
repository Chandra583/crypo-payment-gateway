/**
 * Idempotency store — frozen interface F3 (03-lld §3; DESIGN II.2.4; RULES.md
 * §5.3–§5.4; docs/IDEMPOTENCY.md).
 *
 * Logical key `(api_key_id, method, path, idempotency_key)`; a row stores the
 * body fingerprint (SHA-256 of the raw body), its state, and the response
 * snapshot; the window is 24 h. Rules:
 *
 *  1. First sight → row `in_flight`, request executes, final response stored →
 *     `completed`. Stored: 2xx and the deterministic 4xx, which 03-lld §3 names
 *     as `validation` and `state_conflict`. NOT stored: 429, 5xx, and 4xx that
 *     can change on retry (limits, suspension, plan, timeouts): the retry must
 *     re-execute.
 *  2. Replay, same fingerprint, `completed` → the stored response verbatim with
 *     `Idempotency-Replayed: true`; no handler re-execution.
 *  3. Same key, different fingerprint → 409 `idempotency_conflict`.
 *  4. Same key, still `in_flight` → 409 `idempotency_in_flight` + `Retry-After: 2`;
 *     an `in_flight` row older than the 90 s watchdog is reaped and the replay
 *     re-executes (⚠ exact watchdog value is a DESIGN IV.2 verify item — this
 *     is the design's stated number, configurable). Each execution holds the
 *     claim id `begin` returned; `complete`/`abandon` act only on the row
 *     that claim still owns, so a slow first execution cannot overwrite or delete
 *     the row the watchdog handed to its retry.
 *
 * The interface is the contract the `api` service codes against; the in-memory
 * implementation is for tests and single-process use. The Postgres-backed
 * store over `idempotency_keys` (DDL owned by P1.T5) implements the same
 * interface and must pass the same spec (idempotency.spec.ts).
 */
import { createHash, randomUUID } from 'node:crypto';
import { PROBLEM_CATALOG, type ProblemSlug } from '@gateway/shared';

export const IDEMPOTENCY_KEY_HEADER = 'Idempotency-Key';
export const IDEMPOTENCY_REPLAYED_HEADER = 'Idempotency-Replayed';
export const IDEMPOTENCY_WINDOW_MS = 24 * 60 * 60 * 1000;
/** Design value; configurable (DESIGN IV.2 ⚠). */
export const IN_FLIGHT_WATCHDOG_MS = 90 * 1000;
export const IN_FLIGHT_RETRY_AFTER_SECONDS = 2;
export const MAX_IDEMPOTENCY_KEY_LENGTH = 255;

const KEY_RE = /^[\x21-\x7E]{1,255}$/;

/** ≤255 printable ASCII, no whitespace (03-lld §3). */
export function isValidIdempotencyKey(value: string | undefined): value is string {
  return typeof value === 'string' && KEY_RE.test(value);
}

/** Lowercase hex SHA-256 of the raw body — the `request_fingerprint`. */
export function requestFingerprint(rawBody: string | Uint8Array): string {
  return createHash('sha256').update(rawBody).digest('hex');
}

/** The only 4xx problems that are stored: the same request always gets them (03-lld §3 rule 1). */
export const DETERMINISTIC_PROBLEM_SLUGS: readonly ProblemSlug[] = ['validation', 'state_conflict'];

/** Rule 1: 2xx and the deterministic 4xx are stored; everything else re-executes on retry. */
export function isStorableResponse(
  response: Pick<StoredResponse, 'status' | 'problemSlug'>,
): boolean {
  if (response.status >= 200 && response.status < 300) return true;
  if (response.status >= 400 && response.status < 500) {
    // The slug must be one of the deterministic ones AND carry its own catalog
    // status, so a mislabelled response is never stored.
    return (
      response.problemSlug !== undefined &&
      DETERMINISTIC_PROBLEM_SLUGS.includes(response.problemSlug) &&
      PROBLEM_CATALOG[response.problemSlug].status === response.status
    );
  }
  return false;
}

/** Rule 2: the stored response as replayed — verbatim, plus `Idempotency-Replayed: true`. */
export function replayResponse(stored: StoredResponse): StoredResponse {
  return { ...stored, headers: { ...stored.headers, [IDEMPOTENCY_REPLAYED_HEADER]: 'true' } };
}

export interface IdempotencyScope {
  readonly apiKeyId: string;
  readonly method: string;
  readonly path: string;
  readonly idempotencyKey: string;
}

export interface StoredResponse {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  /**
   * The exact bytes to replay. A create/rotate of an API key or webhook
   * endpoint returns its one-time secret here; a persistent store must keep
   * such a body envelope-encrypted like the secret itself (RULES.md §4.12;
   * how replay treats it is GD-66).
   */
  readonly body: string;
  /** The problem slug, for problem responses; decides whether a 4xx is stored. */
  readonly problemSlug?: ProblemSlug;
}

export type BeginResult =
  | { readonly kind: 'first'; readonly claim: string }
  | { readonly kind: 'replay'; readonly response: StoredResponse }
  | { readonly kind: 'conflict' }
  | { readonly kind: 'in_flight'; readonly retryAfterSeconds: number };

export interface IdempotencyStore {
  /**
   * Claims the key for this request. `first` means execute the handler and
   * then call `complete` (or `abandon` on crash/5xx) with the returned claim.
   * Every other kind maps to a response without executing anything; a
   * `replay` is sent through `replayResponse`.
   */
  begin(scope: IdempotencyScope, rawBody: string | Uint8Array, nowMs: number): Promise<BeginResult>;
  /**
   * Stores the final response (or drops the row when it is not storable).
   * No-op unless `claim` still owns the row.
   */
  complete(
    scope: IdempotencyScope,
    claim: string,
    response: StoredResponse,
    nowMs: number,
  ): Promise<void>;
  /** Drops an `in_flight` row so the next replay re-executes. No-op unless `claim` still owns it. */
  abandon(scope: IdempotencyScope, claim: string): Promise<void>;
}

interface Row {
  /**
   * Which execution owns this row (a random id from `begin`). Not a secret:
   * it never leaves the process, it only tells a slow execution from its retry.
   */
  readonly claim: string;
  readonly fingerprint: string;
  state: 'in_flight' | 'completed';
  response?: StoredResponse;
  readonly createdAtMs: number;
  readonly expiresAtMs: number;
}

export interface InMemoryStoreOptions {
  readonly windowMs?: number;
  readonly inFlightWatchdogMs?: number;
  /** How often `begin` purges expired rows (default 60 s), so memory stays bounded by the window. */
  readonly purgeIntervalMs?: number;
}

export class InMemoryIdempotencyStore implements IdempotencyStore {
  private readonly rows = new Map<string, Row>();
  private readonly windowMs: number;
  private readonly watchdogMs: number;
  private readonly purgeIntervalMs: number;
  private lastPurgeMs = Number.NEGATIVE_INFINITY;

  constructor(options: InMemoryStoreOptions = {}) {
    this.windowMs = options.windowMs ?? IDEMPOTENCY_WINDOW_MS;
    this.watchdogMs = options.inFlightWatchdogMs ?? IN_FLIGHT_WATCHDOG_MS;
    this.purgeIntervalMs = options.purgeIntervalMs ?? 60_000;
  }

  /** Drops every row past its window. `begin` calls it at most once per purge interval. */
  purgeExpired(nowMs: number): void {
    for (const [k, row] of this.rows) if (row.expiresAtMs <= nowMs) this.rows.delete(k);
    this.lastPurgeMs = nowMs;
  }

  private static key(scope: IdempotencyScope): string {
    return `${scope.apiKeyId}\n${scope.method.toUpperCase()}\n${scope.path}\n${scope.idempotencyKey}`;
  }

  // The interface is async because the real store is Postgres; the in-memory
  // one is synchronous underneath and wraps its result in a resolved promise.
  begin(
    scope: IdempotencyScope,
    rawBody: string | Uint8Array,
    nowMs: number,
  ): Promise<BeginResult> {
    return Promise.resolve(this.beginSync(scope, rawBody, nowMs));
  }

  private beginSync(
    scope: IdempotencyScope,
    rawBody: string | Uint8Array,
    nowMs: number,
  ): BeginResult {
    if (nowMs - this.lastPurgeMs >= this.purgeIntervalMs) this.purgeExpired(nowMs);
    const k = InMemoryIdempotencyStore.key(scope);
    const fingerprint = requestFingerprint(rawBody);
    const existing = this.rows.get(k);
    if (existing !== undefined) {
      if (existing.expiresAtMs <= nowMs) {
        this.rows.delete(k);
      } else if (existing.fingerprint !== fingerprint) {
        return { kind: 'conflict' };
      } else if (existing.state === 'completed' && existing.response !== undefined) {
        return { kind: 'replay', response: existing.response };
      } else if (nowMs - existing.createdAtMs < this.watchdogMs) {
        return { kind: 'in_flight', retryAfterSeconds: IN_FLIGHT_RETRY_AFTER_SECONDS };
      } else {
        // Watchdog: the first execution crashed; reap and re-execute.
        this.rows.delete(k);
      }
    }
    const claim = randomUUID();
    this.rows.set(k, {
      claim,
      fingerprint,
      state: 'in_flight',
      createdAtMs: nowMs,
      expiresAtMs: nowMs + this.windowMs,
    });
    return { kind: 'first', claim };
  }

  complete(
    scope: IdempotencyScope,
    claim: string,
    response: StoredResponse,
    _nowMs: number,
  ): Promise<void> {
    const k = InMemoryIdempotencyStore.key(scope);
    const row = this.rows.get(k);
    if (row !== undefined && row.claim === claim && row.state === 'in_flight') {
      if (isStorableResponse(response)) {
        row.state = 'completed';
        row.response = response;
      } else {
        this.rows.delete(k);
      }
    }
    return Promise.resolve();
  }

  abandon(scope: IdempotencyScope, claim: string): Promise<void> {
    const k = InMemoryIdempotencyStore.key(scope);
    const row = this.rows.get(k);
    if (row !== undefined && row.claim === claim && row.state === 'in_flight') this.rows.delete(k);
    return Promise.resolve();
  }

  /** Test/ops helper: number of live rows. */
  get size(): number {
    return this.rows.size;
  }
}
