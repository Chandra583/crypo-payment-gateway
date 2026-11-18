/**
 * What migrations 001–004 must create and how, as data the specs check the SQL
 * against. Changing anything here is a schema decision: it needs the same
 * named human review as the SQL itself (RULES.md §6.10).
 */
import type { IdTable } from '@gateway/shared';

/** 04-lld §0 canonical registry, verbatim (RULES.md §6.5). design-fidelity.spec.ts re-reads §0. */
export const REGISTRY_53 = [
  // Identity & access
  'merchants',
  'users',
  'merchant_members',
  'sessions',
  'totp_credentials',
  'recovery_codes',
  'audit_log',
  // Integration
  'apps',
  'api_keys',
  'webhook_endpoints',
  'webhook_outbox',
  'webhook_deliveries',
  'events',
  // Catalog
  'chains',
  'assets',
  'payment_methods',
  // Money-in
  'payments',
  'payment_links',
  'invoices',
  'invoice_line_items',
  'deposit_addresses',
  'chain_txs',
  'sweeps',
  'payout_destinations',
  // Money-out (phase-2)
  'payouts',
  'payout_batches',
  'payout_batch_items',
  // Treasury
  'gas_wallets',
  'gas_topups',
  'energy_operations',
  // Billing
  'plans',
  'subscriptions',
  'usage_rollups',
  'fee_invoices',
  'fee_invoice_items',
  'credits',
  'ledger_accounts',
  'ledger_entries',
  // Compliance
  'kyb_records',
  'screening_results',
  // Chain infra & policy
  'chain_cursors',
  'chain_recent_blocks',
  'chain_nonces',
  'signer_keys',
  'signing_audit',
  'chain_policy',
  // API infra
  'idempotency_keys',
  // Staff & controls
  'staff_users',
  'staff_sessions',
  'dual_control_requests',
  'support_grants',
  'payout_approvals',
  'tos_acceptances',
] as const;

export type RegistryTable = (typeof REGISTRY_53)[number];

/**
 * Tables outside the 04-lld §0 registry, each by an operator ruling (D owns
 * registry names, so each is also an open registry row for D). The design has
 * no DDL for them, so design-fidelity.spec.ts pins their reviewed text instead:
 * `pin` covers the CREATE TABLE and every index and comment on the table, in
 * file order (the first 16 hex digits of the SHA-256 of the normalised
 * statements joined by newlines). Changing one is a reviewed schema change.
 */
export const REGISTRY_ADDITIONS: Readonly<Record<string, { ruling: string; pin: string }>> = {
  chain_events: {
    ruling:
      'GD-69 (a), operator ruling 2026-10-16: the watcher outbox 02-lld §2.5 puts the unique dedupe index on',
    pin: 'eca95f409aa53150',
  },
  manual_match: {
    ruling:
      'GD-96 (operator ruling 2026-11-17): the 02-lld §4.6 ops-review queue — a stray deposit opens one open row per (chain, tx_ref), written open-only by the confirmator, attach/dismiss is a two-person audited P5 action',
    pin: 'eca51bf740db42c1',
  },
};

export const MIGRATION_FILES = [
  '001_catalog_identity.sql',
  '002_money_in_core.sql',
  '003_ledger.sql',
  '004_events_outbox.sql',
  '005_ledger_hardening.sql',
  '006_chain_policy.sql',
  '007_chain_catalog.sql',
  '008_watcher_outbox.sql',
  '009_confirmator_freeze_match.sql',
] as const;

export type MigrationFile = (typeof MIGRATION_FILES)[number];

/**
 * Tables a migration may act on although an earlier one created them. A
 * statement on any other table must be in the file that creates the table
 * (round-2 verifier N26: a trigger slipped onto the ledger from 004).
 */
export const ALTERS: Readonly<Partial<Record<MigrationFile, readonly string[]>>> = {
  '005_ledger_hardening.sql': ['ledger_entries'],
  // The composite key target for chain_policy's asset-on-chain foreign key (GD-81).
  '006_chain_policy.sql': ['assets'],
  // The reviewed catalog's rows (P1.T8.S1, GD-10): data only, generated from @gateway/config.
  '007_chain_catalog.sql': ['chains', 'assets', 'chain_policy'],
  // P2.T6.S2 (GD-95): the durable freeze columns on the cursor table 002 created.
  '009_confirmator_freeze_match.sql': ['chain_cursors'],
};

/**
 * Tables a migration may write rows into (INSERT of literal VALUES; its Down
 * DELETEs them). Only reference data the catalog owns; money tables never.
 */
export const DATA_TABLES = ['chains', 'assets', 'chain_policy'] as const;

/**
 * The only files that may carry data rows: generated from the reviewed
 * catalog (P1.T8 verifier M2: a hand-written INSERT in any other file, even
 * one whose ALTERS lists the table, is refused).
 */
export const DATA_FILES = ['007_chain_catalog.sql'] as const;

/**
 * Whole files frozen once reviewed: the first 16 hex digits of the SHA-256 of
 * the file. A catalog change after 007 ships as a new forward migration, never
 * as a rewrite of 007, which shared databases would never re-apply (P1.T8
 * verifier M1; RULES.md §6.9 forward-only). The DB gate's pristine step
 * proves the loaded tables still equal the catalog.
 */
export const FROZEN_FILES: Readonly<Partial<Record<MigrationFile, string>>> = {
  '007_chain_catalog.sql': 'bbebb319505b4c93',
};

/**
 * app_rw privilege classes (operator decision 2026-10-14; R and the
 * insert-only catalog of the ledger tightened by the P1.T5 review):
 *   R  read-only:         SELECT (the catalog: decimals live only in assets)
 *   O  ordinary row:      SELECT, INSERT, UPDATE
 *   D  deletable row:     O + DELETE (sessions, 2FA material, idempotency rows)
 *   I  insert-only:       SELECT, INSERT (immutable records; no trigger)
 *   A  append-only money: SELECT, INSERT + REVOKE + UPDATE/DELETE/TRUNCATE triggers
 * No class grants TRUNCATE, REFERENCES or TRIGGER.
 */
export const GRANT_CLASSES = {
  R: ['SELECT'],
  O: ['SELECT', 'INSERT', 'UPDATE'],
  D: ['SELECT', 'INSERT', 'UPDATE', 'DELETE'],
  I: ['SELECT', 'INSERT'],
  A: ['SELECT', 'INSERT'],
} as const;

export type GrantClass = keyof typeof GRANT_CLASSES;

export interface TableSpec {
  readonly migration: MigrationFile;
  readonly grant: GrantClass;
  /**
   * How the primary key is checked: `prefix` = ULID with the shared prefix
   * CHECK (`idCheckSql`); `natural` = natural or composite key, no prefix
   * (IV.3 stance, 04-lld §0); `asset` = the 04-lld §2.2 `asset_…` pattern;
   * `scope` = no primary key, unique by the expression index `scopeIndex`
   * (04-lld writes chain_policy so: a NULL asset_id is the chain-wide row).
   */
  readonly key: 'prefix' | 'natural' | 'asset' | 'scope';
  /** For `key: 'scope'`: the unique index that is the table's key. */
  readonly scopeIndex?: string;
  /** Partition key for monthly range partitioning (RULES.md §6.8). */
  readonly partitionBy?: string;
  /**
   * For `key: 'prefix'`: the id space when the table shares another table's
   * prefix (IV.3 precedent: `aud_` serves audit_log and signing_audit).
   */
  readonly idSpace?: IdTable;
}

/**
 * The tables migrations create: the 28 of 001–004 (full FK closure; operator
 * decision 2026-10-14), chain_policy (006, P1.T5.S3), and chain_recent_blocks
 * and chain_events (008, P2.T4.S1).
 */
export const MANIFEST: Readonly<Record<string, TableSpec>> = {
  chains: { migration: '001_catalog_identity.sql', grant: 'R', key: 'natural' },
  assets: { migration: '001_catalog_identity.sql', grant: 'R', key: 'asset' },
  merchants: { migration: '001_catalog_identity.sql', grant: 'O', key: 'prefix' },
  users: { migration: '001_catalog_identity.sql', grant: 'O', key: 'prefix' },
  sessions: { migration: '001_catalog_identity.sql', grant: 'D', key: 'prefix' },
  totp_credentials: { migration: '001_catalog_identity.sql', grant: 'D', key: 'natural' },
  recovery_codes: { migration: '001_catalog_identity.sql', grant: 'D', key: 'natural' },
  tos_acceptances: { migration: '001_catalog_identity.sql', grant: 'I', key: 'prefix' },
  apps: { migration: '001_catalog_identity.sql', grant: 'O', key: 'prefix' },
  api_keys: { migration: '001_catalog_identity.sql', grant: 'O', key: 'prefix' },
  payment_links: { migration: '002_money_in_core.sql', grant: 'O', key: 'prefix' },
  invoices: { migration: '002_money_in_core.sql', grant: 'O', key: 'prefix' },
  payout_destinations: { migration: '002_money_in_core.sql', grant: 'O', key: 'prefix' },
  gas_wallets: { migration: '002_money_in_core.sql', grant: 'O', key: 'prefix' },
  payments: { migration: '002_money_in_core.sql', grant: 'O', key: 'prefix' },
  deposit_addresses: { migration: '002_money_in_core.sql', grant: 'O', key: 'prefix' },
  gas_topups: { migration: '002_money_in_core.sql', grant: 'O', key: 'prefix' },
  energy_operations: { migration: '002_money_in_core.sql', grant: 'O', key: 'prefix' },
  sweeps: { migration: '002_money_in_core.sql', grant: 'O', key: 'prefix' },
  chain_txs: {
    migration: '002_money_in_core.sql',
    grant: 'O',
    key: 'prefix',
    partitionBy: 'observed_at',
  },
  chain_cursors: { migration: '002_money_in_core.sql', grant: 'O', key: 'natural' },
  // Insert-only: an account never changes once created, and re-pointing one that has
  // postings (merchant_id, currency_mode, type) would move balances with no ledger row.
  ledger_accounts: { migration: '003_ledger.sql', grant: 'I', key: 'prefix' },
  ledger_entries: { migration: '003_ledger.sql', grant: 'A', key: 'prefix' },
  events: { migration: '004_events_outbox.sql', grant: 'I', key: 'prefix' },
  webhook_endpoints: { migration: '004_events_outbox.sql', grant: 'O', key: 'prefix' },
  webhook_outbox: { migration: '004_events_outbox.sql', grant: 'O', key: 'prefix' },
  webhook_deliveries: {
    migration: '004_events_outbox.sql',
    grant: 'I',
    key: 'prefix',
    partitionBy: 'attempted_at',
  },
  idempotency_keys: { migration: '004_events_outbox.sql', grant: 'D', key: 'natural' },
  // Read-only for app_rw (operator ruling 2026-10-15, GD-81): limits that decide
  // dust and tolerance, loaded by the owner; admin edits wait for GD-67's role.
  chain_policy: {
    migration: '006_chain_policy.sql',
    grant: 'R',
    key: 'scope',
    scopeIndex: 'chain_policy_scope_uq',
  },
  // P2.T4.S1 (migration 008). The ring is trimmed and rewound by the watcher.
  chain_recent_blocks: { migration: '008_watcher_outbox.sql', grant: 'D', key: 'natural' },
  // Registry addition (REGISTRY_ADDITIONS). Ids are 02-lld §2.6 `evt_` event ids.
  // Updatable (class O): a reorg marks orphaned rows, the relay sets relayed_at.
  chain_events: {
    migration: '008_watcher_outbox.sql',
    grant: 'O',
    key: 'prefix',
    idSpace: 'events',
  },
  // Registry addition (REGISTRY_ADDITIONS), GD-96. The 02-lld §4.6 ops-review
  // queue: one open row per (chain, tx_ref). Class O: the confirmator inserts
  // open rows, the P5 two-person action transitions them (no DELETE: a
  // resolved row is kept for the audit trail).
  manual_match: {
    migration: '009_confirmator_freeze_match.sql',
    grant: 'O',
    key: 'prefix',
  },
};

/**
 * ON DELETE CASCADE only where 04-lld writes it (pure child rows, §2.1).
 * Every other foreign key is ON DELETE RESTRICT, written explicitly.
 */
export const CASCADE_ALLOWED = ['totp_credentials.user_id', 'recovery_codes.user_id'] as const;

/**
 * Table-level (composite) foreign keys, the only ones not written inline on a
 * column: a multi-column key cannot be. Each must be ON DELETE RESTRICT to a
 * manifest table. chain_policy's ties its asset to its chain (GD-81).
 */
export const COMPOSITE_FOREIGN_KEYS = ['chain_policy.chain_policy_asset_on_chain_fkey'] as const;

/** Columns whose name says "amount" but that hold no money (energy units; an enum). */
export const NON_MONEY_AMOUNT_COLUMNS = [
  'energy_operations.energy_amount',
  'payment_links.amount_type',
] as const;

/** NUMERIC columns with a scale, each a record rather than an amount (RULES.md §2.3). */
export const SCALED_NUMERIC_COLUMNS = ['payments.quote_rate'] as const;

/** The only functions this package may create; each pins search_path (GD-68). */
export const FUNCTIONS = [
  'set_updated_at',
  'raise_append_only',
  'ensure_monthly_partitions',
  'assert_group_balanced',
  'assert_leg_matches_account',
  // 008: what app_rw may change on a chain_events row (verifier V5).
  'chain_events_guard',
] as const;

export const PINNED_SEARCH_PATH = 'public, pg_temp';

/**
 * Statements whose whole text is pinned: the role block, the Down-section
 * guard and every function body. A hidden GRANT, a DISABLE TRIGGER or a
 * neutered `raise_append_only` changes the text, so `rules.ts` reports it
 * (the P1.T5 refuter showed such edits otherwise pass every other check).
 * Each value is the first 16 hex digits of the SHA-256 of the statement as
 * `scan.ts` normalises it. Changing one is a reviewed schema change; the
 * mismatch message prints the new value.
 */
export const PINNED_STATEMENTS: Readonly<Record<string, string>> = {
  'DO $role$': '11cfe10c31a937d5',
  'DO $guard$': '91e65e915ab6ffcf',
  set_updated_at: 'ce5665e3231b25f6',
  raise_append_only: '994e36e27b3533b2',
  ensure_monthly_partitions: '4c9523d116bd0efa',
  assert_group_balanced: '2c362941e7f81171',
  assert_leg_matches_account: 'df16b53f5e99d09b',
  chain_events_guard: '0b48f46be2936f50',
};

/**
 * Every difference between this package's DDL and 04-lld's, by kind. The
 * design-fidelity spec applies exactly these and requires everything else to
 * match the design text. Each one is either something the design itself
 * requires elsewhere (§2.1 conventions) or something Postgres needs to apply it.
 */
export const DEVIATIONS = {
  /**
   * 04-lld §2.1: "FKs ON DELETE RESTRICT by default". Written explicitly
   * because Postgres's default is NO ACTION (RULES.md §6.6).
   */
  explicitOnDeleteRestrict: ' ON DELETE RESTRICT',
  /**
   * The design writes `[0-9A-HJKMNP-TV-Z]{26}`, which admits ULIDs whose
   * 48-bit time overflows; the shared registry (`idCheckSql`, P1.T2) is the one
   * pattern both the DB and `isId` use.
   */
  idPattern: { design: '[0-9A-HJKMNP-TV-Z]{26}', ours: '[0-7][0-9A-HJKMNP-TV-Z]{25}' },
  /**
   * payments ↔ deposit_addresses reference each other, so the payments FK is
   * added after both exist (ALTER TABLE … ADD CONSTRAINT).
   */
  /**
   * `NUMERIC` accepts 'NaN', 'NaN' > 0 is true in Postgres and NaN <> NaN is
   * false, so the design's `CHECK (amount_base > 0)` lets NaN legs through and
   * the §3.4 balance check then passes any group (P1.T5 refuter). The guard
   * keeps the design's own invariant; it adds no new rule.
   */
  nanGuard: {
    table: 'ledger_entries',
    design: 'amount_base NUMERIC(78,0) CHECK (amount_base > 0)',
    ours: "amount_base NUMERIC(78,0) CHECK (amount_base > 0 AND amount_base <> 'NaN')",
  },
  /**
   * chain_policy guards (operator ruling 2026-10-15, GD-81): range CHECKs on
   * every limit (NaN excluded, as nanGuard) and the asset tied to the row's
   * chain. Each maps one design item to ours; `addedItems` are new items.
   */
  columnGuards: [
    {
      table: 'chain_policy',
      design: 'dust_floor_base_units NUMERIC(78,0) NOT NULL',
      ours: "dust_floor_base_units NUMERIC(78,0) NOT NULL CHECK (dust_floor_base_units >= 0 AND dust_floor_base_units <> 'NaN')",
    },
    {
      table: 'chain_policy',
      design: 'min_sweep_usd_minor BIGINT',
      ours: 'min_sweep_usd_minor BIGINT CHECK (min_sweep_usd_minor >= 0)',
    },
    {
      table: 'chain_policy',
      design: 'fee_cap_ratio_bps INT',
      ours: 'fee_cap_ratio_bps INT CHECK (fee_cap_ratio_bps BETWEEN 0 AND 10000)',
    },
    {
      table: 'chain_policy',
      design: 'high_value_tier_usd_minor BIGINT',
      ours: 'high_value_tier_usd_minor BIGINT CHECK (high_value_tier_usd_minor > 0)',
    },
  ],
  addedItems: [
    {
      table: 'chain_policy',
      ours: 'CONSTRAINT chain_policy_asset_on_chain_fkey FOREIGN KEY (asset_id, chain_id) REFERENCES assets(id, chain_id) ON DELETE RESTRICT',
    },
  ],
  deferredForeignKeys: [
    {
      table: 'payments',
      column: 'deposit_address_id',
      design: 'deposit_address_id TEXT REFERENCES deposit_addresses(id)',
      ours: 'deposit_address_id TEXT',
    },
  ],
} as const;
