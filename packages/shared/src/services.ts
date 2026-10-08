/**
 * Canonical service names — charter §2.5, verbatim (RULES.md §1.2). The 13
 * deployable services; `postgres`/`redis` are shared infra, not services.
 */
export const SERVICE_NAMES = [
  'api',
  'checkout',
  'dashboard',
  'admin',
  'watcher-evm',
  'watcher-tron',
  'confirmator',
  'sweeper',
  'payout',
  'signer',
  'webhook-dispatcher',
  'billing',
  'pricing',
] as const;

export type ServiceName = (typeof SERVICE_NAMES)[number];

/**
 * Body of `GET /v1/health` (the signer's frozen route, 02-lld §9.1). Kept
 * minimal on purpose: a public liveness probe leaks no version or dependency
 * detail. The 13 per-service copies still declare their own; moving them onto
 * this type is a follow-up (see the note in index.ts).
 */
export interface HealthPayload {
  readonly status: 'ok';
  readonly service: ServiceName;
}

export function healthPayload(service: ServiceName): HealthPayload {
  return { status: 'ok', service };
}
