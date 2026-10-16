/**
 * watcher-evm configuration (02-lld §2.1). One deployment per EVM chain
 * (charter §2.5); the chain comes from the environment.
 *
 * The Transfer topic0 is configuration, not source: it is the keccak-256 of
 * `Transfer(address,uint256)`'s full signature, and node:crypto has no keccak.
 * The viem adapter will derive it (P2.T3); until then it is injected (GD-91).
 */
import {
  CHAIN_FAMILY,
  TESTNET_OF,
  isChainKey,
  type ChainKey,
  type MainnetChainKey,
} from '@gateway/shared';

/** §2.1 default range sizes, in blocks. A testnet inherits its mainnet's. */
export const RANGE_DEFAULTS: Readonly<Record<Exclude<MainnetChainKey, 'tron'>, bigint>> = {
  ethereum: 500n,
  bsc: 1_000n,
  polygon: 1_000n,
  arbitrum: 2_000n,
  optimism: 2_000n,
  base: 2_000n,
};

/** §2.1: topic2 chunks of at most 200 addresses, and topic2 filtering up to 8 chunks. */
export const TOPIC_CHUNK_DEFAULT = 200;
export const TOPIC_CHUNKS_MAX = 8;
/** §2.3 / 04-lld §2.11: the reorg-detection ring holds the last 512 blocks. */
export const RING_SIZE = 512;
/** §2.7.2: the watch set is reloaded in full at least this often. */
export const WATCH_SET_RELOAD_MS = 60_000;

export interface WatcherConfig {
  readonly chain: ChainKey;
  readonly rangeDefault: bigint;
  readonly transferTopic0: string;
  readonly ringSize: number;
  readonly watchSetReloadMs: number;
}

export function rangeDefaultFor(chain: ChainKey): bigint {
  if (CHAIN_FAMILY[chain] !== 'evm') throw new RangeError(`${chain} is not an EVM chain`);
  const mainnet = (Object.keys(TESTNET_OF) as MainnetChainKey[]).find(
    (m) => m === chain || TESTNET_OF[m] === chain,
  );
  if (mainnet === undefined || mainnet === 'tron') throw new RangeError(`no range for ${chain}`);
  return RANGE_DEFAULTS[mainnet];
}

/** A topic hash: 0x and 32 bytes of lower-case hex. */
const TOPIC = /^0x[0-9a-f]{64}$/;

export function configFromEnv(env: Readonly<Record<string, string | undefined>>): WatcherConfig {
  const chain = env['WATCHER_CHAIN'] ?? '';
  if (!isChainKey(chain) || CHAIN_FAMILY[chain] !== 'evm') {
    throw new RangeError(`WATCHER_CHAIN must be an EVM ChainKey, got ${JSON.stringify(chain)}`);
  }
  const topic0 = (env['TRANSFER_TOPIC0'] ?? '').toLowerCase();
  if (!TOPIC.test(topic0)) throw new RangeError('TRANSFER_TOPIC0 must be 0x + 64 hex digits');
  return {
    chain,
    rangeDefault: rangeDefaultFor(chain),
    transferTopic0: topic0,
    ringSize: RING_SIZE,
    watchSetReloadMs: WATCH_SET_RELOAD_MS,
  };
}
