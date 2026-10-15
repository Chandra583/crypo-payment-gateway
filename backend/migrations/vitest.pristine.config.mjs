// The DB gate's pristine step (`pnpm run test:db:pristine`): the catalog
// tables equal @gateway/config's catalog, whole, before any test writes a row.
// infrastructure/ci/migrations/db-gate.sh runs it right after the migrations.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/db/catalog-tables.pristine.ts'],
    globalSetup: ['src/db/setup.ts'],
    fileParallelism: false,
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
