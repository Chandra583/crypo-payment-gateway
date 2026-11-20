/**
 * The durable chain-freeze decision (GD-95, 02-lld §4.4; I-3, I-10).
 *
 * A pure function of durable Postgres facts — the cursor's `status`
 * (`chain_cursors`, migration 009) and `finalized_number`, the chain's
 * latest `reorg_detected` outbox row, and the reorg ring's oldest surviving
 * block. The confirmator calls it under the cursor's row lock; the verdict
 * decides whether the chain's tick may move payments forward at all:
 *
 *   - a fork at or **below** the finalized cursor is catastrophic: the
 *     confirmed frontier (I-3) can no longer be trusted, so the chain is
 *     frozen — no `confirmed` transitions, no sweep intake (P3), P1 page,
 *     resume only by the LLD-E runbook with two distinct human acks
 *     (`clearFreeze`, 02-lld §4.4);
 *   - a reorg whose fork point the ring cannot cover (the ring was trimmed or
 *     rewound past it) is unverifiable, and unverifiable is treated the
 *     same: fail frozen, never guess;
 *   - the watcher's in-memory halt latch is mirrored durably as
 *     `status = 'halted'` (its fast path, commit ④): the confirmator skips
 *     the chain while it lasts, and the watcher's next successful scan
 *     returns it to `active` — but a `vendor_divergence` halt at the
 *     finalized frontier is catastrophic and is promoted to `frozen`.
 *
 * `frozen` is the only status `clearFreeze` acts on; it never auto-clears.
 */

export interface FreezeFacts {
  /** `chain_cursors.status` (009). */
  readonly status: 'active' | 'halted' | 'frozen';
  /** `chain_cursors.halt_reason` — the watcher's halt detail, or the resume record. */
  readonly haltReason: string | null;
  /** `chain_cursors.finalized_number` (monotonic, I-10). */
  readonly finalized: bigint;
  /** The chain's latest `reorg_detected` row, or null when none is live. */
  readonly reorg: { readonly eventId: string; readonly forkNumber: bigint | null } | null;
  /** The ring's oldest surviving block (`MIN(chain_recent_blocks.number)`); null when the ring is empty. */
  readonly ringOldest: bigint | null;
}

export type FreezeVerdict =
  /** Nothing froze the chain: payment evaluation may proceed. */
  | { readonly kind: 'proceed' }
  /** The chain is stopped and no payment may move this tick. */
  | { readonly kind: 'skip'; readonly reason: 'frozen' | 'halted' }
  /** The chain is `active` (or `halted`) but the facts are catastrophic: promote to `frozen` (the caller writes it in its transaction). */
  | { readonly kind: 'promote'; readonly reason: string };

/** The watcher's durable mirror of a pool divergence at the finalized frontier (chain-adapter pool freeze). */
export const DIVERGENCE_HALT_REASON = 'vendor_divergence';

export function categorizeFreeze(f: FreezeFacts): FreezeVerdict {
  if (f.status === 'frozen') return { kind: 'skip', reason: 'frozen' };

  if (f.reorg !== null) {
    const fork = f.reorg.forkNumber;
    // A fork at or below the finalized frontier can reorg confirmed blocks
    // (02-lld §4.4; I-3: confirmed never reverts, so this must freeze rather
    // than heal).
    if (fork !== null && fork <= f.finalized)
      return { kind: 'promote', reason: `frozen:fork_below_finalized ${f.reorg.eventId}` };
    // A fork the ring cannot cover (or a reorg row we cannot parse) is
    // unverifiable: the rewind depth is unknown, so fail frozen.
    if (fork === null || f.ringOldest === null || fork < f.ringOldest)
      return { kind: 'promote', reason: `frozen:ring_gap ${f.reorg.eventId}` };
  }

  if (f.status === 'halted') {
    if (f.haltReason === DIVERGENCE_HALT_REASON)
      // A vendor divergence at the finalized frontier is the same catastrophe
      // as a sub-finalized fork: the two-vendor consistency guard froze the
      // pool in-memory; make it durable.
      return { kind: 'promote', reason: 'frozen:vendor_divergence' };
    return { kind: 'skip', reason: 'halted' };
  }

  return { kind: 'proceed' };
}
