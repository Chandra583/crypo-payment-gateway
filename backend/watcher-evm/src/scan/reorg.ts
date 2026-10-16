/**
 * Reorg detection support (02-lld §4.4). A parent-hash mismatch at
 * last_scanned + 1 (or a vendor that disagrees at last_scanned) means the
 * blocks we recorded may be orphaned: walk the ring down to the deepest block
 * whose hash the vendor still agrees with. Reaching finalized without a match,
 * or a gap in the ring, is the catastrophic path: the chain halts.
 */
import type { BlockRef } from '@gateway/chain-adapter';
import type { BlockId } from '../cursor.js';
import type { RingBlock } from '../db/store.js';

/** The catastrophic path (§4.4): finalized divergence, a fork below finalized, an exhausted ring. */
export class ChainHalted extends Error {
  readonly code = 'chain_halted';
}

/** The vendor's answers within one range contradict each other: commit nothing, rescan. */
export class RangeInconsistent extends Error {
  readonly code = 'range_inconsistent';
}

export async function findForkPoint(
  vendorBlock: (n: bigint) => Promise<BlockRef>,
  ringBlock: (n: bigint) => Promise<RingBlock | undefined>,
  from: bigint,
  finalized: BlockId,
): Promise<RingBlock> {
  if (from < finalized.number)
    throw new ChainHalted(`walk starts at ${from}, below finalized ${finalized.number}`);
  for (let k = from; k >= finalized.number; k -= 1n) {
    const mine = await ringBlock(k);
    if (mine === undefined) throw new ChainHalted(`the reorg ring has no block ${k}`);
    if (k === finalized.number && mine.hash !== finalized.hash)
      throw new ChainHalted(`the ring and the cursor disagree about finalized block ${k}`);
    const theirs = await vendorBlock(k);
    if (theirs.number !== k)
      throw new RangeInconsistent(`asked for block ${k}, got ${theirs.number}`);
    if (theirs.hash === mine.hash) {
      // Agreeing at the very block the caller saw disagree is an inconsistent
      // answer, not a fork: rescan rather than rewind nothing (verifier V7).
      if (k === from)
        throw new RangeInconsistent(`the vendor agrees at block ${k}: no fork to walk to`);
      return mine;
    }
  }
  throw new ChainHalted(
    `fork below finalized ${finalized.number}: the vendor disagrees with the finalized block`,
  );
}
