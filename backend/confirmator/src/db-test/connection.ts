/**
 * Connections for the confirmator DB suite. The confirmator runs as `app_rw`, the
 * role services use; fixtures are written by the owner. Loopback only.
 */
import pg from 'pg';
import type { Db, DbClient } from '../confirmator.js';

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

export function testDatabaseUrl(): string {
  const url = process.env['MIGRATIONS_TEST_DATABASE_URL'];
  if (url === undefined || url === '') {
    throw new Error(
      'MIGRATIONS_TEST_DATABASE_URL is not set: run infrastructure/ci/migrations/db-gate.sh',
    );
  }
  const parsed = new URL(url);
  if (
    !LOOPBACK.has(parsed.hostname) ||
    parsed.searchParams.has('host') ||
    parsed.searchParams.has('hostaddr')
  ) {
    throw new Error('MIGRATIONS_TEST_DATABASE_URL must point at a loopback host');
  }
  return url;
}

export async function connectOwner(): Promise<pg.Client> {
  const client = new pg.Client({ connectionString: testDatabaseUrl() });
  await client.connect();
  return client;
}

/** A pool whose every connection acts as app_rw. */
export class AppPool implements Db {
  private readonly pool = new pg.Pool({ connectionString: testDatabaseUrl(), max: 4 });

  async connect(): Promise<DbClient> {
    const client = await this.pool.connect();
    await client.query('SET ROLE app_rw');
    return client;
  }

  end(): Promise<void> {
    return this.pool.end();
  }
}
