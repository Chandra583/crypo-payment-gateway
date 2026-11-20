// The confirmator DB suite (`pnpm run test:db`): *.dbtest.ts against
// MIGRATIONS_TEST_DATABASE_URL, a migrated throwaway loopback Postgres marked
// disposable (infrastructure/ci/migrations/db-gate.sh prepares one and runs
// this after the watcher suite). Never skips: without one it fails.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.dbtest.ts'],
    globalSetup: ['src/db-test/setup.ts'],
    fileParallelism: false,
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
