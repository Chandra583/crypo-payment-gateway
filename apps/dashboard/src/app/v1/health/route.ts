import { healthPayload } from './health';

/**
 * GET /v1/health — matches the signer's FROZEN health route (02-lld-chain.md §9.1).
 * Minimal body by design: a public liveness probe leaks no version or build detail.
 *
 * A Next route module may export ONLY handlers and Next's own config keys, so the
 * payload lives in ./health.ts. Next's generated validator enforces this — it is in
 * the TS program because tsconfig excludes node_modules only; adding ".next" to
 * exclude would cancel the include of .next/types and silently disable ALL route
 * type-checking (exclude wins over include).
 */
export function GET(): Response {
  return Response.json(healthPayload());
}
