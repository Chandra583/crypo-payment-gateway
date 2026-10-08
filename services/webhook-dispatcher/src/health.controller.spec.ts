import { describe, expect, it } from 'vitest';
import { HealthController, SERVICE_NAME } from './health.controller.js';

describe('webhook-dispatcher health', () => {
  it('reports ok under its canonical service name', () => {
    expect(new HealthController().check()).toEqual({ status: 'ok', service: 'webhook-dispatcher' });
  });

  it('uses the charter §2.5 name verbatim', () => {
    expect(SERVICE_NAME).toBe('webhook-dispatcher');
  });
});
