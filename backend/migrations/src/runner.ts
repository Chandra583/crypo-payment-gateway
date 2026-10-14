/**
 * Programmatic migration runner over node-pg-migrate (RULES.md §6.9: raw SQL,
 * forward-only in shared environments). The SQL files in `../sql` are the
 * migrations; this module only pins how they are applied.
 *
 * Agents never run this against production (CLAUDE.md; RULES.md §12.6).
 */
import { fileURLToPath } from 'node:url';
import { runner, type RunnerOption } from 'node-pg-migrate';

/** `sql/` at the package root, from both `src/` (tests) and `dist/` (the CLI). */
export const MIGRATIONS_DIR = fileURLToPath(new URL('../sql', import.meta.url));
export const MIGRATIONS_TABLE = 'pgmigrations';
export const MIGRATIONS_SCHEMA = 'public';

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

export interface MigrateOptions {
  readonly databaseUrl: string;
  readonly direction: 'up' | 'down';
  /** Number of migrations to apply or revert; omit for all pending (up) or one (down). */
  readonly count?: number;
  /**
   * Down runs are local and CI only. They need this flag AND a loopback host;
   * the CLI sets it from MIGRATIONS_ALLOW_DOWN=1.
   */
  readonly allowDown?: boolean;
  /** Progress lines; defaults to stderr. Never receives the connection URL. */
  readonly log?: (line: string) => void;
}

export interface AppliedMigration {
  readonly name: string;
}

/** True when `databaseUrl` is a postgres URL whose host is loopback. */
export function isLoopbackDatabaseUrl(databaseUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    return false;
  }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') return false;
  // A `host` query parameter overrides the authority in libpq-style URLs; refuse it.
  if (url.searchParams.has('host') || url.searchParams.has('hostaddr')) return false;
  return LOOPBACK_HOSTS.has(url.hostname);
}

export function assertDownPermitted(databaseUrl: string, allowDown: boolean | undefined): void {
  if (allowDown !== true) {
    throw new Error('down migrations are disabled: set MIGRATIONS_ALLOW_DOWN=1 (local or CI only)');
  }
  if (!isLoopbackDatabaseUrl(databaseUrl)) {
    throw new Error('down migrations run only against a loopback postgres:// host');
  }
}

export function runnerOptions(options: MigrateOptions): RunnerOption {
  const log = options.log ?? ((line: string) => process.stderr.write(`${line}\n`));
  return {
    databaseUrl: options.databaseUrl,
    dir: MIGRATIONS_DIR,
    migrationsTable: MIGRATIONS_TABLE,
    schema: MIGRATIONS_SCHEMA,
    direction: options.direction,
    ...(options.count === undefined ? {} : { count: options.count }),
    checkOrder: true,
    // Each migration commits on its own, so a failure leaves the earlier ones
    // applied and recorded, and the failed one fully rolled back.
    singleTransaction: false,
    advisoryLockMode: 'fail',
    logger: { info: log, warn: log, error: log },
  };
}

export async function migrate(options: MigrateOptions): Promise<AppliedMigration[]> {
  if (options.direction === 'down') assertDownPermitted(options.databaseUrl, options.allowDown);
  if (
    options.count !== undefined &&
    !(Number.isInteger(options.count) || options.count === Infinity)
  ) {
    throw new Error(`count must be a positive integer or Infinity, got ${options.count}`);
  }
  if (options.count !== undefined && options.count < 1) {
    throw new Error(`count must be at least 1, got ${options.count}`);
  }
  const applied = await runner(runnerOptions(options));
  return applied.map(({ name }) => ({ name }));
}
