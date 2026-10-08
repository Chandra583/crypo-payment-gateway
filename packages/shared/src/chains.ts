/**
 * ChainKeys — the CR-02a set, one spelling across API, queues and DB
 * (RULES.md §3.8; charter §2.2).
 *
 * The public API speaks only the 7 mainnet slugs; under a `pk_test_` key the
 * environment resolves each to its testnet key (DESIGN II.2.3, RULES.md §5.9).
 * Testnet keys appear internally — queues (`chain.events.{chain_id}`), DB rows,
 * `chain_policy` — never on the public wire.
 */
export const MAINNET_CHAIN_KEYS = [
  'ethereum',
  'bsc',
  'polygon',
  'arbitrum',
  'optimism',
  'base',
  'tron',
] as const;

export const TESTNET_CHAIN_KEYS = [
  'ethereum-sepolia',
  'bsc-testnet',
  'polygon-amoy',
  'arbitrum-sepolia',
  'optimism-sepolia',
  'base-sepolia',
  'tron-nile',
] as const;

export const CHAIN_KEYS = [...MAINNET_CHAIN_KEYS, ...TESTNET_CHAIN_KEYS] as const;

export type MainnetChainKey = (typeof MAINNET_CHAIN_KEYS)[number];
export type TestnetChainKey = (typeof TESTNET_CHAIN_KEYS)[number];
export type ChainKey = MainnetChainKey | TestnetChainKey;

/** Sandbox resolution: the testnet each mainnet slug means under a test key (charter §2.2). */
export const TESTNET_OF: Readonly<Record<MainnetChainKey, TestnetChainKey>> = {
  ethereum: 'ethereum-sepolia',
  bsc: 'bsc-testnet',
  polygon: 'polygon-amoy',
  arbitrum: 'arbitrum-sepolia',
  optimism: 'optimism-sepolia',
  base: 'base-sepolia',
  tron: 'tron-nile',
};

/**
 * Chain family: which derivation plane (coin 60 vs 195, charter §2.3) and
 * which sweep path (TRON inserts `energy_provisioning`, charter §2.7) apply.
 */
export type ChainFamily = 'evm' | 'tron';

export const CHAIN_FAMILY: Readonly<Record<ChainKey, ChainFamily>> = {
  ethereum: 'evm',
  bsc: 'evm',
  polygon: 'evm',
  arbitrum: 'evm',
  optimism: 'evm',
  base: 'evm',
  tron: 'tron',
  'ethereum-sepolia': 'evm',
  'bsc-testnet': 'evm',
  'polygon-amoy': 'evm',
  'arbitrum-sepolia': 'evm',
  'optimism-sepolia': 'evm',
  'base-sepolia': 'evm',
  'tron-nile': 'tron',
};

export function isChainKey(value: string): value is ChainKey {
  return (CHAIN_KEYS as readonly string[]).includes(value);
}

export function isMainnetChainKey(value: string): value is MainnetChainKey {
  return (MAINNET_CHAIN_KEYS as readonly string[]).includes(value);
}

/** Resolves a public slug to the chain it denotes in the given mode. */
export function resolveChainKey(slug: MainnetChainKey, livemode: boolean): ChainKey {
  return livemode ? slug : TESTNET_OF[slug];
}
