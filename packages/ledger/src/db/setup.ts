/**
 * Global setup: the database must be loopback, marked disposable by its owner,
 * and migrated through 005 (the ledger hardening this package relies on).
 */
import { connect } from './connection.js';

export default async function setup(): Promise<void> {
  const c = await connect();
  try {
    const marker = await c.query<{ marker: string | null }>(
      `SELECT pg_catalog.shobj_description(d.oid, 'pg_database') AS marker
         FROM pg_catalog.pg_database d WHERE d.datname = pg_catalog.current_database()`,
    );
    if (marker.rows[0]?.marker !== 'gateway-disposable') {
      throw new Error('refusing: the test database is not marked disposable');
    }
    const applied = await c.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM pgmigrations WHERE name = '005_ledger_hardening'`,
    );
    if (applied.rows[0]?.n !== '1')
      throw new Error('migration 005_ledger_hardening is not applied');
  } finally {
    await c.end();
  }
}
