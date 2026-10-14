/**
 * Convention rules for migrations 001–004, checked without a database
 * (RULES.md §6.5–§6.9; 04-lld §2.1). `checkMigrations` returns every violation;
 * rules.spec.ts requires none on the real files and rules.mutations.spec.ts
 * proves each rule fires on a planted defect (RULES.md §8.11).
 */
import { getActions } from 'node-pg-migrate/sqlMigration';
import {
  CHAIN_FAMILY,
  EXPIRY_REASONS,
  idCheckSql,
  PAYMENT_STATES,
  WEBHOOK_EVENTS,
  type IdTable,
} from '@gateway/shared';
import {
  CASCADE_ALLOWED,
  FUNCTIONS,
  GRANT_CLASSES,
  MANIFEST_28,
  MIGRATION_FILES,
  NON_MONEY_AMOUNT_COLUMNS,
  PINNED_SEARCH_PATH,
  REGISTRY_53,
  SCALED_NUMERIC_COLUMNS,
} from './manifest.js';
import { parseCreateTable, splitStatements, type CreateTable, type Statement } from './scan.js';

export type RuleId =
  | 'files'
  | 'sections'
  | 'registry'
  | 'id-check'
  | 'vocabulary'
  | 'on-delete'
  | 'no-balance'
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

const words = (list: string): string[] =>
  [...list.matchAll(/'([^']*)'/g)].map((m) => m[1] as string);

/** The literal list of `CHECK (col IN (...))` on a column, if any. */
export function checkInList(rest: string, column: string): string[] | undefined {
  const m = new RegExp(`CHECK \\(\\s*${column} IN \\(([^)]*)\\)\\s*\\)`, 'i').exec(rest);
  return m === null ? undefined : words(m[1] as string);
}

const sameSet = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && new Set(a).size === a.length && a.every((x) => b.includes(x));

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
      if (!(REGISTRY_53 as readonly string[]).includes(t.name)) {
        add('registry', p.file, `table ${t.name} is not in the 04-lld §0 registry`);
      }
      const spec = MANIFEST_28[t.name];
      if (spec === undefined) add('registry', p.file, `table ${t.name} is not in MANIFEST_28`);
      else if (spec.migration !== p.file) {
        add('registry', p.file, `table ${t.name} belongs in ${spec.migration}`);
      }
    }
  }
  for (const name of Object.keys(MANIFEST_28)) {
    if (!allTables.has(name)) add('registry', '*', `manifest table ${name} is never created`);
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

  for (const t of p.tables) {
    const spec = MANIFEST_28[t.name];
    const col = (name: string) => t.columns.find((c) => c.name === name);

    // id-check ---------------------------------------------------------------
    const id = col('id');
    if (spec?.key === 'prefix') {
      const expected = `CHECK (${idCheckSql(t.name as IdTable)})`;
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
      // no-balance -----------------------------------------------------------
      if (/(^|_)balances?($|_)/.test(c.name))
        add('no-balance', f, `${qualified}: no balance column, ever (RULES.md §2.8)`);
      // money-types ----------------------------------------------------------
      if (UNBOUNDED_NUMERIC.test(c.type))
        add('money-types', f, `${qualified}: ${c.type} has no fixed precision and scale`);
      if (FLOATING.test(c.type.replace(/\(.*$/, '')))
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
        /(^|_)amount($|_)|_(base|native)$/.test(c.name) && !c.name.endsWith('_minor');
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
      const once = upTexts.some((s) =>
        s.startsWith(
          'CREATE UNIQUE INDEX ledger_entries_once_uq ON ledger_entries (event_type, source_id, account_id, direction) WHERE reversal_of IS NULL',
        ),
      );
      if (!once) add('append-only', f, 'missing ledger_entries_once_uq (post-once idempotency)');
    }
  }

  for (const s of upTexts) {
    const fk =
      /^ALTER TABLE ([a-z_]+) ADD CONSTRAINT [a-z_]+ FOREIGN KEY \(([a-z_]+)\) (REFERENCES .*)$/.exec(
        s,
      );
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

function checkReferences(file: string, table: string, item: string, add: Add): void {
  const column = /^([a-z_]+) /.exec(item)?.[1] ?? '?';
  for (const m of item.matchAll(
    /REFERENCES ([a-z_]+)\(([a-z_]+)\)( ON DELETE (RESTRICT|CASCADE|SET NULL|SET DEFAULT|NO ACTION))?/g,
  )) {
    const qualified = `${table}.${column}`;
    const target = m[1] as string;
    if (MANIFEST_28[target] === undefined)
      add('on-delete', file, `${qualified} references ${target}, outside the manifest`);
    const action = m[4];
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
    if (/^ALTER DEFAULT PRIVILEGES\b|\bON ALL (TABLES|SEQUENCES|FUNCTIONS)\b/i.test(s)) {
      add('grants', f, `bulk or default privileges are forbidden: ${s.slice(0, 80)}`);
    }
    if (/^GRANT\b/i.test(s) && !/ TO app_rw$/.test(s))
      add('grants', f, `grants go to app_rw only: ${s}`);
    if (
      /^GRANT [A-Z, ]*\bON (SCHEMA|FUNCTION|SEQUENCE|DATABASE)\b/i.test(s) &&
      s !== 'GRANT USAGE ON SCHEMA public TO app_rw'
    ) {
      add('grants', f, `unexpected non-table grant: ${s}`);
    }
  }
  for (const s of p.up.map((x) => x.text)) {
    const g = /^GRANT ([A-Z, ]+) ON (?:TABLE )?([a-z_, ]+) TO app_rw$/.exec(s);
    if (g === null) continue;
    const privileges = (g[1] as string).split(',').map((x) => x.trim());
    for (const priv of privileges) {
      if (!['SELECT', 'INSERT', 'UPDATE', 'DELETE'].includes(priv))
        add('grants', f, `privilege ${priv} is never granted`);
    }
    for (const table of (g[2] as string).split(',').map((x) => x.trim())) {
      const set = granted.get(table) ?? new Set<string>();
      for (const priv of privileges) set.add(priv);
      granted.set(table, set);
    }
  }
  for (const t of p.tables) {
    const spec = MANIFEST_28[t.name];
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

function checkFunctions(p: ParsedMigration, add: Add): void {
  const f = p.file;
  const texts = [...p.up, ...p.down].map((s) => s.text);
  for (const s of texts) {
    if (/\bSECURITY DEFINER\b/i.test(s)) add('functions', f, 'SECURITY DEFINER is forbidden');
    const fn = /^CREATE (?:OR REPLACE )?FUNCTION ([a-z_]+)\(/i.exec(s);
    if (fn !== null) {
      const name = fn[1] as string;
      if (!(FUNCTIONS as readonly string[]).includes(name))
        add('functions', f, `unexpected function ${name}`);
      const header = s.slice(0, s.search(/\$[A-Za-z_]*\$/));
      const pinnedInline = header.includes(`SET search_path = ${PINNED_SEARCH_PATH}`);
      const pinnedAfter = texts.some((t) =>
        new RegExp(
          `^ALTER FUNCTION ${name}\\([^)]*\\) SET search_path = ${PINNED_SEARCH_PATH}$`,
        ).test(t),
      );
      if (!pinnedInline && !pinnedAfter)
        add('functions', f, `${name}: search_path must be pinned to ${PINNED_SEARCH_PATH} (GD-68)`);
    }
    const trig = /EXECUTE FUNCTION ([a-z_]+)\(/.exec(s);
    if (trig !== null && !(FUNCTIONS as readonly string[]).includes(trig[1] as string)) {
      add('functions', f, `trigger calls unexpected function ${trig[1] as string}`);
    }
    if (/^GRANT EXECUTE\b/i.test(s)) add('functions', f, 'EXECUTE is never granted');
  }
  if (texts.some((s) => s.startsWith('CREATE FUNCTION ensure_monthly_partitions('))) {
    if (
      !texts.includes(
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
    .map((s) => /^DROP TABLE ([a-z_]+)$/.exec(s)?.[1])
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
    const fn = /^CREATE (?:OR REPLACE )?FUNCTION ([a-z_]+)\(/.exec(s);
    if (fn !== null && !downTexts.some((d) => d.startsWith(`DROP FUNCTION ${fn[1] as string}(`))) {
      add('down-symmetry', f, `function ${fn[1] as string} is never dropped`);
    }
  }
}
