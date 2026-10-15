/**
 * Connections for the ledger DB suite. Static or parameterised SQL only
 * (gate 3). Postings run as `app_rw` (SET ROLE), the role services use.
 */
import pg from 'pg';

export type Client = pg.Client;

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

export async function connect(): Promise<Client> {
  const client = new pg.Client({ connectionString: testDatabaseUrl() });
  await client.connect();
  return client;
}

/** A connection acting as app_rw for its whole session. */
export async function connectAsApp(): Promise<Client> {
  const client = await connect();
  await client.query('SET ROLE app_rw');
  return client;
}

/** BEGIN, run, COMMIT; ROLLBACK and rethrow on any error. Returns fn's value. */
export async function inTx<T>(client: Client, fn: () => Promise<T>): Promise<T> {
  await client.query('BEGIN');
  try {
    const value = await fn();
    await client.query('COMMIT');
    return value;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

/** The SQLSTATE or LedgerError code `promise` rejects with; fails if it resolves. */
export async function refusal(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    const e = error as { code?: string };
    return e.code ?? 'no-code';
  }
  throw new Error('expected a refusal, but it succeeded');
}
