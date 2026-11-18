/**
 * Convention rules for migrations 001–004, checked without a database
 * (RULES.md §6.5–§6.9; 04-lld §2.1). `checkMigrations` returns every violation;
 * rules.spec.ts requires none on the real files and rules.mutations.spec.ts
 * proves each rule fires on a planted defect (RULES.md §8.11).
 *
 * Deny by default: every statement, as split by `scan.ts` (which follows
 * Postgres's quoting rules), must match one of a closed set of fully anchored
 * shapes and act only on tables its own file creates (`statement-shape`); `$`
 * and non-ASCII outside literals are rejected, since both are how SQL hides
 * from a scanner. The statements whose bodies can hide DDL (the role block,
 * the Down guard, every function) are pinned by hash and exist once
 * (`pinned`). The other rules then give a specific message for the common
 * mistakes inside the allowed shapes.
 */
import { createHash } from 'node:crypto';
import { getActions } from 'node-pg-migrate/sqlMigration';
import {
  CHAIN_EVENT_KINDS,
  CHAIN_FAMILY,
  EXPIRY_REASONS,
  idCheckSql,
  LEDGER_EVENT_TYPES,
  PAYMENT_STATES,
  WEBHOOK_EVENTS,
  type IdTable,
} from '@gateway/shared';
import {
  ALTERS,
  CASCADE_ALLOWED,
  FUNCTIONS,
  GRANT_CLASSES,
  COMPOSITE_FOREIGN_KEYS,
  DATA_FILES,
  DATA_TABLES,
  FROZEN_FILES,
  MANIFEST,
  MIGRATION_FILES,
  NON_MONEY_AMOUNT_COLUMNS,
  PINNED_SEARCH_PATH,
  PINNED_STATEMENTS,
  REGISTRY_53,
  REGISTRY_ADDITIONS,
  SCALED_NUMERIC_COLUMNS,
} from './manifest.js';
import {
  parseCreateTable,
  splitStatements,
  splitTopLevel,
  type CreateTable,
  type Statement,
} from './scan.js';

export type RuleId =
  | 'files'
  | 'sections'
  | 'statement-shape'
  | 'pinned'
  | 'registry'
  | 'id-check'
  | 'vocabulary'
  | 'on-delete'
  | 'no-balance'
  | 'column-types'
  | 'money-types'
  | 'time-types'
  | 'state-columns'
  | 'partitions'
  | 'updated-at'
  | 'grants'
  | 'append-only'
  | 'functions'
  | 'down-symmetry';

export interface Violation {
  readonly rule: RuleId;
  readonly file: string;
  readonly message: string;
}

export interface MigrationSource {
  readonly file: string;
  readonly content: string;
}

export interface ParsedMigration {
  readonly file: string;
  /** The SQL node-pg-migrate will execute for each direction (its own splitter). */
  readonly upSql: string;
  readonly downSql: string | undefined;
  readonly up: readonly Statement[];
  readonly down: readonly Statement[];
  readonly tables: readonly CreateTable[];
}

/** node-pg-migrate's marker pattern (dist/legacy/sqlMigration.js), counted. */
const MARKER = (direction: 'up' | 'down'): RegExp =>
  new RegExp(`^\\s*--[\\s-]*${direction}\\s+migration`, 'gim');

function runnerSql(content: string, direction: 'up' | 'down'): string | undefined {
  const action = getActions(content)[direction];
  if (typeof action !== 'function') return undefined;
  let captured: string | undefined;
  const capture = { sql: (sql: string): void => void (captured = sql) };
  void (action as unknown as (pgm: typeof capture) => void)(capture);
  return captured;
}

export function parseMigration(source: MigrationSource): ParsedMigration {
  const upSql = runnerSql(source.content, 'up') ?? '';
  const downSql = runnerSql(source.content, 'down');
  const up = splitStatements(upSql);
  const down = downSql === undefined ? [] : splitStatements(downSql);
  const tables = up
    .map((s) => parseCreateTable(s.text))
    .filter((t): t is CreateTable => t !== undefined);
  return { file: source.file, upSql, downSql, up, down, tables };
}

/** The pin of a normalised statement: 16 hex digits of its SHA-256. */
export function pinOf(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

/** The PINNED_STATEMENTS key of a statement, or undefined if it is not pinned. */
export function pinKey(text: string): string | undefined {
  const tag = /^DO (\$[a-z_]*\$) /.exec(text);
  if (tag !== null) return `DO ${tag[1] as string}`;
  return /^CREATE (?:OR REPLACE )?FUNCTION ([a-z_]+)\(/.exec(text)?.[1];
}

const words = (list: string): string[] =>
  [...list.matchAll(/'([^']*)'/g)].map((m) => m[1] as string);

/** The literal list of `CHECK (col IN (...))` on a column, if any. */
export function checkInList(rest: string, column: string): string[] | undefined {
  const m = new RegExp(`CHECK \\(\\s*${column} IN \\(([^)]*)\\)\\s*\\)`, 'i').exec(rest);
  return m === null ? undefined : words(m[1] as string);
}

const sameSet = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && new Set(a).size === a.length && a.every((x) => b.includes(x));

const IDENT = '[a-z_][a-z0-9_]*';
const PRIV = '(?:SELECT|INSERT|UPDATE|DELETE)';

/** A literal: a quoted string, an integer, a boolean or NULL. Nothing that computes. */
const LITERAL = `(?:'(?:[^']|'')*'|-?[0-9]+|true|false|NULL)`;
/** The `COLUMN_TYPES` set, as a source alternation, for the ADD COLUMN shape. */
const COL_TYPE_SOURCE =
  'TEXT\\[\\]|CITEXT|BIGINT|INTEGER|INT|SMALLINT|BOOLEAN|NUMERIC\\([0-9]+,[0-9]+\\)|TIMESTAMPTZ|JSONB|BYTEA|CHAR\\([0-9]+\\)|INET|CIDR\\[\\]|TEXT';
const DATA_TABLE = `(?:${DATA_TABLES.join('|')})`;
const LITERAL_ROW = `\\(${LITERAL}(?:, ${LITERAL})*\\)`;
/** Reference-data rows: literal VALUES only, into DATA_TABLES only (P1.T8.S1). */
const INSERT_SHAPE = new RegExp(
  `^INSERT INTO ${DATA_TABLE} \\(${IDENT}(?:, ${IDENT})*\\) VALUES ${LITERAL_ROW}(?:, ${LITERAL_ROW})*$`,
);
const DELETE_SHAPE = new RegExp(
  `^DELETE FROM ${DATA_TABLE} WHERE ${IDENT} IN \\(${LITERAL}(?:, ${LITERAL})*\\)$`,
);

/**
 * The closed set of statement shapes. Anything else — `ALTER TABLE … DISABLE
 * TRIGGER`, `ALTER COLUMN … TYPE`, role or column grants, lower-case or
 * schema-qualified spellings, `GRANT … ON ROUTINE` — is a violation.
 */
const UP_SHAPES: readonly RegExp[] = [
  new RegExp(`^CREATE (?:UNIQUE )?INDEX ${IDENT} ON ${IDENT} \\([^()]*\\)(?: WHERE [^;]+)?$`),
  new RegExp(`^COMMENT ON COLUMN ${IDENT}\\.${IDENT} IS '(?:[^']|'')*'$`),
  // Only these triggers exist; a generic shape let a BEFORE INSERT trigger call
  // assert_group_balanced() and silently drop every ledger leg (round-2 N4).
  new RegExp(
    `^CREATE TRIGGER (${IDENT})_set_updated_at BEFORE UPDATE ON \\1 FOR EACH ROW EXECUTE FUNCTION set_updated_at\\(\\)$`,
  ),
  new RegExp(
    `^CREATE TRIGGER (${IDENT})_immutable BEFORE UPDATE OR DELETE ON \\1 FOR EACH ROW EXECUTE FUNCTION raise_append_only\\(\\)$`,
  ),
  new RegExp(
    `^CREATE TRIGGER (${IDENT})_no_truncate BEFORE TRUNCATE ON \\1 FOR EACH STATEMENT EXECUTE FUNCTION raise_append_only\\(\\)$`,
  ),
  /^CREATE CONSTRAINT TRIGGER ledger_balance_chk AFTER INSERT ON ledger_entries DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_group_balanced\(\)$/,
  /^CREATE TRIGGER ledger_entries_leg_matches_account BEFORE INSERT ON ledger_entries FOR EACH ROW EXECUTE FUNCTION assert_leg_matches_account\(\)$/,
  /^CREATE TRIGGER chain_events_guard BEFORE UPDATE ON chain_events FOR EACH ROW EXECUTE FUNCTION chain_events_guard\(\)$/,
  // 04-lld §2.11 verbatim: chain_policy's key, an expression index (NULL asset = '*').
  /^CREATE UNIQUE INDEX chain_policy_scope_uq ON chain_policy \(chain_id, COALESCE\(asset_id, '\*'\)\)$/,
  // Expand-only CHECKs on an existing table: added NOT VALID, then validated.
  new RegExp(`^ALTER TABLE ${IDENT} ADD CONSTRAINT ${IDENT} CHECK \\(.+\\) NOT VALID$`),
  new RegExp(`^ALTER TABLE ${IDENT} VALIDATE CONSTRAINT ${IDENT}$`),
  // P2.T6.S2 (GD-95): a column on a table an earlier migration created. The
  // type is one of COLUMN_TYPES (no float); the default, when present, is a
  // simple literal. The single-action check above keeps a second column or a
  // DISABLE TRIGGER out of the statement.
  // The type is wrapped in one non-capturing group: an un-wrapped
  // `A|B|C…` alternation would leave every alternative anchored-free and let
  // e.g. the word `INT` (inside `INTO`) or any `TEXT` column satisfy the
  // whole shape, silencing the check (RULES.md §8.11: a rule that stops
  // firing on a real defect is a defect itself).
  new RegExp(
    `^ALTER TABLE ${IDENT} ADD COLUMN ${IDENT} (?:${COL_TYPE_SOURCE})(?: NOT NULL)?(?: DEFAULT (?:NULL|'[^']*'|-?[0-9]+|now\\(\\)|true|false))?$`,
  ),
  new RegExp(`^ALTER FUNCTION ${IDENT}\\(\\) SET search_path = public, pg_temp$`),
  new RegExp(
    `^ALTER TABLE ${IDENT} ADD CONSTRAINT ${IDENT} FOREIGN KEY \\(${IDENT}\\) REFERENCES ${IDENT}\\(${IDENT}\\) ON DELETE RESTRICT$`,
  ),
  new RegExp(`^GRANT ${PRIV}(?:, ${PRIV})* ON ${IDENT}(?:, ${IDENT})* TO app_rw$`),
  /^GRANT USAGE ON SCHEMA public TO app_rw$/,
  new RegExp(`^REVOKE UPDATE, DELETE, TRUNCATE ON ${IDENT} FROM app_rw$`),
  /^REVOKE EXECUTE ON FUNCTION ensure_monthly_partitions\(regclass, integer, timestamptz\) FROM PUBLIC$/,
  /^CREATE EXTENSION IF NOT EXISTS citext$/,
  new RegExp(`^SELECT ensure_monthly_partitions\\('${IDENT}'\\)$`),
  INSERT_SHAPE,
];
const DOWN_SHAPES: readonly RegExp[] = [
  new RegExp(`^DROP TABLE ${IDENT}$`),
  new RegExp(`^DROP FUNCTION ${IDENT}\\([a-z, ]*\\)$`),
  /^DROP EXTENSION citext$/,
  /^REVOKE USAGE ON SCHEMA public FROM app_rw$/,
  new RegExp(`^ALTER TABLE ${IDENT} DROP CONSTRAINT ${IDENT}$`),
  // The Down counterpart of the GD-95 ADD COLUMN shape: drops only a column
  // this same file added (down-symmetry checks the name is one its up created).
  new RegExp(`^ALTER TABLE ${IDENT} DROP COLUMN ${IDENT}$`),
  new RegExp(`^DROP TRIGGER ${IDENT} ON ${IDENT}$`),
  new RegExp(`^DROP INDEX ${IDENT}$`),
  DELETE_SHAPE,
];

/** Column types the schema uses. A new type (a float alias, an array of one) is a reviewed change. */
const COLUMN_TYPES =
  /^(TEXT|TEXT\[\]|CITEXT|BIGINT|INTEGER|INT|SMALLINT|BOOLEAN|NUMERIC\([0-9]+,[0-9]+\)|TIMESTAMPTZ|JSONB|BYTEA|CHAR\([0-9]+\)|INET|CIDR\[\])$/;

export function checkMigrations(sources: readonly MigrationSource[]): Violation[] {
  const v: Violation[] = [];
  const add = (rule: RuleId, file: string, message: string): void => {
    v.push({ rule, file, message });
  };

  // files ------------------------------------------------------------------
  const names = sources.map((s) => s.file);
  if (names.join('\n') !== MIGRATION_FILES.join('\n')) {
    add(
      'files',
      '*',
      `migration files ${JSON.stringify(names)} ≠ manifest ${JSON.stringify(MIGRATION_FILES)}`,
    );
  }
  for (const n of names) {
    if (!/^[0-9]{3}_[a-z0-9_]+\.sql$/.test(n))
      add('files', n, 'file name must be NNN_snake_case.sql');
  }

  for (const source of sources) {
    const frozen = FROZEN_FILES[source.file as keyof typeof FROZEN_FILES];
    if (frozen === undefined) continue;
    const got = createHash('sha256').update(source.content).digest('hex').slice(0, 16);
    if (got !== frozen)
      v.push({
        rule: 'pinned',
        file: source.file,
        message: `a frozen file changed (pin ${frozen}, now ${got}): ship a new forward migration instead`,
      });
  }
  const parsed: ParsedMigration[] = [];
  for (const source of sources) {
    // sections -------------------------------------------------------------
    const ups = [...source.content.matchAll(MARKER('up'))];
    const downs = [...source.content.matchAll(MARKER('down'))];
    if (ups.length !== 1 || downs.length !== 1) {
      add(
        'sections',
        source.file,
        `expected one up and one down marker line, found ${ups.length} and ${downs.length}`,
      );
    }
    const firstLine = source.content.split('\n', 1)[0] ?? '';
    if (firstLine !== '-- Up Migration') {
      add(
        'sections',
        source.file,
        'the file must start with "-- Up Migration" (text before it is never run)',
      );
    }
    if ((ups[0]?.index ?? 0) > (downs[0]?.index ?? Infinity)) {
      add('sections', source.file, 'the down section precedes the up section');
    }
    let p: ParsedMigration;
    try {
      p = parseMigration(source);
    } catch (error) {
      add('sections', source.file, `cannot scan: ${(error as Error).message}`);
      continue;
    }
    if (p.up.length === 0) add('sections', source.file, 'empty up section');
    if (p.down.length === 0) add('sections', source.file, 'empty or missing down section');
    parsed.push(p);
  }

  const allTables = new Map<string, { table: CreateTable; file: string }>();
  for (const p of parsed) {
    for (const t of p.tables) {
      // registry --------------------------------------------------------------
      if (allTables.has(t.name)) add('registry', p.file, `table ${t.name} created twice`);
      allTables.set(t.name, { table: t, file: p.file });
      const inRegistry = (REGISTRY_53 as readonly string[]).includes(t.name);
      const added = Object.hasOwn(REGISTRY_ADDITIONS, t.name);
      if (!inRegistry && !added) {
        add('registry', p.file, `table ${t.name} is not in the 04-lld §0 registry`);
      }
      if (inRegistry && added) {
        add('registry', p.file, `table ${t.name} is in the registry and listed as an addition`);
      }
      const spec = MANIFEST[t.name];
      if (spec === undefined) add('registry', p.file, `table ${t.name} is not in MANIFEST`);
      else if (spec.migration !== p.file) {
        add('registry', p.file, `table ${t.name} belongs in ${spec.migration}`);
      }
    }
  }
  for (const name of Object.keys(MANIFEST)) {
    if (!allTables.has(name)) add('registry', '*', `manifest table ${name} is never created`);
  }

  // pinned -----------------------------------------------------------------
  // Each pinned function and the role block exist exactly once across all
  // files: a second, identical CREATE OR REPLACE after the GD-68 ALTER resets
  // the pin and passes every text comparison (round-2 N14).
  const seen = new Map<string, number>();
  for (const p of parsed) {
    for (const s of p.up) {
      const key = pinKey(s.text);
      if (key !== undefined) seen.set(key, (seen.get(key) ?? 0) + 1);
    }
  }
  for (const key of ['DO $role$', ...FUNCTIONS]) {
    if (seen.get(key) !== 1)
      add(
        'pinned',
        '*',
        `${key} must be created exactly once across the migrations (found ${seen.get(key) ?? 0})`,
      );
  }

  // append-only: the ledger hardening ruled 2026-10-14 (GD-75 iii, v) exists.
  const allUp = parsed.flatMap((p) => p.up.map((x) => x.text));
  for (const required of [
    'CREATE UNIQUE INDEX ledger_entries_reversal_once_uq ON ledger_entries (reversal_of) WHERE reversal_of IS NOT NULL',
    'ALTER TABLE ledger_entries VALIDATE CONSTRAINT ledger_entries_event_type_check',
    'CREATE TRIGGER ledger_entries_leg_matches_account BEFORE INSERT ON ledger_entries FOR EACH ROW EXECUTE FUNCTION assert_leg_matches_account()',
  ]) {
    if (!allUp.includes(required)) add('append-only', '*', `missing ledger hardening: ${required}`);
  }
  const eventTypes = allUp
    .map((s) =>
      /^ALTER TABLE ledger_entries ADD CONSTRAINT ledger_entries_event_type_check CHECK \(event_type IN \(([^)]*)\)\) NOT VALID$/.exec(
        s,
      ),
    )
    .filter((m): m is RegExpExecArray => m !== null);
  if (eventTypes.length !== 1 || !sameSet(words(eventTypes[0]?.[1] ?? ''), LEDGER_EVENT_TYPES)) {
    add(
      'vocabulary',
      '*',
      'ledger_entries.event_type must be CHECKed once against LEDGER_EVENT_TYPES',
    );
  }

  for (const p of parsed) checkFile(p, add);
  return v;
}

type Add = (rule: RuleId, file: string, message: string) => void;

const UNBOUNDED_NUMERIC = /^(NUMERIC|DECIMAL)$/;
const FLOATING = /^(REAL|FLOAT[0-9]*|DOUBLE PRECISION|MONEY)$/;
const NON_TZ_TIME =
  /^(TIMESTAMP|TIMESTAMP WITHOUT TIME ZONE|TIME|TIMETZ|TIME WITH(OUT)? TIME ZONE|DATE)$/;
const VOCABULARY: Readonly<Record<string, readonly string[]>> = {
  'payments.state': PAYMENT_STATES,
  'payments.expiry_reason': EXPIRY_REASONS,
  'events.type': WEBHOOK_EVENTS,
  'chain_events.kind': CHAIN_EVENT_KINDS,
  'chains.chain_family': [...new Set(Object.values(CHAIN_FAMILY))],
  'deposit_addresses.chain_family': [...new Set(Object.values(CHAIN_FAMILY))],
  'payout_destinations.chain_family': [...new Set(Object.values(CHAIN_FAMILY))],
};
const HTTP_STATUS_COLUMNS = ['response_status'];

function checkFile(p: ParsedMigration, add: Add): void {
  const f = p.file;
  const upTexts = p.up.map((s) => s.text);
  const downTexts = p.down.map((s) => s.text);
  const all = [...upTexts, ...downTexts];

  checkShapes(p, add);

  for (const t of p.tables) {
    const spec = MANIFEST[t.name];
    const col = (name: string) => t.columns.find((c) => c.name === name);

    // id-check ---------------------------------------------------------------
    const id = col('id');
    if (spec?.key === 'prefix') {
      const expected = `CHECK (${idCheckSql(spec.idSpace ?? (t.name as IdTable))})`;
      const patterns = id === undefined ? 0 : id.rest.split(" ~ '").length - 1;
      if (id === undefined || id.type !== 'TEXT' || !id.rest.includes(expected) || patterns !== 1) {
        add('id-check', f, `${t.name}.id must be TEXT with ${expected}`);
      }
      const inlinePk = id?.rest.startsWith('PRIMARY KEY') === true;
      const compositePk = t.constraints.includes(`PRIMARY KEY (id, ${spec.partitionBy ?? '?'})`);
      if (!(spec.partitionBy === undefined ? inlinePk : compositePk)) {
        add(
          'id-check',
          f,
          `${t.name} primary key must be ${spec.partitionBy === undefined ? 'id' : `(id, ${spec.partitionBy})`}`,
        );
      }
    } else if (spec?.key === 'asset') {
      if (id?.rest !== "PRIMARY KEY CHECK (id ~ '^asset_[a-z0-9_]+$')") {
        add('id-check', f, `${t.name}.id must carry the 04-lld §2.2 asset_ CHECK`);
      }
    } else if (spec?.key === 'natural') {
      const hasPk =
        t.columns.some((c) => c.rest.includes('PRIMARY KEY')) ||
        t.constraints.some((c) => c.startsWith('PRIMARY KEY'));
      if (!hasPk) add('id-check', f, `${t.name} has no primary key`);
    } else if (spec?.key === 'scope') {
      // Keyed by a unique expression index instead of a primary key (04-lld §2.11).
      const keyed = p.up.some((x) =>
        x.text.startsWith(`CREATE UNIQUE INDEX ${spec.scopeIndex ?? '?'} ON ${t.name} `),
      );
      if (!keyed)
        add('id-check', f, `${t.name} has no unique scope index ${String(spec.scopeIndex)}`);
    }
    for (const c of t.columns) {
      const pattern = /~ '\^([a-z]+_)\[/.exec(c.rest);
      if (pattern !== null && c.name !== 'id')
        add('id-check', f, `${t.name}.${c.name} carries an id pattern`);
    }

    // vocabulary -------------------------------------------------------------
    for (const c of t.columns) {
      const expected = VOCABULARY[`${t.name}.${c.name}`];
      if (expected === undefined) continue;
      const got = checkInList(c.rest, c.name);
      if (got === undefined || !sameSet(got, expected)) {
        add(
          'vocabulary',
          f,
          `${t.name}.${c.name} CHECK ${JSON.stringify(got)} ≠ shared ${JSON.stringify(expected)}`,
        );
      }
    }

    for (const c of t.columns) {
      const qualified = `${t.name}.${c.name}`;
      // column-types ---------------------------------------------------------
      if (!COLUMN_TYPES.test(c.type))
        add('column-types', f, `${qualified}: type ${c.type} is not one the schema uses`);
      // no-balance -----------------------------------------------------------
      if (/(^|_)balances?($|_)/.test(c.name))
        add('no-balance', f, `${qualified}: no balance column, ever (RULES.md §2.8)`);
      // money-types ----------------------------------------------------------
      if (UNBOUNDED_NUMERIC.test(c.type))
        add('money-types', f, `${qualified}: ${c.type} has no fixed precision and scale`);
      if (FLOATING.test(c.type.replace(/\(.*$/, '').replace(/\[\]$/, '')))
        add('money-types', f, `${qualified}: floating or MONEY type ${c.type}`);
      const scaled = /^(NUMERIC|DECIMAL)\([0-9]+,([0-9]+)\)$/.exec(c.type);
      if (
        scaled !== null &&
        scaled[2] !== '0' &&
        !(SCALED_NUMERIC_COLUMNS as readonly string[]).includes(qualified)
      ) {
        add('money-types', f, `${qualified}: scaled ${c.type} outside SCALED_NUMERIC_COLUMNS`);
      }
      if (c.name.endsWith('_minor') && c.type !== 'BIGINT')
        add('money-types', f, `${qualified}: *_minor must be BIGINT`);
      const isAmount =
        /(^|_)amount($|_)|_(base|native|base_units)$/.test(c.name) && !c.name.endsWith('_minor');
      if (
        isAmount &&
        !(NON_MONEY_AMOUNT_COLUMNS as readonly string[]).includes(qualified) &&
        c.type !== 'NUMERIC(78,0)'
      ) {
        add('money-types', f, `${qualified}: base-unit amounts are NUMERIC(78,0)`);
      }
      // time-types -----------------------------------------------------------
      if (NON_TZ_TIME.test(c.type))
        add('time-types', f, `${qualified}: ${c.type}; timestamps are timestamptz`);
      if (
        (c.name === 'created_at' || c.name === 'updated_at') &&
        (c.type !== 'TIMESTAMPTZ' || c.rest !== 'NOT NULL DEFAULT now()')
      ) {
        add('time-types', f, `${qualified} must be timestamptz NOT NULL DEFAULT now()`);
      }
      // state-columns --------------------------------------------------------
      const isState = c.name === 'state' || c.name === 'status' || c.name.endsWith('_status');
      if (isState && !HTTP_STATUS_COLUMNS.includes(c.name)) {
        if (c.type !== 'TEXT' || checkInList(c.rest, c.name) === undefined) {
          add('state-columns', f, `${qualified}: state columns are TEXT + CHECK (… IN (…))`);
        }
      }
    }

    // on-delete ----------------------------------------------------------------
    for (const item of t.items) checkReferences(f, t.name, item, add);

    // partitions ---------------------------------------------------------------
    if (spec !== undefined && t.partitionBy !== spec.partitionBy) {
      add(
        'partitions',
        f,
        `${t.name} partition key ${String(t.partitionBy)} ≠ manifest ${String(spec.partitionBy)}`,
      );
    }
    if (
      t.partitionBy !== undefined &&
      !upTexts.includes(`SELECT ensure_monthly_partitions('${t.name}')`)
    ) {
      add('partitions', f, `${t.name} is partitioned but its window is never created`);
    }

    // updated-at ---------------------------------------------------------------
    const trigger = `CREATE TRIGGER ${t.name}_set_updated_at BEFORE UPDATE ON ${t.name} FOR EACH ROW EXECUTE FUNCTION set_updated_at()`;
    const count = upTexts.filter((s) => s === trigger).length;
    if ((col('updated_at') !== undefined ? 1 : 0) !== count) {
      add(
        'updated-at',
        f,
        `${t.name}: updated_at column and set_updated_at trigger must come together (found ${count} trigger(s))`,
      );
    }

    // append-only --------------------------------------------------------------
    if (spec?.grant === 'A') {
      for (const required of [
        `REVOKE UPDATE, DELETE, TRUNCATE ON ${t.name} FROM app_rw`,
        `CREATE TRIGGER ${t.name}_immutable BEFORE UPDATE OR DELETE ON ${t.name} FOR EACH ROW EXECUTE FUNCTION raise_append_only()`,
        `CREATE TRIGGER ${t.name}_no_truncate BEFORE TRUNCATE ON ${t.name} FOR EACH STATEMENT EXECUTE FUNCTION raise_append_only()`,
      ]) {
        if (!upTexts.includes(required)) add('append-only', f, `missing: ${required}`);
      }
    }
    if (t.name === 'ledger_entries') {
      const balance =
        'CREATE CONSTRAINT TRIGGER ledger_balance_chk AFTER INSERT ON ledger_entries DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION assert_group_balanced()';
      if (!upTexts.includes(balance))
        add('append-only', f, 'missing the deferred balanced-group trigger');
      // Exact: a narrowing WHERE (… AND posted_at < …) would switch post-once off.
      const once = upTexts.includes(
        'CREATE UNIQUE INDEX ledger_entries_once_uq ON ledger_entries (event_type, source_id, account_id, direction) WHERE reversal_of IS NULL',
      );
      if (!once) add('append-only', f, 'missing ledger_entries_once_uq (post-once idempotency)');
      // NaN sorts above every number and NaN <> NaN is false: without this a
      // NaN leg passes `> 0` and makes any group balance (P1.T5 refuter).
      if (col('amount_base')?.rest !== "CHECK (amount_base > 0 AND amount_base <> 'NaN')") {
        add('append-only', f, "ledger_entries.amount_base must CHECK (> 0 AND <> 'NaN')");
      }
    }
  }

  for (const s of upTexts) {
    const fk = new RegExp(
      `^ALTER TABLE (${IDENT}) ADD CONSTRAINT ${IDENT} FOREIGN KEY \\((${IDENT})\\) (REFERENCES .*)$`,
    ).exec(s);
    if (fk !== null)
      checkReferences(f, fk[1] as string, `${fk[2] as string} ${fk[3] as string}`, add);
  }
  for (const s of all) {
    const isFunction = /^CREATE (OR REPLACE )?FUNCTION\b/i.test(s);
    if (!isFunction && /\bPARTITION OF\b/i.test(s)) {
      add(
        'partitions',
        f,
        `explicit partition DDL; partitions come from ensure_monthly_partitions only: ${s.slice(0, 80)}`,
      );
    }
    // A DEFAULT partition would silently absorb rows past the window.
    if (/\bPARTITION OF\b[^;]*\bDEFAULT\b/i.test(s.replace(/\bDEFAULT now\(\)/g, ''))) {
      add(
        'partitions',
        f,
        'DEFAULT partitions are forbidden (a row past the window must fail loudly)',
      );
    }
    if (isFunction && /\bPARTITION OF\b/i.test(s) && !/\bFOR VALUES FROM\b/i.test(s)) {
      add('partitions', f, 'a function creates partitions without FOR VALUES FROM bounds');
    }
  }

  checkGrants(p, add);
  checkFunctions(p, add);
  checkDown(p, add);
}

/** Deny by default: every statement is one of the allowed shapes, and pinned ones match. */
/** `text` with every single-quoted literal emptied: what remains is code. */
function outsideLiterals(text: string): string {
  return text.replace(/'(?:[^']|'')*'/g, "''");
}

/** The tables a statement acts on (CREATE TABLE excluded), or [] if it acts on none. */
function targetsOf(s: string): string[] {
  const sel = new RegExp(`^SELECT ensure_monthly_partitions\\('(${IDENT})'\\)$`).exec(s);
  if (sel !== null) return [sel[1] as string];
  const grant = new RegExp(`^GRANT [A-Z, ]+ ON (${IDENT}(?:, ${IDENT})*) TO app_rw$`).exec(s);
  if (grant !== null) return (grant[1] as string).split(', ');
  if (/^(GRANT USAGE ON SCHEMA|REVOKE EXECUTE ON FUNCTION|REVOKE USAGE ON SCHEMA)\b/.test(s))
    return [];
  const data = new RegExp(`^(?:INSERT INTO|DELETE FROM) (${IDENT})\\b`).exec(s);
  if (data !== null) return [data[1] as string];
  const one = new RegExp(
    `^(?:CREATE (?:UNIQUE )?INDEX ${IDENT} ON|COMMENT ON COLUMN|CREATE (?:CONSTRAINT )?TRIGGER ${IDENT} [A-Z ]+? ON|DROP TRIGGER ${IDENT} ON|REVOKE [A-Z, ]+ ON|ALTER TABLE) (${IDENT})\\b`,
  ).exec(s);
  return one === null ? [] : [one[1] as string];
}

/** A quoted literal whose text is a number: Postgres would coerce or round it into a numeric column. */
const NUMERIC_STRING = /'\s*[-+]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][-+]?[0-9]+)?\s*'/;

function checkShapes(p: ParsedMigration, add: Add): void {
  const f = p.file;
  for (const s of [...p.up, ...p.down].map((x) => x.text)) {
    if (/^(?:INSERT INTO|DELETE FROM) /.test(s)) {
      if (!(DATA_FILES as readonly string[]).includes(f))
        add(
          'statement-shape',
          f,
          `data rows only in the generated catalog files: ${s.slice(0, 80)}`,
        );
      if (s.startsWith('INSERT INTO ') && NUMERIC_STRING.test(s))
        add('statement-shape', f, `a number written as a quoted string: ${s.slice(0, 80)}`);
    }
  }
  const own = new Set([
    ...p.tables.map((t) => t.name),
    ...(ALTERS[f as keyof typeof ALTERS] ?? []),
  ]);
  for (const s of [...p.up, ...p.down].map((x) => x.text)) {
    if (pinKey(s) !== undefined) continue;
    // Outside literals, `$` and non-ASCII belong only to pinned bodies: either
    // one is how SQL hides from a scanner that reads quoting differently.
    const code = outsideLiterals(s);
    if (code.includes('$'))
      add('statement-shape', f, `a dollar sign outside a pinned body: ${s.slice(0, 100)}`);
    if (/[^\t\n\r\x20-\x7e]/.test(code))
      add(
        'statement-shape',
        f,
        `non-ASCII or a control character outside a literal: ${s.slice(0, 100)}`,
      );
    // One action per ALTER TABLE: a comma-joined action list could carry a
    // DISABLE TRIGGER or a DROP inside a shape that matches its first action.
    if (s.startsWith('ALTER TABLE ')) {
      let actions: number;
      try {
        actions = splitTopLevel(code).length;
      } catch {
        actions = -1; // unbalanced parentheses or quotes: never one clean action
      }
      if (actions !== 1)
        add('statement-shape', f, `ALTER TABLE carries exactly one action: ${s.slice(0, 100)}`);
    }
    for (const target of targetsOf(s)) {
      if (!own.has(target))
        add(
          'statement-shape',
          f,
          `acts on ${target}, which this file does not create: ${s.slice(0, 80)}`,
        );
    }
  }
  for (const s of p.up.map((x) => x.text)) {
    const key = pinKey(s);
    if (key !== undefined) {
      checkPin(f, key, s, add);
      if (key === 'DO $guard$')
        add('statement-shape', f, 'the Down guard belongs in the Down section');
      continue;
    }
    if (
      s.startsWith('CREATE TABLE ') &&
      !s.startsWith('CREATE TABLE IF NOT EXISTS ') &&
      parseCreateTable(s) !== undefined
    )
      continue;
    if (!UP_SHAPES.some((re) => re.test(s))) {
      add(
        'statement-shape',
        f,
        `up statement of a shape migrations do not use: ${s.slice(0, 100)}`,
      );
    }
  }
  p.down.forEach((x, i) => {
    const s = x.text;
    const key = pinKey(s);
    if (i === 0) {
      if (key === 'DO $guard$') checkPin(f, key, s, add);
      else add('pinned', f, 'the Down section must start with the disposable-database guard');
      return;
    }
    if (key !== undefined) {
      add('pinned', f, `${key} may not appear again in the Down section`);
      return;
    }
    if (!DOWN_SHAPES.some((re) => re.test(s))) {
      add(
        'statement-shape',
        f,
        `down statement of a shape migrations do not use: ${s.slice(0, 100)}`,
      );
    }
  });
}

function checkPin(file: string, key: string, text: string, add: Add): void {
  const want = PINNED_STATEMENTS[key];
  const got = pinOf(text);
  if (want === undefined) add('pinned', file, `${key} is not a pinned statement`);
  else if (want !== got)
    add('pinned', file, `${key} differs from its reviewed text (pin ${want}, now ${got})`);
}

const CANONICAL_FK = new RegExp(
  `^REFERENCES (${IDENT})\\((${IDENT})\\)(?: ON DELETE (RESTRICT|CASCADE|SET NULL|SET DEFAULT|NO ACTION))?(?=,|$| [A-Z(-])`,
);

const COMPOSITE_FK = new RegExp(
  `^CONSTRAINT (${IDENT}) FOREIGN KEY \\(${IDENT}(?:, ${IDENT})+\\) REFERENCES (${IDENT})\\(${IDENT}(?:, ${IDENT})+\\) ON DELETE RESTRICT$`,
);

function checkReferences(file: string, table: string, item: string, add: Add): void {
  const column = new RegExp(`^(${IDENT}) `).exec(item)?.[1] ?? '?';
  const qualified = `${table}.${column}`;
  const composite = COMPOSITE_FK.exec(item);
  if (composite !== null) {
    if (
      !(COMPOSITE_FOREIGN_KEYS as readonly string[]).includes(`${table}.${composite[1] as string}`)
    )
      add(
        'on-delete',
        file,
        `${table}: composite foreign key ${composite[1] as string} is not listed`,
      );
    if (MANIFEST[composite[2] as string] === undefined)
      add('on-delete', file, `${table}: ${composite[1] as string} references outside the manifest`);
    return;
  }
  if (/^(CONSTRAINT \S+ )?FOREIGN KEY\b/i.test(item)) {
    add(
      'on-delete',
      file,
      `${table}: write foreign keys inline on the column, not as a table constraint`,
    );
  }
  if (/\bON UPDATE\b/i.test(item))
    add('on-delete', file, `${qualified}: ON UPDATE actions are not used`);
  for (const at of [...item.matchAll(/\bREFERENCES\b/gi)].map((m) => m.index)) {
    const m = CANONICAL_FK.exec(item.slice(at));
    if (m === null) {
      add(
        'on-delete',
        file,
        `${qualified}: write foreign keys as REFERENCES table(column) ON DELETE …`,
      );
      continue;
    }
    const target = m[1] as string;
    if (MANIFEST[target] === undefined)
      add('on-delete', file, `${qualified} references ${target}, outside the manifest`);
    const action = m[3];
    if (action === undefined)
      add('on-delete', file, `${qualified}: write ON DELETE explicitly (RESTRICT by default)`);
    else if (action === 'CASCADE') {
      if (!(CASCADE_ALLOWED as readonly string[]).includes(qualified)) {
        add('on-delete', file, `${qualified}: CASCADE only for the 04-lld pure child rows`);
      }
    } else if (action !== 'RESTRICT') add('on-delete', file, `${qualified}: ON DELETE ${action}`);
  }
}

function checkGrants(p: ParsedMigration, add: Add): void {
  const f = p.file;
  const granted = new Map<string, Set<string>>();
  for (const s of [...p.up, ...p.down].map((x) => x.text)) {
    if (/^ALTER DEFAULT PRIVILEGES\b|\bON ALL (TABLES|SEQUENCES|FUNCTIONS|ROUTINES)\b/i.test(s)) {
      add('grants', f, `bulk or default privileges are forbidden: ${s.slice(0, 80)}`);
    }
    if (/^GRANT\b/i.test(s) && !/ TO app_rw$/.test(s))
      add('grants', f, `grants go to app_rw only: ${s}`);
  }
  for (const s of p.up.map((x) => x.text)) {
    const g = new RegExp(
      `^GRANT (${PRIV}(?:, ${PRIV})*) ON (${IDENT}(?:, ${IDENT})*) TO app_rw$`,
    ).exec(s);
    if (g === null) continue;
    const privileges = (g[1] as string).split(', ');
    for (const table of (g[2] as string).split(', ')) {
      const set = granted.get(table) ?? new Set<string>();
      for (const priv of privileges) set.add(priv);
      granted.set(table, set);
    }
  }
  for (const t of p.tables) {
    const spec = MANIFEST[t.name];
    if (spec === undefined) continue;
    const want = [...GRANT_CLASSES[spec.grant]].sort().join(',');
    const got = [...(granted.get(t.name) ?? [])].sort().join(',');
    if (want !== got)
      add('grants', f, `${t.name}: app_rw has {${got}}, class ${spec.grant} is {${want}}`);
  }
  for (const table of granted.keys()) {
    if (!p.tables.some((t) => t.name === table))
      add('grants', f, `grant on ${table}, which this file does not create`);
  }
}

/** The single `SET search_path = …` value of a function header, or undefined. */
function headerSearchPaths(header: string): string[] {
  return [
    ...header.matchAll(/\bSET search_path\s*(?:=|TO)\s*(.*?)(?= SET | AS | LANGUAGE |$)/gi),
  ].map((m) => (m[1] as string).trim());
}

function checkFunctions(p: ParsedMigration, add: Add): void {
  const f = p.file;
  const upTexts = p.up.map((s) => s.text);
  for (const s of [...upTexts, ...p.down.map((x) => x.text)]) {
    if (/\bSECURITY DEFINER\b/i.test(s)) add('functions', f, 'SECURITY DEFINER is forbidden');
    if (/^GRANT EXECUTE\b/i.test(s)) add('functions', f, 'EXECUTE is never granted');
    const trig = new RegExp(`EXECUTE FUNCTION (${IDENT})\\(`).exec(s);
    if (trig !== null && !(FUNCTIONS as readonly string[]).includes(trig[1] as string)) {
      add('functions', f, `trigger calls unexpected function ${trig[1] as string}`);
    }
  }
  for (const s of upTexts) {
    const fn = /^CREATE (?:OR REPLACE )?FUNCTION ([^(]+)\(/i.exec(s);
    if (fn === null) continue;
    const name = (fn[1] as string).trim();
    if (!(FUNCTIONS as readonly string[]).includes(name))
      add('functions', f, `unexpected function ${name}`);
    const header = s.slice(0, s.search(/\$[A-Za-z_]*\$/));
    const inline = headerSearchPaths(header);
    // Only Up statements count: a pin in the Down section never runs on apply.
    const after = upTexts.filter((t) =>
      new RegExp(
        `^ALTER FUNCTION ${name}\\([^)]*\\) SET search_path = ${PINNED_SEARCH_PATH}$`,
      ).test(t),
    );
    // The ALTER must follow the CREATE: an ALTER before it would be overwritten.
    const alterAt = upTexts.findIndex((t) => after.includes(t));
    const pinned =
      (inline.length === 1 && inline[0] === PINNED_SEARCH_PATH && after.length === 0) ||
      (inline.length === 0 && after.length === 1 && alterAt > upTexts.indexOf(s));
    if (!pinned)
      add(
        'functions',
        f,
        `${name}: search_path must be pinned exactly once to ${PINNED_SEARCH_PATH} (GD-68); found ${JSON.stringify(inline)} inline and ${after.length} ALTER`,
      );
  }
  if (upTexts.some((s) => s.startsWith('CREATE FUNCTION ensure_monthly_partitions('))) {
    if (
      !upTexts.includes(
        'REVOKE EXECUTE ON FUNCTION ensure_monthly_partitions(regclass, integer, timestamptz) FROM PUBLIC',
      )
    ) {
      add(
        'functions',
        f,
        'ensure_monthly_partitions must be owner-only (REVOKE EXECUTE … FROM PUBLIC)',
      );
    }
  }
}

function checkDown(p: ParsedMigration, add: Add): void {
  const f = p.file;
  const downTexts = p.down.map((s) => s.text);
  for (const s of [...p.up, ...p.down].map((x) => x.text)) {
    if (/^DROP\b.*\bCASCADE$/i.test(s))
      add('down-symmetry', f, `DROP … CASCADE can remove objects silently: ${s}`);
    if (/^DROP ROLE\b/i.test(s))
      add('down-symmetry', f, 'app_rw is cluster-wide and is never dropped');
  }
  const created = p.tables.map((t) => t.name);
  const dropped = downTexts
    .map((s) => new RegExp(`^DROP TABLE (${IDENT})$`).exec(s)?.[1])
    .filter((x): x is string => x !== undefined);
  const expected = [...created].reverse();
  if (dropped.join(',') !== expected.join(',')) {
    add(
      'down-symmetry',
      f,
      `down drops [${dropped.join(', ')}], expected reverse creation order [${expected.join(', ')}]`,
    );
  }
  for (const s of p.up.map((x) => x.text)) {
    const fn = new RegExp(`^CREATE (?:OR REPLACE )?FUNCTION (${IDENT})\\(`).exec(s);
    if (fn !== null && !downTexts.some((d) => d.startsWith(`DROP FUNCTION ${fn[1] as string}(`))) {
      add('down-symmetry', f, `function ${fn[1] as string} is never dropped`);
    }
  }
  // Rows a file inserts, its Down deletes (a data migration reverts like DDL).
  for (const s of p.up.map((x) => x.text)) {
    const ins = new RegExp(`^INSERT INTO (${IDENT}) `).exec(s);
    if (ins !== null && !downTexts.some((d) => d.startsWith(`DELETE FROM ${ins[1] as string} `)))
      add(
        'down-symmetry',
        f,
        `the down section never deletes the rows inserted into ${ins[1] as string}`,
      );
  }
  // A Down drop by name (index, trigger, constraint, function, schema usage,
  // extension) undoes something this file's Up created, never an object of an
  // earlier migration (it would outlive its own migration's Down).
  const upTexts = p.up.map((x) => x.text);
  for (const s of downTexts) {
    const dIdx = new RegExp(`^DROP INDEX (${IDENT})$`).exec(s);
    const dTrg = new RegExp(`^DROP TRIGGER (${IDENT}) ON (${IDENT})$`).exec(s);
    const dCon = new RegExp(`^ALTER TABLE (${IDENT}) DROP CONSTRAINT (${IDENT})$`).exec(s);
    // Without this, a down section could drop a column an EARLIER migration
    // added (e.g. 002's chain_cursors.updated_at): the DROP COLUMN down-shape
    // is otherwise accepted, and the drop outlives its own migration.
    const dCol = new RegExp(`^ALTER TABLE (${IDENT}) DROP COLUMN (${IDENT})$`).exec(s);
    const dFn = new RegExp(`^DROP FUNCTION (${IDENT})\\(`).exec(s);
    const made =
      dIdx !== null
        ? upTexts.some((u) =>
            new RegExp(`^CREATE (?:UNIQUE )?INDEX ${dIdx[1] as string} ON `).test(u),
          )
        : dTrg !== null
          ? upTexts.some((u) =>
              new RegExp(
                `^CREATE (?:CONSTRAINT )?TRIGGER ${dTrg[1] as string} [A-Z ]+? ON ${dTrg[2] as string} `,
              ).test(u),
            )
          : dCon !== null
            ? upTexts.some((u) =>
                u.startsWith(
                  `ALTER TABLE ${dCon[1] as string} ADD CONSTRAINT ${dCon[2] as string} `,
                ),
              )
            : dCol !== null
              ? upTexts.some((u) =>
                  u.startsWith(`ALTER TABLE ${dCol[1] as string} ADD COLUMN ${dCol[2] as string} `),
                )
              : dFn !== null
                ? upTexts.some((u) =>
                    new RegExp(`^CREATE (?:OR REPLACE )?FUNCTION ${dFn[1] as string}\\(`).test(u),
                  )
                : s === 'REVOKE USAGE ON SCHEMA public FROM app_rw'
                  ? upTexts.includes('GRANT USAGE ON SCHEMA public TO app_rw')
                  : s === 'DROP EXTENSION citext'
                    ? upTexts.includes('CREATE EXTENSION IF NOT EXISTS citext')
                    : true;
    if (!made) add('down-symmetry', f, `the down section drops what its up never created: ${s}`);
  }
  // Objects added to a table an earlier migration created are not removed by
  // DROP TABLE, so each must be undone by name.
  const ownTables = new Set(created);
  for (const s of p.up.map((x) => x.text)) {
    const idx = new RegExp(`^CREATE (?:UNIQUE )?INDEX (${IDENT}) ON (${IDENT}) `).exec(s);
    const trg = new RegExp(`^CREATE TRIGGER (${IDENT}) [A-Z ]+? ON (${IDENT}) `).exec(s);
    const con = new RegExp(`^ALTER TABLE (${IDENT}) ADD CONSTRAINT (${IDENT}) `).exec(s);
    const undo =
      idx !== null && !ownTables.has(idx[2] as string)
        ? `DROP INDEX ${idx[1] as string}`
        : trg !== null && !ownTables.has(trg[2] as string)
          ? `DROP TRIGGER ${trg[1] as string} ON ${trg[2] as string}`
          : con !== null && !ownTables.has(con[1] as string)
            ? `ALTER TABLE ${con[1] as string} DROP CONSTRAINT ${con[2] as string}`
            : undefined;
    if (undo !== undefined && !downTexts.includes(undo))
      add('down-symmetry', f, `the down section never runs: ${undo}`);
  }
}
