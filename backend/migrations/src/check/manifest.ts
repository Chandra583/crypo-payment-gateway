/**
 * What migrations 001–004 must create and how, as data the specs check the SQL
 * against. Changing anything here is a schema decision: it needs the same
 * named human review as the SQL itself (RULES.md §6.10).
 */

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

export const MIGRATION_FILES = [
  '001_catalog_identity.sql',
  '002_money_in_core.sql',
  '003_ledger.sql',
  '004_events_outbox.sql',
  '005_ledger_hardening.sql',
] as const;

export type MigrationFile = (typeof MIGRATION_FILES)[number];

/**
 * Tables a migration may act on although an earlier one created them. A
 * statement on any other table must be in the file that creates the table
 * (round-2 verifier N26: a trigger slipped onto the ledger from 004).
 */
export const ALTERS: Readonly<Partial<Record<MigrationFile, readonly string[]>>> = {
  '005_ledger_hardening.sql': ['ledger_entries'],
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
   * (IV.3 stance, 04-lld §0); `asset` = the 04-lld §2.2 `asset_…` pattern.
   */
  readonly key: 'prefix' | 'natural' | 'asset';
  /** Partition key for monthly range partitioning (RULES.md §6.8). */
  readonly partitionBy?: string;
}

/** The 28 tables of migrations 001–004 (full FK closure; operator decision 2026-10-14). */
export const MANIFEST_28: Readonly<Record<string, TableSpec>> = {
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
};

/**
 * ON DELETE CASCADE only where 04-lld writes it (pure child rows, §2.1).
 * Every other foreign key is ON DELETE RESTRICT, written explicitly.
 */
export const CASCADE_ALLOWED = ['totp_credentials.user_id', 'recovery_codes.user_id'] as const;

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
  deferredForeignKeys: [
    {
      table: 'payments',
      column: 'deposit_address_id',
      design: 'deposit_address_id TEXT REFERENCES deposit_addresses(id)',
      ours: 'deposit_address_id TEXT',
    },
  ],
} as const;
