/**
 * Connections for the DB suite. Every query in src/db is a static string or
 * parameterised ($1…): CI gate 3 forbids built SQL, and the suite holds itself
 * to the same rule as product code.
 */
import pg from 'pg';
import { isLoopbackDatabaseUrl } from '../runner.js';

export type Client = pg.Client;

export function testDatabaseUrl(): string {
  const url = process.env['MIGRATIONS_TEST_DATABASE_URL'];
  if (url === undefined || url === '') {
    throw new Error(
      'MIGRATIONS_TEST_DATABASE_URL is not set: run infrastructure/ci/migrations/db-gate.sh (the DB suite never skips)',
    );
  }
  if (!isLoopbackDatabaseUrl(url)) {
    throw new Error('MIGRATIONS_TEST_DATABASE_URL must point at a loopback postgres:// host');
  }
  return url;
}

export async function connect(): Promise<Client> {
  const client = new pg.Client({ connectionString: testDatabaseUrl() });
  await client.connect();
  return client;
}

/** Runs `fn` on a fresh connection, always closing it. */
export async function withClient<T>(fn: (client: Client) => Promise<T>): Promise<T> {
  const client = await connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

/**
 * Runs `fn` inside a transaction on `client` that is always rolled back, so a
 * failed assertion never leaves a shared connection inside an open transaction.
 */
export async function inRolledBackTxn(client: Client, fn: () => Promise<void>): Promise<void> {
  await client.query('BEGIN');
  try {
    await fn();
  } finally {
    await client.query('ROLLBACK');
  }
}

/**
 * Runs `fn` inside a transaction that is always rolled back, as app_rw
 * (`SET LOCAL ROLE`): privilege checks then use app_rw's grants alone.
 */
export async function asAppRwRolledBack(client: Client, fn: () => Promise<void>): Promise<void> {
  await client.query('BEGIN');
  try {
    await client.query('SET LOCAL ROLE app_rw');
    await fn();
  } finally {
    await client.query('ROLLBACK');
  }
}

/** The SQLSTATE of the error `promise` rejects with; fails if it resolves. */
export async function sqlState(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return (error as { code?: string }).code ?? 'no-sqlstate';
  }
  throw new Error('expected the statement to fail, but it succeeded');
}

/** The error message `promise` rejects with; fails if it resolves. */
export async function errorMessage(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error('expected the statement to fail, but it succeeded');
}
