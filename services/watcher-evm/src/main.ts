import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

/** Local defaults only. Real deployments inject PORT/HOST (charter §2.14, ECS task env). */
const DEFAULT_PORT = 3010;
const DEFAULT_HOST = '127.0.0.1';

/**
 * Parse PORT strictly. `??` would only guard null/undefined, but an env var set to
 * "" or a non-numeric string coerces to 0/NaN, which Node binds as a RANDOM
 * ephemeral port — the service looks healthy while every probe against the expected
 * port fails. Fail loudly instead (DESIGN I.4 #8: fail toward safety and visibility).
 */
function resolvePort(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return DEFAULT_PORT;
  const n = Number(raw.trim());
  if (!Number.isInteger(n) || n < 0 || n > 65535) {
    throw new Error(`Invalid PORT: ${JSON.stringify(raw)} — expected an integer 0-65535`);
  }
  return n;
}

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
  // Yields GET /v1/health — path-versioned per charter §2.10.
  app.setGlobalPrefix('v1');
  // Loopback by default: nothing in this skeleton should be reachable off-host.
  // HOST is injectable so a container can bind its task ENI address (needed at P1.T3,
  // where the ECS/ALB health probe arrives on a non-loopback interface).
  const host = process.env['HOST']?.trim() || DEFAULT_HOST;
  await app.listen(resolvePort(process.env['PORT']), host);
}

void bootstrap();
