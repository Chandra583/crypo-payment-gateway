/**
 * @gateway/shared
 *
 * Canonical vocabulary: ULID prefixes, state enums, ChainKeys, event names. Filled in P1.T2.
 *
 * P1.T1.S2 creates this package as a buildable shell ONLY. It deliberately
 * exports no domain vocabulary, types or logic: inventing any here would
 * pre-empt the task that owns it, and §72 makes packages/shared "ONE source
 * for vocabulary" that consumers import rather than re-declare.
 *
 * ---------------------------------------------------------------------------
 * CARRIED FORWARD TO P1.T2 (finding from the P1.T1 code review, 2026-10-08)
 *
 * `SERVICE_NAME`, `HealthPayload` and the health handler are currently
 * COPY-PASTED into 13 files — apps/api, the 9 services, and the 3 Next apps —
 * each with a byte-identical interface and an identical 3-assertion spec. That
 * duplication contradicts this package's own purpose, and the first change to
 * the probe contract (adding a `checks` field, tightening `service` to a literal
 * union of the charter §2.5 names, adding cache headers) would be a 13-file edit
 * that drifts.
 *
 * It was left duplicated at T1 on purpose: consolidating it here would have
 * meant this package defining vocabulary before the task that owns vocabulary
 * ran, and it would have created the monorepo's first cross-package import as a
 * side effect of a scaffolding commit. T2 should fold it in — a `HealthPayload`
 * type plus a `healthPayload(service)` helper here, re-exported once per
 * service — alongside the real state enums, ULID prefixes and ChainKeys.
 *
 * Three design inputs T2 needs that the frozen package does not supply (raise as
 * GD rows before coding, per RULES.md §1.4):
 *   1. `status_label` is required on the wire in three places (payer projection,
 *      SSE delta, API responses) but NO canonical label table exists anywhere in
 *      docs/design — only two sample strings.
 *   2. The frozen `ChainAdapter.caps` exposes `topicArrayMax`, yet four other
 *      locations write `caps.topicChunkMax`, which is not on the frozen interface.
 *   3. Payment status codes 8-9 are explicitly reserved; payout codes 7-8 are
 *      merely unassigned, with no stated reservation.
 * ---------------------------------------------------------------------------
 */
export const PACKAGE_NAME = '@gateway/shared';
