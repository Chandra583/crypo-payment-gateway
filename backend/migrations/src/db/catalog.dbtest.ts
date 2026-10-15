/**
 * Migration 007 on a real Postgres (P1.T8.S1): the loaded chains, assets and
 * chain_policy rows equal the reviewed catalog in @gateway/config, field by
 * field, and every rule the readers rely on holds in the database itself.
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

describe('migration 007: the catalog in the database', () => {
  it('every catalog chain, exactly', async () => {
    const r = await c.query<Record<string, string | boolean | null>>(
      `SELECT id, chain_family, numeric_chain_id::text AS n, display_name, is_testnet, testnet_of, explorer_tx_url, enabled
         FROM chains WHERE id = ANY($1) ORDER BY id`,
      [CATALOG_CHAINS.map((x) => x.id)],
    );
    const want = [...CATALOG_CHAINS]
      .sort((a, b) => a.id.localeCompare(b.id, 'en'))
      .map((x) => ({
        id: x.id,
        chain_family: x.chainFamily,
        n: x.numericChainId.toString(),
        display_name: x.displayName,
        is_testnet: x.isTestnet,
        testnet_of: x.testnetOf,
        explorer_tx_url: x.explorerTxUrl,
        enabled: true,
      }));
    expect(
      [...r.rows].sort((a, b) => String(a['id']).localeCompare(String(b['id']), 'en')),
    ).toEqual(want);
  });

  it('every catalog asset, exactly (decimals live only here, 02-lld §1.2)', async () => {
    const r = await c.query<Record<string, string | number | boolean | null>>(
      `SELECT id, chain_id, symbol, kind, contract_address, decimals, is_stablecoin, enabled
         FROM assets WHERE id = ANY($1)`,
      [CATALOG_ASSETS.map((a) => a.id)],
    );
    const byId = new Map(r.rows.map((row) => [row['id'], row]));
    expect(byId.size).toBe(CATALOG_ASSETS.length);
    for (const a of CATALOG_ASSETS) {
      expect(byId.get(a.id), a.id).toEqual({
        id: a.id,
        chain_id: a.chainId,
        symbol: a.symbol,
        kind: a.kind,
        contract_address: a.contractAddress,
        decimals: a.decimals,
        is_stablecoin: a.isStablecoin,
        enabled: true,
      });
    }
  });

  it('every catalog policy row, exactly', async () => {
    const r = await c.query<Record<string, string | number | null>>(
      `SELECT chain_id, asset_id, dust_floor_base_units::text AS dust, min_sweep_usd_minor::text AS sweep,
              fee_cap_ratio_bps AS fee, high_value_tier_usd_minor::text AS tier
         FROM chain_policy WHERE chain_id = ANY($1)`,
      [CATALOG_CHAINS.map((x) => x.id)],
    );
    const key = (chain: string, asset: string | null) => `${chain}:${asset ?? '*'}`;
    const text = (v: string | number | null | undefined): string | null =>
      v === null || v === undefined ? null : String(v);
    const byScope = new Map(
      r.rows.map((row) => [key(text(row['chain_id']) ?? '', text(row['asset_id'])), row]),
    );
    expect(byScope.size).toBe(CATALOG_POLICY.length);
    for (const p of CATALOG_POLICY) {
      expect(byScope.get(key(p.chainId, p.assetId)), key(p.chainId, p.assetId)).toEqual({
        chain_id: p.chainId,
        asset_id: p.assetId,
        dust: p.dustFloorBaseUnits.toString(),
        sweep: p.minSweepUsdMinor.toString(),
        fee: p.feeCapRatioBps,
        tier: p.highValueTierUsdMinor === null ? null : p.highValueTierUsdMinor.toString(),
      });
    }
  });

  it('readers find what GD-81 promises: one native per chain, a policy row per token, a tier per chain', async () => {
    const natives = await c.query<{ chain_id: string; n: string }>(
      `SELECT chain_id, count(*)::text AS n FROM assets
        WHERE kind = 'native' AND enabled AND chain_id = ANY($1) AND id = ANY($2) GROUP BY chain_id`,
      [CATALOG_CHAINS.map((x) => x.id), CATALOG_ASSETS.map((a) => a.id)],
    );
    expect(natives.rows.every((row) => row.n === '1')).toBe(true);
    expect(natives.rows).toHaveLength(CATALOG_CHAINS.length);
    const unpoliced = await c.query<{ id: string }>(
      `SELECT a.id FROM assets a
        WHERE a.kind <> 'native' AND a.id = ANY($1)
          AND NOT EXISTS (SELECT 1 FROM chain_policy p WHERE p.chain_id = a.chain_id AND p.asset_id = a.id)`,
      [CATALOG_ASSETS.map((a) => a.id)],
    );
    expect(unpoliced.rows).toEqual([]);
    const tiers = await c.query<{ chain_id: string }>(
      `SELECT chain_id FROM chain_policy
        WHERE chain_id = ANY($1) AND asset_id IS NULL AND high_value_tier_usd_minor IS NULL`,
      [CATALOG_CHAINS.map((x) => x.id)],
    );
    expect(tiers.rows).toEqual([]);
  });
});
