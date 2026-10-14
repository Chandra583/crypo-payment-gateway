/**
 * @gateway/auth — API authentication substrate (P1.T7.S1).
 *
 * - hmac.ts         frozen 4-line canonical string, sign / verify, ±300 s window (F2)
 * - api-key.ts      key-id parsing, lookup contract, the pinned verification order 1–5
 * - problems.ts     RFC 9457 problem documents over the closed 20-slug catalog (P-02)
 * - idempotency.ts  the idempotency store contract + in-memory implementation (F3)
 *
 * Vocabulary (slugs, scopes, id prefixes) is imported from @gateway/shared,
 * never re-declared (RULES.md §1.2). Session and step-up helpers (DESIGN
 * II.5.3) arrive with the dashboard auth tasks, not here.
 */
export const PACKAGE_NAME = '@gateway/auth';

export * from './hmac.js';
export * from './api-key.js';
export * from './problems.js';
export * from './idempotency.js';
