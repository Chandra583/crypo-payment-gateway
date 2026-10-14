/**
 * Owner-inserted catalog and parent rows the ledger needs (chains and assets
 * are read-only to app_rw; payments carry the merchant R3 bills).
 */
import { randomInt } from 'node:crypto';
import { newId, newUlid } from '@gateway/shared';
import type { Client } from './connection.js';

export const BSC = 'bsc-testnet';
export const TRON = 'tron-nile';
export const BNB = 'asset_bnb_bsc_testnet';
export const USDC_BSC = 'asset_usdc_bsc_testnet';
export const TRX = 'asset_trx_tron_nile';
export const USDT_TRON = 'asset_usdt_tron_nile';

export async function makeCatalog(owner: Client): Promise<void> {
  await owner.query(
    `INSERT INTO chains (id, chain_family, display_name, is_testnet, explorer_tx_url) VALUES
       ($1, 'evm', 'BSC Testnet', true, 'https://testnet.bscscan.com/tx/{txid}'),
       ($2, 'tron', 'TRON Nile', true, 'https://nile.tronscan.org/#/transaction/{txid}')
     ON CONFLICT DO NOTHING`,
    [BSC, TRON],
  );
  await owner.query(
    `INSERT INTO assets (id, chain_id, symbol, kind, contract_address, decimals, is_stablecoin) VALUES
       ($1, $2, 'BNB', 'native', NULL, 18, false),
       ($3, $2, 'USDC', 'erc20', '0x000000000000000000000000000000000000usdc', 18, true),
       ($4, $5, 'TRX', 'native', NULL, 6, false),
       ($6, $5, 'USDT', 'trc20', 'TXYZusdtNileTestContract0000000000', 6, true)
     ON CONFLICT DO NOTHING`,
    [BNB, BSC, USDC_BSC, TRX, TRON, USDT_TRON],
  );
}

export interface Merchant {
  readonly merchant: string;
  readonly app: string;
}

export async function makeMerchant(owner: Client): Promise<Merchant> {
  const merchant = newId('merchants');
  const app = newId('apps');
  await owner.query('INSERT INTO merchants (id, legal_name, display_name) VALUES ($1, $2, $2)', [
    merchant,
    'Ledger Test Co',
  ]);
  await owner.query(
    `INSERT INTO apps (id, merchant_id, name, environment) VALUES ($1, $2, $3, 'test')`,
    [app, merchant, `app ${app}`],
  );
  return { merchant, app };
}

/** A payment owned by `m` (R3 bills the payment's own merchant). */
export async function makePayment(owner: Client, m: Merchant): Promise<string> {
  const id = newId('payments');
  await owner.query(
    `INSERT INTO payments (id, merchant_id, app_id, fiat_amount_minor, fiat_currency, asset_id, asset_amount_due,
       quote_rate, quote_expires_at, expires_at)
     VALUES ($1, $2, $3, 1000, 'USD', $4, 1000000000000000000, 1, now() + interval '15 minutes', now() + interval '1 hour')`,
    [id, m.merchant, m.app, USDC_BSC],
  );
  return id;
}

export const ulid = newUlid;

/**
 * A sweep of `payment` on `chain`, as the sweeper would record it: the R3
 * amount sources (`gas_cost_native`, `gas_cost_usd_minor`, 04-lld §3.3).
 */
export async function makeSweep(
  owner: Client,
  m: Merchant,
  payment: string,
  chain: string,
  gasCostNative: bigint,
  gasCostUsdMinor: bigint,
): Promise<string> {
  const family = chain === TRON ? 'tron' : 'evm';
  const address = newId('deposit_addresses');
  const destination = newId('payout_destinations');
  const sweep = newId('sweeps');
  const index = randomInt(1, 2 ** 31);
  await owner.query(
    `INSERT INTO deposit_addresses (id, chain_family, address, derivation_path, derivation_index, merchant_id, status,
       assigned_payment_id)
     VALUES ($1, $2, $3, $4, $5, $6, 'assigned', $7)`,
    [address, family, `addr-${address}`, `m/44'/60'/0'/0/${index}`, index, m.merchant, payment],
  );
  await owner.query(
    `INSERT INTO payout_destinations (id, merchant_id, chain_family, address, status) VALUES ($1, $2, $3, $4, 'active')`,
    [destination, m.merchant, family, `dest-${destination}`],
  );
  await owner.query(
    `INSERT INTO sweeps (id, payment_id, merchant_id, chain_id, from_deposit_address_id, to_payout_destination_id,
       gas_cost_native, gas_cost_usd_minor)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      sweep,
      payment,
      m.merchant,
      chain,
      address,
      destination,
      gasCostNative.toString(),
      gasCostUsdMinor.toString(),
    ],
  );
  return sweep;
}
