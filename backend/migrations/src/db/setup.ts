/**
 * Global setup for the DB suite: refuse to run without a loopback test
 * database (never skip, never touch a shared one), then bring the schema up.
 */
import { migrate } from '../runner.js';
import { testDatabaseUrl } from './client.js';

export default async function setup(): Promise<void> {
  await migrate({ databaseUrl: testDatabaseUrl(), direction: 'up', log: () => undefined });
}
