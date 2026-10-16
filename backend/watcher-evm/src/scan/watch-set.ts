/**
 * The in-memory watch set (02-lld §2.7) and the chain's tracked tokens
 * (§2.1). EVM addresses are normalised to lower case at load (GD-87), so a
 * membership check is a plain map lookup on the adapter's lower-case output.
 *
 * One EVM address serves every EVM chain (charter §2.3), so the set is the
 * whole EVM plane and detection watches it on every chain: a wrong-chain
 * send is still observed; `confirmator` re-checks the payment's chain.
 */
import { isEvmAddress, normaliseEvmAddress } from '@gateway/chain-adapter';
import type { TrackedAssetRow, WatchRow } from '../db/store.js';

export interface WatchEntry {
  readonly addressId: string;
  readonly address: string;
  readonly paymentId: string | null;
  readonly paymentChain: string | null;
  readonly watchFromBlock: bigint | null;
}

export class WatchSet {
  private readonly byAddress: ReadonlyMap<string, WatchEntry>;
  /** Rows that could not be watched (an address that is not one): surfaced, never dropped silently. */
  readonly rejected: readonly { addressId: string; address: string }[];

  constructor(rows: readonly WatchRow[]) {
    const map = new Map<string, WatchEntry>();
    const rejected: { addressId: string; address: string }[] = [];
    for (const row of rows) {
      if (!isEvmAddress(row.address)) {
        rejected.push({ addressId: row.addressId, address: row.address });
        continue;
      }
      const address = normaliseEvmAddress(row.address);
      map.set(address, { ...row, address });
    }
    this.byAddress = map;
    this.rejected = rejected;
  }

  get size(): number {
    return this.byAddress.size;
  }

  get(address: string): WatchEntry | undefined {
    return this.byAddress.get(address);
  }

  /** Sorted, so topic2 chunks are deterministic. */
  addresses(): string[] {
    return [...this.byAddress.keys()].sort();
  }

  entries(): WatchEntry[] {
    return [...this.byAddress.values()];
  }
}

export interface TrackedAsset extends TrackedAssetRow {
  readonly contract: string;
}

export class TrackedAssets {
  private readonly byContract: ReadonlyMap<string, TrackedAsset>;

  constructor(rows: readonly TrackedAssetRow[]) {
    const map = new Map<string, TrackedAsset>();
    for (const row of rows) {
      // A catalog contract that is not an address is a catalog defect: refuse to start.
      const contract = normaliseEvmAddress(row.contract);
      map.set(contract, { ...row, contract });
    }
    this.byContract = map;
  }

  get(contract: string): TrackedAsset | undefined {
    return this.byContract.get(contract);
  }

  contracts(): string[] {
    return [...this.byContract.keys()].sort();
  }
}

/**
 * §2.1 topics[2] strategy: chunks of ≤ `chunkMax` addresses while the set fits
 * in `chunksMax` chunks; above that, one contract-only query (undefined) and
 * the local membership check does the filtering.
 */
export function topicChunks(
  addresses: readonly string[],
  chunkMax: number,
  chunksMax: number,
): (string[] | undefined)[] {
  if (!Number.isSafeInteger(chunkMax) || chunkMax < 1)
    throw new RangeError(`chunkMax must be a positive integer (${chunkMax})`);
  if (addresses.length === 0) return [];
  if (addresses.length > chunkMax * chunksMax) return [undefined];
  const out: string[][] = [];
  for (let i = 0; i < addresses.length; i += chunkMax) out.push(addresses.slice(i, i + chunkMax));
  return out;
}
