/**
 * chain_policy (migration 006, P1.T5.S3; operator rulings 2026-10-15, GD-81)
 * on a real Postgres: one chain-wide row and one row per asset per chain, the
 * asset on the row's own chain, every limit in range (NaN refused), deletes
 * restricted, updated_at maintained, and the dust-floor meaning recorded on
 * the column. app_rw's read-only grant is in privileges.dbtest.ts (MANIFEST).
 * Everything runs in rolled-back transactions.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, inRolledBackTxn, type Client } from './client.js';
import { ASSET, CHAIN, makeCatalog } from './fixtures.js';

let c: Client;
beforeAll(async () => {
  c = await connect();
  await makeCatalog(c);
});
afterAll(async () => {
  await c.end();
});

const OTHER_CHAIN = 'polygon-amoy';
const OTHER_ASSET = 'asset_pol_polygon_amoy';
const TOKEN = 'asset_usdc_ethereum_sepolia';

/** A second chain and a token on the first, inside the caller's transaction. */
async function moreCatalog(): Promise<void> {
  await c.query(
    `INSERT INTO chains (id, chain_family, display_name, is_testnet, explorer_tx_url)
     VALUES ($1, 'evm', 'Polygon Amoy', true, 'https://amoy.polygonscan.com/tx/{txid}')
     ON CONFLICT DO NOTHING`,
    [OTHER_CHAIN],
  );
  await c.query(
    `INSERT INTO assets (id, chain_id, symbol, kind, decimals) VALUES ($1, $2, 'POL', 'native', 18)
     ON CONFLICT DO NOTHING`,
    [OTHER_ASSET, OTHER_CHAIN],
  );
  await c.query(
    `INSERT INTO assets (id, chain_id, symbol, kind, contract_address, decimals, is_stablecoin)
     VALUES ($1, $2, 'USDC', 'erc20', '0x0000000000000000000000000000000000000001', 6, true)
     ON CONFLICT DO NOTHING`,
    [TOKEN, CHAIN],
  );
}

/**
 * Each test runs in a rolled-back transaction that first clears chain_policy:
 * migration 007 loads the catalog's rows, and these tests probe the table's
 * own constraints from empty.
 */
async function emptyPolicy(fn: () => Promise<void>): Promise<void> {
  await inRolledBackTxn(c, async () => {
    await c.query('DELETE FROM chain_policy');
    await fn();
  });
}

/** Runs one statement under a savepoint: its SQLSTATE, or 'ok'. The transaction stays usable. */
async function attempt(sql: string, params: unknown[]): Promise<string> {
  await c.query('SAVEPOINT attempt');
  try {
    await c.query(sql, params);
    await c.query('RELEASE SAVEPOINT attempt');
    return 'ok';
  } catch (error) {
    await c.query('ROLLBACK TO SAVEPOINT attempt');
    return (error as { code?: string }).code ?? 'no-sqlstate';
  }
}

const insert = (
  chain: string,
  asset: string | null,
  dust: string,
  minSweep: string | null = null,
  feeCap: number | null = null,
  highValue: string | null = null,
) =>
  attempt(
    `INSERT INTO chain_policy (chain_id, asset_id, dust_floor_base_units, min_sweep_usd_minor,
       fee_cap_ratio_bps, high_value_tier_usd_minor) VALUES ($1, $2, $3, $4, $5, $6)`,
    [chain, asset, dust, minSweep, feeCap, highValue],
  );

describe('chain_policy (04-lld §2.11, P-07; GD-81)', () => {
  it('one chain-wide row and one row per asset per chain', async () => {
    await emptyPolicy(async () => {
      await moreCatalog();
      expect(await insert(CHAIN, null, '1000')).toBe('ok');
      expect(await insert(CHAIN, TOKEN, '10000')).toBe('ok');
      expect(await insert(CHAIN, ASSET, '1000')).toBe('ok');
      expect(await insert(OTHER_CHAIN, null, '1000')).toBe('ok');
      // A second chain-wide row: the COALESCE in the scope index catches NULL = NULL.
      expect(await insert(CHAIN, null, '5')).toBe('23505');
      expect(await insert(CHAIN, TOKEN, '5')).toBe('23505');
    });
  });

  it("an asset row must be on the row's own chain", async () => {
    await emptyPolicy(async () => {
      await moreCatalog();
      expect(await insert(OTHER_CHAIN, TOKEN, '1')).toBe('23503');
      expect(await insert(CHAIN, OTHER_ASSET, '1')).toBe('23503');
      expect(await insert(CHAIN, 'asset_nope_ethereum_sepolia', '1')).toBe('23503');
      expect(await insert('solana-devnet', null, '1')).toBe('23503');
    });
  });

  it('every limit is in range; NaN is refused; the bounds themselves are accepted', async () => {
    await emptyPolicy(async () => {
      expect(await insert(CHAIN, null, '-1')).toBe('23514');
      expect(await insert(CHAIN, null, 'NaN')).toBe('23514');
      expect(await insert(CHAIN, null, '1', '-1')).toBe('23514');
      expect(await insert(CHAIN, null, '1', null, -1)).toBe('23514');
      expect(await insert(CHAIN, null, '1', null, 10_001)).toBe('23514');
      expect(await insert(CHAIN, null, '1', null, null, '0')).toBe('23514');
      expect(await insert(CHAIN, null, '0', '0', 0, '1')).toBe('ok');
      expect(
        await attempt(`UPDATE chain_policy SET fee_cap_ratio_bps = 10000 WHERE chain_id = $1`, [
          CHAIN,
        ]),
      ).toBe('ok');
      expect(
        await attempt(`UPDATE chain_policy SET dust_floor_base_units = 'NaN' WHERE chain_id = $1`, [
          CHAIN,
        ]),
      ).toBe('23514');
    });
  });

  it('characterisation (GD-81): NUMERIC(78,0) rounds a fraction before any CHECK sees it', async () => {
    // The type rounds half away from zero, so no CHECK can refuse '1.5': the
    // catalog loader (P1.T8) must accept integer strings only, as the ledger
    // library does for amounts.
    await emptyPolicy(async () => {
      expect(await insert(CHAIN, null, '1.5')).toBe('ok');
      const r = await c.query<{ d: string }>(
        'SELECT dust_floor_base_units::text AS d FROM chain_policy WHERE chain_id = $1',
        [CHAIN],
      );
      expect(r.rows[0]?.d).toBe('2');
    });
  });

  it('assets and chains a policy names cannot be deleted', async () => {
    await emptyPolicy(async () => {
      await moreCatalog();
      expect(await insert(CHAIN, TOKEN, '1')).toBe('ok');
      expect(await attempt('DELETE FROM assets WHERE id = $1', [TOKEN])).toBe('23503');
      expect(await attempt('DELETE FROM chains WHERE id = $1', [CHAIN])).toBe('23503');
    });
  });

  it('updated_at moves on update', async () => {
    await emptyPolicy(async () => {
      expect(await insert(CHAIN, null, '7')).toBe('ok');
      const before = await c.query<{ t: Date }>(
        'SELECT updated_at AS t FROM chain_policy WHERE chain_id = $1 AND asset_id IS NULL',
        [CHAIN],
      );
      await c.query('SELECT pg_sleep(0.01)');
      await c.query(
        'UPDATE chain_policy SET dust_floor_base_units = 8 WHERE chain_id = $1 AND asset_id IS NULL',
        [CHAIN],
      );
      const after = await c.query<{ t: Date }>(
        'SELECT updated_at AS t FROM chain_policy WHERE chain_id = $1 AND asset_id IS NULL',
        [CHAIN],
      );
      expect(after.rows[0]?.t.getTime()).toBeGreaterThan(before.rows[0]?.t.getTime() ?? Infinity);
    });
  });

  it("the dust floor's meaning is on the column (GD-81)", async () => {
    const r = await c.query<{ d: string | null }>(
      `SELECT col_description('chain_policy'::regclass, a.attnum) AS d
         FROM pg_attribute a
        WHERE a.attrelid = 'chain_policy'::regclass AND a.attname = 'dust_floor_base_units'`,
    );
    expect(r.rows[0]?.d).toMatch(
      /native coin.*applies to that coin only.*asset row overrides.*GD-81/s,
    );
  });
});
