/**
 * The app_rw privilege matrix, read back from the catalog and exercised:
 * exactly the grant class of each table (manifest.ts), nothing on the
 * migration bookkeeping, no way to switch the ledger's guards off.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GRANT_CLASSES, MANIFEST } from '../check/manifest.js';
import { asAppRwRolledBack, connect, sqlState, type Client } from './client.js';

const PRIVILEGES = [
  'SELECT',
  'INSERT',
  'UPDATE',
  'DELETE',
  'TRUNCATE',
  'REFERENCES',
  'TRIGGER',
] as const;

let c: Client;
beforeAll(async () => {
  c = await connect();
});
afterAll(async () => {
  await c.end();
});

async function has(sql: string, args: readonly unknown[]): Promise<boolean> {
  const result = await c.query<{ ok: boolean }>(sql, [...args]);
  return result.rows[0]?.ok === true;
}

describe('app_rw privileges', () => {
  it.each(Object.entries(MANIFEST))('%s: exactly its grant class', async (table, spec) => {
    const granted: string[] = [];
    for (const privilege of PRIVILEGES) {
      // has_any_column_privilege also sees a column-level grant, which
      // has_table_privilege ignores (a column UPDATE on the ledger would pass it).
      const columnLevel = ['SELECT', 'INSERT', 'UPDATE', 'REFERENCES'].includes(privilege);
      const held = columnLevel
        ? await has(`SELECT has_any_column_privilege('app_rw', $1, $2) AS ok`, [table, privilege])
        : await has(`SELECT has_table_privilege('app_rw', $1, $2) AS ok`, [table, privilege]);
      if (held) granted.push(privilege);
    }
    expect(granted.sort()).toEqual([...GRANT_CLASSES[spec.grant]].sort());
  });

  it('no column-level ACL exists anywhere in the schema', async () => {
    const r = await c.query<{ col: string }>(
      `SELECT c.relname || '.' || a.attname AS col
         FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid
        WHERE c.relnamespace = 'public'::regnamespace AND a.attacl IS NOT NULL`,
    );
    expect(r.rows).toEqual([]);
  });

  it('every trigger is enabled and every function pins search_path (GD-68)', async () => {
    const triggers = await c.query<{ name: string; enabled: string }>(
      `SELECT t.tgname AS name, t.tgenabled::text AS enabled
         FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
        WHERE c.relnamespace = 'public'::regnamespace AND NOT t.tgisinternal`,
    );
    // 8 set_updated_at + ledger_entries_immutable, _no_truncate, ledger_balance_chk,
    // (migration 005) ledger_entries_leg_matches_account, (006) chain_policy_set_updated_at
    // and (008) chain_events_guard.
    expect(triggers.rows.length).toBe(14);
    expect(triggers.rows.filter((t) => t.enabled !== 'O')).toEqual([]);
    const functions = await c.query<{ name: string; config: string[] | null }>(
      `SELECT p.proname AS name, p.proconfig AS config FROM pg_proc p
        WHERE p.pronamespace = 'public'::regnamespace
          AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
        ORDER BY 1`,
    );
    expect(functions.rows.map((f) => f.name)).toEqual([
      'assert_group_balanced',
      'assert_leg_matches_account',
      'chain_events_guard',
      'ensure_monthly_partitions',
      'raise_append_only',
      'set_updated_at',
    ]);
    for (const f of functions.rows) {
      expect(f.config?.filter((x) => x.startsWith('search_path='))).toEqual([
        'search_path=public, pg_temp',
      ]);
    }
  });

  it('partitions carry no grants of their own (access goes through the parent)', async () => {
    const children = await c.query<{ name: string }>(
      `SELECT i.inhrelid::regclass::text AS name FROM pg_inherits i
        WHERE i.inhparent IN ('chain_txs'::regclass, 'webhook_deliveries'::regclass)`,
    );
    expect(children.rows.length).toBe(8);
    for (const { name } of children.rows) {
      for (const privilege of PRIVILEGES) {
        expect(
          await has(`SELECT has_table_privilege('app_rw', $1, $2) AS ok`, [name, privilege]),
        ).toBe(false);
      }
    }
  });

  it('is a NOLOGIN role with no elevated attributes and no memberships', async () => {
    const role = await c.query<Record<string, boolean>>(
      `SELECT rolcanlogin, rolsuper, rolcreaterole, rolcreatedb, rolreplication, rolbypassrls
         FROM pg_roles WHERE rolname = 'app_rw'`,
    );
    expect(role.rows).toEqual([
      {
        rolcanlogin: false,
        rolsuper: false,
        rolcreaterole: false,
        rolcreatedb: false,
        rolreplication: false,
        rolbypassrls: false,
      },
    ]);
    const memberships = await c.query<{ n: string }>(
      `SELECT count(*)::text AS n FROM pg_auth_members m JOIN pg_roles r ON r.oid = m.member WHERE r.rolname = 'app_rw'`,
    );
    expect(memberships.rows[0]?.n).toBe('0');
  });

  it('can use the schema but not create in it; cannot touch pgmigrations or run partition maintenance', async () => {
    expect(await has(`SELECT has_schema_privilege('app_rw', 'public', 'USAGE') AS ok`, [])).toBe(
      true,
    );
    expect(await has(`SELECT has_schema_privilege('app_rw', 'public', 'CREATE') AS ok`, [])).toBe(
      false,
    );
    for (const privilege of PRIVILEGES) {
      expect(
        await has(`SELECT has_table_privilege('app_rw', 'pgmigrations', $1) AS ok`, [privilege]),
      ).toBe(false);
    }
    expect(
      await has(
        `SELECT has_function_privilege('app_rw', 'ensure_monthly_partitions(regclass, integer, timestamptz)', 'EXECUTE') AS ok`,
        [],
      ),
    ).toBe(false);
  });

  it('cannot switch off triggers, replication-role them away, or create objects in the schema or database', async () => {
    expect(
      await has(`SELECT has_database_privilege('app_rw', current_database(), 'CREATE') AS ok`, []),
    ).toBe(false);
    await asAppRwRolledBack(c, async () => {
      await c.query('SAVEPOINT s');
      expect(
        await sqlState(
          c.query('ALTER TABLE ledger_entries DISABLE TRIGGER ledger_entries_immutable'),
        ),
      ).toBe('42501');
      await c.query('ROLLBACK TO SAVEPOINT s');
      expect(await sqlState(c.query(`SET LOCAL session_replication_role = 'replica'`))).toBe(
        '42501',
      );
      await c.query('ROLLBACK TO SAVEPOINT s');
      expect(await sqlState(c.query('CREATE TABLE public.ledger_shadow (id text)'))).toBe('42501');
      await c.query('ROLLBACK TO SAVEPOINT s');
      expect(
        await sqlState(
          c.query(`CREATE FUNCTION public.f() RETURNS int LANGUAGE sql AS 'SELECT 1'`),
        ),
      ).toBe('42501');
      await c.query('ROLLBACK TO SAVEPOINT s');
      expect(await sqlState(c.query(`SELECT ensure_monthly_partitions('chain_txs')`))).toBe(
        '42501',
      );
    });
  });
});
