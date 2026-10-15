/**
 * The reviewed chain and asset catalog (P1.T8.S1): the rows migration 007
 * loads into `chains`, `assets` and `chain_policy`. Confirmed by the operator
 * 2026-10-15 (GD-10 RULED; docs/ASSET_CATALOG.md has each row's issuer source).
 *
 * This file is reference data, reviewed like a migration (RULES.md §6.10):
 * `backend/migrations` rendered 007 from it. 007 is now frozen (its hash is
 * pinned): a later change here ships as a NEW forward migration, and the DB
 * gate proves the loaded tables equal this file, whole (P1.T8 verifier M1).
 * Runtime code never reads it: decimals live only in `assets`
 * (02-lld §1.2) and limits only in `chain_policy` (RULES.md §3.17).
 *
 * Operator rulings applied (2026-10-15):
 * - GD-10 Q1–Q4: Binance-Peg USDT/USDC on BSC (18 decimals); USDT0 as USDT
 *   on Arbitrum, OP and Polygon; the testnet tokens that exist; EVM contract
 *   addresses lower-case.
 * - GD-81: a chain-wide row's dust floor is the native coin's; every token has
 *   its own row; the high-value tier lives on the chain-wide row only (vii);
 *   no limit is left NULL where a reader needs it (v).
 * - P1.T8: dust floors ≈ $0.01 rounded down to a power of ten.
 */
import {
  MAINNET_CHAIN_KEYS,
  TESTNET_CHAIN_KEYS,
  TESTNET_OF,
  type ChainKey,
  type MainnetChainKey,
} from '@gateway/shared';

export interface CatalogChain {
  readonly id: ChainKey;
  readonly chainFamily: 'evm' | 'tron';
  /** EIP-155 chain id; TRON's are its JSON-RPC `eth_chainId` values (chainid.network). */
  readonly numericChainId: bigint;
  readonly displayName: string;
  readonly isTestnet: boolean;
  readonly testnetOf: MainnetChainKey | null;
  readonly explorerTxUrl: string;
}

export interface CatalogAsset {
  readonly id: string;
  readonly chainId: ChainKey;
  /** The symbol the API shows (`USDT`), which may differ from the contract's own. */
  readonly symbol: string;
  readonly kind: 'native' | 'erc20' | 'trc20';
  /** EVM: lower-case hex (GD-10 Q4). TRON: base58, case-sensitive. NULL for natives. */
  readonly contractAddress: string | null;
  readonly decimals: number;
  readonly isStablecoin: boolean;
  /**
   * What the contract itself reports, where an explorer showed it (USDT0
   * reports `USDT0`); the chain-adapter check (after P1.T9) compares these.
   */
  readonly onchainSymbol?: string;
  /** How decimals and symbol were cross-checked (RULES.md §3.9: explorers, dev-only). */
  readonly verifiedVia: string;
}

export interface CatalogPolicy {
  readonly chainId: ChainKey;
  /** null = the chain-wide row (the native coin's floor, GD-81 i). */
  readonly assetId: string | null;
  readonly dustFloorBaseUnits: bigint;
  readonly minSweepUsdMinor: bigint;
  readonly feeCapRatioBps: number;
  /** On the chain-wide row only (GD-81 vii). */
  readonly highValueTierUsdMinor: bigint | null;
}

const EVM = 'evm';
const TRON = 'tron';

export const CATALOG_CHAINS: readonly CatalogChain[] = [
  {
    id: 'ethereum',
    chainFamily: EVM,
    numericChainId: 1n,
    displayName: 'Ethereum',
    isTestnet: false,
    testnetOf: null,
    explorerTxUrl: 'https://etherscan.io/tx/{txid}',
  },
  {
    id: 'bsc',
    chainFamily: EVM,
    numericChainId: 56n,
    displayName: 'BNB Smart Chain',
    isTestnet: false,
    testnetOf: null,
    explorerTxUrl: 'https://bscscan.com/tx/{txid}',
  },
  {
    id: 'polygon',
    chainFamily: EVM,
    numericChainId: 137n,
    displayName: 'Polygon PoS',
    isTestnet: false,
    testnetOf: null,
    explorerTxUrl: 'https://polygonscan.com/tx/{txid}',
  },
  {
    id: 'arbitrum',
    chainFamily: EVM,
    numericChainId: 42161n,
    displayName: 'Arbitrum One',
    isTestnet: false,
    testnetOf: null,
    explorerTxUrl: 'https://arbiscan.io/tx/{txid}',
  },
  {
    id: 'optimism',
    chainFamily: EVM,
    numericChainId: 10n,
    displayName: 'OP Mainnet',
    isTestnet: false,
    testnetOf: null,
    explorerTxUrl: 'https://optimistic.etherscan.io/tx/{txid}',
  },
  {
    id: 'base',
    chainFamily: EVM,
    numericChainId: 8453n,
    displayName: 'Base',
    isTestnet: false,
    testnetOf: null,
    explorerTxUrl: 'https://basescan.org/tx/{txid}',
  },
  {
    id: 'tron',
    chainFamily: TRON,
    numericChainId: 728126428n,
    displayName: 'TRON',
    isTestnet: false,
    testnetOf: null,
    explorerTxUrl: 'https://tronscan.org/#/transaction/{txid}',
  },
  {
    id: 'ethereum-sepolia',
    chainFamily: EVM,
    numericChainId: 11155111n,
    displayName: 'Ethereum Sepolia',
    isTestnet: true,
    testnetOf: 'ethereum',
    explorerTxUrl: 'https://sepolia.etherscan.io/tx/{txid}',
  },
  {
    id: 'bsc-testnet',
    chainFamily: EVM,
    numericChainId: 97n,
    displayName: 'BNB Smart Chain Testnet',
    isTestnet: true,
    testnetOf: 'bsc',
    explorerTxUrl: 'https://testnet.bscscan.com/tx/{txid}',
  },
  {
    id: 'polygon-amoy',
    chainFamily: EVM,
    numericChainId: 80002n,
    displayName: 'Polygon Amoy',
    isTestnet: true,
    testnetOf: 'polygon',
    explorerTxUrl: 'https://amoy.polygonscan.com/tx/{txid}',
  },
  {
    id: 'arbitrum-sepolia',
    chainFamily: EVM,
    numericChainId: 421614n,
    displayName: 'Arbitrum Sepolia',
    isTestnet: true,
    testnetOf: 'arbitrum',
    explorerTxUrl: 'https://sepolia.arbiscan.io/tx/{txid}',
  },
  {
    id: 'optimism-sepolia',
    chainFamily: EVM,
    numericChainId: 11155420n,
    displayName: 'OP Sepolia',
    isTestnet: true,
    testnetOf: 'optimism',
    explorerTxUrl: 'https://sepolia-optimism.etherscan.io/tx/{txid}',
  },
  {
    id: 'base-sepolia',
    chainFamily: EVM,
    numericChainId: 84532n,
    displayName: 'Base Sepolia',
    isTestnet: true,
    testnetOf: 'base',
    explorerTxUrl: 'https://sepolia.basescan.org/tx/{txid}',
  },
  {
    id: 'tron-nile',
    chainFamily: TRON,
    numericChainId: 3448148188n,
    displayName: 'TRON Nile',
    isTestnet: true,
    testnetOf: 'tron',
    explorerTxUrl: 'https://nile.tronscan.org/#/transaction/{txid}',
  },
];

const native = (chainId: ChainKey, symbol: string, decimals: number): CatalogAsset => ({
  id: `asset_${symbol.toLowerCase()}_${chainId.replace(/-/g, '_')}`,
  chainId,
  symbol,
  kind: 'native',
  contractAddress: null,
  decimals,
  isStablecoin: false,
  verifiedVia: 'chainid.network nativeCurrency.decimals',
});

const token = (
  chainId: ChainKey,
  symbol: 'USDT' | 'USDC',
  contractAddress: string,
  decimals: number,
  verifiedVia: string,
  onchainSymbol?: string,
): CatalogAsset => ({
  id: `asset_${symbol.toLowerCase()}_${chainId.replace(/-/g, '_')}`,
  chainId,
  symbol,
  kind: chainId === 'tron' || chainId === 'tron-nile' ? 'trc20' : 'erc20',
  contractAddress,
  decimals,
  isStablecoin: true,
  ...(onchainSymbol === undefined ? {} : { onchainSymbol }),
  verifiedVia,
});

export const CATALOG_ASSETS: readonly CatalogAsset[] = [
  // Natives: protocol facts (chainid.network registry, 2026-10-15).
  native('ethereum', 'ETH', 18),
  native('bsc', 'BNB', 18),
  native('polygon', 'POL', 18),
  native('arbitrum', 'ETH', 18),
  native('optimism', 'ETH', 18),
  native('base', 'ETH', 18),
  native('tron', 'TRX', 6),
  native('ethereum-sepolia', 'ETH', 18),
  native('bsc-testnet', 'BNB', 18),
  native('polygon-amoy', 'POL', 18),
  native('arbitrum-sepolia', 'ETH', 18),
  native('optimism-sepolia', 'ETH', 18),
  native('base-sepolia', 'ETH', 18),
  native('tron-nile', 'TRX', 6),
  // Mainnet stablecoins (docs/ASSET_CATALOG.md has each issuer source).
  token(
    'ethereum',
    'USDT',
    '0xdac17f958d2ee523a2206206994597c13d831ec7',
    6,
    'eth.blockscout.com: USDT, 6',
    'USDT',
  ),
  token(
    'ethereum',
    'USDC',
    '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
    6,
    'eth.blockscout.com: USDC, 6',
    'USDC',
  ),
  token(
    'bsc',
    'USDT',
    '0x55d398326f99059ff775485246999027b3197955',
    18,
    'coingecko binance-bridged-usdt-bnb-smart-chain: 18',
  ),
  token(
    'bsc',
    'USDC',
    '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d',
    18,
    'coingecko binance-bridged-usdc-bnb-smart-chain: 18',
  ),
  token(
    'polygon',
    'USDT',
    '0xc2132d05d31c914a87c6611c10748aeb04b58e8f',
    6,
    'coingecko usdt0 (polygon-pos): 6',
  ),
  token(
    'polygon',
    'USDC',
    '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359',
    6,
    'coingecko usd-coin (polygon-pos): 6',
  ),
  token(
    'arbitrum',
    'USDT',
    '0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9',
    6,
    'coingecko usdt0 (arbitrum-one): 6',
  ),
  token(
    'arbitrum',
    'USDC',
    '0xaf88d065e77c8cc2239327c5edb3a432268e5831',
    6,
    'coingecko usd-coin (arbitrum-one): 6',
  ),
  token(
    'optimism',
    'USDT',
    '0x01bff41798a0bcf287b996046ca68b395dbc1071',
    6,
    'optimism.blockscout.com: USDT0, 6',
    'USDT0',
  ),
  token(
    'optimism',
    'USDC',
    '0x0b2c639c533813f4aa9d7837caf62653d097ff85',
    6,
    'optimism.blockscout.com: USDC, 6',
    'USDC',
  ),
  token(
    'base',
    'USDC',
    '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
    6,
    'coingecko usd-coin (base): 6',
  ),
  token(
    'tron',
    'USDT',
    'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
    6,
    'apilist.tronscanapi.com: USDT, 6',
    'USDT',
  ),
  // Testnet stablecoins (Q3: the ones that exist).
  token(
    'ethereum-sepolia',
    'USDC',
    '0x1c7d4b196cb0c7b01d743fbc6116a902379c7238',
    6,
    'eth-sepolia.blockscout.com: USDC, 6',
    'USDC',
  ),
  token(
    'polygon-amoy',
    'USDC',
    '0x41e94eb019c0762f9bfcf9fb1e58725bfb0e7582',
    6,
    'UNVERIFIED: no explorer reachable; Circle docs only',
  ),
  token(
    'arbitrum-sepolia',
    'USDC',
    '0x75faf114eafb1bdbe2f0316df893fd58ce46aa4d',
    6,
    'sepolia.arbiscan.io: USDC, 6',
    'USDC',
  ),
  token(
    'optimism-sepolia',
    'USDC',
    '0x5fd84259d66cd46123540766be93dfe6d43130d7',
    6,
    'optimism-sepolia.blockscout.com: USDC, 6',
    'USDC',
  ),
  token(
    'base-sepolia',
    'USDC',
    '0x036cbd53842c5426634e7929541ec2318f3dcf7e',
    6,
    'base-sepolia.blockscout.com: USDC, 6',
    'USDC',
  ),
  token(
    'tron-nile',
    'USDT',
    'TXYZopYRdj2D9XRtbG411XZZ3kM5VkAeBf',
    6,
    'nileapi.tronscan.org: USDT, 6',
    'USDT',
  ),
];

/** 02-lld §6.4 defaults (min-sweep USD, fee-ratio gate 10 %) and §4.1's $50k tier. */
const MIN_SWEEP_USD_MINOR: Readonly<Record<MainnetChainKey, bigint>> = {
  ethereum: 2_500n,
  arbitrum: 100n,
  optimism: 100n,
  base: 100n,
  bsc: 100n,
  polygon: 100n,
  tron: 200n,
};
const FEE_CAP_RATIO_BPS = 1_000;
const HIGH_VALUE_TIER_USD_MINOR = 5_000_000n;

/**
 * Dust floors ≈ $0.01 rounded down to a power of ten (operator ruling
 * 2026-10-15), at the prices the P1.T8 verifier read on 2026-10-15 (ETH ≈
 * $2 360, BNB ≈ $716, POL ≈ $0.093, TRX ≈ $0.33; stablecoins $1). Reviewed,
 * not computed at run time; GD-83 (ii) re-derives them on a >10× price move.
 */
const NATIVE_DUST: Readonly<Record<string, bigint>> = {
  ETH: 10n ** 12n,
  BNB: 10n ** 13n,
  POL: 10n ** 17n,
  TRX: 10n ** 4n,
};
const stablecoinDust = (decimals: number): bigint => 10n ** BigInt(decimals - 2);

const mainnetOf = (chainId: ChainKey): MainnetChainKey => {
  const chain = CATALOG_CHAINS.find((c) => c.id === chainId);
  return chain?.testnetOf ?? (chainId as MainnetChainKey);
};

export const CATALOG_POLICY: readonly CatalogPolicy[] = [
  ...CATALOG_CHAINS.map((chain): CatalogPolicy => {
    const coin = CATALOG_ASSETS.find((a) => a.chainId === chain.id && a.kind === 'native');
    return {
      chainId: chain.id,
      assetId: null,
      dustFloorBaseUnits: NATIVE_DUST[coin?.symbol ?? ''] ?? -1n,
      minSweepUsdMinor: MIN_SWEEP_USD_MINOR[mainnetOf(chain.id)],
      feeCapRatioBps: FEE_CAP_RATIO_BPS,
      highValueTierUsdMinor: HIGH_VALUE_TIER_USD_MINOR,
    };
  }),
  ...CATALOG_ASSETS.filter((a) => a.kind !== 'native').map((asset): CatalogPolicy => ({
    chainId: asset.chainId,
    assetId: asset.id,
    dustFloorBaseUnits: stablecoinDust(asset.decimals),
    minSweepUsdMinor: MIN_SWEEP_USD_MINOR[mainnetOf(asset.chainId)],
    feeCapRatioBps: FEE_CAP_RATIO_BPS,
    highValueTierUsdMinor: null,
  })),
];

/**
 * Every rule the catalog must keep, as messages (empty = valid). The spec
 * requires none; migration 007's spec requires the SQL to equal this data.
 */
export function catalogProblems(
  chains: readonly CatalogChain[] = CATALOG_CHAINS,
  assets: readonly CatalogAsset[] = CATALOG_ASSETS,
  policy: readonly CatalogPolicy[] = CATALOG_POLICY,
): string[] {
  const problems: string[] = [];
  const chainIds = chains.map((c) => c.id);
  const all = [...MAINNET_CHAIN_KEYS, ...TESTNET_CHAIN_KEYS];
  if ([...chainIds].sort().join() !== [...all].sort().join())
    problems.push('the catalog chains are not exactly the CR-02a ChainKeys');
  for (const c of chains) {
    const testnet = (TESTNET_CHAIN_KEYS as readonly string[]).includes(c.id);
    if (c.isTestnet !== testnet) problems.push(`${c.id}: isTestnet is wrong`);
    const expectedOf = testnet
      ? (Object.entries(TESTNET_OF).find(([, t]) => t === c.id)?.[0] ?? null)
      : null;
    if (c.testnetOf !== expectedOf)
      problems.push(`${c.id}: testnetOf must be ${String(expectedOf)}`);
    if ((c.chainFamily === 'tron') !== c.id.startsWith('tron'))
      problems.push(`${c.id}: wrong chain family`);
    if (!/^https:\/\/[a-z0-9.-]+\/[^\s']*\{txid\}$/.test(c.explorerTxUrl))
      problems.push(`${c.id}: explorerTxUrl must be an https template ending in {txid}`);
    if (c.numericChainId <= 0n) problems.push(`${c.id}: numericChainId`);
  }
  if (new Set(chains.map((c) => c.numericChainId)).size !== chains.length)
    problems.push('numeric chain ids repeat');

  const ids = new Set<string>();
  for (const a of assets) {
    const chain = chains.find((c) => c.id === a.chainId);
    if (chain === undefined) {
      problems.push(`${a.id}: unknown chain ${a.chainId}`);
      continue;
    }
    if (ids.has(a.id)) problems.push(`${a.id}: repeated`);
    ids.add(a.id);
    const expectedId = `asset_${a.symbol.toLowerCase()}_${a.chainId.replace(/-/g, '_')}`;
    if (a.id !== expectedId || !/^asset_[a-z0-9_]+$/.test(a.id))
      problems.push(`${a.id}: id must be ${expectedId} (04-lld §2.2 pattern)`);
    if (!Number.isInteger(a.decimals) || a.decimals < 0 || a.decimals > 36)
      problems.push(`${a.id}: decimals`);
    if (a.kind === 'native') {
      if (a.contractAddress !== null) problems.push(`${a.id}: a native coin has no contract`);
      if (a.isStablecoin) problems.push(`${a.id}: a native coin is not a stablecoin`);
    } else {
      if (a.kind !== (chain.chainFamily === 'tron' ? 'trc20' : 'erc20'))
        problems.push(`${a.id}: token kind does not match the chain family`);
      const address = a.contractAddress ?? '';
      const ok =
        chain.chainFamily === 'evm'
          ? /^0x[0-9a-f]{40}$/.test(address) // lower-case (GD-10 Q4)
          : /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(address); // base58
      if (!ok) problems.push(`${a.id}: contract address ${address} is not canonical`);
      if (!['USDT', 'USDC'].includes(a.symbol) || !a.isStablecoin)
        problems.push(`${a.id}: launch tokens are USDT/USDC stablecoins (charter §2.2; GD-82)`);
      if (a.verifiedVia.trim() === '') problems.push(`${a.id}: no verification record`);
    }
  }
  for (const c of chains) {
    if (assets.filter((a) => a.chainId === c.id && a.kind === 'native').length !== 1)
      problems.push(`${c.id}: exactly one native coin`);
  }
  const contracts = assets
    .filter((a) => a.contractAddress !== null)
    .map((a) => `${a.chainId}:${a.contractAddress ?? ''}`);
  if (new Set(contracts).size !== contracts.length) problems.push('a contract is listed twice');

  const scopes = new Set<string>();
  for (const p of policy) {
    const scope = `${p.chainId}:${p.assetId ?? '*'}`;
    if (scopes.has(scope)) problems.push(`policy ${scope}: repeated`);
    scopes.add(scope);
    if (p.dustFloorBaseUnits < 0n) problems.push(`policy ${scope}: dust floor`);
    if (p.minSweepUsdMinor < 0n) problems.push(`policy ${scope}: min sweep`);
    if (!Number.isInteger(p.feeCapRatioBps) || p.feeCapRatioBps < 0 || p.feeCapRatioBps > 10_000)
      problems.push(`policy ${scope}: fee cap`);
    if (p.assetId === null) {
      if (p.highValueTierUsdMinor === null || p.highValueTierUsdMinor <= 0n)
        problems.push(
          `policy ${scope}: the chain-wide row carries the high-value tier (GD-81 vii)`,
        );
    } else {
      const asset = assets.find((a) => a.id === p.assetId);
      if (asset?.chainId !== p.chainId) problems.push(`policy ${scope}: asset not on this chain`);
      if (p.highValueTierUsdMinor !== null)
        problems.push(`policy ${scope}: the tier lives on the chain-wide row only (GD-81 vii)`);
    }
  }
  for (const c of chains)
    if (!scopes.has(`${c.id}:*`)) problems.push(`policy: ${c.id} has no chain-wide row`);
  for (const a of assets.filter((x) => x.kind !== 'native'))
    if (!scopes.has(`${a.chainId}:${a.id}`))
      problems.push(`policy: token ${a.id} has no row of its own (GD-81 i)`);
  return problems;
}
