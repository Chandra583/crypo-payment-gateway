/**
 * The DB gate's pristine step (P1.T8 verifier M1/M2): right after the
 * migrations apply, before any test writes a row, `chains`, `assets` and
 * `chain_policy` hold exactly the reviewed catalog, whole: no row missing, no
 * row extra (a hand-written INSERT anywhere would show here), every field
 * equal. Run by infrastructure/ci/migrations/db-gate.sh, never by test:db
 * (whose fixtures add rows of their own).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CATALOG_ASSETS, CATALOG_CHAINS, CATALOG_POLICY } from '@gateway/config';
import { connect, type Client } from './client.js';

let c: Client;
beforeAll(async () => {
  c = await connect();
});
afterAll(async () => {
  await c.end();
});

const sorted = (xs: string[]) => [...xs].sort();

describe('the catalog tables equal the reviewed catalog, whole', () => {
  it('chains: exactly the catalog', async () => {
    const r = await c.query<{ row: string }>(
      `SELECT concat_ws('|', id, chain_family, numeric_chain_id::text, display_name, is_testnet::text,
              coalesce(testnet_of, '-'), explorer_tx_url, enabled::text) AS row FROM chains`,
    );
    const want = CATALOG_CHAINS.map((x) =>
      [
        x.id,
        x.chainFamily,
        x.numericChainId.toString(),
        x.displayName,
        String(x.isTestnet),
        x.testnetOf ?? '-',
        x.explorerTxUrl,
        'true',
      ].join('|'),
    );
    expect(sorted(r.rows.map((x) => x.row))).toEqual(sorted(want));
  });

  it('assets: exactly the catalog', async () => {
    const r = await c.query<{ row: string }>(
      `SELECT concat_ws('|', id, chain_id, symbol, kind, coalesce(contract_address, '-'), decimals::text,
              is_stablecoin::text, enabled::text) AS row FROM assets`,
    );
    const want = CATALOG_ASSETS.map((a) =>
      [
        a.id,
        a.chainId,
        a.symbol,
        a.kind,
        a.contractAddress ?? '-',
        String(a.decimals),
        String(a.isStablecoin),
        'true',
      ].join('|'),
    );
    expect(sorted(r.rows.map((x) => x.row))).toEqual(sorted(want));
  });

  it('chain_policy: exactly the catalog', async () => {
    const r = await c.query<{ row: string }>(
      `SELECT concat_ws('|', chain_id, coalesce(asset_id, '*'), dust_floor_base_units::text,
              coalesce(min_sweep_usd_minor::text, '-'), coalesce(fee_cap_ratio_bps::text, '-'),
              coalesce(high_value_tier_usd_minor::text, '-')) AS row FROM chain_policy`,
    );
    const want = CATALOG_POLICY.map((p) =>
      [
        p.chainId,
        p.assetId ?? '*',
        p.dustFloorBaseUnits.toString(),
        p.minSweepUsdMinor.toString(),
        String(p.feeCapRatioBps),
        p.highValueTierUsdMinor?.toString() ?? '-',
      ].join('|'),
    );
    expect(sorted(r.rows.map((x) => x.row))).toEqual(sorted(want));
  });
});
