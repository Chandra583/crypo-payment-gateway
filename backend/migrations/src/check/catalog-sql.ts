/**
 * Renders migration 007 from the reviewed catalog in @gateway/config
 * (P1.T8.S1; operator rulings 2026-10-15: data migration, GD-10, dust ≈ $0.01).
 * catalog.spec.ts requires sql/007_chain_catalog.sql to equal this rendering
 * byte for byte, so the SQL can only change by changing the reviewed catalog;
 * `pnpm run gen:catalog` (re)writes the file.
 */
import {
  CATALOG_ASSETS,
  CATALOG_CHAINS,
  CATALOG_POLICY,
  type CatalogAsset,
  type CatalogChain,
  type CatalogPolicy,
} from '@gateway/config';

export const CATALOG_FILE = '007_chain_catalog.sql';

/** A SQL literal: strings quoted with '' doubled, integers and booleans bare, null as NULL. */
function lit(value: string | bigint | number | boolean | null): string {
  if (value === null) return 'NULL';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) throw new RangeError(`not an integer: ${value}`);
    return String(value);
  }
  return `'${value.replace(/'/g, "''")}'`;
}

const rows = (values: readonly (readonly (string | bigint | number | boolean | null)[])[]) =>
  values.map((v) => `  (${v.map(lit).join(', ')})`).join(',\n');

const chainRow = (c: CatalogChain) =>
  [
    c.id,
    c.chainFamily,
    c.numericChainId,
    c.displayName,
    c.isTestnet,
    c.testnetOf,
    c.explorerTxUrl,
  ] as const;
const assetRow = (a: CatalogAsset) =>
  [a.id, a.chainId, a.symbol, a.kind, a.contractAddress, a.decimals, a.isStablecoin] as const;
const policyRow = (p: CatalogPolicy) =>
  [
    p.chainId,
    p.assetId,
    p.dustFloorBaseUnits,
    p.minSweepUsdMinor,
    p.feeCapRatioBps,
    p.highValueTierUsdMinor,
  ] as const;

const GUARD = `DO $guard$
BEGIN
  -- Catalogs qualified: an unqualified name resolves pg_temp first, so a temp
  -- table called pg_database could otherwise fake the marker.
  IF coalesce(pg_catalog.shobj_description(
       (SELECT d.oid FROM pg_catalog.pg_database d WHERE d.datname = pg_catalog.current_database()),
       'pg_database'), '')
     <> 'gateway-disposable' THEN
    RAISE EXCEPTION 'refusing to revert: database % is not marked disposable', pg_catalog.current_database();
  END IF;
END
$guard$;`;

/** The whole of sql/007_chain_catalog.sql. */
export function renderCatalogMigration(): string {
  // Mainnets first: a testnet row references its mainnet (testnet_of).
  const chains = [...CATALOG_CHAINS].sort((a, b) => Number(a.isTestnet) - Number(b.isTestnet));
  const mainnets = chains.filter((c) => !c.isTestnet).map((c) => c.id);
  const testnets = chains.filter((c) => c.isTestnet).map((c) => c.id);
  const inList = (ids: readonly string[]) => ids.map((id) => lit(id)).join(', ');
  return `-- Up Migration
--
-- P1.T8.S1: the reviewed chain and asset catalog (GD-10, confirmed by the
-- operator 2026-10-15; docs/ASSET_CATALOG.md has each row's issuer source).
-- GENERATED from packages/config/src/catalog.ts by \`pnpm --filter
-- @gateway/migrations run gen:catalog\`; src/check/catalog.spec.ts requires
-- this file to equal the rendering, so edit the catalog, never this file.
-- Data only: no DDL. chain_policy: dust floors ~ $0.01 (operator ruling
-- 2026-10-15), 02-lld §6.4 min-sweep and 10 % fee gate, the §4.1 $50k tier
-- on chain-wide rows only (GD-81 vii); every token has its own row (GD-81 i).
INSERT INTO chains (id, chain_family, numeric_chain_id, display_name, is_testnet, testnet_of, explorer_tx_url) VALUES
${rows(chains.map(chainRow))};

INSERT INTO assets (id, chain_id, symbol, kind, contract_address, decimals, is_stablecoin) VALUES
${rows(CATALOG_ASSETS.map(assetRow))};

INSERT INTO chain_policy (chain_id, asset_id, dust_floor_base_units, min_sweep_usd_minor, fee_cap_ratio_bps, high_value_tier_usd_minor) VALUES
${rows(CATALOG_POLICY.map(policyRow))};

-- Down Migration
-- Whatever client runs this section, it refuses unless the database carries
-- the owner-set disposable marker (src/runner.ts DISPOSABLE_DATABASE_MARKER):
-- reverting is for local and CI databases only (04-lld §7.4).
${GUARD}
DELETE FROM chain_policy WHERE chain_id IN (${inList([...mainnets, ...testnets])});
DELETE FROM assets WHERE id IN (${inList(CATALOG_ASSETS.map((a) => a.id))});
DELETE FROM chains WHERE id IN (${inList(testnets)});
DELETE FROM chains WHERE id IN (${inList(mainnets)});
`;
}
