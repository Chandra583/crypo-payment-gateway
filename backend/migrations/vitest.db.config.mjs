// The DB suite (`pnpm run test:db`): *.dbtest.ts against MIGRATIONS_TEST_DATABASE_URL,
// a throwaway loopback Postgres (infrastructure/ci/migrations/db-gate.sh starts
// one). Files run one at a time because they share that database. The suite
// never skips: without a database it fails (src/db/setup.ts).
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.dbtest.ts'],
    // Run by the gate's pristine step instead, before any test writes a row:
    // down-all cannot revert 007's catalog rows once ledger legs reference them.
    exclude: ['src/db/lifecycle.dbtest.ts'],
    globalSetup: ['src/db/setup.ts'],
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
