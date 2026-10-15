/**
 * Chart-of-accounts resolution (04-lld §3.2): accounts are minted on first
 * posting, upserted by `code`, and every later use is checked against the
 * spec. An existing row whose type, unit, merchant or chain differs from the
 * chart is a refusal, never a silent reuse.
 */
import { newId } from '@gateway/shared';
import { chartSpecForCode, type AccountSpec } from './chart.js';
import { str, strOrNull, type Queryable } from './db.js';
import { LedgerError } from './errors.js';

export interface ResolvedAccount {
  readonly id: string;
  readonly code: string;
  readonly currencyMode: AccountSpec['currencyMode'];
  readonly chainId: string | null;
}

export async function resolveAccount(tx: Queryable, spec: AccountSpec): Promise<ResolvedAccount> {
  // Only the chart mints accounts: the spec must be exactly what the chart
  // gives its code. A hand-built spec could poison a code for good, since
  // app_rw cannot update ledger_accounts.
  const derived = chartSpecForCode(spec.code);
  if (
    derived === undefined ||
    derived.type !== spec.type ||
    derived.currencyMode !== spec.currencyMode ||
    derived.merchantId !== spec.merchantId ||
    derived.chainId !== spec.chainId
  ) {
    throw new LedgerError(
      'account_mismatch',
      `${spec.code} is not a chart account with these attributes`,
    );
  }
  await tx.query(
    `INSERT INTO ledger_accounts (id, code, type, merchant_id, chain_id, currency_mode)
     VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (code) DO NOTHING`,
    [
      newId('ledger_accounts'),
      spec.code,
      spec.type,
      spec.merchantId,
      spec.chainId,
      spec.currencyMode,
    ],
  );
  const result = await tx.query(
    `SELECT id, type, merchant_id, chain_id, currency_mode FROM ledger_accounts WHERE code = $1`,
    [spec.code],
  );
  const row = result.rows[0];
  if (row === undefined) throw new LedgerError('not_found', `account ${spec.code} was not created`);
  const actual = {
    type: str(row, 'type'),
    merchantId: strOrNull(row, 'merchant_id'),
    chainId: strOrNull(row, 'chain_id'),
    currencyMode: str(row, 'currency_mode'),
  };
  if (
    actual.type !== spec.type ||
    actual.merchantId !== spec.merchantId ||
    actual.chainId !== spec.chainId ||
    actual.currencyMode !== spec.currencyMode
  ) {
    throw new LedgerError(
      'account_mismatch',
      `account ${spec.code} exists as ${JSON.stringify(actual)}, the chart says ${JSON.stringify(spec)}`,
    );
  }
  return {
    id: str(row, 'id'),
    code: spec.code,
    currencyMode: spec.currencyMode,
    chainId: spec.chainId,
  };
}

/** Loads an existing account by id (for R9, which mirrors posted legs). */
export async function accountById(tx: Queryable, id: string): Promise<ResolvedAccount> {
  const result = await tx.query(
    `SELECT id, code, chain_id, currency_mode FROM ledger_accounts WHERE id = $1`,
    [id],
  );
  const row = result.rows[0];
  if (row === undefined) throw new LedgerError('not_found', `no account ${id}`);
  const mode = str(row, 'currency_mode');
  if (mode !== 'fiat_usd' && mode !== 'crypto')
    throw new LedgerError('account_mismatch', `account ${id} has unit ${mode}`);
  return {
    id: str(row, 'id'),
    code: str(row, 'code'),
    currencyMode: mode,
    chainId: strOrNull(row, 'chain_id'),
  };
}

/** The chain an asset lives on, from `assets` (decimals and chains live only there). */
export async function assetInfo(
  tx: Queryable,
  assetId: string,
): Promise<{
  chainId: string;
  decimals: number;
  kind: string;
  symbol: string;
  isStablecoin: boolean;
}> {
  const result = await tx.query(
    `SELECT chain_id, decimals, kind, symbol, is_stablecoin FROM assets WHERE id = $1`,
    [assetId],
  );
  const row = result.rows[0];
  if (row === undefined) throw new LedgerError('unknown_asset', `no asset ${assetId}`);
  const decimals = (row as Record<string, unknown>)['decimals'];
  if (typeof decimals !== 'number')
    throw new LedgerError('unknown_asset', `asset ${assetId} has no decimals`);
  return {
    chainId: str(row, 'chain_id'),
    decimals,
    kind: str(row, 'kind'),
    symbol: str(row, 'symbol'),
    isStablecoin: (row as Record<string, unknown>)['is_stablecoin'] === true,
  };
}

/** The enabled native asset of a chain (gas and treasury legs are in it). */
export async function nativeAssetOf(
  tx: Queryable,
  chainId: string,
): Promise<{ id: string; decimals: number; symbol: string }> {
  const result = await tx.query(
    `SELECT id, decimals, symbol FROM assets WHERE chain_id = $1 AND kind = 'native' AND enabled`,
    [chainId],
  );
  if (result.rows.length !== 1) {
    throw new LedgerError(
      'unknown_asset',
      `chain ${chainId} has ${result.rows.length} enabled native assets, expected 1`,
    );
  }
  const row = result.rows[0];
  const decimals = (row as Record<string, unknown>)['decimals'];
  if (typeof decimals !== 'number')
    throw new LedgerError('unknown_asset', `native asset of ${chainId} has no decimals`);
  return { id: str(row, 'id'), decimals, symbol: str(row, 'symbol') };
}
