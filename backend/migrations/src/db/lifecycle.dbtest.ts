/**
 * Graph 19 node 5: the migrations apply, revert completely, and re-apply to
 * the identical catalog. Leaves the schema up for the other files. Runs in
 * the gate's pristine step (vitest.pristine.config.mjs), before any test
 * writes: 007's Down deletes the catalog rows, which ledger legs written by
 * other tests would still reference (CI file order exposed it, 2026-10-15).
 */
import { describe, expect, it } from 'vitest';
import { DISPOSABLE_DATABASE_MARKER, migrate } from '../runner.js';
import { MIGRATION_FILES } from '../check/manifest.js';
import { loadMigrationSources } from '../check/load.js';
import { parseMigration } from '../check/rules.js';
import {
  errorMessage,
  inRolledBackTxn,
  testDatabaseUrl,
  withClient,
  type Client,
} from './client.js';

/** Everything the migrations own in `public`, rendered as text, extension members excluded. */
const FINGERPRINT_SQL = `
  SELECT 'rel ' || c.relname || ' ' || c.relkind::text || ' ' || coalesce(c.relacl::text, '') AS item
    FROM pg_class c
   WHERE c.relnamespace = 'public'::regnamespace AND c.relname NOT LIKE 'pgmigrations%'
     AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = c.oid AND d.deptype = 'e')
  UNION ALL
  SELECT 'col ' || c.relname || '.' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod)
         || ' notnull=' || a.attnotnull || ' default=' || coalesce(pg_get_expr(ad.adbin, ad.adrelid), '')
    FROM pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid
    LEFT JOIN pg_attrdef ad ON ad.adrelid = a.attrelid AND ad.adnum = a.attnum
   WHERE c.relnamespace = 'public'::regnamespace AND c.relname NOT LIKE 'pgmigrations%'
     AND c.relkind IN ('r', 'p') AND a.attnum > 0 AND NOT a.attisdropped
  UNION ALL
  SELECT 'con ' || conrelid::regclass::text || ' ' || conname || ' ' || pg_get_constraintdef(oid)
    FROM pg_constraint WHERE connamespace = 'public'::regnamespace AND conrelid <> 0
     AND conrelid::regclass::text NOT LIKE 'pgmigrations%'
  UNION ALL
  SELECT 'idx ' || pg_get_indexdef(i.indexrelid)
    FROM pg_index i JOIN pg_class c ON c.oid = i.indrelid
   WHERE c.relnamespace = 'public'::regnamespace AND c.relname NOT LIKE 'pgmigrations%'
  UNION ALL
  SELECT 'trg ' || pg_get_triggerdef(t.oid)
    FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
   WHERE c.relnamespace = 'public'::regnamespace AND NOT t.tgisinternal
  UNION ALL
  SELECT 'fn ' || pg_get_functiondef(p.oid) || ' acl=' || coalesce(p.proacl::text, '')
    FROM pg_proc p
   WHERE p.pronamespace = 'public'::regnamespace
     AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
  UNION ALL
  SELECT 'comment ' || c.relname || '.' || a.attname || ' ' || col_description(c.oid, a.attnum)
    FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
   WHERE c.relnamespace = 'public'::regnamespace AND col_description(c.oid, a.attnum) IS NOT NULL
  UNION ALL
  SELECT 'ext ' || extname FROM pg_extension WHERE extname <> 'plpgsql'
  UNION ALL
  SELECT 'schema-acl ' || coalesce(nspacl::text, '') FROM pg_namespace WHERE nspname = 'public'
  ORDER BY 1`;

/**
 * The catalog as sorted text. Partition names carry the month the migration
 * ran in; they are normalised so a run that straddles a UTC month boundary
 * compares equal (the window and the bounds are tested in schema.dbtest.ts).
 */
async function fingerprint(c: Client): Promise<string[]> {
  const result = await c.query<{ item: string }>(FINGERPRINT_SQL);
  return result.rows.map((r) => r.item.replace(/_p[0-9]{6}/g, '_pYYYYMM')).sort();
}

describe('migration lifecycle (graph 19 node 5)', () => {
  it('up → down all → up reproduces the identical catalog', async () => {
    const url = testDatabaseUrl();
    const quiet = { databaseUrl: url, log: () => undefined } as const;
    await migrate({ ...quiet, direction: 'up' });
    const before = await withClient(fingerprint);
    expect(before.filter((i) => i.startsWith('rel ')).length).toBeGreaterThan(28);

    const reverted = await migrate({
      ...quiet,
      direction: 'down',
      count: Infinity,
      allowDown: true,
    });
    expect(reverted.map((m) => `${m.name}.sql`)).toEqual([...MIGRATION_FILES].reverse());

    await withClient(async (c) => {
      // Down leaves nothing behind but node-pg-migrate's own bookkeeping table.
      expect(await fingerprint(c)).toEqual(['schema-acl ' + (await publicAclWithoutAppRw(c))]);
      const applied = await c.query<{ n: string }>('SELECT count(*)::text AS n FROM pgmigrations');
      expect(applied.rows[0]?.n).toBe('0');
      const role = await c.query<{ n: string }>(
        `SELECT count(*)::text AS n FROM pg_roles WHERE rolname = 'app_rw'`,
      );
      expect(role.rows[0]?.n).toBe('1'); // cluster-wide; never dropped
    });

    const reapplied = await migrate({ ...quiet, direction: 'up' });
    expect(reapplied.map((m) => `${m.name}.sql`)).toEqual([...MIGRATION_FILES]);
    expect(await withClient(fingerprint)).toEqual(before);
  });

  it('down is refused without the flag or off loopback, before any connection', async () => {
    const url = testDatabaseUrl();
    await expect(migrate({ databaseUrl: url, direction: 'down', count: 1 })).rejects.toThrow(
      /MIGRATIONS_ALLOW_DOWN/,
    );
    await expect(
      migrate({
        databaseUrl: 'postgres://u:p@db.internal:5432/gateway',
        direction: 'down',
        count: 1,
        allowDown: true,
      }),
    ).rejects.toThrow(/loopback/);
  });

  it('down is refused on a loopback database without the disposable marker (a tunnel looks local)', async () => {
    const url = testDatabaseUrl();
    // Two static statements (gate 3: no built SQL). The literal is the runner's marker.
    expect(DISPOSABLE_DATABASE_MARKER).toBe('gateway-disposable');
    const setMarker = (on: boolean) =>
      withClient((c) =>
        c.query(
          on
            ? `DO $$ BEGIN EXECUTE format('COMMENT ON DATABASE %I IS %L', current_database(), 'gateway-disposable'); END $$`
            : `DO $$ BEGIN EXECUTE format('COMMENT ON DATABASE %I IS NULL', current_database()); END $$`,
        ),
      );
    await setMarker(false);
    try {
      await expect(
        migrate({
          databaseUrl: url,
          direction: 'down',
          count: 1,
          allowDown: true,
          log: () => undefined,
        }),
      ).rejects.toThrow(/not marked disposable/);
      const applied = await withClient((c) =>
        c.query<{ n: string }>('SELECT count(*)::text AS n FROM pgmigrations'),
      );
      expect(applied.rows[0]?.n).toBe(String(MIGRATION_FILES.length));
      // The guard is also in the SQL: run each Down section directly, as another
      // client would (e.g. node-pg-migrate's own CLI). Each must refuse.
      await withClient(async (c) => {
        for (const source of loadMigrationSources()) {
          const downSql = parseMigration(source).downSql ?? '';
          await inRolledBackTxn(c, async () => {
            expect(await errorMessage(c.query(downSql))).toMatch(
              /refusing to revert: database \S+ is not marked disposable/,
            );
          });
        }
        const tables = await c.query<{ n: string }>(
          `SELECT count(*)::text AS n FROM pg_tables WHERE schemaname = 'public' AND tablename = 'ledger_entries'`,
        );
        expect(tables.rows[0]?.n).toBe('1');
        // A temp table named pg_database cannot fake the marker: the guard reads
        // pg_catalog explicitly (unqualified names resolve pg_temp first).
        await inRolledBackTxn(c, async () => {
          await c.query(`COMMENT ON DATABASE postgres IS 'gateway-disposable'`);
          await c.query(
            `CREATE TEMP TABLE pg_database AS
               SELECT oid, pg_catalog.current_database()::name AS datname
                 FROM pg_catalog.pg_database WHERE datname = 'postgres'`,
          );
          // Positive control: the shadow does fool an unqualified read of the marker.
          await c.query(
            `DO $$ BEGIN
               IF coalesce(shobj_description((SELECT oid FROM pg_database WHERE datname = current_database()), 'pg_database'), '')
                  <> 'gateway-disposable' THEN RAISE EXCEPTION 'shadow did not take effect'; END IF;
             END $$`,
          );
          const down004 = parseMigration(
            loadMigrationSources().find((x) => x.file === '004_events_outbox.sql') ?? {
              file: '',
              content: '',
            },
          ).downSql;
          expect(await errorMessage(c.query(down004 ?? ''))).toMatch(/not marked disposable/);
        });
      });
    } finally {
      await setMarker(true);
    }
  });
});

async function publicAclWithoutAppRw(c: Client): Promise<string> {
  const result = await c.query<{ acl: string }>(
    `SELECT coalesce(nspacl::text, '') AS acl FROM pg_namespace WHERE nspname = 'public'`,
  );
  const acl = result.rows[0]?.acl ?? '';
  expect(acl).not.toContain('app_rw=');
  return acl;
}
