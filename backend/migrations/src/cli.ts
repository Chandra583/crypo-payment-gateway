#!/usr/bin/env node
/**
 * `pnpm --filter @gateway/migrations run migrate up [n]` or `… run migrate down <n|all>`
 * (no `--`: pnpm 11 passes it through to the script).
 *
 * Reads the connection URL from MIGRATIONS_DATABASE_URL and never prints it.
 * Down runs additionally need MIGRATIONS_ALLOW_DOWN=1, a loopback host and a
 * database marked disposable (runner.ts DISPOSABLE_DATABASE_MARKER).
 * Production migrations are a human-reviewed, human-run step (RULES.md §12.6).
 */
import { migrate } from './runner.js';

const USAGE = 'usage: migrate up [n] | migrate down <n|all>';

function parseCount(raw: string | undefined, direction: 'up' | 'down'): number | undefined {
  if (raw === undefined) {
    if (direction === 'down') throw new Error(`down needs an explicit count\n${USAGE}`);
    return undefined;
  }
  if (raw === 'all') return Infinity;
  if (!/^[1-9][0-9]{0,3}$/.test(raw))
    throw new Error(`invalid count ${JSON.stringify(raw)}\n${USAGE}`);
  return Number(raw);
}

async function main(argv: readonly string[]): Promise<void> {
  const [direction, rawCount, ...rest] = argv;
  if ((direction !== 'up' && direction !== 'down') || rest.length > 0) throw new Error(USAGE);
  const databaseUrl = process.env['MIGRATIONS_DATABASE_URL'];
  if (databaseUrl === undefined || databaseUrl === '') {
    throw new Error('MIGRATIONS_DATABASE_URL is not set');
  }
  const count = parseCount(rawCount, direction);
  const applied = await migrate({
    databaseUrl,
    direction,
    ...(count === undefined ? {} : { count }),
    allowDown: process.env['MIGRATIONS_ALLOW_DOWN'] === '1',
  });
  process.stdout.write(`${direction}: ${applied.length} migration(s)\n`);
  for (const { name } of applied) process.stdout.write(`  ${name}\n`);
}

main(process.argv.slice(2)).catch((error: unknown) => {
  process.stderr.write(`migrate: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
