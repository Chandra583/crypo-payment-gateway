/**
 * The one write path into `ledger_entries` (04-lld §3.3–§3.4). Internal: the
 * public API is the R1–R9 functions in rules.ts, each of which runs inside
 * `withPosting`:
 *
 * - one posting at a time per database session: a check-and-set of a
 *   transaction-local setting refuses a second posting started while one is
 *   in flight, whatever JS object it arrives through (savepoints are per
 *   session, so two in flight would roll back each other's work);
 * - inside the caller's transaction (a savepoint, refused in autocommit), at
 *   READ COMMITTED or SERIALIZABLE (the balance-bounded rules read a derived
 *   balance after a lock; REPEATABLE READ would read a stale snapshot, and
 *   under SERIALIZABLE Postgres aborts a stale reader with 40001);
 * - all or nothing: any failure rolls back to the savepoint, so account rows,
 *   partial inserts and their effects never survive a refusal, and the
 *   caller's transaction stays usable.
 *
 * Locking: every rule that touches a merchant's balance-bounded accounts
 * (`ar.*`, `liab.credits:*`) first takes that merchant's one ledger lock
 * (`lockMerchantLedgers`), before minting or reading anything. So any two
 * postings for one merchant serialise in a single order, inside one rule or
 * across several in one transaction. A transaction that posts for several
 * merchants must post them in merchant-id order, or it can deadlock with one
 * that does not (Postgres then aborts one with 40P01; no money effect, retry).
 *
 * `postGroup` validates a group in memory (positive bigint amounts, unit
 * matched, balanced per unit), re-takes the merchant locks of its bounded
 * accounts (a no-op when the rule already holds them), then writes all legs
 * with ONE parameterised INSERT: every leg new →
 * `posted`; every leg present → a replay, checked leg by leg (`already_posted`);
 * a mix → `partial_replay`. The §3.4 trigger re-checks balance at COMMIT and
 * migration 005 re-checks each leg's form.
 */
import { isLedgerEventType, newUlid, type LedgerEventType } from '@gateway/shared';
import { assetInfo, type ResolvedAccount } from './accounts.js';
import { isBalanceBounded } from './chart.js';
import { str, strOrNull, type Queryable } from './db.js';
import { LedgerError } from './errors.js';

export type Amount =
  | { readonly unit: 'usd'; readonly minor: bigint }
  | { readonly unit: 'crypto'; readonly base: bigint; readonly assetId: string };

export interface Leg {
  readonly account: ResolvedAccount;
  readonly direction: 'debit' | 'credit';
  readonly amount: Amount;
  readonly eventType: LedgerEventType;
  /** R9 only: the leg this one reverses. */
  readonly reversalOf?: string;
}

export interface Group {
  readonly sourceType: string;
  readonly sourceId: string;
  readonly description?: string;
  readonly legs: readonly Leg[];
}

export type PostResult =
  | {
      readonly status: 'posted' | 'already_posted';
      readonly txnGroupId: string;
      readonly legIds: readonly string[];
    }
  | { readonly status: 'nothing_to_post' };

const BIGINT_MAX = 9_223_372_036_854_775_807n;
const NUMERIC_78_LIMIT = 10n ** 78n;
const ISOLATION_LEVELS = new Set(['read committed', 'serializable']);

/** Runs one rule as an all-or-nothing step of the caller's transaction (see the module comment). */
export async function withPosting<T>(tx: Queryable, fn: () => Promise<T>): Promise<T> {
  // One statement checks and sets the session's posting flag, so two calls
  // racing on one session cannot both pass. Set before the savepoint, a
  // rollback to it leaves the flag alone; the finally block clears it. In
  // autocommit the flag dies with its own statement and the savepoint refuses.
  const claimed = await tx.query(
    `SELECT set_config('gateway.ledger_posting', 'on', true) AS flag
      WHERE coalesce(current_setting('gateway.ledger_posting', true), '') <> 'on'`,
  );
  if (claimed.rows.length !== 1) {
    throw new LedgerError('invalid_input', 'one posting at a time per database session');
  }
  try {
    try {
      await tx.query('SAVEPOINT gateway_ledger_post');
    } catch (error) {
      if ((error as { code?: string }).code === '25P01') {
        throw new LedgerError(
          'invalid_input',
          "postings run inside the caller's transaction (04-lld §3.3)",
        );
      }
      throw error;
    }
    try {
      const level = await tx.query(`SELECT current_setting('transaction_isolation') AS level`);
      const isolation = str(level.rows[0], 'level');
      if (!ISOLATION_LEVELS.has(isolation)) {
        throw new LedgerError(
          'invalid_input',
          `postings need READ COMMITTED or SERIALIZABLE, not ${isolation}`,
        );
      }
      const result = await fn();
      await tx.query('RELEASE SAVEPOINT gateway_ledger_post');
      return result;
    } catch (error) {
      try {
        await tx.query('ROLLBACK TO SAVEPOINT gateway_ledger_post');
        await tx.query('RELEASE SAVEPOINT gateway_ledger_post');
      } catch {
        // The connection itself failed; the caller's transaction is gone anyway.
      }
      throw error;
    }
  } finally {
    try {
      await tx.query(`SELECT set_config('gateway.ledger_posting', '', true)`);
    } catch {
      // The connection itself failed; the flag ends with its transaction.
    }
  }
}

/**
 * Takes each merchant's ledger lock (a transaction advisory lock), in
 * merchant-id order. One lock per merchant covers all of its balance-bounded
 * accounts, so there is no order among them to get wrong. `app_rw` has no
 * UPDATE on `ledger_accounts`, so a row lock is unavailable.
 */
export async function lockMerchantLedgers(
  tx: Queryable,
  merchantIds: readonly string[],
): Promise<void> {
  for (const id of [...new Set(merchantIds)].sort()) {
    await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [
      `gateway.ledger:${id}`,
    ]);
  }
}

/** The merchants owning the balance-bounded accounts among `codes`. */
export function boundedMerchants(codes: readonly string[]): string[] {
  return codes.filter(isBalanceBounded).map((code) => code.slice(code.indexOf(':') + 1));
}

const unitOf = (a: Amount): string => (a.unit === 'usd' ? 'USD' : a.assetId);
const valueOf = (a: Amount): bigint => (a.unit === 'usd' ? a.minor : a.base);

async function validate(tx: Queryable, group: Group): Promise<void> {
  if (group.sourceType === '' || group.sourceId === '') {
    throw new LedgerError(
      'invalid_input',
      'every posting names its source (04-lld §3.4 invariant 3)',
    );
  }
  if (group.legs.length < 2) throw new LedgerError('unbalanced', 'a group needs at least two legs');
  const totals = new Map<string, { debit: bigint; credit: bigint }>();
  const seen = new Set<string>();
  const chains = new Map<string, string>();
  for (const leg of group.legs) {
    if (!isLedgerEventType(leg.eventType)) {
      throw new LedgerError('invalid_input', `event type ${String(leg.eventType)}`);
    }
    if ((leg.reversalOf !== undefined) !== (leg.eventType === 'entry_reversed')) {
      throw new LedgerError(
        'invalid_input',
        'reversal_of is set exactly on entry_reversed legs (R9)',
      );
    }
    // Types are not enforced at run time: a string or number amount would be
    // cast (and rounded half-up) by Postgres, so anything but a bigint is refused.
    const value: unknown = valueOf(leg.amount);
    if (typeof value !== 'bigint') {
      throw new LedgerError('invalid_input', `leg amounts are bigint, got ${typeof value}`);
    }
    if (value <= 0n)
      throw new LedgerError('invalid_input', `leg amounts are positive, got ${value}`);
    if (leg.amount.unit === 'usd') {
      if (value > BIGINT_MAX)
        throw new LedgerError('invalid_input', 'USD minor amount exceeds BIGINT');
      if (leg.account.currencyMode !== 'fiat_usd') {
        throw new LedgerError(
          'unit_mismatch',
          `a USD leg on ${leg.account.code}, a ${leg.account.currencyMode} account`,
        );
      }
    } else {
      if (value >= NUMERIC_78_LIMIT)
        throw new LedgerError('invalid_input', 'base amount exceeds NUMERIC(78,0)');
      if (leg.account.currencyMode !== 'crypto') {
        throw new LedgerError(
          'unit_mismatch',
          `a crypto leg on ${leg.account.code}, a ${leg.account.currencyMode} account`,
        );
      }
      const chain =
        chains.get(leg.amount.assetId) ?? (await assetInfo(tx, leg.amount.assetId)).chainId;
      chains.set(leg.amount.assetId, chain);
      if (chain !== leg.account.chainId) {
        throw new LedgerError(
          'unit_mismatch',
          `asset ${leg.amount.assetId} is on ${chain}, ${leg.account.code} is not`,
        );
      }
    }
    if (leg.reversalOf === undefined) {
      // ledger_entries_once_uq: one leg per (event_type, source, account, direction).
      const key = `${leg.eventType}|${leg.account.id}|${leg.direction}`;
      if (seen.has(key)) throw new LedgerError('invalid_input', `two legs share ${key}`);
      seen.add(key);
    }
    const unit = unitOf(leg.amount);
    const t = totals.get(unit) ?? { debit: 0n, credit: 0n };
    totals.set(
      unit,
      leg.direction === 'debit'
        ? { ...t, debit: t.debit + value }
        : { ...t, credit: t.credit + value },
    );
  }
  for (const [unit, t] of totals) {
    if (t.debit !== t.credit) {
      throw new LedgerError(
        'unbalanced',
        `unit ${unit}: debits ${t.debit} ≠ credits ${t.credit} (04-lld §3.4 invariant 1)`,
      );
    }
  }
}

/** Writes one balanced group. Must run inside `withPosting`. */
export async function postGroup(tx: Queryable, group: Group): Promise<PostResult> {
  await validate(tx, group);
  await lockMerchantLedgers(tx, boundedMerchants(group.legs.map((l) => l.account.code)));
  const txnGroupId = newUlid();
  const ids = group.legs.map(() => `led_${newUlid()}`);
  const column = <T>(pick: (leg: Leg) => T): T[] => group.legs.map(pick);
  const inserted = await tx.query(
    `INSERT INTO ledger_entries (id, txn_group_id, account_id, direction, amount_minor, amount_base, asset_id,
       event_type, source_type, source_id, reversal_of, description)
     SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::bigint[], $6::numeric[],
       $7::text[], $8::text[], $9::text[], $10::text[], $11::text[], $12::text[])
     ON CONFLICT DO NOTHING
     RETURNING id`,
    [
      ids,
      column(() => txnGroupId),
      column((l) => l.account.id),
      column((l) => l.direction),
      column((l) => (l.amount.unit === 'usd' ? l.amount.minor.toString() : null)),
      column((l) => (l.amount.unit === 'crypto' ? l.amount.base.toString() : null)),
      column((l) => (l.amount.unit === 'crypto' ? l.amount.assetId : null)),
      column((l) => l.eventType),
      column(() => group.sourceType),
      column(() => group.sourceId),
      column((l) => l.reversalOf ?? null),
      column(() => group.description ?? null),
    ],
  );
  const count = inserted.rows.length;
  if (count === group.legs.length) return { status: 'posted', txnGroupId, legIds: ids };
  if (count > 0) {
    // withPosting rolls the inserted legs back with everything else.
    throw new LedgerError(
      'partial_replay',
      `${count} of ${group.legs.length} legs were new; nothing was posted`,
    );
  }
  return replayOf(tx, group);
}

/** Every leg already exists: confirm it is the same posting, not a different one. */
async function replayOf(tx: Queryable, group: Group): Promise<PostResult> {
  const groups = new Set<string>();
  const legIds: string[] = [];
  for (const leg of group.legs) {
    const found =
      leg.reversalOf === undefined
        ? await tx.query(
            `SELECT id, txn_group_id, amount_minor::text AS amount_minor, amount_base::text AS amount_base, asset_id,
                    source_type, description
               FROM ledger_entries
              WHERE event_type = $1 AND source_id = $2 AND account_id = $3 AND direction = $4 AND reversal_of IS NULL`,
            [leg.eventType, group.sourceId, leg.account.id, leg.direction],
          )
        : await tx.query(
            `SELECT id, txn_group_id, amount_minor::text AS amount_minor, amount_base::text AS amount_base, asset_id,
                    source_type, description
               FROM ledger_entries WHERE reversal_of = $1`,
            [leg.reversalOf],
          );
    const row = found.rows[0];
    if (row === undefined)
      throw new LedgerError('replay_mismatch', 'a conflicting leg could not be found');
    const sameAmount =
      leg.amount.unit === 'usd'
        ? strOrNull(row, 'amount_minor') === leg.amount.minor.toString()
        : strOrNull(row, 'amount_base') === leg.amount.base.toString() &&
          strOrNull(row, 'asset_id') === leg.amount.assetId;
    // A reversal requested again under another approval is still the same
    // reversal, so R9 legs are matched without their description.
    const sameSource =
      str(row, 'source_type') === group.sourceType &&
      (leg.reversalOf !== undefined ||
        strOrNull(row, 'description') === (group.description ?? null));
    if (!sameAmount || !sameSource) {
      throw new LedgerError(
        'replay_mismatch',
        `${group.sourceId}: a different posting on ${leg.account.code}`,
      );
    }
    groups.add(str(row, 'txn_group_id'));
    legIds.push(str(row, 'id'));
  }
  const [txnGroupId] = [...groups];
  if (groups.size !== 1 || txnGroupId === undefined) {
    throw new LedgerError(
      'replay_mismatch',
      `${group.sourceId}: the legs were posted in different groups`,
    );
  }
  const size = await tx.query(
    `SELECT count(*)::text AS n FROM ledger_entries WHERE txn_group_id = $1`,
    [txnGroupId],
  );
  if (str(size.rows[0], 'n') !== String(group.legs.length)) {
    throw new LedgerError(
      'replay_mismatch',
      `${group.sourceId}: the posted group has a different number of legs`,
    );
  }
  return { status: 'already_posted', txnGroupId, legIds };
}
