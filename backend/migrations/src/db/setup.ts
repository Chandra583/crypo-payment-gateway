/**
 * Global setup for the DB suite: refuse to run without a loopback test
 * database that carries the disposable marker (never skip, never touch a
 * shared one: the lifecycle test reverts the whole schema), then bring the
 * schema up.
 */
import { assertDisposableDatabase, migrate } from '../runner.js';
import { testDatabaseUrl } from './client.js';

export default async function setup(): Promise<void> {
  const databaseUrl = testDatabaseUrl();
  await assertDisposableDatabase(databaseUrl);
  await migrate({ databaseUrl, direction: 'up', log: () => undefined });
}
