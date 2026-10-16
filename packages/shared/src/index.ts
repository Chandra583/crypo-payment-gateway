/**
 * @gateway/shared — the ONE vocabulary source (P1.T2.S1; 03-graph §72;
 * RULES.md §1.2). Consumers import these names; they never re-declare them.
 *
 * - ids.ts            ID-prefix registry (DESIGN IV.3) + ULID codec + SQL CHECK helper
 * - chains.ts         ChainKeys (CR-02a), sandbox resolution, chain family
 * - events.ts         closed webhook event catalog (charter §2.9)
 * - payment-states.ts payment machine: names, codes, labels, events, legal edges (GD-60)
 * - payout-states.ts  payout names, codes, labels (Phase-2; no edges)
 * - services.ts       canonical service names (charter §2.5) + health payload
 * - problems.ts       the closed 20-slug RFC 9457 problem catalog (P-02) — P1.T7.S1
 * - api-scopes.ts     API-key scopes (CR-10) + scope arithmetic — P1.T7.S1
 * - ledger.ts         posting-rule event types R1–R9, account types, units — P1.T6
 * - chain-events.ts   chain-event schema v1, dedupe keys, job ids (02-lld §2.5–§2.6) — P2.T4
 *
 * Open follow-ups (not in P1.T2.S1):
 * - The 13 per-service health controllers still declare their own
 *   `SERVICE_NAME`/`HealthPayload`. Rewiring them onto `services.ts` touches
 *   `backend/signer`, which needs the operator's own review, so it ships as a
 *   separate change.
 * - `status_label` strings are the GD-61 draft until C ratifies them.
 * - `ChainAdapter.caps.topicArrayMax` vs `topicChunkMax` is a chain-adapter
 *   interface question for Phase 2, not vocabulary.
 */
export const PACKAGE_NAME = '@gateway/shared';

export * from './ids.js';
export * from './chains.js';
export * from './events.js';
export * from './payment-states.js';
export * from './payout-states.js';
export * from './services.js';
export * from './problems.js';
export * from './api-scopes.js';
export * from './ledger.js';
export * from './chain-events.js';
