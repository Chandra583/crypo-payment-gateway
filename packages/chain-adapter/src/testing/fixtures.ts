/**
 * Ready-made fake chains for tests: a funded holder, token transfers in known
 * blocks (several per block, so log indexes matter), and a finalized range.
 * Addresses are generated deterministically per chain.
 */
import type { ChainKey } from '@gateway/shared';
import { CHAIN_FAMILY } from '@gateway/shared';
import { tronHexToBase58 } from '../tron-address.js';
import { FakeChain } from './fake-chain.js';
import { Prng } from './prng.js';

export const FAKE_NUMERIC_CHAIN_ID: Readonly<Record<ChainKey, bigint>> = {
  ethereum: 1n,
  bsc: 56n,
  polygon: 137n,
  arbitrum: 42161n,
  optimism: 10n,
  base: 8453n,
  tron: 728126428n,
  'ethereum-sepolia': 11155111n,
  'bsc-testnet': 97n,
  'polygon-amoy': 80002n,
  'arbitrum-sepolia': 421614n,
  'optimism-sepolia': 11155420n,
  'base-sepolia': 84532n,
  'tron-nile': 3448148188n,
};

/** A deterministic address generator in the chain's format. */
export function addressMaker(chain: ChainKey, label = 'addresses'): () => string {
  const prng = new Prng(`${chain}:${label}`);
  return CHAIN_FAMILY[chain] === 'evm'
    ? () => `0x${prng.hex(20)}`
    : () => tronHexToBase58(prng.hex(20));
}

export interface StandardFixture {
  fake: FakeChain;
  contracts: string[];
  holder: string;
  recipients: string[];
  /** Blocks with logs at both ends and in the middle, all at or below finalized. */
  stableRange: { from: bigint; to: bigint };
  /** A token transfer included in the stable range. */
  knownIncludedTx: string;
}

/**
 * Blocks 1–3 carry token transfers of two contracts (three in block 2) and a native transfer;
 * 20 more blocks are mined, then safe = head − 2 and finalized = head − 5.
 */
export function standardFixture(chain: ChainKey, salt = 'main'): StandardFixture {
  const next = addressMaker(chain);
  const contract = next();
  const otherContract = next();
  const holder = next();
  const r1 = next();
  const r2 = next();
  const fake = new FakeChain({
    chain,
    numericChainId: FAKE_NUMERIC_CHAIN_ID[chain],
    branchSalt: salt,
    genesis: {
      native: { [holder]: 10n ** 24n },
      tokens: { [contract]: { [holder]: 10n ** 12n }, [otherContract]: { [holder]: 10n ** 12n } },
    },
  });
  const first = fake.submitTokenTransfer({ contract, from: holder, to: r1, amount: 100n });
  fake.submitNative({ from: holder, to: r2, amount: 5n });
  fake.mine();
  fake.submitTokenTransfer({ contract, from: holder, to: r2, amount: 200n });
  fake.submitTokenTransfer({ contract, from: holder, to: r1, amount: 300n });
  // A second token in the range, so contract filters have something to exclude.
  fake.submitTokenTransfer({ contract: otherContract, from: holder, to: r2, amount: 50n });
  fake.mine();
  fake.submitTokenTransfer({ contract, from: holder, to: r1, amount: 400n });
  fake.mine();
  fake.mine(20);
  fake.setSafe(fake.head - 2n);
  fake.setFinalized(fake.head - 5n);
  return {
    fake,
    contracts: [fake.addr(contract), fake.addr(otherContract)],
    holder: fake.addr(holder),
    recipients: [fake.addr(r1), fake.addr(r2)],
    stableRange: { from: 1n, to: 3n },
    knownIncludedTx: first,
  };
}
