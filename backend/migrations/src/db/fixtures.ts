/**
 * Minimal valid rows for the DB suite, inserted by the owner connection.
 * Natural-key catalog rows are shared (ON CONFLICT DO NOTHING); everything
 * else is fresh per call, so test files never collide.
 */
import { randomInt } from 'node:crypto';
import { newId, newUlid } from '@gateway/shared';
import type { Client } from './client.js';

export const CHAIN = 'ethereum-sepolia';
export const ASSET = 'asset_eth_ethereum_sepolia';

export interface World {
  readonly merchant: string;
  readonly app: string;
  readonly user: string;
  readonly apiKey: string;
}

export async function makeCatalog(c: Client): Promise<void> {
  await c.query(
    `INSERT INTO chains (id, chain_family, display_name, is_testnet, explorer_tx_url)
     VALUES ($1, 'evm', 'Ethereum Sepolia', true, 'https://sepolia.etherscan.io/tx/{txid}')
     ON CONFLICT DO NOTHING`,
    [CHAIN],
  );
  await c.query(
    `INSERT INTO assets (id, chain_id, symbol, kind, decimals)
     VALUES ($1, $2, 'ETH', 'native', 18) ON CONFLICT DO NOTHING`,
    [ASSET, CHAIN],
  );
}

export async function makeWorld(c: Client): Promise<World> {
  await makeCatalog(c);
  const merchant = newId('merchants');
  const app = newId('apps');
  const user = newId('users');
  const apiKey = newId('api_keys');
  await c.query('INSERT INTO merchants (id, legal_name, display_name) VALUES ($1, $2, $2)', [
    merchant,
    'Test Co',
  ]);
  await c.query('INSERT INTO users (id, email, password_hash) VALUES ($1, $2, $3)', [
    user,
    `${user.toLowerCase()}@example.test`,
    'not-a-real-hash',
  ]);
  await c.query(
    `INSERT INTO apps (id, merchant_id, name, environment) VALUES ($1, $2, $3, 'test')`,
    [app, merchant, `app ${app}`],
  );
  await c.query(
    `INSERT INTO api_keys (id, app_id, public_id, secret_enc, dek_id)
     VALUES ($1, $2, $3, '\\x00'::bytea, 'test-dek')`,
    [apiKey, app, `pk_test_${newUlid()}`],
  );
  return { merchant, app, user, apiKey };
}

/** Inserts a payment; `state` and `expiryReason` let a test probe the CHECKs. */
export async function insertPayment(
  c: Client,
  w: World,
  options: { readonly state?: string; readonly expiryReason?: string | null } = {},
): Promise<string> {
  const id = newId('payments');
  await c.query(
    `INSERT INTO payments (id, merchant_id, app_id, state, fiat_amount_minor, fiat_currency, asset_id,
       asset_amount_due, quote_rate, quote_expires_at, expires_at, expiry_reason)
     VALUES ($1, $2, $3, $4, 1000, 'USD', $5, 4000000000000000, 2500.5, now() + interval '15 minutes',
       now() + interval '1 hour', $6)`,
    [id, w.merchant, w.app, options.state ?? 'created', ASSET, options.expiryReason ?? null],
  );
  return id;
}

export async function insertDepositAddress(
  c: Client,
  w: World,
  payment: string | null,
): Promise<string> {
  const id = newId('deposit_addresses');
  const index = randomInt(1, 2 ** 31);
  await c.query(
    `INSERT INTO deposit_addresses (id, chain_family, address, derivation_path, derivation_index, merchant_id,
       status, assigned_payment_id)
     VALUES ($1, 'evm', $2, $3, $4, $5, 'assigned', $6)`,
    [id, `0x${id.slice(-20).toLowerCase()}`, `m/44'/60'/0'/0/${index}`, index, w.merchant, payment],
  );
  return id;
}

export interface LedgerAccounts {
  readonly usdA: string;
  readonly usdB: string;
  readonly cryptoA: string;
  readonly cryptoB: string;
}

export async function makeLedgerAccounts(c: Client, w: World): Promise<LedgerAccounts> {
  const make = async (type: string, mode: string): Promise<string> => {
    const id = newId('ledger_accounts');
    await c.query(
      `INSERT INTO ledger_accounts (id, code, type, merchant_id, chain_id, currency_mode)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, `test:${id}`, type, w.merchant, mode === 'crypto' ? CHAIN : null, mode],
    );
    return id;
  };
  return {
    usdA: await make('asset', 'fiat_usd'),
    usdB: await make('revenue', 'fiat_usd'),
    cryptoA: await make('asset', 'crypto'),
    cryptoB: await make('liability', 'crypto'),
  };
}

export interface Leg {
  readonly group: string;
  readonly account: string;
  readonly direction: 'debit' | 'credit';
  /** Fiat leg amount (USD minor units), or… */
  readonly minor?: string;
  /** …crypto leg amount (base units) with the catalog asset. */
  readonly base?: string;
  /** A 04-lld §3.3 event type (migration 005 CHECKs it); defaults to 'adjustment'. */
  readonly eventType?: string;
  readonly sourceId?: string;
  readonly reversalOf?: string;
}

/** Inserts one ledger leg and returns its id; pass `onConflictDoNothing` for replays. */
export async function insertLeg(
  c: Client,
  leg: Leg,
  onConflictDoNothing = false,
): Promise<{ id: string; inserted: number }> {
  const id = newId('ledger_entries');
  const values = [
    id,
    leg.group,
    leg.account,
    leg.direction,
    leg.minor ?? null,
    leg.base ?? null,
    leg.base === undefined ? null : ASSET,
    leg.eventType ?? 'adjustment',
    leg.sourceId ?? leg.group,
    leg.reversalOf ?? null,
  ];
  const result = onConflictDoNothing
    ? await c.query(
        `INSERT INTO ledger_entries (id, txn_group_id, account_id, direction, amount_minor, amount_base, asset_id,
           event_type, source_type, source_id, reversal_of)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'test', $9, $10) ON CONFLICT DO NOTHING`,
        values,
      )
    : await c.query(
        `INSERT INTO ledger_entries (id, txn_group_id, account_id, direction, amount_minor, amount_base, asset_id,
           event_type, source_type, source_id, reversal_of)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'test', $9, $10)`,
        values,
      );
  return { id, inserted: result.rowCount ?? 0 };
}

export const newGroup = (): string => newUlid();
