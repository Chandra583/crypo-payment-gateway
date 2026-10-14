/**
 * Derived balances (04-lld §3.4 invariant 5): there is no `balance` column
 * anywhere; a balance is a SUM over entries, read inside the deciding
 * transaction. Never cached for a money decision (RULES.md §6.3).
 */
import type { AccountSpec } from './chart.js';
import { str, type Queryable } from './db.js';

export interface UnitTotals {
  /** 'USD' for minor-unit legs, else the asset id. */
  readonly unit: string;
  readonly debits: bigint;
  readonly credits: bigint;
}

/** Debit and credit totals of an account, per unit; [] if it has none or does not exist. */
export async function totalsOf(
  tx: Queryable,
  account: Pick<AccountSpec, 'code'>,
): Promise<UnitTotals[]> {
  const result = await tx.query(
    `SELECT COALESCE(e.asset_id, 'USD') AS unit,
            COALESCE(SUM(CASE e.direction WHEN 'debit' THEN COALESCE(e.amount_minor, e.amount_base) END), 0)::text AS debits,
            COALESCE(SUM(CASE e.direction WHEN 'credit' THEN COALESCE(e.amount_minor, e.amount_base) END), 0)::text AS credits
       FROM ledger_entries e JOIN ledger_accounts a ON a.id = e.account_id
      WHERE a.code = $1
      GROUP BY 1 ORDER BY 1`,
    [account.code],
  );
  return result.rows.map((row) => ({
    unit: str(row, 'unit'),
    debits: BigInt(str(row, 'debits')),
    credits: BigInt(str(row, 'credits')),
  }));
}

/** Debits minus credits in one unit (positive for an asset or expense in use). */
export async function debitBalance(
  tx: Queryable,
  account: Pick<AccountSpec, 'code'>,
  unit = 'USD',
): Promise<bigint> {
  const t = (await totalsOf(tx, account)).find((x) => x.unit === unit);
  return t === undefined ? 0n : t.debits - t.credits;
}

/** Credits minus debits in one unit (positive for a liability, revenue or contra). */
export async function creditBalance(
  tx: Queryable,
  account: Pick<AccountSpec, 'code'>,
  unit = 'USD',
): Promise<bigint> {
  return -(await debitBalance(tx, account, unit));
}

/** 04-lld §3.5 (a): what a merchant owes, the sum of its `ar.*` receivables (USD minor). */
export async function merchantOutstandingMinor(tx: Queryable, merchantId: string): Promise<bigint> {
  const result = await tx.query(
    `SELECT COALESCE(SUM(CASE e.direction WHEN 'debit' THEN e.amount_minor ELSE -e.amount_minor END), 0)::text AS owed
       FROM ledger_entries e JOIN ledger_accounts a ON a.id = e.account_id
      WHERE a.code LIKE 'ar.%' AND a.merchant_id = $1`,
    [merchantId],
  );
  return BigInt(str(result.rows[0], 'owed'));
}
