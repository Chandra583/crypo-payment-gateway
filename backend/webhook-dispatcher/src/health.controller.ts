import { Controller, Get } from '@nestjs/common';

/** Canonical service name (charter §2.5 — used verbatim, never re-spelled). */
export const SERVICE_NAME = 'webhook-dispatcher';

export interface HealthPayload {
  readonly status: 'ok';
  readonly service: string;
}

/**
 * GET /v1/health — the only route this skeleton serves (P1.T1.S1).
 *
 * Path matches the signer's FROZEN health route (02-lld-chain.md §9.1), which is
 * the one health path the design pins; aligning all 13 services on it cannot
 * conflict with a frozen interface. Body is deliberately minimal: no version,
 * build, commit or dependency detail — a public liveness probe leaks nothing.
 */
@Controller('health')
export class HealthController {
  @Get()
  check(): HealthPayload {
    return { status: 'ok', service: SERVICE_NAME };
  }
}
