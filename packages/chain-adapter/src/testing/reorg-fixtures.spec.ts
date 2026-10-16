import { describe, expect, it } from 'vitest';
import {
  finalizedDivergencePair,
  reorgAtDepth,
  reorgDroppingTx,
  reorgReincludingAtNewIndex,
} from './reorg-fixtures.js';

describe('reorg fixtures (RULES.md §8.7)', () => {
  it('reorgAtDepth: same heights, new hashes, orphans re-included', () => {
    const r = reorgAtDepth('base-sepolia', 3);
    expect(r.after.map((b) => b.number)).toEqual(r.before.map((b) => b.number));
    r.after.forEach((b, i) => expect(b.hash).not.toBe(r.before[i]?.hash));
    expect(r.orphanedTxs).toHaveLength(3);
    for (const tx of r.orphanedTxs) expect(r.fixture.fake.txStatus(tx).state).toBe('included');
  });

  it('reorgDroppingTx: the transfer is gone and reported dropped', () => {
    const r = reorgDroppingTx('tron-nile');
    expect(r.fixture.fake.txStatus(r.droppedTx)).toEqual({ state: 'dropped' });
    const logs = r.fixture.fake.transferLogs(r.forkPoint + 1n, r.fixture.fake.head);
    expect(logs.some((l) => l.txHash === r.droppedTx)).toBe(false);
  });

  it('reorgReincludingAtNewIndex: same height, new block hash and log index', () => {
    const r = reorgReincludingAtNewIndex('base-sepolia');
    const logs = r.fixture.fake.transferLogs(r.fixture.fake.head, r.fixture.fake.head);
    const moved = logs.find((l) => l.txHash === r.movedTx);
    expect(moved?.logIndex).toBe(1);
    expect(moved?.block.hash).not.toBe(r.before[0]?.hash);
  });

  it('finalizedDivergencePair: same finalized height, different hashes', () => {
    const { a, b, finalized } = finalizedDivergencePair('ethereum-sepolia');
    expect(a.finalized).toBe(finalized);
    expect(b.finalized).toBe(finalized);
    expect(a.block(finalized)?.ref.hash).not.toBe(b.block(finalized)?.ref.hash);
  });
});
