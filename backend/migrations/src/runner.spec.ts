import { describe, expect, it } from 'vitest';
import {
  assertDownPermitted,
  isLoopbackDatabaseUrl,
  migrate,
  MIGRATIONS_DIR,
  runnerOptions,
} from './runner.js';

const LOCAL = 'postgres://u:p@127.0.0.1:5432/gateway';

describe('down runs are local only (RULES.md §6.9: forward-only in shared environments)', () => {
  it.each([
    ['postgres://u:p@127.0.0.1:5432/gateway', true],
    ['postgresql://u:p@localhost/gateway', true],
    ['postgres://u:p@[::1]:5432/gateway', true],
    ['postgres://u:p@db.internal:5432/gateway', false],
    ['postgres://u:p@localhost.example.com/gateway', false],
    ['postgres://u:p@127.0.0.1:5432/gateway?host=db.internal', false],
    ['postgres://u:p@127.0.0.1/gateway?hostaddr=10.0.0.5', false],
    ['mysql://u:p@127.0.0.1/gateway', false],
    ['not a url', false],
  ] as const)('%s → loopback %s', (url, expected) => {
    expect(isLoopbackDatabaseUrl(url)).toBe(expected);
  });

  it('needs the explicit flag and a loopback host', () => {
    expect(() => assertDownPermitted(LOCAL, undefined)).toThrow(/MIGRATIONS_ALLOW_DOWN/);
    expect(() => assertDownPermitted(LOCAL, false)).toThrow(/MIGRATIONS_ALLOW_DOWN/);
    expect(() => assertDownPermitted('postgres://u:p@db.internal/gateway', true)).toThrow(
      /loopback/,
    );
    expect(() => assertDownPermitted(LOCAL, true)).not.toThrow();
  });

  it('refuses before connecting: a remote down never reaches the network', async () => {
    // An unresolvable host would fail on connect; the guard must fire first.
    await expect(
      migrate({
        databaseUrl: 'postgres://u:p@unresolvable.invalid/gateway',
        direction: 'down',
        count: 1,
        allowDown: true,
      }),
    ).rejects.toThrow(/loopback/);
  });

  it.each([0, -1, 1.5, Number.NaN])('rejects count %s before connecting', async (count) => {
    await expect(
      migrate({
        databaseUrl: 'postgres://u:p@unresolvable.invalid/gateway',
        direction: 'up',
        count,
      }),
    ).rejects.toThrow(/count/);
  });
});

describe('runner options', () => {
  it('pins the directory, bookkeeping table, order check and per-file transactions', () => {
    const o = runnerOptions({ databaseUrl: LOCAL, direction: 'up', log: () => undefined });
    expect(MIGRATIONS_DIR.endsWith('/backend/migrations/sql')).toBe(true);
    expect(o).toMatchObject({
      dir: MIGRATIONS_DIR,
      migrationsTable: 'pgmigrations',
      schema: 'public',
      direction: 'up',
      checkOrder: true,
      singleTransaction: false,
      advisoryLockMode: 'fail',
    });
    expect('count' in o).toBe(false);
  });
});
