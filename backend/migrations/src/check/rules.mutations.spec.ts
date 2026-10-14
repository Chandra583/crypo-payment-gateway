/**
 * RULES.md §8.11: a check is only trusted once it has been seen to fail. Each
 * case plants one defect in a copy of the real migrations and requires the
 * named rule to report it. A mutation that no longer applies (its `find` text
 * is gone) fails the test too, so this list cannot rot silently.
 */
import { describe, expect, it } from 'vitest';
import { checkMigrations, type RuleId } from './rules.js';
import { loadMigrationSources } from './load.js';

interface Mutation {
  readonly name: string;
  readonly file: string;
  readonly find: string;
  readonly replace: string;
  readonly rule: RuleId;
}

const M: readonly Mutation[] = [
  {
    name: 'a foreign key without an explicit ON DELETE',
    file: '002_money_in_core.sql',
    find: 'merchant_id     TEXT NOT NULL REFERENCES merchants(id) ON DELETE RESTRICT,',
    replace: 'merchant_id     TEXT NOT NULL REFERENCES merchants(id),',
    rule: 'on-delete',
  },
  {
    name: 'CASCADE on a money table',
    file: '002_money_in_core.sql',
    find: 'payment_id     TEXT NOT NULL UNIQUE REFERENCES payments(id) ON DELETE RESTRICT,',
    replace: 'payment_id     TEXT NOT NULL UNIQUE REFERENCES payments(id) ON DELETE CASCADE,',
    rule: 'on-delete',
  },
  {
    name: 'a foreign key outside the 28-table closure',
    file: '004_events_outbox.sql',
    find: 'endpoint_id TEXT NOT NULL,',
    replace: 'endpoint_id TEXT NOT NULL REFERENCES payouts(id) ON DELETE RESTRICT,',
    rule: 'on-delete',
  },
  {
    name: "the design's {26} ULID pattern instead of the shared one",
    file: '002_money_in_core.sql',
    find: "'^pay_[0-7][0-9A-HJKMNP-TV-Z]{25}$'",
    replace: "'^pay_[0-9A-HJKMNP-TV-Z]{26}$'",
    rule: 'id-check',
  },
  {
    name: 'a payment state dropped from the CHECK',
    file: '002_money_in_core.sql',
    find: "'energy_provisioning','sweeping','settled',",
    replace: "'sweeping','settled',",
    rule: 'vocabulary',
  },
  {
    name: 'an event type outside the charter §2.9 catalog',
    file: '004_events_outbox.sql',
    find: "'batch.completed')),",
    replace: "'batch.completed','payment.refunded')),",
    rule: 'vocabulary',
  },
  {
    name: 'a stored balance',
    file: '003_ledger.sql',
    find: '  currency_mode TEXT NOT NULL',
    replace: '  balance NUMERIC(78,0),\n  currency_mode TEXT NOT NULL',
    rule: 'no-balance',
  },
  {
    name: 'a floating amount',
    file: '003_ledger.sql',
    find: 'amount_base   NUMERIC(78,0) CHECK (amount_base > 0),',
    replace: 'amount_base   DOUBLE PRECISION CHECK (amount_base > 0),',
    rule: 'money-types',
  },
  {
    name: 'a scaled NUMERIC amount',
    file: '002_money_in_core.sql',
    find: 'asset_amount_due    NUMERIC(78,0) NOT NULL,',
    replace: 'asset_amount_due    NUMERIC(38,18) NOT NULL,',
    rule: 'money-types',
  },
  {
    name: 'fiat minor units as INTEGER',
    file: '002_money_in_core.sql',
    find: 'fiat_amount_minor   BIGINT NOT NULL',
    replace: 'fiat_amount_minor   INTEGER NOT NULL',
    rule: 'money-types',
  },
  {
    name: 'a timestamp without time zone',
    file: '002_money_in_core.sql',
    find: 'quote_expires_at    timestamptz NOT NULL,',
    replace: 'quote_expires_at    timestamp NOT NULL,',
    rule: 'time-types',
  },
  {
    name: 'a state column without its CHECK',
    file: '004_events_outbox.sql',
    find: "status        TEXT NOT NULL DEFAULT 'pending'\n                CHECK (status IN ('pending','delivering','delivered','dead')),",
    replace: "status        TEXT NOT NULL DEFAULT 'pending',",
    rule: 'state-columns',
  },
  {
    name: 'a DEFAULT partition',
    file: '002_money_in_core.sql',
    find: "SELECT ensure_monthly_partitions('chain_txs');",
    replace:
      "SELECT ensure_monthly_partitions('chain_txs');\nCREATE TABLE chain_txs_overflow PARTITION OF chain_txs DEFAULT;",
    rule: 'partitions',
  },
  {
    name: 'a partitioned table with no partition window',
    file: '004_events_outbox.sql',
    find: "SELECT ensure_monthly_partitions('webhook_deliveries');",
    replace: '',
    rule: 'partitions',
  },
  {
    name: 'an updated_at column without its trigger',
    file: '002_money_in_core.sql',
    find: 'CREATE TRIGGER payments_set_updated_at BEFORE UPDATE ON payments\n  FOR EACH ROW EXECUTE FUNCTION set_updated_at();',
    replace: '',
    rule: 'updated-at',
  },
  {
    name: 'UPDATE granted on the ledger',
    file: '003_ledger.sql',
    find: 'GRANT SELECT, INSERT ON ledger_entries TO app_rw;',
    replace: 'GRANT SELECT, INSERT, UPDATE ON ledger_entries TO app_rw;',
    rule: 'grants',
  },
  {
    name: 'DELETE granted on payments',
    file: '002_money_in_core.sql',
    find: 'GRANT SELECT, INSERT, UPDATE ON payment_links,',
    replace: 'GRANT DELETE ON payments TO app_rw;\nGRANT SELECT, INSERT, UPDATE ON payment_links,',
    rule: 'grants',
  },
  {
    name: 'a grant to PUBLIC',
    file: '004_events_outbox.sql',
    find: 'GRANT SELECT, INSERT ON events, webhook_deliveries TO app_rw;',
    replace: 'GRANT SELECT, INSERT ON events, webhook_deliveries TO PUBLIC;',
    rule: 'grants',
  },
  {
    name: 'a manifest table with no grant',
    file: '001_catalog_identity.sql',
    find: 'GRANT SELECT, INSERT ON tos_acceptances TO app_rw;',
    replace: '',
    rule: 'grants',
  },
  {
    name: 'the ledger immutability trigger removed',
    file: '003_ledger.sql',
    find: 'CREATE TRIGGER ledger_entries_immutable BEFORE UPDATE OR DELETE ON ledger_entries\n  FOR EACH ROW EXECUTE FUNCTION raise_append_only();',
    replace: '',
    rule: 'append-only',
  },
  {
    name: 'the ledger TRUNCATE trigger removed',
    file: '003_ledger.sql',
    find: 'CREATE TRIGGER ledger_entries_no_truncate BEFORE TRUNCATE ON ledger_entries\n  FOR EACH STATEMENT EXECUTE FUNCTION raise_append_only();',
    replace: '',
    rule: 'append-only',
  },
  {
    name: 'the balanced-group trigger made immediate',
    file: '003_ledger.sql',
    find: '  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_group_balanced();',
    replace: '  FOR EACH ROW EXECUTE FUNCTION assert_group_balanced();',
    rule: 'append-only',
  },
  {
    name: 'the post-once index made non-unique',
    file: '003_ledger.sql',
    find: 'CREATE UNIQUE INDEX ledger_entries_once_uq',
    replace: 'CREATE INDEX ledger_entries_once_uq',
    rule: 'append-only',
  },
  {
    name: 'the balanced-group function left with a caller-controlled search_path (GD-68)',
    file: '003_ledger.sql',
    find: 'ALTER FUNCTION assert_group_balanced() SET search_path = public, pg_temp;',
    replace: '',
    rule: 'functions',
  },
  {
    name: 'a trigger function without a pinned search_path',
    file: '001_catalog_identity.sql',
    find: 'CREATE FUNCTION set_updated_at() RETURNS trigger\n  LANGUAGE plpgsql\n  SET search_path = public, pg_temp\n',
    replace: 'CREATE FUNCTION set_updated_at() RETURNS trigger\n  LANGUAGE plpgsql\n',
    rule: 'functions',
  },
  {
    name: 'a SECURITY DEFINER function',
    file: '001_catalog_identity.sql',
    find: 'CREATE FUNCTION raise_append_only() RETURNS trigger\n  LANGUAGE plpgsql\n',
    replace:
      'CREATE FUNCTION raise_append_only() RETURNS trigger\n  LANGUAGE plpgsql\n  SECURITY DEFINER\n',
    rule: 'functions',
  },
  {
    name: 'the partition function callable by anyone',
    file: '001_catalog_identity.sql',
    find: 'REVOKE EXECUTE ON FUNCTION ensure_monthly_partitions(regclass, integer, timestamptz) FROM PUBLIC;',
    replace: '',
    rule: 'functions',
  },
  {
    name: 'a comment line the runner would read as a second down marker',
    file: '002_money_in_core.sql',
    find: '-- D §2.11\n',
    replace: '-- Down migration notes: see README\n',
    rule: 'sections',
  },
  {
    name: 'a statement before the up marker (the runner never executes it)',
    file: '003_ledger.sql',
    find: '-- Up Migration\n',
    replace: 'SELECT 1;\n-- Up Migration\n',
    rule: 'sections',
  },
  {
    name: 'a table left behind by the down section',
    file: '004_events_outbox.sql',
    find: 'DROP TABLE webhook_outbox;\n',
    replace: '',
    rule: 'down-symmetry',
  },
  {
    name: 'a CASCADE drop',
    file: '004_events_outbox.sql',
    find: 'DROP TABLE events;',
    replace: 'DROP TABLE events CASCADE;',
    rule: 'down-symmetry',
  },
  {
    name: 'a function the down section never drops',
    file: '003_ledger.sql',
    find: 'DROP FUNCTION assert_group_balanced();\n',
    replace: '',
    rule: 'down-symmetry',
  },
  {
    name: 'an unregistered table (the old PHASES "quotes")',
    file: '002_money_in_core.sql',
    find: '-- D §2.11\n',
    replace: '-- D §2.11\nCREATE TABLE quotes (id TEXT PRIMARY KEY);\n',
    rule: 'registry',
  },
  {
    name: 'a manifest table in the wrong migration',
    file: '001_catalog_identity.sql',
    find: 'GRANT SELECT, INSERT ON tos_acceptances TO app_rw;',
    replace:
      'GRANT SELECT, INSERT ON tos_acceptances TO app_rw;\nCREATE TABLE chain_cursors (chain TEXT PRIMARY KEY REFERENCES chains(id) ON DELETE RESTRICT);',
    rule: 'registry',
  },
];

describe('every convention rule is proven to fire (RULES.md §8.11)', () => {
  const pristine = loadMigrationSources();

  it('the pristine files are clean (the baseline the mutations depart from)', () => {
    expect(checkMigrations(pristine)).toEqual([]);
  });

  it.each(M.map((m) => [m.name, m] as const))('%s', (_name, m) => {
    const target = pristine.find((s) => s.file === m.file);
    expect(target, `${m.file} exists`).toBeDefined();
    expect(target?.content.includes(m.find), 'the mutation still applies').toBe(true);
    const mutated = pristine.map((s) =>
      // A function replacer: a string one would expand `$'` and friends.
      s.file === m.file ? { file: s.file, content: s.content.replace(m.find, () => m.replace) } : s,
    );
    const fired = checkMigrations(mutated);
    expect(fired.map((x) => x.rule)).toContain(m.rule);
  });

  it('covers every rule id at least once', () => {
    const ids: RuleId[] = [
      'files',
      'sections',
      'registry',
      'id-check',
      'vocabulary',
      'on-delete',
      'no-balance',
      'money-types',
      'time-types',
      'state-columns',
      'partitions',
      'updated-at',
      'grants',
      'append-only',
      'functions',
      'down-symmetry',
    ];
    const covered = new Set(M.map((m) => m.rule));
    // `files` is proven separately below: it is about the set of files, not their text.
    expect(ids.filter((id) => id !== 'files' && !covered.has(id))).toEqual([]);
  });

  it('files: a renamed or missing migration file', () => {
    const renamed = pristine.map((s, i) => (i === 3 ? { ...s, file: '004-events.sql' } : s));
    expect(checkMigrations(renamed).map((x) => x.rule)).toContain('files');
    expect(checkMigrations(pristine.slice(0, 3)).map((x) => x.rule)).toContain('files');
  });
});
