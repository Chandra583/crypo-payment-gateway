/**
 * The chain cursor (02-lld §2.3; 04-lld §2.11 `chain_cursors`) and its
 * invariants, which the database does not enforce: operator ruling 2026-10-16
 * on GD-77 (ii), "code only". Every write goes through `assertTransition`
 * first, so a violation throws and nothing commits (RULES.md §3.15, I-10):
 *   - finalized never decreases, and its hash never changes at a height;
 *   - finalized ≤ safe ≤ last_scanned (head is the vendor's, not stored);
 *   - an advance moves last_scanned forward; a reorg rewind moves it back to
 *     a fork point at or above finalized and leaves finalized alone.
 */

export interface BlockId {
  readonly number: bigint;
  readonly hash: string;
}

export interface Cursor {
  readonly lastScanned: BlockId;
  /** Null until a scan has observed `safe`. */
  readonly safe: bigint | null;
  readonly finalized: BlockId;
  /** The vendor the last range was scanned on (consistency guard). */
  readonly vendorPinned: string | null;
}

export class CursorInvariantViolated extends Error {
  readonly code = 'cursor_invariant_violated';
}

export type CursorMove = 'advance' | 'rewind';

/** Throws `CursorInvariantViolated` unless `next` is a legal successor of `prev`. */
export function assertTransition(prev: Cursor, next: Cursor, move: CursorMove): void {
  const fail = (why: string): never => {
    throw new CursorInvariantViolated(
      `${move}: ${why} (prev last=${prev.lastScanned.number} safe=${prev.safe} fin=${prev.finalized.number}; next last=${next.lastScanned.number} safe=${next.safe} fin=${next.finalized.number})`,
    );
  };
  assertShape(next);
  if (next.finalized.number < prev.finalized.number) fail('finalized moved backwards');
  if (
    next.finalized.number === prev.finalized.number &&
    next.finalized.hash !== prev.finalized.hash
  )
    fail('the finalized hash changed at the same height');
  if (move === 'advance') {
    if (next.lastScanned.number <= prev.lastScanned.number) fail('last_scanned did not advance');
  } else {
    if (next.lastScanned.number >= prev.lastScanned.number) fail('a rewind must move back');
    if (
      next.finalized.number !== prev.finalized.number ||
      next.finalized.hash !== prev.finalized.hash
    )
      fail('a rewind may not touch finalized');
  }
}

/** finalized ≤ safe ≤ last_scanned, non-negative heights, non-empty hashes. */
export function assertShape(c: Cursor): void {
  const fail = (why: string): never => {
    throw new CursorInvariantViolated(why);
  };
  if (c.finalized.number < 0n) fail('negative finalized');
  if (c.lastScanned.hash === '' || c.finalized.hash === '') fail('empty block hash');
  if (c.finalized.number > c.lastScanned.number) fail('finalized above last_scanned');
  if (c.safe !== null) {
    if (c.safe < c.finalized.number) fail('safe below finalized');
    if (c.safe > c.lastScanned.number) fail('safe above last_scanned');
  }
}
