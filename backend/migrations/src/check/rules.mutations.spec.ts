/**
 * RULES.md §8.11: a check is only trusted once it has been seen to fail. Each
 * case plants one defect in a copy of the real migrations and requires the
 * named rule to report it. A mutation that no longer applies (its `find` text
 * is gone) fails the test too, so this list cannot rot silently.
 */
import { describe, expect, it } from 'vitest';
import { checkMigrations, type RuleId } from './rules.js';
import { loadMigrationSources } from './load.js';

const PIN = 'ALTER FUNCTION assert_group_balanced() SET search_path = public, pg_temp;';
const REVOKE = 'REVOKE UPDATE, DELETE, TRUNCATE ON ledger_entries FROM app_rw;   -- role-level';
const GUARD =
  "DO $guard$\nBEGIN\n  -- Catalogs qualified: an unqualified name resolves pg_temp first, so a temp\n  -- table called pg_database could otherwise fake the marker.\n  IF coalesce(pg_catalog.shobj_description(\n       (SELECT d.oid FROM pg_catalog.pg_database d WHERE d.datname = pg_catalog.current_database()),\n       'pg_database'), '')\n     <> 'gateway-disposable' THEN\n    RAISE EXCEPTION 'refusing to revert: database % is not marked disposable', pg_catalog.current_database();\n  END IF;\nEND\n$guard$;\n";

interface Mutation {
  readonly name: string;
  readonly file: string;
  readonly find: string;
  readonly replace: string;
  readonly rule: RuleId;
  /** When another check could fire the same rule id, the message proves which one did. */
  readonly message?: string;
}

const M: readonly Mutation[] = [
  // Migration 008 (P2.T4.S1): the watcher outbox and the reorg ring.
  {
    name: 'chain_events ids outside the evt_ space it shares with events',
    file: '008_watcher_outbox.sql',
    find: "CHECK (id ~ '^evt_[0-7][0-9A-HJKMNP-TV-Z]{25}$')",
    replace: "CHECK (id ~ '^cev_[0-7][0-9A-HJKMNP-TV-Z]{25}$')",
    rule: 'id-check',
  },
  {
    name: 'a chain-event kind dropped from the CHECK',
    file: '008_watcher_outbox.sql',
    find: "'reorg_detected','cursor_advanced'))",
    replace: "'cursor_advanced'))",
    rule: 'vocabulary',
  },
  {
    name: 'an outbox table neither in the registry nor a listed addition',
    file: '008_watcher_outbox.sql',
    find: 'CREATE TABLE chain_events (',
    replace: 'CREATE TABLE chain_events (x INT);\nCREATE TABLE watcher_outbox (',
    rule: 'registry',
    message: 'watcher_outbox is not in the 04-lld §0 registry',
  },
  {
    name: 'DELETE granted on the outbox (class O)',
    file: '008_watcher_outbox.sql',
    find: 'GRANT SELECT, INSERT, UPDATE ON chain_events TO app_rw;',
    replace: 'GRANT SELECT, INSERT, UPDATE, DELETE ON chain_events TO app_rw;',
    rule: 'grants',
  },
  {
    name: 'the reorg ring left without DELETE (the rewind needs it)',
    file: '008_watcher_outbox.sql',
    find: 'GRANT SELECT, INSERT, UPDATE, DELETE ON chain_recent_blocks TO app_rw;',
    replace: 'GRANT SELECT, INSERT, UPDATE ON chain_recent_blocks TO app_rw;',
    rule: 'grants',
  },
  {
    name: 'the outbox guard on INSERT instead of UPDATE',
    file: '008_watcher_outbox.sql',
    find: 'CREATE TRIGGER chain_events_guard BEFORE UPDATE ON chain_events',
    replace: 'CREATE TRIGGER chain_events_guard BEFORE INSERT ON chain_events',
    rule: 'statement-shape',
  },
  {
    name: 'the outbox guard function never dropped',
    file: '008_watcher_outbox.sql',
    find: 'DROP FUNCTION chain_events_guard();\n',
    replace: '',
    rule: 'down-symmetry',
  },
  {
    name: 'the reorg ring dropped without its outbox first (down order)',
    file: '008_watcher_outbox.sql',
    find: 'DROP TABLE chain_events;\nDROP TABLE chain_recent_blocks;',
    replace: 'DROP TABLE chain_recent_blocks;\nDROP TABLE chain_events;',
    rule: 'down-symmetry',
  },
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
    find: "amount_base   NUMERIC(78,0) CHECK (amount_base > 0 AND amount_base <> 'NaN'),",
    replace: "amount_base   DOUBLE PRECISION CHECK (amount_base > 0 AND amount_base <> 'NaN'),",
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
  // --- The P1.T5 refuter's bypasses (R1–R17) and the review round's additions.
  // Each passed the first version of these rules; all must be caught now.
  {
    name: 'R1: the GD-68 pin reset after it is set',
    file: '003_ledger.sql',
    find: PIN,
    replace: `${PIN}\nALTER FUNCTION assert_group_balanced() RESET search_path;`,
    rule: 'statement-shape',
  },
  {
    name: 'R2: the GD-68 pin moved into the Down section (it never runs on apply)',
    file: '003_ledger.sql',
    find: `${PIN}\n\n-- Down Migration\n`,
    replace: `\n-- Down Migration\n${PIN}\n`,
    rule: 'functions',
  },
  {
    name: 'R3: a second SET search_path after the pinned one (the last one wins)',
    file: '001_catalog_identity.sql',
    find: 'CREATE FUNCTION set_updated_at() RETURNS trigger\n  LANGUAGE plpgsql\n  SET search_path = public, pg_temp\n',
    replace:
      'CREATE FUNCTION set_updated_at() RETURNS trigger\n  LANGUAGE plpgsql\n  SET search_path = public, pg_temp\n  SET search_path = pg_temp, public\n',
    rule: 'functions',
  },
  {
    name: 'R4: a CASCADE FK spelled with a space before the column list',
    file: '003_ledger.sql',
    find: 'REFERENCES ledger_accounts(id) ON DELETE RESTRICT,',
    replace: 'REFERENCES ledger_accounts (id) ON DELETE CASCADE,',
    rule: 'on-delete',
  },
  {
    name: 'R5: a CASCADE FK with no column list',
    file: '003_ledger.sql',
    find: 'REFERENCES ledger_accounts(id) ON DELETE RESTRICT,',
    replace: 'REFERENCES ledger_accounts ON DELETE CASCADE,',
    rule: 'on-delete',
  },
  {
    name: 'R6: ON UPDATE CASCADE beside the RESTRICT',
    file: '003_ledger.sql',
    find: 'REFERENCES ledger_accounts(id) ON DELETE RESTRICT,',
    replace: 'REFERENCES ledger_accounts(id) ON DELETE RESTRICT ON UPDATE CASCADE,',
    rule: 'on-delete',
  },
  {
    name: 'R7: a float amount through ALTER COLUMN … TYPE',
    file: '003_ledger.sql',
    find: 'CREATE INDEX ledger_entries_group_ix   ON ledger_entries (txn_group_id);',
    replace:
      'ALTER TABLE ledger_entries ALTER COLUMN amount_base TYPE DOUBLE PRECISION;\nCREATE INDEX ledger_entries_group_ix   ON ledger_entries (txn_group_id);',
    rule: 'statement-shape',
  },
  {
    name: 'R8: float columns spelled pg_catalog.float8 and REAL[]',
    file: '003_ledger.sql',
    find: '  description   TEXT,\n',
    replace: '  description   TEXT,\n  fx_usd        pg_catalog.float8,\n  fx_hist       REAL[],\n',
    rule: 'column-types',
  },
  {
    name: 'R9: a lower-case grant of UPDATE, DELETE, TRUNCATE on the ledger',
    file: '003_ledger.sql',
    find: REVOKE,
    replace: `${REVOKE}\nGRANT update, delete, truncate ON ledger_entries TO app_rw;`,
    rule: 'statement-shape',
  },
  {
    name: 'R10: a schema-qualified grant on the ledger',
    file: '003_ledger.sql',
    find: REVOKE,
    replace: `${REVOKE}\nGRANT UPDATE, DELETE, TRUNCATE ON public.ledger_entries TO app_rw;`,
    rule: 'statement-shape',
  },
  {
    name: 'R11: a column-level UPDATE grant on the ledger amounts',
    file: '003_ledger.sql',
    find: REVOKE,
    replace: `${REVOKE}\nGRANT UPDATE (amount_minor, amount_base) ON ledger_entries TO app_rw;`,
    rule: 'statement-shape',
  },
  {
    name: 'R12: a role grant (pg_write_all_data) to app_rw',
    file: '004_events_outbox.sql',
    find: 'GRANT SELECT, INSERT, UPDATE, DELETE ON idempotency_keys TO app_rw;\n',
    replace:
      'GRANT SELECT, INSERT, UPDATE, DELETE ON idempotency_keys TO app_rw;\nGRANT pg_write_all_data TO app_rw;\n',
    rule: 'statement-shape',
  },
  {
    name: 'R13: DISABLE TRIGGER on the ledger',
    file: '003_ledger.sql',
    find: PIN,
    replace: `${PIN}\nALTER TABLE ledger_entries DISABLE TRIGGER ledger_entries_immutable;`,
    rule: 'statement-shape',
  },
  {
    name: 'R14: GRANT ALL ON ROUTINE ensure_monthly_partitions to app_rw',
    file: '001_catalog_identity.sql',
    find: 'REVOKE EXECUTE ON FUNCTION ensure_monthly_partitions(regclass, integer, timestamptz) FROM PUBLIC;',
    replace:
      'REVOKE EXECUTE ON FUNCTION ensure_monthly_partitions(regclass, integer, timestamptz) FROM PUBLIC;\nGRANT ALL ON ROUTINE ensure_monthly_partitions(regclass, integer, timestamptz) TO app_rw;',
    rule: 'statement-shape',
  },
  {
    name: 'R15: a DO $role$ block that grants, disables the ledger triggers and resets the pin',
    file: '003_ledger.sql',
    find: `${PIN}\n`,
    replace: `${PIN}\nDO $role$\nBEGIN\n  GRANT UPDATE, DELETE, TRUNCATE ON ledger_entries TO app_rw;\n  ALTER TABLE ledger_entries DISABLE TRIGGER ledger_entries_immutable;\n  ALTER FUNCTION assert_group_balanced() RESET search_path;\nEND\n$role$;\n`,
    rule: 'pinned',
  },
  {
    name: 'R16: column grants on append-only and insert-only tables hidden in the role block',
    file: '001_catalog_identity.sql',
    find: "    RAISE EXCEPTION 'role app_rw exists with LOGIN, elevated attributes or role memberships; refusing to grant to it';\n  END IF;\n",
    replace:
      "    RAISE EXCEPTION 'role app_rw exists with LOGIN, elevated attributes or role memberships; refusing to grant to it';\n  END IF;\n  EXECUTE 'GRANT UPDATE (type) ON events TO app_rw';\n",
    rule: 'pinned',
  },
  {
    name: 'R17: raise_append_only neutered to return the row',
    file: '001_catalog_identity.sql',
    find: "  RAISE EXCEPTION 'append-only: % on %', TG_OP, TG_TABLE_NAME;\n",
    replace: "  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;\n  RETURN NEW;\n",
    rule: 'pinned',
  },
  {
    name: 'the NaN guard on ledger amounts removed (the 04-lld CHECK lets NaN balance any group)',
    file: '003_ledger.sql',
    find: "CHECK (amount_base > 0 AND amount_base <> 'NaN'),",
    replace: 'CHECK (amount_base > 0),',
    rule: 'append-only',
  },
  {
    name: 'a Down section without the disposable-database guard',
    file: '002_money_in_core.sql',
    find: GUARD,
    replace: '',
    rule: 'pinned',
  },
  {
    name: 'a Down guard that no longer checks the marker',
    file: '004_events_outbox.sql',
    find: "     <> 'gateway-disposable' THEN",
    replace: "     <> coalesce(NULL, '') THEN",
    rule: 'pinned',
  },
  {
    name: 'catalog rows made writable by app_rw (decimals live only in assets)',
    file: '001_catalog_identity.sql',
    find: 'GRANT SELECT ON chains, assets TO app_rw;',
    replace: 'GRANT SELECT, INSERT, UPDATE ON chains, assets TO app_rw;',
    rule: 'grants',
  },
  {
    name: 'a DO block with an unknown tag',
    file: '004_events_outbox.sql',
    find: 'CREATE INDEX events_app_created_ix ON events (app_id, created_at DESC);',
    replace:
      'CREATE INDEX events_app_created_ix ON events (app_id, created_at DESC);\nDO $x$ BEGIN PERFORM 1; END $x$;',
    rule: 'pinned',
  },
  // --- Round-2 verifier bypasses of the deny-by-default rules (all caught now).
  {
    name: 'N1a: SQL smuggled past the scanner through an identifier ending in $q$',
    file: '004_events_outbox.sql',
    find: '  PRIMARY KEY (api_key_id, method, path, idempotency_key)\n);\n',
    replace:
      "  PRIMARY KEY (api_key_id, method, path, idempotency_key),\n  CONSTRAINT idem_x$q$ CHECK (true) /* ' */\n);\nGRANT UPDATE, DELETE ON ledger_entries TO app_rw;\nALTER TABLE ledger_entries DISABLE TRIGGER ledger_entries_immutable;\nALTER FUNCTION assert_group_balanced() RESET search_path;\nSELECT * FROM (/* ' */ SELECT 1 AS idem_y$q$);\n",
    rule: 'statement-shape',
  },
  {
    name: 'N1b: the balance trigger re-created WHEN (NEW.asset_id IS NULL) through the same smuggle',
    file: '004_events_outbox.sql',
    find: '  PRIMARY KEY (api_key_id, method, path, idempotency_key)\n);\n',
    replace:
      "  PRIMARY KEY (api_key_id, method, path, idempotency_key),\n  CONSTRAINT idem_x$q$ CHECK (true) /* ' */\n);\nDROP TRIGGER ledger_balance_chk ON ledger_entries;\nCREATE CONSTRAINT TRIGGER ledger_balance_chk AFTER INSERT ON ledger_entries\n  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.asset_id IS NULL) EXECUTE FUNCTION assert_group_balanced();\nSELECT * FROM (/* ' */ SELECT 1 AS idem_y$q$);\n",
    rule: 'statement-shape',
  },
  {
    name: 'N14: the pinned balance function repeated after the GD-68 ALTER (resets the pin)',
    file: '003_ledger.sql',
    find: `${PIN}\n`,
    replace: `${PIN}\nCREATE OR REPLACE FUNCTION assert_group_balanced() RETURNS trigger AS $$\nBEGIN\n  IF EXISTS (\n    SELECT 1 FROM ledger_entries\n    WHERE txn_group_id = NEW.txn_group_id\n    GROUP BY COALESCE(asset_id,'USD')\n    HAVING SUM(CASE direction WHEN 'debit'  THEN COALESCE(amount_minor, amount_base) ELSE 0 END)\n        <> SUM(CASE direction WHEN 'credit' THEN COALESCE(amount_minor, amount_base) ELSE 0 END)\n  ) THEN RAISE EXCEPTION 'unbalanced ledger group %', NEW.txn_group_id;\n  END IF;\n  RETURN NULL;\nEND $$ LANGUAGE plpgsql;\n`,
    rule: 'pinned',
  },
  {
    name: 'N37: required ledger triggers wrapped in a non-ASCII dollar-quoted string',
    file: '003_ledger.sql',
    find: 'GRANT SELECT, INSERT ON ledger_entries TO app_rw;\n-- Append-only enforcement (D §2.7 verbatim, plus the TRUNCATE trigger):\nREVOKE UPDATE, DELETE, TRUNCATE ON ledger_entries FROM app_rw;   -- role-level\nCREATE TRIGGER ledger_entries_immutable BEFORE UPDATE OR DELETE ON ledger_entries\n  FOR EACH ROW EXECUTE FUNCTION raise_append_only();             -- belt + suspenders\nCREATE TRIGGER ledger_entries_no_truncate BEFORE TRUNCATE ON ledger_entries\n  FOR EACH STATEMENT EXECUTE FUNCTION raise_append_only();\n',
    replace:
      'GRANT SELECT, INSERT ON ledger_entries TO app_rw;\nCREATE INDEX ledger_entries_x_ix ON ledger_entries (description) WHERE description <> $é$;\n-- Append-only enforcement (D §2.7 verbatim, plus the TRUNCATE trigger):\nREVOKE UPDATE, DELETE, TRUNCATE ON ledger_entries FROM app_rw;   -- role-level\nCREATE TRIGGER ledger_entries_immutable BEFORE UPDATE OR DELETE ON ledger_entries\n  FOR EACH ROW EXECUTE FUNCTION raise_append_only();\nCREATE TRIGGER ledger_entries_no_truncate BEFORE TRUNCATE ON ledger_entries\n  FOR EACH STATEMENT EXECUTE FUNCTION raise_append_only();\nCREATE INDEX ledger_entries_y_ix ON ledger_entries (event_type) WHERE true $é$;\n',
    rule: 'statement-shape',
  },
  {
    name: 'N2: the post-once index narrowed by an extra WHERE term',
    file: '003_ledger.sql',
    find: '  WHERE reversal_of IS NULL;',
    replace: "  WHERE reversal_of IS NULL AND posted_at < '2000-01-01';",
    rule: 'append-only',
  },
  {
    name: 'N4: a BEFORE INSERT trigger calling assert_group_balanced (drops every leg)',
    file: '003_ledger.sql',
    find: `${PIN}\n`,
    replace: `${PIN}\nCREATE TRIGGER ledger_entries_drop BEFORE INSERT ON ledger_entries FOR EACH ROW EXECUTE FUNCTION assert_group_balanced();\n`,
    rule: 'statement-shape',
  },
  {
    name: 'N26: a trigger on a table another migration creates',
    file: '004_events_outbox.sql',
    find: 'CREATE INDEX idempotency_keys_purge_ix ON idempotency_keys (expires_at);\n',
    replace:
      'CREATE INDEX idempotency_keys_purge_ix ON idempotency_keys (expires_at);\nCREATE TRIGGER ledger_entries_set_updated_at BEFORE UPDATE ON ledger_entries FOR EACH ROW EXECUTE FUNCTION set_updated_at();\n',
    rule: 'statement-shape',
  },
  {
    name: 'CREATE TABLE IF NOT EXISTS (would silently keep a different existing table)',
    file: '004_events_outbox.sql',
    find: 'CREATE TABLE idempotency_keys (',
    replace: 'CREATE TABLE IF NOT EXISTS idempotency_keys (',
    rule: 'statement-shape',
  },
  {
    name: 'a second copy of the role block',
    file: '004_events_outbox.sql',
    find: 'CREATE INDEX idempotency_keys_purge_ix ON idempotency_keys (expires_at);\n',
    replace:
      'CREATE INDEX idempotency_keys_purge_ix ON idempotency_keys (expires_at);\nDO $role$\nBEGIN\n  PERFORM 1;\nEND\n$role$;\n',
    rule: 'pinned',
  },
  {
    name: 'the GD-68 ALTER placed before the function it pins (the CREATE would overwrite it)',
    file: '003_ledger.sql',
    find: "-- Balance invariant (D §3.4 verbatim): per txn_group_id and per unit, debits\n-- equal credits, checked at COMMIT.\nCREATE OR REPLACE FUNCTION assert_group_balanced() RETURNS trigger AS $$\nBEGIN\n  IF EXISTS (\n    SELECT 1 FROM ledger_entries\n    WHERE txn_group_id = NEW.txn_group_id\n    GROUP BY COALESCE(asset_id,'USD')\n    HAVING SUM(CASE direction WHEN 'debit'  THEN COALESCE(amount_minor, amount_base) ELSE 0 END)\n        <> SUM(CASE direction WHEN 'credit' THEN COALESCE(amount_minor, amount_base) ELSE 0 END)\n  ) THEN RAISE EXCEPTION 'unbalanced ledger group %', NEW.txn_group_id;\n  END IF;\n  RETURN NULL;\nEND $$ LANGUAGE plpgsql;\nCREATE CONSTRAINT TRIGGER ledger_balance_chk AFTER INSERT ON ledger_entries\n  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_group_balanced();\n-- GD-68 (ruled 2026-10-14): without this pin the check above reads whatever\n-- `ledger_entries` the inserting session resolves first, and a temp table of\n-- that name makes every group look balanced.\nALTER FUNCTION assert_group_balanced() SET search_path = public, pg_temp;\n",
    replace:
      "ALTER FUNCTION assert_group_balanced() SET search_path = public, pg_temp;\n-- Balance invariant (D §3.4 verbatim): per txn_group_id and per unit, debits\n-- equal credits, checked at COMMIT.\nCREATE OR REPLACE FUNCTION assert_group_balanced() RETURNS trigger AS $$\nBEGIN\n  IF EXISTS (\n    SELECT 1 FROM ledger_entries\n    WHERE txn_group_id = NEW.txn_group_id\n    GROUP BY COALESCE(asset_id,'USD')\n    HAVING SUM(CASE direction WHEN 'debit'  THEN COALESCE(amount_minor, amount_base) ELSE 0 END)\n        <> SUM(CASE direction WHEN 'credit' THEN COALESCE(amount_minor, amount_base) ELSE 0 END)\n  ) THEN RAISE EXCEPTION 'unbalanced ledger group %', NEW.txn_group_id;\n  END IF;\n  RETURN NULL;\nEND $$ LANGUAGE plpgsql;\nCREATE CONSTRAINT TRIGGER ledger_balance_chk AFTER INSERT ON ledger_entries\n  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_group_balanced();\n-- GD-68 (ruled 2026-10-14): without this pin the check above reads whatever\n-- `ledger_entries` the inserting session resolves first, and a temp table of\n-- that name makes every group look balanced.\n",
    rule: 'functions',
  },
  // --- Migration 005 (P1.T6 ledger hardening).
  {
    name: '005: the reversal-once index removed (a leg could be reversed twice)',
    file: '005_ledger_hardening.sql',
    find: 'CREATE UNIQUE INDEX ledger_entries_reversal_once_uq ON ledger_entries (reversal_of)\n  WHERE reversal_of IS NOT NULL;\n',
    replace: '',
    rule: 'append-only',
  },
  {
    name: '005: an event type dropped from the CHECK',
    file: '005_ledger_hardening.sql',
    find: "  'adjustment','entry_reversed')) NOT VALID;",
    replace: "  'entry_reversed')) NOT VALID;",
    rule: 'vocabulary',
  },
  {
    name: '005: the amount-form trigger removed',
    file: '005_ledger_hardening.sql',
    find: 'CREATE TRIGGER ledger_entries_leg_matches_account BEFORE INSERT ON ledger_entries\n  FOR EACH ROW EXECUTE FUNCTION assert_leg_matches_account();\n',
    replace: '',
    rule: 'append-only',
  },
  {
    name: '005: the down section forgets the index',
    file: '005_ledger_hardening.sql',
    find: 'DROP INDEX ledger_entries_reversal_once_uq;\n',
    replace: '',
    rule: 'down-symmetry',
  },
  {
    name: '005: an index on a table 005 may not alter',
    file: '005_ledger_hardening.sql',
    find: 'CREATE UNIQUE INDEX ledger_entries_reversal_once_uq',
    replace:
      'CREATE INDEX payments_x_ix ON payments (state);\nCREATE UNIQUE INDEX ledger_entries_reversal_once_uq',
    rule: 'statement-shape',
  },
  {
    name: '005: the amount-form trigger function returns NULL (would drop every leg)',
    file: '005_ledger_hardening.sql',
    find: '  RETURN NEW;\nEND\n$fn$;',
    replace: '  RETURN NULL;\nEND\n$fn$;',
    rule: 'pinned',
  },
  {
    name: '005: a second action smuggled into the NOT VALID CHECK statement',
    file: '005_ledger_hardening.sql',
    find: "  'adjustment','entry_reversed')) NOT VALID;",
    replace:
      "  'adjustment','entry_reversed')) NOT VALID, DISABLE TRIGGER ledger_balance_chk, ADD CONSTRAINT ledger_entries_x_check CHECK (true) NOT VALID;",
    rule: 'statement-shape',
    message: 'exactly one action',
  },
  {
    name: '005: the down section drops an index migration 003 created',
    file: '005_ledger_hardening.sql',
    find: 'DROP INDEX ledger_entries_reversal_once_uq;\n',
    replace: 'DROP INDEX ledger_entries_reversal_once_uq;\nDROP INDEX ledger_entries_once_uq;\n',
    rule: 'down-symmetry',
    message: 'never created',
  },
  {
    name: "005: the down section drops 003's append-only trigger",
    file: '005_ledger_hardening.sql',
    find: 'DROP INDEX ledger_entries_reversal_once_uq;\n',
    replace:
      'DROP INDEX ledger_entries_reversal_once_uq;\nDROP TRIGGER ledger_entries_immutable ON ledger_entries;\n',
    rule: 'down-symmetry',
    message: 'never created',
  },
  {
    name: "005: the down section drops 003's primary key",
    file: '005_ledger_hardening.sql',
    find: 'DROP INDEX ledger_entries_reversal_once_uq;\n',
    replace:
      'DROP INDEX ledger_entries_reversal_once_uq;\nALTER TABLE ledger_entries DROP CONSTRAINT ledger_entries_pkey;\n',
    rule: 'down-symmetry',
    message: 'never created',
  },
  // --- Migration 007 (P1.T8.S1 catalog data).
  {
    name: '007: rows written into a money table',
    file: '007_chain_catalog.sql',
    find: 'INSERT INTO chains (',
    replace: "INSERT INTO ledger_accounts (id) VALUES ('acct_x');\nINSERT INTO chains (",
    rule: 'statement-shape',
  },
  {
    name: '007: a computed value instead of a literal',
    file: '007_chain_catalog.sql',
    find: "('asset_eth_ethereum', 'ethereum', 'ETH', 'native', NULL, 18, false)",
    replace: "('asset_eth_ethereum', 'ethereum', 'ETH', 'native', NULL, (SELECT 18), false)",
    rule: 'statement-shape',
  },
  {
    name: '007: the down section forgets the asset rows',
    file: '007_chain_catalog.sql',
    find: 'DELETE FROM assets WHERE id IN (',
    replace: 'DELETE FROM chain_policy WHERE chain_id IN (',
    rule: 'down-symmetry',
    message: 'never deletes the rows inserted into assets',
  },
  {
    name: '007: rows deleted in the up section',
    file: '007_chain_catalog.sql',
    find: 'INSERT INTO chains (',
    replace: "DELETE FROM chains WHERE id IN ('x');\nINSERT INTO chains (",
    rule: 'statement-shape',
  },
  {
    name: 'a catalog row inserted by a migration that may not touch chains',
    file: '005_ledger_hardening.sql',
    find: 'CREATE UNIQUE INDEX ledger_entries_reversal_once_uq',
    replace:
      "INSERT INTO chains (id) VALUES ('x');\nCREATE UNIQUE INDEX ledger_entries_reversal_once_uq",
    rule: 'statement-shape',
    message: 'acts on chains',
  },
  {
    name: '007 rewritten in place (a shared database would never re-apply it)',
    file: '007_chain_catalog.sql',
    find: "'0x55d398326f99059ff775485246999027b3197955', 18, true)",
    replace: "'0x55d398326f99059ff775485246999027b3197955', 6, true)",
    rule: 'pinned',
    message: 'a frozen file changed',
  },
  {
    name: '007: a number written as a quoted string (Postgres would coerce it)',
    file: '007_chain_catalog.sql',
    find: "('asset_eth_ethereum', 'ethereum', 'ETH', 'native', NULL, 18, false)",
    replace: "('asset_eth_ethereum', 'ethereum', 'ETH', 'native', NULL, '1e1', false)",
    rule: 'statement-shape',
    message: 'a number written as a quoted string',
  },
  {
    name: 'a hand-written catalog row in 006, whose ALTERS lists assets',
    file: '006_chain_policy.sql',
    find: 'CREATE UNIQUE INDEX assets_id_chain_uq ON assets (id, chain_id);',
    replace:
      "CREATE UNIQUE INDEX assets_id_chain_uq ON assets (id, chain_id);\nINSERT INTO assets (id, chain_id, symbol, kind, contract_address, decimals, is_stablecoin) VALUES ('asset_usdt_base', 'base', 'USDT', 'erc20', '0x0000000000000000000000000000000000000001', 18, true);",
    rule: 'statement-shape',
    message: 'data rows only in the generated catalog files',
  },
  // --- Migration 006 (P1.T5.S3 chain_policy, operator rulings 2026-10-15, GD-81).
  {
    name: '006: chain_policy without its scope index (no key at all)',
    file: '006_chain_policy.sql',
    find: "CREATE UNIQUE INDEX chain_policy_scope_uq ON chain_policy (chain_id, COALESCE(asset_id, '*'));\n",
    replace: '',
    rule: 'id-check',
    message: 'no unique scope index',
  },
  {
    name: '006: app_rw may write chain_policy (the operator ruled read-only)',
    file: '006_chain_policy.sql',
    find: 'GRANT SELECT ON chain_policy TO app_rw;',
    replace: 'GRANT SELECT, INSERT, UPDATE ON chain_policy TO app_rw;',
    rule: 'grants',
  },
  {
    name: '006: the asset-on-chain key cascades',
    file: '006_chain_policy.sql',
    find: 'REFERENCES assets(id, chain_id) ON DELETE RESTRICT',
    replace: 'REFERENCES assets(id, chain_id) ON DELETE CASCADE',
    rule: 'on-delete',
  },
  {
    name: '006: an unlisted composite foreign key',
    file: '006_chain_policy.sql',
    find: 'CONSTRAINT chain_policy_asset_on_chain_fkey FOREIGN KEY',
    replace: 'CONSTRAINT chain_policy_other_fkey FOREIGN KEY',
    rule: 'on-delete',
    message: 'is not listed',
  },
  {
    name: '006: the dust floor narrowed to BIGINT',
    file: '006_chain_policy.sql',
    find: 'dust_floor_base_units NUMERIC(78,0) NOT NULL',
    replace: 'dust_floor_base_units BIGINT NOT NULL',
    rule: 'money-types',
  },
  {
    name: '006: the down section forgets the assets index',
    file: '006_chain_policy.sql',
    find: 'DROP INDEX assets_id_chain_uq;\n',
    replace: '',
    rule: 'down-symmetry',
  },
  {
    name: '006: an index on a table 006 may not alter',
    file: '006_chain_policy.sql',
    find: 'CREATE UNIQUE INDEX assets_id_chain_uq ON assets (id, chain_id);',
    replace:
      'CREATE UNIQUE INDEX assets_id_chain_uq ON assets (id, chain_id);\nCREATE INDEX chains_x_ix ON payments (state);',
    rule: 'statement-shape',
  },
  {
    name: "005: the down section drops 001's partition function",
    file: '005_ledger_hardening.sql',
    find: 'DROP INDEX ledger_entries_reversal_once_uq;\n',
    replace:
      'DROP INDEX ledger_entries_reversal_once_uq;\nDROP FUNCTION ensure_monthly_partitions(regclass, integer, timestamptz);\n',
    rule: 'down-symmetry',
    message: 'never created',
  },
  {
    name: "005: the down section revokes 001's schema usage from app_rw",
    file: '005_ledger_hardening.sql',
    find: 'DROP INDEX ledger_entries_reversal_once_uq;\n',
    replace:
      'DROP INDEX ledger_entries_reversal_once_uq;\nREVOKE USAGE ON SCHEMA public FROM app_rw;\n',
    rule: 'down-symmetry',
    message: 'never created',
  },
  {
    name: "005: the down section drops 001's citext extension",
    file: '005_ledger_hardening.sql',
    find: 'DROP INDEX ledger_entries_reversal_once_uq;\n',
    replace: 'DROP INDEX ledger_entries_reversal_once_uq;\nDROP EXTENSION citext;\n',
    rule: 'down-symmetry',
    message: 'never created',
  },
  {
    name: '005: the down section drops a trigger on a table 005 may not alter',
    file: '005_ledger_hardening.sql',
    find: 'DROP INDEX ledger_entries_reversal_once_uq;\n',
    replace:
      'DROP INDEX ledger_entries_reversal_once_uq;\nDROP TRIGGER payments_set_updated_at ON payments;\n',
    rule: 'statement-shape',
    message: 'acts on payments',
  },
  // --- Migration 009 (P2.T6.S2, GD-95/96).
  {
    name: '009: a floating type smuggled in through the freeze column',
    file: '009_confirmator_freeze_match.sql',
    find: 'ALTER TABLE chain_cursors ADD COLUMN halt_reason TEXT;',
    replace: 'ALTER TABLE chain_cursors ADD COLUMN halt_reason DOUBLE PRECISION;',
    rule: 'statement-shape',
  },
  {
    name: '009: two actions smuggled into one ADD COLUMN statement',
    file: '009_confirmator_freeze_match.sql',
    find: "ALTER TABLE chain_cursors ADD COLUMN status TEXT NOT NULL DEFAULT 'active';",
    replace:
      "ALTER TABLE chain_cursors ADD COLUMN status TEXT NOT NULL DEFAULT 'active', ADD COLUMN x TEXT;",
    rule: 'statement-shape',
    message: 'exactly one action',
  },
  {
    name: '009: the down section drops a column 002 added (outlives the migration)',
    file: '009_confirmator_freeze_match.sql',
    find: 'ALTER TABLE chain_cursors DROP COLUMN status;\n',
    replace:
      'ALTER TABLE chain_cursors DROP COLUMN updated_at;\nALTER TABLE chain_cursors DROP COLUMN status;\n',
    rule: 'down-symmetry',
    message: 'never created',
  },
  {
    name: '009: DELETE granted on the ops-review queue (class O)',
    file: '009_confirmator_freeze_match.sql',
    find: 'GRANT SELECT, INSERT, UPDATE ON manual_match TO app_rw;',
    replace: 'GRANT SELECT, INSERT, UPDATE, DELETE ON manual_match TO app_rw;',
    rule: 'grants',
  },
  {
    name: '009: manual_match ids outside the mmt_ space',
    file: '009_confirmator_freeze_match.sql',
    find: "CHECK (id ~ '^mmt_[0-7][0-9A-HJKMNP-TV-Z]{25}$')",
    replace: "CHECK (id ~ '^mm_[0-7][0-9A-HJKMNP-TV-Z]{25}$')",
    rule: 'id-check',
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
    if (m.message !== undefined) {
      const { message } = m;
      expect(
        fired.filter((x) => x.rule === m.rule).map((x) => x.message),
        `a ${m.rule} violation mentioning "${message}"`,
      ).toEqual(expect.arrayContaining([expect.stringContaining(message)]));
    }
  });

  it('covers every rule id at least once', () => {
    const ids: RuleId[] = [
      'files',
      'sections',
      'statement-shape',
      'pinned',
      'column-types',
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
