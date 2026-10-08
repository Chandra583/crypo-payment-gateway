/** Canonical app name (charter §2.5 — used verbatim). */
export const SERVICE_NAME = 'dashboard';

export interface HealthPayload {
  readonly status: 'ok';
  readonly service: string;
}

export function healthPayload(): HealthPayload {
  return { status: 'ok', service: SERVICE_NAME };
}
