/**
 * The DDL is the frozen design's DDL (operator decision 2026-10-14: "verbatim
 * + GD rows"). This spec re-reads docs/design/04-lld-data-billing.md, takes
 * every SQL block, and requires each statement of migrations 001–004 to be
 * either the design's own statement (after the DEVIATIONS in manifest.ts) or
 * one of the named ADDITIONS below. It also requires every design index,
 * comment, trigger and REVOKE on the manifest tables to be present. Planted changes
 * at the bottom prove the comparison is not vacuous (RULES.md §8.11).
 */
import { describe, expect, it } from 'vitest';
import { LEDGER_EVENT_TYPES } from '@gateway/shared';
import {
  DEVIATIONS,
  MANIFEST,
  PINNED_STATEMENTS,
  REGISTRY_53,
  REGISTRY_ADDITIONS,
} from './manifest.js';
import { parseMigration, pinKey, pinOf, type MigrationSource } from './rules.js';
import { loadMigrationSources, readRepoFile } from './load.js';
import { parseCreateTable, splitStatements, type CreateTable } from './scan.js';

const DESIGN_PATH = 'docs/design/04-lld-data-billing.md';
const design = readRepoFile(DESIGN_PATH);

/** Statements this package adds, each with the reason it exists. */
const ADDITIONS: readonly (readonly [RegExp, string])[] = [
  [/^DO \$role\$ .* \$role\$$/, 'creates the NOLOGIN app_rw role the design REVOKEs from (§2.7)'],
  [/^GRANT USAGE ON SCHEMA public TO app_rw$/, 'app_rw must reach the schema'],
  [/^GRANT [A-Z, ]+ ON [a-z_, ]+ TO app_rw$/, 'grant classes (manifest.ts GRANT_CLASSES)'],
  [/^CREATE EXTENSION IF NOT EXISTS citext$/, 'users.email is CITEXT (§2.8)'],
  [
    /^CREATE FUNCTION (set_updated_at|raise_append_only)\(\) RETURNS trigger /,
    '§2.1 updated_at trigger; §2.7 names raise_append_only',
  ],
  [/^CREATE FUNCTION ensure_monthly_partitions\(/, 'RULES.md §6.8 partition pre-creation'],
  [
    /^REVOKE EXECUTE ON FUNCTION ensure_monthly_partitions\(regclass, integer, timestamptz\) FROM PUBLIC$/,
    'owner-only',
  ],
  [
    /^CREATE TRIGGER ([a-z_]+)_set_updated_at BEFORE UPDATE ON \1 FOR EACH ROW EXECUTE FUNCTION set_updated_at\(\)$/,
    '§2.1 "updated_at via trigger"',
  ],
  [
    /^CREATE TRIGGER ledger_entries_no_truncate BEFORE TRUNCATE ON ledger_entries FOR EACH STATEMENT EXECUTE FUNCTION raise_append_only\(\)$/,
    'the owner keeps TRUNCATE; §3.4 invariant 2',
  ],
  [/^ALTER FUNCTION assert_group_balanced\(\) SET search_path = public, pg_temp$/, 'GD-68'],
  [
    /^ALTER TABLE payments ADD CONSTRAINT payments_deposit_address_id_fkey FOREIGN KEY \(deposit_address_id\) REFERENCES deposit_addresses\(id\)$/,
    'DEVIATIONS.deferredForeignKeys',
  ],
  // Migration 005 (P1.T6, operator ruling 2026-10-14 on GD-75 iii and v).
  [
    /^CREATE UNIQUE INDEX ledger_entries_reversal_once_uq ON ledger_entries \(reversal_of\) WHERE reversal_of IS NOT NULL$/,
    'GD-75 (iii): a leg is reversed at most once',
  ],
  [
    /^ALTER TABLE ledger_entries ADD CONSTRAINT ledger_entries_event_type_check CHECK \(event_type IN \([^)]*\)\) NOT VALID$/,
    'GD-75 (v): event_type is a §3.3 posting-rule name (list checked by rules.ts)',
  ],
  [
    /^ALTER TABLE ledger_entries VALIDATE CONSTRAINT ledger_entries_event_type_check$/,
    'expand-only: CHECK added NOT VALID, then validated (04-lld §7.4)',
  ],
  [
    /^CREATE FUNCTION assert_leg_matches_account\(\) RETURNS trigger /,
    'GD-75 (v): amount form matches the account (§2.7)',
  ],
  [
    /^CREATE TRIGGER ledger_entries_leg_matches_account BEFORE INSERT ON ledger_entries FOR EACH ROW EXECUTE FUNCTION assert_leg_matches_account\(\)$/,
    'GD-75 (v)',
  ],
  // Migration 008 (P2.T4.S1): the outbox's update guard (verifier V5). Its body
  // is pinned (PINNED_STATEMENTS); its trigger is part of the chain_events pin.
  [/^CREATE FUNCTION chain_events_guard\(\) RETURNS trigger /, 'chain_events: what may change'],
  [
    /^SELECT ensure_monthly_partitions\('(chain_txs|webhook_deliveries)'\)$/,
    'the partition window (§2.9)',
  ],
  // Migration 007 (P1.T8.S1): reference data, generated and checked by catalog.spec.ts.
  [
    /^INSERT INTO (chains|assets|chain_policy) \(/,
    'GD-10 catalog rows, equal to @gateway/config (catalog.spec.ts)',
  ],
  // Migration 006 (P1.T5.S3, operator rulings 2026-10-15, GD-81).
  [
    /^CREATE UNIQUE INDEX assets_id_chain_uq ON assets \(id, chain_id\)$/,
    "GD-81: the target of chain_policy's asset-on-chain foreign key",
  ],
  [
    // Pinned whole: the column comment is where the ruling is recorded.
    /^COMMENT ON COLUMN chain_policy\.dust_floor_base_units IS 'Base units of the row''s asset; on a chain-wide row \(asset_id NULL\), of the chain''s native coin, and it applies to that coin only\. An asset row overrides the chain-wide row, the native coin''s own row included\. A token without its own row is unconfigured: readers refuse it, never fall back \(operator ruling 2026-10-15, GD-81\)\.'$/,
    'GD-81: what a chain-wide dust floor means, and that an asset row overrides it',
  ],
  // Migration 009 (P2.T6.S2, operator rulings 2026-11-17, GD-95/96): the
  // durable chain freeze on chain_cursors. (The manual_match table, its index
  // and comment are a REGISTRY_ADDITIONS entry pinned in manifest.ts; its GRANT
  // matches the grant-class addition above.)
  [
    /^ALTER TABLE chain_cursors ADD COLUMN (status TEXT NOT NULL DEFAULT 'active'|halt_reason TEXT)$/,
    'GD-95: the durable freeze columns (the watcher halt is in-memory, GD-91 ix)',
  ],
  [
    /^ALTER TABLE chain_cursors ADD CONSTRAINT chain_cursors_status_check CHECK \(status IN \('active','halted','frozen'\)\) NOT VALID$/,
    'GD-95: the status CHECK, expand-only (NOT VALID, then validated)',
  ],
  [
    /^ALTER TABLE chain_cursors VALIDATE CONSTRAINT chain_cursors_status_check$/,
    'GD-95: the status CHECK, expand-only',
  ],
];

/** Canonical spacing outside literals: no space inside parentheses or around commas. */
function canon(text: string): string {
  let out = '';
  let quote: string | undefined;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i] as string;
    if (quote !== undefined) {
      out += ch;
      if (ch === quote) quote = undefined;
      continue;
    }
    if (ch === "'" || ch === '"') {
      quote = ch;
      out += ch;
    } else if (
      ch === ' ' &&
      (out.endsWith('(') || out.endsWith(',') || text[i + 1] === ')' || text[i + 1] === ',')
    ) {
      continue;
    } else out += ch;
  }
  return out;
}

/** Ours, mapped back onto the design's spelling by exactly the listed DEVIATIONS. */
function towardDesign(text: string): string {
  return text
    .split(DEVIATIONS.explicitOnDeleteRestrict)
    .join('')
    .split(DEVIATIONS.idPattern.ours)
    .join(DEVIATIONS.idPattern.design);
}

const designStatements = splitStatements(
  [...design.matchAll(/```sql\n([\s\S]*?)```/g)].map((m) => m[1] as string).join('\n;\n'),
).map((s) => s.text);
const designCanon = new Set(designStatements.map(canon));
const designTables = new Map<string, CreateTable>();
for (const s of designStatements) {
  const t = parseCreateTable(s);
  if (t !== undefined) {
    if (designTables.has(t.name)) throw new Error(`04-lld defines ${t.name} twice`);
    designTables.set(t.name, t);
  }
}
/** Tables with no design DDL (REGISTRY_ADDITIONS): their reviewed text is pinned instead. */
const addedTableNames = Object.keys(REGISTRY_ADDITIONS);
const ourTableNames = Object.keys(MANIFEST).filter((t) => !addedTableNames.includes(t));
/** The table a design-side index, comment, trigger or REVOKE acts on. */
const onTable = (s: string): string | undefined =>
  /^(?:CREATE (?:UNIQUE )?INDEX [a-z_]+ ON|COMMENT ON COLUMN|CREATE (?:CONSTRAINT )?TRIGGER [a-z_]+ (?:BEFORE|AFTER) [A-Z ]+ ON|REVOKE [A-Z, ]+ ON) ([a-z_]+)\b/.exec(
    s,
  )?.[1];
const designOnOurTables = designStatements.filter((s) => ourTableNames.includes(onTable(s) ?? ''));

/** Every difference between `sources` and the design that DEVIATIONS/ADDITIONS do not explain. */
function fidelityProblems(sources: readonly MigrationSource[]): string[] {
  const problems: string[] = [];
  const ours = sources.flatMap((s) => parseMigration(s).up.map((x) => x.text));
  const ourTables = new Map(
    ours
      .map((s) => parseCreateTable(s))
      .filter((t): t is CreateTable => t !== undefined)
      .map((t) => [t.name, t]),
  );
  for (const name of ourTableNames) {
    const mine = ourTables.get(name);
    const theirs = designTables.get(name);
    if (mine === undefined || theirs === undefined) {
      problems.push(`${name}: ${mine === undefined ? 'not created' : 'not in the design'}`);
      continue;
    }
    let items = mine.items.map((i) => canon(towardDesign(i)));
    if (DEVIATIONS.nanGuard.table === name) {
      items = items.map((i) =>
        i === canon(DEVIATIONS.nanGuard.ours) ? canon(DEVIATIONS.nanGuard.design) : i,
      );
    }
    for (const d of DEVIATIONS.deferredForeignKeys) {
      if (d.table === name) items = items.map((i) => (i === canon(d.ours) ? canon(d.design) : i));
    }
    for (const g of DEVIATIONS.columnGuards) {
      if (g.table !== name) continue;
      // Mandatory: a guard dropped whole would otherwise fall back to the design text.
      const guarded = canon(towardDesign(g.ours));
      if (!items.includes(guarded)) problems.push(`${name}: the guard is missing: ${g.ours}`);
      items = items.map((i) => (i === guarded ? canon(towardDesign(g.design)) : i));
    }
    for (const a of DEVIATIONS.addedItems) {
      if (a.table === name) {
        const added = canon(towardDesign(a.ours));
        if (!items.includes(added)) problems.push(`${name}: the added item is missing: ${a.ours}`);
        items = items.filter((i) => i !== added);
      }
    }
    const want = theirs.items.map(canon);
    if (items.length !== want.length)
      problems.push(`${name}: ${items.length} items, design has ${want.length}`);
    items.forEach((item, k) => {
      if (item !== want[k])
        problems.push(`${name} item ${k}: ${item}  ≠ design: ${String(want[k])}`);
    });
    if (mine.partitionBy !== theirs.partitionBy) problems.push(`${name}: partitioning differs`);
  }
  for (const [name, addition] of Object.entries(REGISTRY_ADDITIONS)) {
    const texts = ours.filter((s) => parseCreateTable(s)?.name === name || onTable(s) === name);
    if (!texts.some((s) => parseCreateTable(s)?.name === name)) {
      problems.push(`${name}: listed as a registry addition but never created`);
    } else if (pinOf(texts.join('\n')) !== addition.pin) {
      problems.push(
        `${name}: not the reviewed text (pin ${addition.pin}, now ${pinOf(texts.join('\n'))})`,
      );
    }
  }
  for (const s of ours) {
    if (parseCreateTable(s) !== undefined) continue;
    // Pinned whole above, with their table.
    if (addedTableNames.includes(onTable(s) ?? '')) continue;
    const t = towardDesign(s);
    // An addition whose body can hide DDL (the role block, a function) must also
    // be the reviewed text: its pin in manifest.ts PINNED_STATEMENTS.
    const key = pinKey(s);
    if (key !== undefined && !designCanon.has(canon(t)) && PINNED_STATEMENTS[key] !== pinOf(s)) {
      problems.push(`${key}: not the reviewed text (pin mismatch)`);
      continue;
    }
    if (!designCanon.has(canon(t)) && !ADDITIONS.some(([re]) => re.test(t)))
      problems.push(`unexplained: ${s}`);
  }
  const mine = new Set(ours.map((s) => canon(towardDesign(s))));
  for (const s of designOnOurTables)
    if (!mine.has(canon(s))) problems.push(`design statement missing: ${s}`);
  return problems;
}

describe(`DDL fidelity to ${DESIGN_PATH}`, () => {
  const pristine = loadMigrationSources();

  it('REGISTRY_53 is the §0 registry, verbatim', () => {
    const section = design.slice(
      design.indexOf('## 0. Canonical table registry'),
      design.indexOf('**Registry count: 53 tables**'),
    );
    const names = section
      .split('\n')
      .filter((line) => line.startsWith('| ') && !line.startsWith('| Domain'))
      .flatMap((line) => {
        const cell = (line.split('|')[2] ?? '').replace(/\s\(.*$/, '');
        return [...cell.matchAll(/`([a-z_]+)`/g)].map((m) => m[1] as string);
      });
    expect(names).toHaveLength(53);
    expect([...names].sort()).toEqual([...REGISTRY_53].sort());
  });

  it('LEDGER_EVENT_TYPES is the §3.3 posting-rule event_type column, verbatim', () => {
    const section = design.slice(
      design.indexOf('### 3.3 Posting rules'),
      design.indexOf('### 3.4 Invariants'),
    );
    const names = section
      .split('\n')
      .filter((line) => /^\| R[0-9]/.test(line))
      .map((line) => /`([a-z_]+)`/.exec(line.split('|')[2] ?? '')?.[1]);
    expect(names).toEqual([...LEDGER_EVENT_TYPES]);
  });

  it('the design defines every manifest table and the §3.4 balance function', () => {
    expect(ourTableNames.filter((t) => !designTables.has(t))).toEqual([]);
    // An addition is truly outside the design: neither in §0 nor given DDL there.
    for (const name of addedTableNames) {
      expect(designTables.has(name), name).toBe(false);
      expect((REGISTRY_53 as readonly string[]).includes(name), name).toBe(false);
      expect(MANIFEST[name], name).toBeDefined();
    }
    expect(
      designStatements.some((s) =>
        s.startsWith('CREATE OR REPLACE FUNCTION assert_group_balanced()'),
      ),
    ).toBe(true);
    // The comparison below has something to compare: indexes, comments, the ledger triggers.
    expect(designOnOurTables.length).toBeGreaterThan(20);
  });

  it('the migrations are the design text plus the named deviations and additions', () => {
    expect(fidelityProblems(pristine)).toEqual([]);
  });

  const planted: readonly (readonly [string, string, string, string])[] = [
    [
      'a column type changed',
      '002_money_in_core.sql',
      'attempts       SMALLINT NOT NULL DEFAULT 0,',
      'attempts       INTEGER NOT NULL DEFAULT 0,',
    ],
    [
      'a design CHECK dropped',
      '003_ledger.sql',
      '  CONSTRAINT one_amount CHECK ((amount_minor IS NULL) <> (amount_base IS NULL)),\n',
      '',
    ],
    [
      'a column added',
      '001_catalog_identity.sql',
      '  revoked_at   timestamptz,\n  created_at timestamptz NOT NULL DEFAULT now()\n);\nCREATE INDEX api_keys_live_ix',
      '  revoked_at   timestamptz,\n  secret_hint  TEXT,\n  created_at timestamptz NOT NULL DEFAULT now()\n);\nCREATE INDEX api_keys_live_ix',
    ],
    [
      'a design index dropped',
      '002_money_in_core.sql',
      'CREATE INDEX payments_rollup_ix ON payments (merchant_id, settled_at) WHERE settled_at IS NOT NULL;',
      '',
    ],
    [
      'a design index altered',
      '004_events_outbox.sql',
      "  WHERE status IN ('pending','delivering');",
      "  WHERE status = 'pending';",
    ],
    [
      'the balance function edited',
      '003_ledger.sql',
      "GROUP BY COALESCE(asset_id,'USD')",
      'GROUP BY account_id',
    ],
    [
      'an unexplained statement',
      '004_events_outbox.sql',
      'CREATE INDEX idempotency_keys_purge_ix ON idempotency_keys (expires_at);',
      'CREATE INDEX idempotency_keys_purge_ix ON idempotency_keys (expires_at);\nCREATE INDEX events_type_ix ON events (type);',
    ],
    [
      'an added function body changed (raise_append_only returns the row)',
      '001_catalog_identity.sql',
      "  RAISE EXCEPTION 'append-only: % on %', TG_OP, TG_TABLE_NAME;\n",
      "  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;\n  RETURN NEW;\n",
    ],
    [
      'the NaN guard dropped from chain_policy',
      '006_chain_policy.sql',
      "CHECK (dust_floor_base_units >= 0 AND dust_floor_base_units <> 'NaN')",
      'CHECK (dust_floor_base_units >= 0)',
    ],
    [
      'the fee cap widened past 100 %',
      '006_chain_policy.sql',
      'CHECK (fee_cap_ratio_bps BETWEEN 0 AND 10000)',
      'CHECK (fee_cap_ratio_bps BETWEEN 0 AND 100000)',
    ],
    [
      'the asset-on-chain key removed',
      '006_chain_policy.sql',
      ',\n  CONSTRAINT chain_policy_asset_on_chain_fkey FOREIGN KEY (asset_id, chain_id) REFERENCES assets(id, chain_id) ON DELETE RESTRICT',
      '',
    ],
    [
      'the scope index without its COALESCE (two chain-wide rows per chain)',
      '006_chain_policy.sql',
      "ON chain_policy (chain_id, COALESCE(asset_id, '*'));",
      'ON chain_policy (chain_id, asset_id);',
    ],
    [
      'a whole chain_policy guard dropped',
      '006_chain_policy.sql',
      'BIGINT CHECK (min_sweep_usd_minor >= 0),',
      'BIGINT,',
    ],
    [
      'the dust-floor ruling edited out of the column comment',
      '006_chain_policy.sql',
      'it applies to that coin only.',
      'it applies to every asset.',
    ],
    [
      'the NaN guard dropped from the ledger',
      '003_ledger.sql',
      "CHECK (amount_base > 0 AND amount_base <> 'NaN'),",
      'CHECK (amount_base > 0 AND amount_base >= 0),',
    ],
    [
      'the outbox dedupe index widened to orphaned rows (a re-included transfer is lost)',
      '008_watcher_outbox.sql',
      "WHERE kind = 'transfer_detected' AND orphaned_by IS NULL;\nCREATE INDEX chain_events_block_ix",
      "WHERE kind = 'transfer_detected';\nCREATE INDEX chain_events_block_ix",
    ],
    [
      'an unreviewed index on the outbox',
      '008_watcher_outbox.sql',
      'CREATE INDEX chain_events_unrelayed_ix',
      'CREATE INDEX chain_events_kind_ix ON chain_events (kind);\nCREATE INDEX chain_events_unrelayed_ix',
    ],
    [
      'the payload-consistency CHECK dropped',
      '008_watcher_outbox.sql',
      " AND (payload->>'dedupe_key') IS NOT DISTINCT FROM dedupe_key",
      '',
    ],
    [
      'the outbox guard lets the payload change',
      '008_watcher_outbox.sql',
      ' OR NEW.payload IS DISTINCT FROM OLD.payload',
      '',
    ],
    [
      'the reorg ring keyed by number alone',
      '008_watcher_outbox.sql',
      'PRIMARY KEY (chain, number)',
      'PRIMARY KEY (number)',
    ],
    // Migration 009 (P2.T6.S2, GD-95/96): the freeze and the ops-review queue.
    [
      'the freeze default no longer active (a chain starts frozen)',
      '009_confirmator_freeze_match.sql',
      "ALTER TABLE chain_cursors ADD COLUMN status TEXT NOT NULL DEFAULT 'active';",
      "ALTER TABLE chain_cursors ADD COLUMN status TEXT NOT NULL DEFAULT 'frozen';",
    ],
    [
      'the status CHECK widened past the three gate states',
      '009_confirmator_freeze_match.sql',
      "CHECK (status IN ('active','halted','frozen')) NOT VALID;",
      "CHECK (status IN ('active','halted','frozen','paused')) NOT VALID;",
    ],
    [
      'the open-row uniqueness dropped (a stray deposit opens many rows)',
      '009_confirmator_freeze_match.sql',
      "CREATE UNIQUE INDEX manual_match_open_uq ON manual_match (chain, tx_ref) WHERE status = 'open';",
      'CREATE INDEX manual_match_open_uq ON manual_match (chain, tx_ref);',
    ],
    [
      'the manual_match reviewed text edited (the pin must catch any rewrite)',
      '009_confirmator_freeze_match.sql',
      "CHECK (id ~ '^mmt_[0-7][0-9A-HJKMNP-TV-Z]{25}$')",
      "CHECK (id ~ '^mmt_[0-7][0-9A-HJKMNP-TV-Z]{25}$') AND true",
    ],
  ];

  it.each(planted)('a planted change is reported: %s', (_name, file, find, replace) => {
    const target = pristine.find((s) => s.file === file);
    expect(target?.content.includes(find), 'the planted change still applies').toBe(true);
    const mutated = pristine.map((s) =>
      s.file === file ? { file, content: s.content.replace(find, () => replace) } : s,
    );
    expect(fidelityProblems(mutated).length).toBeGreaterThan(0);
  });
});
