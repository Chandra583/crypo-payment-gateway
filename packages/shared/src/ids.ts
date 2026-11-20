/**
 * Typed-prefix ULID identifiers — the binding registry of DESIGN.md IV.3
 * (charter §2.11 addendum; CR-05, CR-20). Keys are the 04-lld §0 table names,
 * verbatim (RULES.md §6.5); values are the registered prefixes, verbatim.
 *
 * Wire/DB shape: `<prefix><26-char ULID>` — ULID body in Crockford base32,
 * canonical upper case (e.g. `led_01M3VD2CD0EGPZ3YYRMZ03F5NG`). Every table PK
 * carries a prefix CHECK (04-lld §2.1; RULES.md §6.6) — build it with
 * `idCheckSql`, never by hand.
 */
export const ID_PREFIXES = {
  merchants: 'mer_',
  users: 'usr_',
  merchant_members: 'mm_',
  /** Also the id space of the signer's `signing_audit` rows (E-OD1). */
  audit_log: 'aud_',
  apps: 'app_',
  /** Row id only; the public key identifier is `pk_live_`/`pk_test_` (see TOKEN_PREFIXES). */
  api_keys: 'key_',
  payments: 'pay_',
  payment_links: 'link_',
  invoices: 'inv_',
  deposit_addresses: 'addr_',
  /** On-chain observations — NOT sweeps (CR-05). */
  chain_txs: 'tx_',
  sweeps: 'swp_',
  gas_wallets: 'gw_',
  gas_topups: 'gt_',
  energy_operations: 'en_',
  payouts: 'po_',
  payout_batches: 'batch_',
  payout_destinations: 'dest_',
  webhook_endpoints: 'wh_',
  webhook_outbox: 'out_',
  webhook_deliveries: 'whd_',
  /** Also the `Webhook-Id` header value (CR-02). */
  events: 'evt_',
  ledger_entries: 'led_',
  ledger_accounts: 'acct_',
  subscriptions: 'sub_',
  plans: 'plan_',
  usage_rollups: 'roll_',
  fee_invoices: 'finv_',
  credits: 'cred_',
  kyb_records: 'kyb_',
  screening_results: 'scr_',
  staff_users: 'sta_',
  staff_sessions: 'sts_',
  sessions: 'ses_',
  tos_acceptances: 'tos_',
  support_grants: 'grant_',
  dual_control_requests: 'dcr_',
  payout_approvals: 'poa_',
  /** 02-lld §4.6 ops-review queue (GD-96, operator ruling 2026-11-17). */
  manual_match: 'mmt_',
} as const;

export type IdTable = keyof typeof ID_PREFIXES;
export type IdPrefix = (typeof ID_PREFIXES)[IdTable];
/** A typed id for one table, e.g. `Id<'payments'>` = `pay_${string}`. */
export type Id<T extends IdTable> = `${(typeof ID_PREFIXES)[T]}${string}`;

/**
 * Synthetic webhook test-fires use `evt_test_` ids and are never stored (IV.3),
 * so they deliberately do NOT satisfy `isId('events', …)` or the `events` CHECK.
 */
export const TEST_EVENT_ID_PREFIX = 'evt_test_';

/**
 * Credential prefixes — not ULID resource ids (IV.3). Listed so nothing
 * re-spells them; the bundle scanner (CI gate 4) keys on the secret ones.
 */
export const TOKEN_PREFIXES = {
  publicKeyLive: 'pk_live_',
  publicKeyTest: 'pk_test_',
  secretKeyLive: 'sk_live_',
  secretKeyTest: 'sk_test_',
  webhookSecret: 'whsec_',
} as const;

/** Crockford base32 alphabet (no I, L, O, U). */
const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const TIME_LEN = 10;
const RANDOM_LEN = 16;
const MAX_TIME_MS = 2 ** 48 - 1;

/**
 * A canonical ULID body. The first char is 0–7 because the 48-bit timestamp
 * caps the leading 10 chars at `7ZZZZZZZZZ`. Kept as a source string so the TS
 * regex and the SQL CHECK cannot drift apart.
 */
const ULID_PATTERN = '[0-7][0-9A-HJKMNP-TV-Z]{25}';
const ULID_RE = new RegExp(`^${ULID_PATTERN}$`);

// Prefixes are `[a-z]+_`, so they need no regex escaping.
const ID_RE = new RegExp(`^(${Object.values(ID_PREFIXES).join('|')})(${ULID_PATTERN})$`);

export function isUlid(value: string): boolean {
  return ULID_RE.test(value);
}

/** True iff `value` is a canonical id of `table` (exact prefix + canonical ULID). */
export function isId<T extends IdTable>(table: T, value: string): value is Id<T> {
  const prefix = ID_PREFIXES[table];
  return value.startsWith(prefix) && isUlid(value.slice(prefix.length));
}

export interface ParsedId {
  readonly table: IdTable;
  readonly prefix: IdPrefix;
  readonly ulid: string;
  /** Milliseconds since the Unix epoch, from the ULID's 48-bit time field. */
  readonly timeMs: number;
}

/** Splits a registered id into its parts; `undefined` for anything else. */
export function parseId(value: string): ParsedId | undefined {
  const match = ID_RE.exec(value);
  if (!match) return undefined;
  const prefix = match[1] as IdPrefix;
  const ulid = match[2] as string;
  const table = PREFIX_TO_TABLE.get(prefix);
  if (table === undefined) return undefined;
  return { table, prefix, ulid, timeMs: ulidTimeMs(ulid) };
}

const PREFIX_TO_TABLE: ReadonlyMap<IdPrefix, IdTable> = new Map(
  (Object.entries(ID_PREFIXES) as [IdTable, IdPrefix][]).map(([t, p]) => [p, t]),
);

export interface NewIdOptions {
  /** Override the clock (ms since epoch). Defaults to `Date.now()`. */
  readonly timeMs?: number;
}

/** Mints a fresh id for `table`. Randomness comes from the platform CSPRNG. */
export function newId<T extends IdTable>(table: T, options: NewIdOptions = {}): Id<T> {
  return `${ID_PREFIXES[table]}${newUlid(options.timeMs ?? Date.now())}` as Id<T>;
}

export function newUlid(timeMs: number = Date.now()): string {
  if (!Number.isInteger(timeMs) || timeMs < 0 || timeMs > MAX_TIME_MS) {
    throw new RangeError(`ULID time must be an integer in [0, 2^48): got ${timeMs}`);
  }
  let time = '';
  let t = timeMs;
  for (let i = 0; i < TIME_LEN; i++) {
    time = CROCKFORD.charAt(t % 32) + time;
    t = Math.floor(t / 32);
  }
  // 256 is a multiple of 32, so `byte & 31` is uniform over the alphabet.
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(RANDOM_LEN));
  let random = '';
  for (const byte of bytes) random += CROCKFORD.charAt(byte & 31);
  return time + random;
}

/** Decodes a canonical ULID's timestamp. Throws on a non-canonical ULID. */
export function ulidTimeMs(ulid: string): number {
  if (!isUlid(ulid)) throw new TypeError(`not a canonical ULID: ${JSON.stringify(ulid)}`);
  let t = 0;
  for (const ch of ulid.slice(0, TIME_LEN)) t = t * 32 + CROCKFORD.indexOf(ch);
  return t;
}

const SQL_IDENTIFIER = /^[a-z_][a-z0-9_]*$/;

/**
 * The PK prefix CHECK expression for `table` (04-lld §2.1), e.g.
 * `id ~ '^pay_[0-7][0-9A-HJKMNP-TV-Z]{25}$'`. Migrations use this so the DB
 * constraint and `isId` share one pattern.
 */
export function idCheckSql(table: IdTable, column = 'id'): string {
  if (!SQL_IDENTIFIER.test(column)) {
    throw new TypeError(`unsafe SQL column identifier: ${JSON.stringify(column)}`);
  }
  return `${column} ~ '^${ID_PREFIXES[table]}${ULID_PATTERN}$'`;
}
