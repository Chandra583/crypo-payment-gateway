/**
 * Chain-simulation reorg fixtures (RULES.md §8.7; 02-lld §4.4), for the
 * watcher and confirmator tests that come with Phase 2.
 */
import type { ChainKey } from '@gateway/shared';
import type { BlockRef } from '../types.js';
import { FakeChain } from './fake-chain.js';
import { standardFixture, type StandardFixture } from './fixtures.js';

export interface ReorgFixture {
  fixture: StandardFixture;
  /** The replaced blocks, before the reorg. */
  before: BlockRef[];
  /** The new blocks at the same heights. */
  after: BlockRef[];
  forkPoint: bigint;
  orphanedTxs: string[];
}

function topBlocks(fake: FakeChain, depth: number): BlockRef[] {
  const out: BlockRef[] = [];
  for (let n = fake.head - BigInt(depth) + 1n; n <= fake.head; n += 1n) {
    const b = fake.block(n);
    if (b !== undefined) out.push(b.ref);
  }
  return out;
}

/** A transfer in each of the top `depth` blocks, then a reorg replacing them. */
export function reorgAtDepth(chain: ChainKey, depth: number): ReorgFixture {
  const fixture = standardFixture(chain);
  const { fake, contracts, holder, recipients } = fixture;
  const [contract] = contracts;
  const [to] = recipients;
  if (contract === undefined || to === undefined)
    throw new Error('fixture without contract or recipient');
  for (let i = 0; i < depth; i += 1) {
    fake.submitTokenTransfer({ contract, from: holder, to, amount: BigInt(1_000 + i) });
    fake.mine();
  }
  const before = topBlocks(fake, depth);
  const { forkPoint, orphaned } = fake.reorg(depth);
  return { fixture, before, after: topBlocks(fake, depth), forkPoint, orphanedTxs: orphaned };
}

/** A transfer included at head, then a depth-1 reorg that drops it for good. */
export function reorgDroppingTx(chain: ChainKey): ReorgFixture & { droppedTx: string } {
  const fixture = standardFixture(chain);
  const { fake, contracts, holder, recipients } = fixture;
  const [contract] = contracts;
  const [to] = recipients;
  if (contract === undefined || to === undefined)
    throw new Error('fixture without contract or recipient');
  const droppedTx = fake.submitTokenTransfer({ contract, from: holder, to, amount: 777n });
  fake.mine();
  const before = topBlocks(fake, 1);
  const { forkPoint, orphaned } = fake.reorg(1, { drop: [droppedTx] });
  return {
    fixture,
    before,
    after: topBlocks(fake, 1),
    forkPoint,
    orphanedTxs: orphaned,
    droppedTx,
  };
}

/** A transfer re-included after a reorg at a new block and a new log index. */
export function reorgReincludingAtNewIndex(chain: ChainKey): ReorgFixture & { movedTx: string } {
  const fixture = standardFixture(chain);
  const { fake, contracts, holder, recipients } = fixture;
  const [contract] = contracts;
  const [to, other] = recipients;
  if (contract === undefined || to === undefined || other === undefined)
    throw new Error('incomplete fixture');
  const movedTx = fake.submitTokenTransfer({ contract, from: holder, to, amount: 888n });
  fake.mine();
  const before = topBlocks(fake, 1);
  // A newer transfer waits in the mempool; the orphan goes after it.
  fake.submitTokenTransfer({ contract, from: holder, to: other, amount: 999n });
  const { forkPoint, orphaned } = fake.reorg(1, { orphansLast: true });
  return { fixture, before, after: topBlocks(fake, 1), forkPoint, orphanedTxs: orphaned, movedTx };
}

/**
 * Two "vendors" that disagree about an already-finalized block: the second is
 * a clone forked below finalized (only fixtures may do that).
 */
export function finalizedDivergencePair(chain: ChainKey): {
  a: FakeChain;
  b: FakeChain;
  finalized: bigint;
} {
  const { fake: a } = standardFixture(chain);
  const finalized = a.finalized;
  const b = a.clone('divergent');
  const depth = Number(b.head - finalized) + 1;
  b.reorg(depth, { unsafeBelowFinalized: true, salt: 'divergent-branch' });
  b.setSafe(b.head - 2n);
  return { a, b, finalized };
}
