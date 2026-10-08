import { describe, expect, it } from 'vitest';
import { SERVICE_NAME, healthPayload } from './health';
import { GET } from './route';

describe('dashboard health', () => {
  it('reports ok under its canonical app name', () => {
    expect(healthPayload()).toEqual({ status: 'ok', service: 'dashboard' });
  });

  it('serves that payload as JSON', async () => {
    const res = GET();
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ status: 'ok', service: 'dashboard' });
  });

  it('uses the charter §2.5 name verbatim', () => {
    expect(SERVICE_NAME).toBe('dashboard');
  });
});
