// The DB gate's pristine step (`pnpm run test:db:pristine`), on the freshly
// migrated database before any test writes a row: the migration lifecycle
// (up → down all → up, identical catalog; down-all must not meet test rows
// that reference 007's catalog) and the catalog tables equal to
// @gateway/config's catalog, whole. db-gate.sh runs it right after migrating.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/db/lifecycle.dbtest.ts', 'src/db/catalog-tables.pristine.ts'],
    globalSetup: ['src/db/setup.ts'],
    fileParallelism: false,
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
