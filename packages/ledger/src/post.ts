/**
 * The one write path into `ledger_entries` (04-lld §3.3–§3.4). A group's legs
 * are validated in memory (positive, unit-matched, balanced per unit), then
 * written by ONE parameterised INSERT inside a savepoint:
 *
 * - every leg new        → `posted`
 * - every leg there      → `already_posted` (a replay; checked leg by leg)
 * - some new, some there → the savepoint is rolled back and the call refuses
 *
 * The savepoint is also the in-transaction contract: outside a transaction
 * block Postgres refuses it (25P01), so a caller cannot post in autocommit.
 * The database stays the last word: the §3.4 trigger re-checks balance at
 * COMMIT and migration 005 re-checks the amount form per leg.
 */
import { isLedgerEventType, newUlid, type LedgerEventType } from '@gateway/shared';
import { assetInfo, type ResolvedAccount } from './accounts.js';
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
    const value = valueOf(leg.amount);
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

/** Writes one balanced group; see the module comment for the three outcomes. */
export async function postGroup(tx: Queryable, group: Group): Promise<PostResult> {
  await validate(tx, group);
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
  if (count === group.legs.length) {
    await tx.query('RELEASE SAVEPOINT gateway_ledger_post');
    return { status: 'posted', txnGroupId, legIds: ids };
  }
  await tx.query('ROLLBACK TO SAVEPOINT gateway_ledger_post');
  await tx.query('RELEASE SAVEPOINT gateway_ledger_post');
  if (count > 0) {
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
            `SELECT id, txn_group_id, amount_minor, amount_base, asset_id FROM ledger_entries
              WHERE event_type = $1 AND source_id = $2 AND account_id = $3 AND direction = $4 AND reversal_of IS NULL`,
            [leg.eventType, group.sourceId, leg.account.id, leg.direction],
          )
        : await tx.query(
            `SELECT id, txn_group_id, amount_minor, amount_base, asset_id FROM ledger_entries WHERE reversal_of = $1`,
            [leg.reversalOf],
          );
    const row = found.rows[0];
    if (row === undefined)
      throw new LedgerError('replay_mismatch', 'a conflicting leg could not be found');
    const same =
      leg.amount.unit === 'usd'
        ? strOrNull(row, 'amount_minor') === leg.amount.minor.toString()
        : strOrNull(row, 'amount_base') === leg.amount.base.toString() &&
          strOrNull(row, 'asset_id') === leg.amount.assetId;
    if (!same) {
      throw new LedgerError(
        'replay_mismatch',
        `${group.sourceId}: a replay with a different amount on ${leg.account.code}`,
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
