import { describe, expect, it } from 'vitest';
import {
  CATALOG_ASSETS,
  CATALOG_CHAINS,
  CATALOG_POLICY,
  catalogProblems,
  type CatalogAsset,
  type CatalogPolicy,
} from './index.js';

describe('the GD-10 catalog (operator-confirmed 2026-10-15)', () => {
  it('keeps every catalog rule', () => {
    expect(catalogProblems()).toEqual([]);
  });

  it('is the confirmed list: 14 chains, 14 natives, 18 stablecoins', () => {
    expect(CATALOG_CHAINS).toHaveLength(14);
    expect(CATALOG_ASSETS.filter((a) => a.kind === 'native')).toHaveLength(14);
    const tokens = CATALOG_ASSETS.filter((a) => a.kind !== 'native').map((a) => a.id);
    expect(tokens.sort()).toEqual(
      [
        'asset_usdt_ethereum',
        'asset_usdc_ethereum',
        'asset_usdt_bsc',
        'asset_usdc_bsc',
        'asset_usdt_polygon',
        'asset_usdc_polygon',
        'asset_usdt_arbitrum',
        'asset_usdc_arbitrum',
        'asset_usdt_optimism',
        'asset_usdc_optimism',
        'asset_usdc_base',
        'asset_usdt_tron',
        'asset_usdc_ethereum_sepolia',
        'asset_usdc_polygon_amoy',
        'asset_usdc_arbitrum_sepolia',
        'asset_usdc_optimism_sepolia',
        'asset_usdc_base_sepolia',
        'asset_usdt_tron_nile',
      ].sort(),
    );
    // Not issued there (docs/ASSET_CATALOG.md): no USDT on Base, no USDC on TRON.
    expect(tokens).not.toContain('asset_usdt_base');
    expect(tokens).not.toContain('asset_usdc_tron');
  });

  it('BSC stablecoins are 18 decimals; every other stablecoin 6 (the price-by-power-of-ten risk)', () => {
    for (const a of CATALOG_ASSETS.filter((x) => x.kind !== 'native')) {
      expect(a.decimals, a.id).toBe(a.chainId === 'bsc' ? 18 : 6);
    }
  });

  it('dust floors are $0.01 for stablecoins and the reviewed power of ten for natives', () => {
    const dust = (chain: string, asset: string | null) =>
      CATALOG_POLICY.find((p) => p.chainId === chain && p.assetId === asset)?.dustFloorBaseUnits;
    expect(dust('ethereum', 'asset_usdt_ethereum')).toBe(10_000n);
    expect(dust('bsc', 'asset_usdt_bsc')).toBe(10n ** 16n);
    expect(dust('ethereum', null)).toBe(10n ** 12n);
    expect(dust('bsc', null)).toBe(10n ** 13n);
    expect(dust('polygon', null)).toBe(10n ** 17n);
    expect(dust('tron', null)).toBe(10_000n);
    expect(dust('tron-nile', null)).toBe(10_000n);
  });

  it('02-lld §6.4 min-sweep, a 10 % fee gate and the §4.1 $50k tier on chain-wide rows only', () => {
    const wide = (chain: string) =>
      CATALOG_POLICY.find((p) => p.chainId === chain && p.assetId === null);
    expect(wide('ethereum')?.minSweepUsdMinor).toBe(2_500n);
    expect(wide('base-sepolia')?.minSweepUsdMinor).toBe(100n);
    expect(wide('tron')?.minSweepUsdMinor).toBe(200n);
    for (const p of CATALOG_POLICY) {
      expect(p.feeCapRatioBps).toBe(1_000);
      expect(p.highValueTierUsdMinor).toBe(p.assetId === null ? 5_000_000n : null);
    }
  });
});

describe('catalogProblems reports each planted defect (RULES.md §8.11)', () => {
  const swapAsset = (id: string, patch: Partial<CatalogAsset>): CatalogAsset[] =>
    CATALOG_ASSETS.map((a) => (a.id === id ? { ...a, ...patch } : a));
  const swapPolicy = (pred: (p: CatalogPolicy) => boolean, patch: Partial<CatalogPolicy>) =>
    CATALOG_POLICY.map((p) => (pred(p) ? { ...p, ...patch } : p));
  const cases: [string, () => string[]][] = [
    [
      'a checksummed EVM address',
      () =>
        catalogProblems(
          CATALOG_CHAINS,
          swapAsset('asset_usdc_base', {
            contractAddress: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
          }),
        ),
    ],
    [
      'a TRON address that is not base58',
      () =>
        catalogProblems(
          CATALOG_CHAINS,
          swapAsset('asset_usdt_tron', { contractAddress: 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj60' }),
        ),
    ],
    [
      'a non-stablecoin token (GD-82)',
      () =>
        catalogProblems(
          CATALOG_CHAINS,
          swapAsset('asset_usdc_base', { symbol: 'AVG', id: 'asset_avg_base' }),
        ),
    ],
    [
      'a token without its own policy row',
      () =>
        catalogProblems(
          CATALOG_CHAINS,
          CATALOG_ASSETS,
          CATALOG_POLICY.filter((p) => p.assetId !== 'asset_usdc_base'),
        ),
    ],
    [
      'a chain without a chain-wide row',
      () =>
        catalogProblems(
          CATALOG_CHAINS,
          CATALOG_ASSETS,
          CATALOG_POLICY.filter((p) => !(p.chainId === 'base' && p.assetId === null)),
        ),
    ],
    [
      'a tier on an asset row',
      () =>
        catalogProblems(
          CATALOG_CHAINS,
          CATALOG_ASSETS,
          swapPolicy((p) => p.assetId === 'asset_usdc_base', { highValueTierUsdMinor: 1n }),
        ),
    ],
    [
      'a missing tier on a chain-wide row',
      () =>
        catalogProblems(
          CATALOG_CHAINS,
          CATALOG_ASSETS,
          swapPolicy((p) => p.chainId === 'base' && p.assetId === null, {
            highValueTierUsdMinor: null,
          }),
        ),
    ],
    [
      'a fee cap above 100 %',
      () =>
        catalogProblems(
          CATALOG_CHAINS,
          CATALOG_ASSETS,
          swapPolicy((p) => p.chainId === 'base', { feeCapRatioBps: 10_001 }),
        ),
    ],
    [
      'a wrong testnet mapping',
      () =>
        catalogProblems(
          CATALOG_CHAINS.map((c) =>
            c.id === 'base-sepolia' ? { ...c, testnetOf: 'optimism' as const } : c,
          ),
        ),
    ],
    ['a missing chain', () => catalogProblems(CATALOG_CHAINS.filter((c) => c.id !== 'base'))],
    [
      'a duplicate numeric chain id',
      () =>
        catalogProblems(
          CATALOG_CHAINS.map((c) => (c.id === 'base' ? { ...c, numericChainId: 1n } : c)),
        ),
    ],
    [
      'a native coin with a contract',
      () =>
        catalogProblems(
          CATALOG_CHAINS,
          swapAsset('asset_eth_base', {
            contractAddress: '0x0000000000000000000000000000000000000001',
          }),
        ),
    ],
    [
      'a second native coin',
      () =>
        catalogProblems(CATALOG_CHAINS, [
          ...CATALOG_ASSETS,
          { ...(CATALOG_ASSETS[0] as CatalogAsset), id: 'asset_weth_ethereum', symbol: 'WETH' },
        ]),
    ],
    [
      'a token with no verification record',
      () => catalogProblems(CATALOG_CHAINS, swapAsset('asset_usdc_base', { verifiedVia: ' ' })),
    ],
    [
      'an id that is not asset_<symbol>_<chain>',
      () =>
        catalogProblems(CATALOG_CHAINS, swapAsset('asset_usdc_base', { id: 'asset_usdc_base_x' })),
    ],
  ];
  it.each(cases)('%s', (_name, run) => {
    expect(run().length).toBeGreaterThan(0);
  });
});
