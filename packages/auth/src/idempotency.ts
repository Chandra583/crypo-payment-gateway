/**
 * Idempotency store — frozen interface F3 (03-lld §3; DESIGN II.2.4; RULES.md
 * §5.3–§5.4; docs/IDEMPOTENCY.md).
 *
 * Logical key `(api_key_id, method, path, idempotency_key)`; a row stores the
 * body fingerprint (SHA-256 of the raw body), its state, and the response
 * snapshot; the window is 24 h. Rules:
 *
 *  1. First sight → row `in_flight`, request executes, final response stored →
 *     `completed`. Stored: 2xx and deterministic 4xx. NOT stored: 429 and 5xx
 *     (the retry must re-execute).
 *  2. Replay, same fingerprint, `completed` → the stored response verbatim with
 *     `Idempotency-Replayed: true`; no handler re-execution.
 *  3. Same key, different fingerprint → 409 `idempotency_conflict`.
 *  4. Same key, still `in_flight` → 409 `idempotency_in_flight` + `Retry-After: 2`;
 *     an `in_flight` row older than the 90 s watchdog is reaped and the replay
 *     re-executes (⚠ exact watchdog value is a DESIGN IV.2 verify item — this
 *     is the design's stated number, configurable).
 *
 * The interface is the contract the `api` service codes against; the in-memory
 * implementation is for tests and single-process use. The Postgres-backed
 * store over `idempotency_keys` (DDL owned by P1.T5) implements the same
 * interface and must pass the same spec (idempotency.spec.ts).
 */
import { createHash } from 'node:crypto';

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

/** Rule 1: 2xx and deterministic 4xx are stored; 429 and 5xx never are. */
export function isStorableStatus(status: number): boolean {
  if (status >= 200 && status < 300) return true;
  if (status >= 400 && status < 500) return status !== 429;
  return false;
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
  /** The exact bytes to replay. */
  readonly body: string;
}

export type BeginResult =
  | { readonly kind: 'first' }
  | { readonly kind: 'replay'; readonly response: StoredResponse }
  | { readonly kind: 'conflict' }
  | { readonly kind: 'in_flight'; readonly retryAfterSeconds: number };

export interface IdempotencyStore {
  /**
   * Claims the key for this request. `first` means execute the handler and
   * then call `complete` (or `abandon` on crash/5xx). Every other kind maps to
   * a response without executing anything.
   */
  begin(scope: IdempotencyScope, rawBody: string | Uint8Array, nowMs: number): Promise<BeginResult>;
  /** Stores the final response (or drops the row when the status is not storable). */
  complete(scope: IdempotencyScope, response: StoredResponse, nowMs: number): Promise<void>;
  /** Drops an `in_flight` row so the next replay re-executes. */
  abandon(scope: IdempotencyScope): Promise<void>;
}

interface Row {
  readonly fingerprint: string;
  state: 'in_flight' | 'completed';
  response?: StoredResponse;
  readonly createdAtMs: number;
  readonly expiresAtMs: number;
}

export interface InMemoryStoreOptions {
  readonly windowMs?: number;
  readonly inFlightWatchdogMs?: number;
}

export class InMemoryIdempotencyStore implements IdempotencyStore {
  private readonly rows = new Map<string, Row>();
  private readonly windowMs: number;
  private readonly watchdogMs: number;

  constructor(options: InMemoryStoreOptions = {}) {
    this.windowMs = options.windowMs ?? IDEMPOTENCY_WINDOW_MS;
    this.watchdogMs = options.inFlightWatchdogMs ?? IN_FLIGHT_WATCHDOG_MS;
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
    this.rows.set(k, {
      fingerprint,
      state: 'in_flight',
      createdAtMs: nowMs,
      expiresAtMs: nowMs + this.windowMs,
    });
    return { kind: 'first' };
  }

  complete(scope: IdempotencyScope, response: StoredResponse, _nowMs: number): Promise<void> {
    const k = InMemoryIdempotencyStore.key(scope);
    const row = this.rows.get(k);
    if (row !== undefined) {
      if (isStorableStatus(response.status)) {
        row.state = 'completed';
        row.response = response;
      } else {
        this.rows.delete(k);
      }
    }
    return Promise.resolve();
  }

  abandon(scope: IdempotencyScope): Promise<void> {
    this.rows.delete(InMemoryIdempotencyStore.key(scope));
    return Promise.resolve();
  }

  /** Test/ops helper: number of live rows. */
  get size(): number {
    return this.rows.size;
  }
}
