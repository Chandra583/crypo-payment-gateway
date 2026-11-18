/**
 * categorizeFreeze (GD-95): the decision table, DB-free. The invariants under
 * test are I-3 (confirmed never reverts, so a fork at/below finalized must
 * freeze, not heal), I-10 (monotonic finalized; a fork above it is a normal
 * reorg the outbox recompute already handles), and the fail-closed rule that
 * an unverifiable rewind (ring gap) is treated as catastrophic.
 */
import { describe, expect, it } from 'vitest';
import {
  categorizeFreeze,
  DIVERGENCE_HALT_REASON,
  type FreezeFacts,
  type FreezeVerdict,
} from './freeze.js';

const base: FreezeFacts = {
  status: 'active',
  haltReason: null,
  finalized: 100n,
  reorg: null,
  ringOldest: 50n,
};

const v = (f: Partial<FreezeFacts>): FreezeVerdict => categorizeFreeze({ ...base, ...f });

describe('categorizeFreeze', () => {
  it('proceeds on a healthy chain', () => {
    expect(v({})).toEqual({ kind: 'proceed' });
  });

  it('a reorg already recorded as frozen is a skip, never re-decided', () => {
    expect(v({ status: 'frozen' })).toEqual({ kind: 'skip', reason: 'frozen' });
    // Even with a benign reorg above finalized — the status is the gate.
    expect(v({ status: 'frozen', reorg: { eventId: 'evt_x', forkNumber: 200n } })).toEqual({
      kind: 'skip',
      reason: 'frozen',
    });
  });

  it('a fork at the finalized frontier is catastrophic (promote to frozen)', () => {
    expect(v({ reorg: { eventId: 'evt_x', forkNumber: 100n } })).toEqual({
      kind: 'promote',
      reason: 'frozen:fork_below_finalized evt_x',
    });
  });

  it('a fork below finalized is catastrophic', () => {
    expect(v({ reorg: { eventId: 'evt_x', forkNumber: 99n } })).toEqual({
      kind: 'promote',
      reason: 'frozen:fork_below_finalized evt_x',
    });
  });

  it('a fork above finalized, the ring can cover: normal reorg, proceed', () => {
    // ring oldest 50, fork 120 (above finalized 100) -> the ring holds the fork.
    expect(v({ reorg: { eventId: 'evt_x', forkNumber: 120n } })).toEqual({ kind: 'proceed' });
  });

  it('a fork the ring cannot cover (trimmed past it) is a ring gap: frozen', () => {
    // ring oldest 130 but the fork point is 120 — the rewind depth is unknown.
    expect(v({ ringOldest: 130n, reorg: { eventId: 'evt_x', forkNumber: 120n } })).toEqual({
      kind: 'promote',
      reason: 'frozen:ring_gap evt_x',
    });
  });

  it('an empty ring with any reorg is unverifiable: frozen', () => {
    expect(v({ ringOldest: null, reorg: { eventId: 'evt_x', forkNumber: 120n } })).toEqual({
      kind: 'promote',
      reason: 'frozen:ring_gap evt_x',
    });
  });

  it('a reorg row with an unparseable fork number is unverifiable: frozen', () => {
    expect(v({ reorg: { eventId: 'evt_x', forkNumber: null } })).toEqual({
      kind: 'promote',
      reason: 'frozen:ring_gap evt_x',
    });
  });

  it('a watcher halt (non-divergence) is a skip, not a promote', () => {
    expect(v({ status: 'halted', haltReason: 'vendor behind' })).toEqual({
      kind: 'skip',
      reason: 'halted',
    });
  });

  it('a vendor-divergence halt at the frontier is catastrophic: promote', () => {
    expect(v({ status: 'halted', haltReason: DIVERGENCE_HALT_REASON })).toEqual({
      kind: 'promote',
      reason: 'frozen:vendor_divergence',
    });
  });
});
