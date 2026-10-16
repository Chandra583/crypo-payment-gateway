/**
 * The pool's guards (02-lld §1.3), with two fake vendors and a shared clock:
 * chain-id checks, a scan pinned to one vendor, a failover mid-scan aborting
 * the range, the anchor check (same hash / behind / reorg / finalized
 * divergence → freeze), budgets and health.
 */
import { describe, expect, it } from 'vitest';
import type { FakeChain } from '../testing/fake-chain.js';
import { FakeChainAdapter, FAKE_TRANSFER_TOPIC0 } from '../testing/fake-adapter.js';
import { FAKE_NUMERIC_CHAIN_ID, standardFixture } from '../testing/fixtures.js';
import { ManualClock } from '../testing/manual-clock.js';
import { finalizedDivergencePair } from '../testing/reorg-fixtures.js';
import type { FinalityTag } from '../types.js';
import { DEFAULT_SHARES_BP } from './budget.js';
import { createProviderPool, type ScanCursor } from './pool.js';

const CHAIN = 'base-sepolia' as const;

function setup(
  primaryChain: FakeChain,
  secondaryChain: FakeChain,
  options: { cuPerDay?: bigint } = {},
) {
  const clock = new ManualClock(0);
  const a = new FakeChainAdapter(primaryChain, { vendorId: 'a', clock });
  const b = new FakeChainAdapter(secondaryChain, { vendorId: 'b', clock });
  const make = () =>
    createProviderPool({
      chain: primaryChain.chain,
      expectedChainId: FAKE_NUMERIC_CHAIN_ID[primaryChain.chain],
      primary: { vendorId: 'a', weight: 1, adapter: a },
      secondary: { vendorId: 'b', weight: 1, adapter: b },
      clock,
      budget: {
        cuPerSecond: 10n ** 9n,
        cuPerDay: options.cuPerDay ?? 10n ** 12n,
        sharesBp: DEFAULT_SHARES_BP,
      },
      costOf: () => 1n,
    });
  return { clock, a, b, make };
}

function cursorOf(chain: FakeChain, lastScanned: bigint, vendorPinned: string | null): ScanCursor {
  return {
    lastScanned: { number: lastScanned, hash: chain.block(lastScanned)?.ref.hash ?? '' },
    finalized: { number: chain.finalized, hash: chain.block(chain.finalized)?.ref.hash ?? '' },
    vendorPinned,
  };
}

/** Makes the primary unhealthy and the secondary healthy through head polling. */
async function degradePrimary(
  a: FakeChainAdapter,
  pool: Awaited<ReturnType<ReturnType<typeof setup>['make']>>,
) {
  a.faults.failNext(20, 'rateLimit', 'getBlockRef').setLatencyMs(4_000);
  for (let i = 0; i < 10; i += 1) await pool.pollHeads();
  a.faults.clear();
}

describe('ProviderPool (02-lld §1.3)', () => {
  it('refuses a vendor reporting another chain id, or serving another chain', async () => {
    const { fake } = standardFixture(CHAIN);
    const clock = new ManualClock(0);
    const good = new FakeChainAdapter(fake, { vendorId: 'a', clock });
    const wrongId = new FakeChainAdapter(fake.clone(), {
      vendorId: 'b',
      clock,
      chainIdOverride: 1n,
    });
    const base = {
      chain: CHAIN,
      expectedChainId: FAKE_NUMERIC_CHAIN_ID[CHAIN],
      clock,
      budget: { cuPerSecond: 10n ** 9n, cuPerDay: 10n ** 12n, sharesBp: DEFAULT_SHARES_BP },
      costOf: () => 1n,
    };
    await expect(
      createProviderPool({
        ...base,
        primary: { vendorId: 'a', weight: 1, adapter: good },
        secondary: { vendorId: 'b', weight: 1, adapter: wrongId },
      }),
    ).rejects.toMatchObject({ code: 'chain_id_mismatch' });
    const otherChain = new FakeChainAdapter(standardFixture('tron-nile').fake, {
      vendorId: 'b',
      clock,
    });
    await expect(
      createProviderPool({
        ...base,
        primary: { vendorId: 'a', weight: 1, adapter: good },
        secondary: { vendorId: 'b', weight: 1, adapter: otherChain },
      }),
    ).rejects.toMatchObject({ code: 'chain_id_mismatch' });
  });

  it('a scan runs entirely on one vendor and returns which one', async () => {
    const { fake } = standardFixture(CHAIN);
    const { a, b, make } = setup(fake, fake.clone());
    const pool = await make();
    const { vendorId, result } = await pool.scanRange(cursorOf(fake, 3n, null), async (s) => {
      await s.getBlockRef(4n);
      return s.getLogsRange({
        fromBlock: 1n,
        toBlock: 3n,
        contracts: standardFixture(CHAIN).contracts,
        topic0: FAKE_TRANSFER_TOPIC0,
      });
    });
    expect(vendorId).toBe('a');
    expect(result.length).toBeGreaterThan(0);
    expect(a.calls.get('getLogsRange')).toBe(1);
    expect(b.calls.get('getLogsRange') ?? 0).toBe(0);
  });

  it('a failover during a scan aborts the whole range', async () => {
    const { fake } = standardFixture(CHAIN);
    const { a, make } = setup(fake, fake.clone());
    const pool = await make();
    const scan = pool.scanRange(cursorOf(fake, 3n, null), async (s) => {
      await s.getBlockRef(4n);
      await degradePrimary(a, pool);
      expect(pool.tick()).toBe(true); // fails over to b
      return s.getBlockRef(5n); // the pinned vendor's session is now stale
    });
    await expect(scan).rejects.toMatchObject({ code: 'range_aborted' });
    expect(pool.activeVendorId).toBe('b');
  });

  it('switching vendors: the same hash at last_scanned lets the scan proceed', async () => {
    const { fake } = standardFixture(CHAIN);
    const { make } = setup(fake, fake.clone());
    const pool = await make();
    const { vendorId } = await pool.scanRange(cursorOf(fake, 10n, 'b'), (s) => s.getBlockRef(11n));
    expect(vendorId).toBe('a');
  });

  it('the new vendor behind last_scanned: VendorBehind (retry later)', async () => {
    const { fake } = standardFixture(CHAIN);
    const { a, make } = setup(fake, fake.clone());
    const pool = await make();
    a.faults.setHeadLag(5n);
    await expect(
      pool.scanRange(cursorOf(fake, fake.head - 1n, 'b'), (sess) => sess.getBlockRef(1n)),
    ).rejects.toMatchObject({
      code: 'vendor_behind',
    });
  });

  it('a different hash above finalized: ReorgSuspected, with both hashes', async () => {
    const { fake: original } = standardFixture(CHAIN);
    const reorged = original.clone('vendor-a');
    reorged.reorg(2);
    const { make } = setup(reorged, original);
    const pool = await make();
    const cursor = cursorOf(original, original.head, 'b');
    await expect(pool.scanRange(cursor, (sess) => sess.getBlockRef(1n))).rejects.toMatchObject({
      code: 'reorg_suspected',
      blockNumber: original.head,
      expectedHash: cursor.lastScanned.hash,
    });
    expect(pool.frozen).toBe(false);
  });

  it('vendors disagreeing about a finalized hash: VendorDivergence, then frozen until two people unfreeze', async () => {
    const { a: chainA, b: chainB } = finalizedDivergencePair(CHAIN);
    const { make } = setup(chainB, chainA);
    const pool = await make();
    const cursor = cursorOf(chainA, chainA.head, 'b');
    await expect(pool.scanRange(cursor, (sess) => sess.getBlockRef(1n))).rejects.toMatchObject({
      code: 'vendor_divergence',
    });
    expect(pool.frozen).toBe(true);
    await expect(pool.scanRange(cursor, (sess) => sess.getBlockRef(1n))).rejects.toMatchObject({
      code: 'chain_frozen',
    });
    expect(() => pool.unfreeze({ ackedBy: ['ops-1', 'ops-1'] })).toThrow(RangeError);
    // One person under two spellings is still one person (verifier V4).
    expect(() => pool.unfreeze({ ackedBy: ['alice', 'Alice'] })).toThrow(RangeError);
    expect(() => pool.unfreeze({ ackedBy: ['alice', 'ali\u200bce'] })).toThrow(RangeError);
    expect(() => pool.unfreeze({ ackedBy: ['alice', 'ａｌｉｃｅ', '  '] })).toThrow(RangeError);
    pool.unfreeze({ ackedBy: ['ops-1', 'ops-2'] });
    expect(pool.frozen).toBe(false);
  });

  it('health: errors and 429s drop a vendor’s score and trigger failover', async () => {
    const { fake } = standardFixture(CHAIN);
    const { a, make } = setup(fake, fake.clone());
    const pool = await make();
    await degradePrimary(a, pool);
    expect(pool.healthOf('a') ?? 1).toBeLessThan(0.5);
    expect(pool.healthOf('b') ?? 0).toBeGreaterThanOrEqual(0.7);
    expect(pool.tick()).toBe(true);
    expect(pool.activeVendorId).toBe('b');
    expect(pool.epoch).toBe(1);
  });

  it('budget: metered calls are charged; tx status survives an exhausted detection share', async () => {
    const { fake, knownIncludedTx } = standardFixture(CHAIN);
    const { make } = setup(fake, fake.clone(), { cuPerDay: 100n }); // detection share = 70 CU
    const pool = await make();
    const adapter = pool.use('detection');
    for (let i = 0; i < 67; i += 1) await adapter.getBlockRef('latest');
    await expect(adapter.getBlockRef('latest')).rejects.toMatchObject({ code: 'budget_exhausted' });
    await expect(adapter.getTxStatus(knownIncludedTx)).resolves.toMatchObject({
      state: 'included',
    });
  });

  it('a dead primary failing fast (no latency) still fails over (verifier V1)', async () => {
    const { fake } = standardFixture(CHAIN);
    const { a, make } = setup(fake, fake.clone());
    const pool = await make();
    a.faults.failNext(20, 'error', 'getBlockRef');
    for (let i = 0; i < 5; i += 1) await pool.pollHeads();
    expect(pool.healthOf('a')).toBe(0);
    expect(pool.tick()).toBe(true);
    expect(pool.activeVendorId).toBe('b');
  });

  it('a cursor with no recorded vendor is anchor-checked too (verifier V3)', async () => {
    const { fake: original } = standardFixture(CHAIN);
    const reorged = original.clone('vendor-a');
    reorged.reorg(2);
    const { make } = setup(reorged, original);
    const pool = await make();
    await expect(
      pool.scanRange(cursorOf(original, original.head, null), (sess) => sess.getBlockRef(1n)),
    ).rejects.toMatchObject({
      code: 'reorg_suspected',
    });
  });

  it('a call in flight across a failover is not usable (verifier V2)', async () => {
    const { fake } = standardFixture(CHAIN);
    const { a, make } = setup(fake, fake.clone());
    const pool = await make();
    const scan = pool.scanRange(cursorOf(fake, 3n, 'a'), async (sess) => {
      const inFlight = sess.getBlockRef(4n);
      await degradePrimary(a, pool);
      pool.tick(); // fails over while the call is pending
      return inFlight;
    });
    await expect(scan).rejects.toMatchObject({ code: 'range_aborted' });
  });

  it('a failover during the anchor check: the divergence check still asks the other vendor (verifier V6)', async () => {
    // Cursor recorded on b (the base chain). a has a different block at last_scanned but the same
    // finalized block; b's twin disagrees about finalized. The failover lands mid-check.
    const { fake: base } = standardFixture(CHAIN);
    const chainA = base.clone('vendor-a');
    chainA.reorg(2);
    const divergent = base.clone('vendor-b');
    divergent.reorg(Number(divergent.head - divergent.finalized) + 1, {
      unsafeBelowFinalized: true,
      salt: 'b-fork',
    });
    divergent.setSafe(divergent.head - 2n);
    const clock = new ManualClock(0);
    const b = new FakeChainAdapter(divergent, { vendorId: 'b', clock });
    const holder: { pool?: Awaited<ReturnType<typeof createProviderPool>> } = {};
    let fired = false;
    class HookedAdapter extends FakeChainAdapter {
      override async getBlockRef(at: FinalityTag | bigint) {
        const ref = await super.getBlockRef(at);
        if (!fired && typeof at === 'bigint' && holder.pool !== undefined) {
          const pool = holder.pool;
          fired = true;
          // Degrade a and fail over to b in the middle of the check.
          for (let i = 0; i < 10; i += 1)
            (
              pool as unknown as { slots: { primary: { health: { record(x: object): void } } } }
            ).slots.primary.health.record({ ok: false, rateLimited: false, latencyMs: 1 });
          for (let i = 0; i < 10; i += 1)
            (
              pool as unknown as { slots: { secondary: { health: { record(x: object): void } } } }
            ).slots.secondary.health.record({ ok: true, rateLimited: false, latencyMs: 1 });
          pool.tick();
        }
        return ref;
      }
    }
    const a = new HookedAdapter(chainA, { vendorId: 'a', clock });
    const pool = await createProviderPool({
      chain: CHAIN,
      expectedChainId: FAKE_NUMERIC_CHAIN_ID[CHAIN],
      primary: { vendorId: 'a', weight: 1, adapter: a },
      secondary: { vendorId: 'b', weight: 1, adapter: b },
      clock,
      budget: { cuPerSecond: 10n ** 9n, cuPerDay: 10n ** 12n, sharesBp: DEFAULT_SHARES_BP },
      costOf: () => 1n,
    });
    holder.pool = pool;
    await expect(
      pool.scanRange(cursorOf(base, base.head, 'b'), (sess) => sess.getBlockRef(1n)),
    ).rejects.toMatchObject({
      code: 'vendor_divergence',
    });
    expect(fired).toBe(true);
    expect(pool.activeVendorId).toBe('b'); // the failover did happen mid-check
    expect(pool.frozen).toBe(true);
  });

  it('a failover during an anchor check that finds only a reorg aborts instead (verifier V6)', async () => {
    const { fake: base } = standardFixture(CHAIN);
    const chainA = base.clone('vendor-a');
    chainA.reorg(2);
    const clock = new ManualClock(0);
    const b = new FakeChainAdapter(base.clone(), { vendorId: 'b', clock });
    const holder: { pool?: Awaited<ReturnType<typeof createProviderPool>> } = {};
    let fired = false;
    class HookedAdapter extends FakeChainAdapter {
      override async getBlockRef(at: FinalityTag | bigint) {
        const ref = await super.getBlockRef(at);
        if (!fired && typeof at === 'bigint' && holder.pool !== undefined) {
          const pool = holder.pool;
          fired = true;
          for (let i = 0; i < 10; i += 1)
            (
              pool as unknown as { slots: { primary: { health: { record(x: object): void } } } }
            ).slots.primary.health.record({ ok: false, rateLimited: false, latencyMs: 1 });
          for (let i = 0; i < 10; i += 1)
            (
              pool as unknown as { slots: { secondary: { health: { record(x: object): void } } } }
            ).slots.secondary.health.record({ ok: true, rateLimited: false, latencyMs: 1 });
          pool.tick();
        }
        return ref;
      }
    }
    const a = new HookedAdapter(chainA, { vendorId: 'a', clock });
    const pool = await createProviderPool({
      chain: CHAIN,
      expectedChainId: FAKE_NUMERIC_CHAIN_ID[CHAIN],
      primary: { vendorId: 'a', weight: 1, adapter: a },
      secondary: { vendorId: 'b', weight: 1, adapter: b },
      clock,
      budget: { cuPerSecond: 10n ** 9n, cuPerDay: 10n ** 12n, sharesBp: DEFAULT_SHARES_BP },
      costOf: () => 1n,
    });
    holder.pool = pool;
    await expect(
      pool.scanRange(cursorOf(base, base.head, 'b'), (sess) => sess.getBlockRef(1n)),
    ).rejects.toMatchObject({
      code: 'range_aborted',
    });
    expect(pool.frozen).toBe(false);
  });

  it('refuses a cost table a bucket can never satisfy (verifier V7)', async () => {
    const { fake } = standardFixture(CHAIN);
    const clock = new ManualClock(0);
    const a = new FakeChainAdapter(fake, { vendorId: 'a', clock });
    const b = new FakeChainAdapter(fake.clone(), { vendorId: 'b', clock });
    await expect(
      createProviderPool({
        chain: CHAIN,
        expectedChainId: FAKE_NUMERIC_CHAIN_ID[CHAIN],
        primary: { vendorId: 'a', weight: 1, adapter: a },
        secondary: { vendorId: 'b', weight: 1, adapter: b },
        clock,
        budget: { cuPerSecond: 10n, cuPerDay: 10n ** 9n, sharesBp: DEFAULT_SHARES_BP },
        costOf: (m) => (m === 'getLogsRange' ? 11n : 1n),
      }),
    ).rejects.toThrow(/does not fit/);
  });
});
