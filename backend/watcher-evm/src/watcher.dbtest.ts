/**
 * watcher-evm against a fake chain and the real schema, as app_rw: exactly-
 * once recording (02-lld §2.5), atomic range commits (§2.3), reorg rewinds
 * and the catastrophic path (§4.4), the consistency guard (§1.3), late
 * activation (§2.7.3), and the cursor compare-and-swap between replicas.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type pg from 'pg';
import { reorgJobId } from '@gateway/shared';
import { WatcherStore, type Db, type DbClient } from './db/store.js';
import { ChainHalted } from './scan/reorg.js';
import { Watcher } from './watcher.js';
import { AppPool, connectOwner } from './db-test/connection.js';
import { CHAIN, Fixtures, type World } from './db-test/harness.js';

let owner: pg.Client;
let app: AppPool;
let fx: Fixtures;

beforeAll(async () => {
  owner = await connectOwner();
  app = new AppPool();
  fx = new Fixtures(owner, app);
  await fx.init();
});
afterAll(async () => {
  await fx.reset();
  await app.end();
  await owner.end();
});
beforeEach(async () => {
  await fx.reset();
});

const live = (rows: Awaited<ReturnType<World['events']>>) =>
  rows.filter((r) => r.orphaned_by === null);

describe('detection and atomic commits', () => {
  it('bootstraps at finalized, records a watched transfer once, with cursor_advanced in the same commit', async () => {
    const w = await fx.world();
    const to = w.next();
    await w.watch(to);
    w.fake.mine(3);
    const tx = w.send(to, 25_000_000n);
    w.fake.mine(4);
    await w.drain();

    const transfers = await w.events('transfer_detected');
    expect(transfers).toHaveLength(1);
    const t = transfers[0];
    expect(t?.payload).toMatchObject({
      v: 1,
      kind: 'transfer_detected',
      chain: CHAIN,
      to,
      amount_base_units: '25000000',
      asset: { kind: 'erc20', code: 'USDC', decimals: 6 },
      tx: { hash: tx, detector: 'logs' },
      provider: 'vendorA',
    });
    expect(t?.dedupe_key).toMatch(new RegExp(`^${CHAIN}:${tx}:[0-9]+$`));

    const cursor = await w.store.readCursor();
    expect(cursor?.lastScanned.number).toBe(w.fake.head);
    expect(cursor?.finalized.number).toBe(w.fake.finalized);
    expect(cursor?.vendorPinned).toBe('vendorA');
    const advanced = await w.events('cursor_advanced');
    expect(advanced.at(-1)?.payload).toMatchObject({
      cursor: { last_scanned: w.fake.head.toString(), finalized: w.fake.finalized.toString() },
    });
    expect((await w.ring()).at(-1)).toBe(w.fake.head);
  });

  it('ignores an untracked contract, a non-watched recipient, a zero amount and a failed transfer', async () => {
    const w = await fx.world();
    const to = w.next();
    await w.watch(to);
    w.send(to, 5n, { contract: w.other });
    w.send(w.next(), 6n);
    w.send(to, 0n);
    w.send(to, 7n, { success: false });
    w.fake.mine(2);
    await w.drain();
    expect(await w.events('transfer_detected')).toEqual([]);
    expect((await w.store.readCursor())?.lastScanned.number).toBe(w.fake.head);
  });

  it('a failure inside the commit leaves no event, no ring row and the same cursor', async () => {
    const w = await fx.world();
    const to = w.next();
    await w.watch(to);
    await w.drain(); // bootstrap
    const before = await w.store.readCursor();
    const ringBefore = await w.ring();
    w.send(to, 9n);
    w.fake.mine(3);
    // The last event insert of the range fails: the transaction must roll back whole.
    const failing = new FailingDb(app, /^INSERT INTO chain_events/, 2);
    const store = new WatcherStore(failing, CHAIN, 512);
    const crashing = new Watcher({ ...depsOf(w), store });
    await expect(crashing.step()).rejects.toThrow('injected failure');
    expect(await w.events()).toEqual([]);
    expect(await w.store.readCursor()).toEqual(before);
    expect(await w.ring()).toEqual(ringBefore);
    // Recovery is resume-from-cursor.
    await w.drain();
    expect(await w.events('transfer_detected')).toHaveLength(1);
  });

  it('a replayed range records no duplicate transfer (the dedupe index absorbs it)', async () => {
    const w = await fx.world();
    const to = w.next();
    await w.watch(to);
    await w.drain();
    const start = await w.store.readCursor();
    w.send(to, 11n);
    w.fake.mine(2);
    await w.drain();
    expect(await w.events('transfer_detected')).toHaveLength(1);
    // Put the cursor and ring back as if the commit had been lost after the outbox write.
    await owner.query(
      `UPDATE chain_cursors SET last_scanned_number = $2, last_scanned_hash = $3, safe_number = $2,
         finalized_number = $4, finalized_hash = $5 WHERE chain = $1`,
      [
        CHAIN,
        start?.lastScanned.number.toString(),
        start?.lastScanned.hash,
        start?.finalized.number.toString(),
        start?.finalized.hash,
      ],
    );
    await owner.query('DELETE FROM chain_recent_blocks WHERE chain = $1 AND number > $2', [
      CHAIN,
      start?.lastScanned.number.toString(),
    ]);
    const replay = await w.watcher.step();
    expect(replay).toMatchObject({ kind: 'advanced', newTransfers: 0 });
    expect(await w.events('transfer_detected')).toHaveLength(1);
  });

  it('scans in ranges of the configured size and keeps the ring at its size (never below finalized)', async () => {
    const w = await fx.world({ rangeDefault: 4n, ringSize: 8 });
    const to = w.next();
    await w.watch(to);
    await w.drain(); // bootstrap
    w.fake.mine(30);
    const results = await w.drain();
    const advances = results.filter((r) => r.kind === 'advanced');
    expect(advances.length).toBeGreaterThanOrEqual(7);
    for (const r of advances) if (r.kind === 'advanced') expect(r.to - r.from).toBeLessThan(4n);
    const ring = await w.ring();
    const cursor = await w.store.readCursor();
    expect(ring.at(-1)).toBe(cursor?.lastScanned.number);
    expect(ring.length).toBe(8);
  });
});

describe('reorgs (02-lld §4.4)', () => {
  it.each([1, 3])(
    'a depth-%i reorg: reorg_detected names exactly the orphaned keys; the cursor rewinds; re-included transfers are recorded again',
    async (depth) => {
      const w = await fx.world();
      const to = w.next();
      await w.watch(to);
      w.fake.mine(10);
      const txs: string[] = [];
      for (let i = 0; i < depth; i += 1) {
        txs.push(w.send(to, BigInt(100 + i)));
        w.fake.mine();
      }
      await w.drain();
      const before = live(await w.events('transfer_detected'));
      expect(before).toHaveLength(depth);
      const fin = (await w.store.readCursor())?.finalized;

      const { forkPoint } = w.fake.reorg(depth);
      const results = await w.drain();
      const reorg = results.find((r) => r.kind === 'reorg');
      expect(reorg).toMatchObject({ kind: 'reorg', forkPoint });
      if (reorg?.kind === 'reorg')
        expect([...reorg.affected].sort()).toEqual(before.map((r) => r.dedupe_key).sort());

      const reorgRows = await w.events('reorg_detected');
      expect(reorgRows).toHaveLength(1);
      const payload = reorgRows[0]?.payload as {
        affected_dedupe_keys: string[];
        fork_point: { number: string };
      };
      expect(payload.fork_point.number).toBe(forkPoint.toString());
      expect([...payload.affected_dedupe_keys].sort()).toEqual(
        before.map((r) => r.dedupe_key).sort(),
      );
      // Every orphaned row points at the reorg event; the re-included ones are live again.
      const all = await w.events('transfer_detected');
      for (const r of before)
        expect(all.find((x) => x.id === r.id)?.orphaned_by).toBe(reorgRows[0]?.id);
      const after = live(all);
      expect(after.map((r) => (r.payload as { tx: { hash: string } }).tx.hash).sort()).toEqual(
        [...txs].sort(),
      );
      for (const r of after) expect(Number(r.block_number)).toBeGreaterThan(Number(forkPoint));
      // Finalized did not move back.
      expect((await w.store.readCursor())?.finalized.number).toBeGreaterThanOrEqual(
        fin?.number ?? 0n,
      );
    },
  );

  it('a transfer dropped by a reorg stays orphaned; a transfer re-included at a new log index gets its new key', async () => {
    const w = await fx.world();
    const to = w.next();
    const other = w.next();
    await w.watch(to);
    await w.watch(other);
    w.fake.mine(10);
    // `moved` takes log index 0 and `dropped` index 1; after the reorg, `moved` lands at index 1.
    const moved = w.send(to, 888n);
    const dropped = w.send(to, 777n);
    w.fake.mine();
    await w.drain();
    const firstKeys = live(await w.events('transfer_detected')).map((r) => r.dedupe_key);
    expect(firstKeys).toHaveLength(2);

    // A newer transfer waits in the mempool; the surviving orphan lands after it.
    w.send(other, 999n);
    w.fake.reorg(1, { drop: [dropped], orphansLast: true });
    await w.drain();
    const now = live(await w.events('transfer_detected'));
    const hashes = now.map((r) => (r.payload as { tx: { hash: string } }).tx.hash);
    expect(hashes).not.toContain(dropped);
    expect(hashes).toContain(moved);
    const movedRow = now.find((r) => (r.payload as { tx: { hash: string } }).tx.hash === moved);
    expect(firstKeys).not.toContain(movedRow?.dedupe_key);
  });

  it('a reorg reaching finalized halts the chain: nothing is committed, and every later step refuses', async () => {
    const w = await fx.world();
    const to = w.next();
    await w.watch(to);
    w.fake.mine(20);
    await w.drain();
    const cursor = await w.store.readCursor();
    const eventsBefore = await w.events();
    const depth = Number(w.fake.head - (cursor?.finalized.number ?? 0n)) + 2;
    w.fake.reorg(depth, { unsafeBelowFinalized: true, salt: 'deep' });
    w.fake.mine(2);
    await expect(w.watcher.step()).rejects.toBeInstanceOf(ChainHalted);
    expect(w.watcher.halted).toBeDefined();
    await expect(w.watcher.step()).rejects.toBeInstanceOf(ChainHalted);
    expect(await w.store.readCursor()).toEqual(cursor);
    expect(await w.events()).toEqual(eventsBefore);
  });

  it('a vendor whose finalized block changed halts even with nothing new to scan (§4.4 trigger 2)', async () => {
    const w = await fx.world();
    await w.watch(w.next());
    w.fake.mine(20);
    await w.drain();
    const cursor = await w.store.readCursor();
    // Deep and shorter: the head is now between finalized and last_scanned, so no range and no walk runs.
    const fin = cursor?.finalized.number ?? 0n;
    const depth = Number(w.fake.head - fin) + 2;
    w.fake.reorg(depth, { unsafeBelowFinalized: true, salt: 'short', newLength: 3 });
    expect(w.fake.head).toBeLessThan(cursor?.lastScanned.number ?? 0n);
    expect(w.fake.head).toBeGreaterThanOrEqual(fin);
    await expect(w.watcher.step()).rejects.toBeInstanceOf(ChainHalted);
    expect(await w.store.readCursor()).toEqual(cursor);
  });

  it('a vendor whose head is below our finalized block is behind, not a failure', async () => {
    const w = await fx.world();
    await w.watch(w.next());
    w.fake.mine(20);
    await w.drain();
    const cursor = await w.store.readCursor();
    w.a.inner.faults.setHeadLag(w.fake.head - (cursor?.finalized.number ?? 0n) + 1n);
    expect(await w.watcher.step()).toEqual({ kind: 'behind' });
    w.a.inner.faults.setHeadLag(0n);
    expect(await w.store.readCursor()).toEqual(cursor);
  });

  it('a new vendor that disagrees at last_scanned (above finalized) triggers the reorg procedure on it', async () => {
    const w = await fx.world({ cloneForB: true });
    const to = w.next();
    await w.watch(to);
    w.fake.mine(10);
    w.fakeB.mine(10);
    await w.drain(); // scanned on vendorA
    const last = (await w.store.readCursor())?.lastScanned.number ?? 0n;
    // Vendor B's view of the top two blocks differs (a reorg A has not seen).
    w.fakeB.reorg(2, { salt: 'b-branch' });
    await failOver(w);
    const r = await w.watcher.step();
    expect(r).toMatchObject({ kind: 'reorg', forkPoint: last - 2n });
    const reorgRows = await w.events('reorg_detected');
    expect(reorgRows).toHaveLength(1);
    expect((reorgRows[0]?.payload as { provider: string }).provider).toBe('vendorB');
    expect((await w.store.readCursor())?.vendorPinned).toBe('vendorB');
    const oldTip = (reorgRows[0]?.payload as { old_tip: { hash: string } }).old_tip.hash;
    expect(reorgRows[0]?.dedupe_key).toBe(reorgJobId(CHAIN, oldTip));
  });
});

describe('the consistency guard (one vendor per range)', () => {
  it('a failover during a range commits nothing; the next step rescans on the new vendor', async () => {
    const w = await fx.world();
    const to = w.next();
    await w.watch(to);
    await w.drain();
    const before = await w.store.readCursor();
    w.send(to, 42n);
    w.fake.mine(3);
    w.a.beforeLogs = async () => {
      await failOver(w);
    };
    const r = await w.watcher.step();
    expect(r.kind).toBe('aborted');
    expect(await w.events('transfer_detected')).toEqual([]);
    expect(await w.store.readCursor()).toEqual(before);
    await w.drain();
    const t = await w.events('transfer_detected');
    expect(t).toHaveLength(1);
    expect((t[0]?.payload as { provider: string }).provider).toBe('vendorB');
  });

  it('a reorg between reading headers and reading logs aborts the range', async () => {
    const w = await fx.world();
    const to = w.next();
    await w.watch(to);
    w.fake.mine(10);
    await w.drain();
    w.send(to, 5n);
    w.fake.mine(2);
    // Replaces the transfer's block too, so its log no longer sits on the fetched header.
    w.a.beforeLogs = () => {
      w.fake.reorg(2, { salt: 'mid-range' });
      return Promise.resolve();
    };
    expect((await w.watcher.step()).kind).toBe('aborted');
    expect(await w.events('transfer_detected')).toEqual([]);
    await w.drain();
    expect(live(await w.events('transfer_detected'))).toHaveLength(1);
  });
});

describe('replicas and late activation', () => {
  it('two replicas on one chain: the slower commit loses the cursor compare-and-swap and writes nothing', async () => {
    const w = await fx.world();
    const to = w.next();
    await w.watch(to);
    await w.drain();
    w.send(to, 3n);
    w.fake.mine(3);
    // Replica B runs the whole other step just before its own cursor UPDATE.
    const slow = new HookedDb(app, /^UPDATE chain_cursors/, () =>
      w.watcher.step().then(() => undefined),
    );
    const b = new Watcher({ ...depsOf(w), store: new WatcherStore(slow, CHAIN, 512) });
    const r = await b.step();
    expect(r.kind).toBe('conflict');
    expect(await w.events('transfer_detected')).toHaveLength(1);
    expect(await w.events('cursor_advanced')).toHaveLength(1);
  });

  it('an address watched late gets its transfers below the cursor (§2.7.3), only from watch_from_block on', async () => {
    const w = await fx.world();
    const to = w.next();
    w.fake.mine(5);
    w.send(to, 1n); // before the assignment: not this payment's
    w.fake.mine(3);
    const watchFrom = w.fake.head;
    w.send(to, 2n);
    w.fake.mine(3);
    await w.drain(); // scanned while the address was not watched
    expect(await w.events('transfer_detected')).toEqual([]);
    await w.watch(to, watchFrom);
    w.clock.advance(60_001);
    const r = await w.watcher.step();
    expect(r).toMatchObject({ kind: 'backfill-only', newTransfers: 1 });
    const t = await w.events('transfer_detected');
    expect(t.map((x) => (x.payload as { amount_base_units: string }).amount_base_units)).toEqual([
      '2',
    ]);
    expect(w.watcher.pendingBackfills).toBe(0);
  });

  it('an address that left the watch set and is reassigned is backfilled again from its new watch_from_block', async () => {
    const w = await fx.world();
    const to = w.next();
    const id = await w.watch(to, 0n);
    w.fake.mine(5);
    await w.drain();
    const reassignedFrom = w.fake.head;
    w.send(to, 3n);
    w.fake.mine(2);
    // Not watched while the transfer is scanned (between assignments).
    await owner.query(`UPDATE deposit_addresses SET watch_status = 'dormant' WHERE id = $1`, [id]);
    w.clock.advance(60_001);
    await w.drain();
    expect(await w.events('transfer_detected')).toEqual([]);
    // Reassigned: active again, with a new payment and watch_from_block.
    const payment = await owner.query<{ id: string }>(
      'SELECT assigned_payment_id AS id FROM deposit_addresses WHERE id = $1',
      [id],
    );
    await owner.query(
      `UPDATE deposit_addresses SET watch_status = 'active', watch_from_block = $2, assigned_payment_id = $3 WHERE id = $1`,
      [id, reassignedFrom.toString(), payment.rows[0]?.id],
    );
    w.clock.advance(60_001);
    expect(await w.watcher.step()).toMatchObject({ kind: 'backfill-only', newTransfers: 1 });
  });
});

// ── helpers ──────────────────────────────────────────────────────────────────

function depsOf(w: World) {
  return {
    config: {
      chain: CHAIN,
      rangeDefault: 2_000n,
      transferTopic0: `0x${'fe'.repeat(32)}`,
      ringSize: 512,
      watchSetReloadMs: 60_000,
    },
    pool: w.pool,
    store: w.store,
    clock: w.clock,
  } as const;
}

/** Makes vendor A unhealthy until the pool fails over to B. */
async function failOver(w: World): Promise<void> {
  w.a.inner.faults.failEvery(1, 'error');
  for (let i = 0; i < 200 && !w.pool.tick(); i += 1) await w.pool.pollHeads();
  w.a.inner.faults.clear();
  if (w.pool.activeVendorId !== 'vendorB') throw new Error('the pool did not fail over');
}

/** Fails the `nth` query matching `pattern` (1-based), counting across connections. */
class FailingDb implements Db {
  private seen = 0;
  constructor(
    private readonly inner: Db,
    private readonly pattern: RegExp,
    private readonly nth: number,
  ) {}
  async connect(): Promise<DbClient> {
    const c = await this.inner.connect();
    return {
      query: (text, values) => {
        if (this.pattern.test(text.trim())) {
          this.seen += 1;
          if (this.seen === this.nth) return Promise.reject(new Error('injected failure'));
        }
        return c.query(text, values);
      },
      release: () => c.release(),
    };
  }
}

/** Runs `hook` once, just before the first query matching `pattern`. */
class HookedDb implements Db {
  private fired = false;
  constructor(
    private readonly inner: Db,
    private readonly pattern: RegExp,
    private readonly hook: () => Promise<void>,
  ) {}
  async connect(): Promise<DbClient> {
    const c = await this.inner.connect();
    return {
      query: async (text, values) => {
        if (!this.fired && this.pattern.test(text.trim())) {
          this.fired = true;
          await this.hook();
        }
        return c.query(text, values);
      },
      release: () => c.release(),
    };
  }
}

describe('verifier round (2026-10-16): regressions', () => {
  it('V1: a reorg under a pending backfill is still processed, and the transfer is recorded', async () => {
    const w = await fx.world();
    await w.watch(w.next());
    await w.drain(); // bootstrap
    w.fake.mine(5);
    await w.drain();
    const x = w.next();
    const watchFrom = w.fake.head;
    const tx = w.send(x, 7n);
    w.fake.mine(2);
    await w.drain(); // X is not watched at all yet: committed without it
    // X is activated afterwards with a watch_from_block below the cursor (late activation),
    // and a reorg replaces the block its payment was in before the backfill runs.
    await w.watch(x, watchFrom);
    w.fake.reorg(2, { salt: 'v1' });
    w.clock.advance(60_001);
    await w.drain();
    const t = live(await w.events('transfer_detected'));
    expect(t.map((r) => (r.payload as { tx: { hash: string } }).tx.hash)).toEqual([tx]);
    expect((await w.store.readCursor())?.lastScanned.number).toBe(w.fake.head);
  });

  it('V1: a failover to a vendor on another branch is handled while a backfill is pending', async () => {
    const w = await fx.world({ cloneForB: true, rangeDefault: 2n });
    w.fake.mine(30);
    w.fakeB.mine(30);
    await w.drain(); // bootstrap at finalized
    await w.watch(w.next(), 1n);
    w.clock.advance(60_001);
    await w.watcher.step(); // loads X: a long backfill is now pending
    expect(w.watcher.pendingBackfills).toBe(1);
    w.fakeB.reorg(2, { salt: 'v1b' });
    await failOver(w);
    const r = await w.watcher.step();
    expect(r.kind).toBe('reorg');
  });

  it('V2: a replica whose watch set predates an activation cannot commit past it', async () => {
    const w = await fx.world();
    await w.watch(w.next());
    await w.drain(); // R1 has loaded its watch set
    w.fake.mine(3);
    await w.drain();
    const x = w.next();
    await w.watch(x, w.fake.head);
    // R2 (fresh) sees X and backfills its window: nothing there yet.
    const r2 = new Watcher({ ...depsOf(w), store: new WatcherStore(app, CHAIN, 512) });
    await r2.step();
    w.send(x, 5n);
    w.fake.mine(2);
    // R1's set is under 60 s old and lacks X: its commit is refused, then it reloads.
    expect(await w.watcher.step()).toEqual({ kind: 'watch-set-stale' });
    await w.drain();
    expect(await w.events('transfer_detected')).toHaveLength(1);
  });

  it('V3: a long backfill on flaky vendors progresses; the main scan is never starved', async () => {
    const w = await fx.world({ rangeDefault: 4n });
    await w.watch(w.next());
    w.fake.mine(20);
    const x = w.next();
    w.send(x, 9n); // block 21, before X is watched
    w.fake.mine(150);
    await w.drain();
    await w.watch(x, 10n);
    w.clock.advance(60_001);
    w.a.inner.faults.failEvery(40, 'error');
    w.b.inner.faults.failEvery(40, 'error');
    const kinds = new Set<string>();
    for (let i = 0; i < 400 && (w.watcher.pendingBackfills > 0 || (await gap(w)) > 0n); i += 1) {
      kinds.add((await w.watcher.step()).kind);
      if (i % 10 === 0) w.fake.mine(1); // the chain keeps moving
    }
    expect(w.watcher.pendingBackfills).toBe(0);
    expect(await gap(w)).toBe(0n);
    expect(live(await w.events('transfer_detected'))).toHaveLength(1);
    expect(kinds.has('vendor-error') || kinds.has('aborted')).toBe(true);
  });

  it('V4: finalized advances only to a verified tag inside the scanned range', async () => {
    const w = await fx.world({ rangeDefault: 2n });
    await w.watch(w.next());
    await w.drain();
    const start = await w.store.readCursor();
    w.fake.mine(20); // the vendor's finalized tag is now far above the next range
    const r = await w.watcher.step();
    expect(r).toMatchObject({ kind: 'advanced' });
    const after = await w.store.readCursor();
    expect(after?.finalized).toEqual(start?.finalized);
    await w.drain();
    const end = await w.store.readCursor();
    expect(end?.finalized.number).toBe(w.fake.finalized);
    expect(end?.finalized.hash).toBe(w.fake.block(w.fake.finalized)?.ref.hash);
  });

  it('V8: watched addresses late activation cannot cover are surfaced', async () => {
    const w = await fx.world();
    const id = await w.watch(w.next(), null);
    await w.drain();
    expect(w.watcher.skippedBackfills).toContain(id);
  });
});

/** Blocks between the cursor and the head. */
async function gap(w: World): Promise<bigint> {
  const c = await w.store.readCursor();
  return w.fake.head - (c?.lastScanned.number ?? 0n);
}
