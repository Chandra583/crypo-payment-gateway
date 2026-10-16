import { describe, expect, it } from 'vitest';
import { FakeChain } from './fake-chain.js';
import { addressMaker, standardFixture } from './fixtures.js';

describe('FakeChain', () => {
  it('is deterministic: the same script gives the same hashes', () => {
    const a = standardFixture('base-sepolia');
    const b = standardFixture('base-sepolia');
    expect(a.fake.block(a.fake.head)?.ref).toEqual(b.fake.block(b.fake.head)?.ref);
    expect(a.knownIncludedTx).toBe(b.knownIncludedTx);
  });

  it('links blocks by parent hash and assigns block-level log indexes', () => {
    const { fake } = standardFixture('ethereum-sepolia');
    for (let n = 1n; n <= fake.head; n += 1n) {
      expect(fake.block(n)?.ref.parentHash).toBe(fake.block(n - 1n)?.ref.hash);
    }
    expect(fake.transferLogs(2n, 2n).map((l) => l.logIndex)).toEqual([0, 1, 2]);
  });

  it('a clone diverges independently', () => {
    const { fake } = standardFixture('base-sepolia');
    const copy = fake.clone('other');
    copy.mine(3);
    expect(copy.head).toBe(fake.head + 3n);
    fake.mine();
    expect(copy.block(fake.head)?.ref.hash).not.toBe(fake.block(fake.head)?.ref.hash);
  });

  it('blocks and refs are frozen, so a clone can share them safely', () => {
    const { fake } = standardFixture('base-sepolia');
    const ref = fake.block(1n)?.ref;
    expect(Object.isFrozen(ref)).toBe(true);
    expect(() => {
      (ref as { hash: string }).hash = 'tampered';
    }).toThrow(TypeError);
  });

  it('refuses a reorg at or below finalized unless marked unsafe', () => {
    const { fake } = standardFixture('tron-nile');
    const depth = Number(fake.head - fake.finalized) + 1;
    expect(() => fake.reorg(depth)).toThrow(/below finalized/);
    expect(() => fake.reorg(depth, { unsafeBelowFinalized: true })).not.toThrow();
  });

  it('safe and finalized only move forward and stay ordered', () => {
    const { fake } = standardFixture('base-sepolia');
    expect(() => fake.setFinalized(fake.finalized - 1n)).toThrow(/backwards/);
    expect(() => fake.setSafe(fake.safe - 1n)).toThrow(/backwards/);
    expect(() => fake.setFinalized(fake.safe + 1n)).toThrow(/pass safe/);
    expect(() => fake.setSafe(fake.head + 1n)).toThrow(/pass head/);
  });

  it('balances follow the canonical branch, fees included, and an unfunded transfer fails', () => {
    const next = addressMaker('base-sepolia', 'balances');
    const [rich, poor, to] = [next(), next(), next()];
    const fake = new FakeChain({
      chain: 'base-sepolia',
      numericChainId: 84532n,
      genesis: { native: { [rich]: 10n ** 18n } },
    });
    const ok = fake.submitNative({ from: rich, to, amount: 1_000n });
    const broke = fake.submitNative({ from: poor, to, amount: 1n });
    fake.mine();
    expect(fake.txStatus(ok)).toMatchObject({ state: 'included', success: true });
    expect(fake.txStatus(broke)).toMatchObject({
      state: 'included',
      success: false,
      feePaidBaseUnits: '0',
    });
    expect(fake.nativeBalance(to, fake.head)).toBe(1_000n);
    const fee = BigInt(
      fake.txStatus(ok).state === 'included'
        ? (fake.txStatus(ok) as { feePaidBaseUnits: string }).feePaidBaseUnits
        : '0',
    );
    expect(fake.nativeBalance(rich, fake.head)).toBe(10n ** 18n - 1_000n - fee);
    fake.reorg(1, { drop: [ok] });
    expect(fake.nativeBalance(to, fake.head)).toBe(0n);
    expect(fake.txStatus(ok)).toEqual({ state: 'dropped' });
  });
});
