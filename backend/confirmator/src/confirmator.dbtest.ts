/**
 * confirmator against the real schema, as app_rw: the state walk
 * (charter §2.7, 02-lld §4), credit counting and the reorg rewinds (RULES.md
 * §3.2–§3.3), the in-transaction webhook fan-out (§7.2) and the fail-closed
 * paths — every fact the decision reads comes from Postgres, no memory.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type pg from 'pg';
import type { ChainKey } from '@gateway/shared';
import { AppPool, connectOwner } from './db-test/connection.js';
import { newId } from '@gateway/shared';
import { CHAIN, DUST, USDC, USDC_ASSET, testSnapshot, World } from './db-test/world.js';
import { Confirmator, type TickResult } from './confirmator.js';

const clock = { nowMs: () => Date.now() };

let owner: pg.Client;
let app: AppPool;
let world: World;

beforeAll(async () => {
  owner = await connectOwner();
  app = new AppPool();
  world = new World(owner);
  await world.init();
});
afterAll(async () => {
  await world.reset();
  await app.end();
  await owner.end();
});
beforeEach(async () => {
  await world.reset();
});

const mk = (chains: readonly ChainKey[] = [CHAIN] as readonly ChainKey[]) =>
  new Confirmator({ db: app, snapshot: testSnapshot, clock, chains });

/** The first element of a non-empty array; the suite's chains each produce exactly one tick. */
const head = <T>(xs: readonly T[]): T => {
  const x = xs[0];
  if (x === undefined) throw new Error('expected at least one element');
  return x;
};

/** optimism-sepolia: provisional at depth ≥ 3, final at the finalized cursor. */
const cursor = (lastScanned: bigint, finalized: bigint) =>
  world.cursor(lastScanned, null, finalized);

describe('the state walk (charter §2.7, 02-lld §4.2)', () => {
  it('pending → detected → confirming → confirmed as the cursor moves, one CAS per edge', async () => {
    const f = await world.payment();
    await world.transfer(f.address, 1_000_000n, 100n);

    await cursor(100n, 90n);
    let r = head(await mk().tick());
    expect(r.moves).toEqual([{ paymentId: f.id, from: 'pending', to: 'detected' }]);
    expect((await world.state(f.id)).state).toBe('detected');
    expect((await world.state(f.id)).received).toBe('1000000');

    await cursor(102n, 90n); // depth 3: provisional, not final
    r = head(await mk().tick());
    expect(r.moves).toEqual([{ paymentId: f.id, from: 'detected', to: 'confirming' }]);
    expect((await world.state(f.id)).state).toBe('confirming');

    await cursor(102n, 100n); // final
    r = head(await mk().tick());
    expect(r.moves).toEqual([{ paymentId: f.id, from: 'confirming', to: 'confirmed' }]);
    expect((await world.state(f.id)).state).toBe('confirmed');

    // Confirmed is not re-evaluated: no new move, no new event.
    r = head(await mk().tick());
    expect(r.moves).toEqual([]);
    expect((await world.state(f.id)).state).toBe('confirmed');
    expect((await world.events(f.id)).map((e) => e.type)).toEqual([
      'payment.detected',
      'payment.confirmed',
    ]);
  });

  it('two credits: any one provisional puts it in confirming; both final confirm it', async () => {
    const f = await world.payment();
    await world.transfer(f.address, 600_000n, 100n);
    await world.transfer(f.address, 400_000n, 105n);
    await cursor(105n, 90n); // the deep credit is provisional

    let r = head(await mk().tick());
    expect(r.moves.at(-1)?.to).toBe('confirming');
    expect((await world.state(f.id)).received).toBe('1000000');

    await cursor(110n, 105n); // both final
    r = head(await mk().tick());
    expect(r.moves).toEqual([{ paymentId: f.id, from: 'confirming', to: 'confirmed' }]);
    expect((await world.state(f.id)).state).toBe('confirmed');
  });

  it('a final overpayment lands in overpaid (branch edge, §4.3)', async () => {
    const f = await world.payment();
    await world.transfer(f.address, 1_020_000n, 100n); // > 100 bp and above the dust floor
    await cursor(102n, 100n);
    const r = head(await mk().tick());
    expect(r.moves.at(-1)?.to).toBe('overpaid');
    expect((await world.state(f.id)).state).toBe('overpaid');
    expect((await world.events(f.id)).map((e) => e.type)).toEqual([
      'payment.detected',
      'payment.overpaid',
    ]);
  });

  it('a final partial stays confirming — underpaid is deferred (GD-92)', async () => {
    const f = await world.payment();
    await world.transfer(f.address, 994_999n, 100n); // below the 50 bp floor
    await cursor(102n, 100n);
    let r = head(await mk().tick());
    expect(r.moves.at(-1)?.to).toBe('confirming');
    expect((await world.state(f.id)).state).toBe('confirming');
    expect((await world.events(f.id)).map((e) => e.type)).toEqual(['payment.detected']);
    r = head(await mk().tick()); // re-tick: still confirming, nothing new
    expect(r.moves).toEqual([]);
    expect((await world.state(f.id)).state).toBe('confirming');
  });
});

describe('credit counting (§4.3, RULES.md §3.6)', () => {
  it('a transfer at or below the dust floor is not a credit: the payment stays pending', async () => {
    const f = await world.payment();
    await world.transfer(f.address, DUST, 100n); // exactly the floor, not above it
    await cursor(110n, 100n);
    const r = head(await mk().tick());
    expect(r.moves).toEqual([]);
    expect((await world.state(f.id)).state).toBe('pending');
    expect((await world.state(f.id)).received).toBe('0');
    expect(await world.events(f.id)).toEqual([]);
  });

  it('a balance-detector hit is never a credit: it goes to manual match, not here', async () => {
    const f = await world.payment();
    await world.transfer(f.address, 1_000_000n, 100n, { detector: 'balance' });
    await cursor(110n, 100n);
    const r = head(await mk().tick());
    expect(r.moves).toEqual([]);
    expect((await world.state(f.id)).state).toBe('pending');
    expect(await world.events(f.id)).toEqual([]);
  });

  it("a transfer after expires_at + the 15 min accumulation window is not this payment's", async () => {
    const f = await world.payment({ expiresInSeconds: 3_600 });
    await world.transfer(f.address, 1_000_000n, 100n, {
      // 90 min after now: past expires_at (1 h) + the 15 min accumulation window.
      timestamp: Math.floor(Date.now() / 1000) + 5_400,
    });
    await cursor(110n, 100n);
    const r = head(await mk().tick());
    expect(r.moves).toEqual([]);
    expect((await world.state(f.id)).state).toBe('pending');
  });

  it('a new credit that keeps the state: received updates, no new event', async () => {
    const f = await world.payment();
    await world.transfer(f.address, 500_000n, 100n);
    await cursor(100n, 0n); // depth 1: detected
    await mk().tick();
    expect((await world.state(f.id)).state).toBe('detected');

    await world.transfer(f.address, 20_000n, 101n); // above the dust floor: counts
    await cursor(101n, 0n); // still short of provisional depth 3
    const r = head(await mk().tick());
    expect(r.moves).toEqual([]);
    expect((await world.state(f.id)).state).toBe('detected');
    expect((await world.state(f.id)).received).toBe('520000');
    expect((await world.events(f.id)).map((e) => e.type)).toEqual(['payment.detected']);
  });
});

describe('reorg rewinds (RULES.md §3.2–§3.3)', () => {
  it('an orphaned credit reverts detected → pending, and the reorg emits no webhook', async () => {
    const f = await world.payment();
    const t = await world.transfer(f.address, 1_000_000n, 100n);
    await world.ring(50n, 100n); // the watcher trims the ring to cover the fork (GD-91 iii)
    await cursor(100n, 0n);
    await mk().tick();
    expect((await world.state(f.id)).state).toBe('detected');

    await world.orphan([t.id], 99n);
    await cursor(99n, 0n); // the chain rewound below the credit
    const r = head(await mk().tick());
    expect(r.skip).toBeNull(); // fork 99 is above finalized 0 and ring-covered: not catastrophic
    expect(r.moves).toEqual([{ paymentId: f.id, from: 'detected', to: 'pending' }]);
    expect((await world.state(f.id)).state).toBe('pending');
    expect((await world.state(f.id)).received).toBe('0');
    expect((await world.events(f.id)).map((e) => e.type)).toEqual(['payment.detected']);
  });

  it('orphaning one of two credits reverts confirming → detected', async () => {
    const f = await world.payment();
    const deep = await world.transfer(f.address, 600_000n, 100n);
    await world.transfer(f.address, 400_000n, 105n);
    await world.ring(50n, 105n); // the fork (99) is ring-covered, above finalized 90
    await cursor(105n, 90n);
    await mk().tick();
    expect((await world.state(f.id)).state).toBe('confirming');

    await world.orphan([deep.id], 99n);
    const r = head(await mk().tick());
    expect(r.skip).toBeNull(); // a verifiable rewind, not a catastrophic one
    expect(r.moves).toEqual([{ paymentId: f.id, from: 'confirming', to: 'detected' }]);
    expect((await world.state(f.id)).received).toBe('400000');
  });

  it('orphaning every credit reverts confirming → pending in one edge', async () => {
    const f = await world.payment();
    const t = await world.transfer(f.address, 1_000_000n, 100n);
    await world.ring(50n, 102n);
    await cursor(102n, 90n);
    await mk().tick();
    expect((await world.state(f.id)).state).toBe('confirming');

    await world.orphan([t.id], 99n);
    const r = head(await mk().tick());
    expect(r.skip).toBeNull();
    expect(r.moves).toEqual([{ paymentId: f.id, from: 'confirming', to: 'pending' }]);
    expect((await world.state(f.id)).state).toBe('pending');
  });

  it('a confirmed payment is never re-evaluated; a fork at/below finalized freezes the chain (I-3)', async () => {
    const f = await world.payment();
    const t = await world.transfer(f.address, 1_000_000n, 100n);
    await world.ring(50n, 102n);
    await cursor(102n, 100n); // finalized 100: the credit confirmed at depth on the frontier
    await mk().tick();
    expect((await world.state(f.id)).state).toBe('confirmed');

    // A reorg to 99 forks BELOW finalized (100): catastrophic (I-3, I-10).
    // The watcher halts and does NOT rewind the cursor (finalized is
    // monotonic), so the cursor stays put; the freeze is decided from the
    // reorg row's fork point against the unchanged finalized.
    await world.orphan([t.id], 99n);
    const r = head(await mk().tick());
    expect(r.skip).toMatch(/frozen:fork_below_finalized/);
    expect((await world.state(f.id)).state).toBe('confirmed'); // I-3: confirmed holds
    expect((await world.status()).status).toBe('frozen');
  });
});

describe('the webhook fan-out (§7.2, in the same transaction)', () => {
  it('one outbox row per enabled endpoint, filtered by enabled_events and status', async () => {
    const all = await world.endpoint([]); // {} = every event
    const detectedOnly = await world.endpoint(['payment.detected']);
    await world.endpoint([], 'paused'); // paused: no outbox row
    const f = await world.payment();
    await world.transfer(f.address, 1_000_000n, 100n);
    await cursor(100n, 0n);
    await mk().tick();

    const events = await world.events(f.id);
    expect(events.map((e) => e.type)).toEqual(['payment.detected']);
    const outbox = await world.outbox(head(events).id);
    expect(outbox).toHaveLength(2);
    expect(outbox.includes(all)).toBe(true);
    expect(outbox.includes(detectedOnly)).toBe(true);
    expect(new Set(outbox).size).toBe(outbox.length); // exactly one row per pair
  });

  it('the events payload carries the resource snapshot read after the CAS', async () => {
    await world.endpoint([]);
    const f = await world.payment();
    await world.transfer(f.address, 1_000_000n, 100n);
    await cursor(102n, 100n);
    await mk().tick();
    const confirmed = (await world.events(f.id)).find((e) => e.type === 'payment.confirmed');
    expect(confirmed?.payload).toMatchObject({
      type: 'payment.confirmed',
      data: { object: { id: f.id, status: 'confirmed', amount_paid: '1000000' } },
    });
    expect(confirmed?.payload).toHaveProperty('api_version');
  });
});

describe('fail-closed: an unevaluable payment is left, not guessed', () => {
  it('a native-asset payment is surfaced as unevaluable, state untouched', async () => {
    const f = await world.payment({ asset: 'asset_eth_optimism_sepolia' });
    await world.transfer(f.address, 1_000_000n, 100n);
    await cursor(110n, 100n);
    const r = head(await mk().tick());
    expect(r.moves).toEqual([]);
    expect(r.problems).toEqual([
      { paymentId: f.id, problem: 'only token payments in this slice (native detection is later)' },
    ]);
    expect((await world.state(f.id)).state).toBe('pending');
  });

  it('a deposit address without watch_from_block is unevaluable (GD-70)', async () => {
    const f = await world.payment();
    await owner.query('UPDATE deposit_addresses SET watch_from_block = NULL');
    await world.transfer(f.address, 1_000_000n, 100n);
    await cursor(110n, 100n);
    const r = head(await mk().tick());
    expect(r.problems.map((p) => p.problem)).toEqual([
      'the deposit address has no watch_from_block',
    ]);
    expect((await world.state(f.id)).state).toBe('pending');
  });

  it('a token with no chain_policy row is unconfigured: refused, never defaulted (GD-81)', async () => {
    const f = await world.payment();
    await world.transfer(f.address, 1_000_000n, 100n);
    await cursor(110n, 100n);
    await owner.query('DELETE FROM chain_policy WHERE chain_id = $1 AND asset_id = $2', [
      CHAIN,
      USDC_ASSET,
    ]);
    let r: TickResult;
    try {
      r = head(await mk().tick());
    } finally {
      await owner.query(
        `INSERT INTO chain_policy (chain_id, asset_id, dust_floor_base_units, min_sweep_usd_minor, fee_cap_ratio_bps, high_value_tier_usd_minor)
         VALUES ($1, $2, 10000, 100, 1000, NULL)`,
        [CHAIN, USDC_ASSET],
      );
    }
    expect(r.problems.map((p) => p.problem)).toEqual([
      'no chain_policy row for asset_usdc_optimism_sepolia',
    ]);
    expect((await world.state(f.id)).state).toBe('pending');
  });

  it('without a cursor the payment is left, not failed', async () => {
    const f = await world.payment();
    await world.transfer(f.address, 1_000_000n, 100n);
    // No cursor() call: the watcher has not started on this chain.
    const r = head(await mk().tick());
    expect(r.moves).toEqual([]);
    expect(r.problems).toEqual([]);
    expect((await world.state(f.id)).state).toBe('pending');
  });
});

describe('shared-address guard (verifier round 2026-11-17: double-settlement)', () => {
  it('a live payment whose address was reassigned to another live payment is left, not credited', async () => {
    const a = await world.payment();
    const b = await world.payment();
    // The allocator reassigned address X from a to b while a is still live: X's transfers are
    // b's now. Counting them into a would double-settle one deposit.
    await owner.query('UPDATE payments SET deposit_address_id = $2 WHERE id = $1', [
      b.id,
      a.addressId,
    ]);
    await owner.query('UPDATE deposit_addresses SET assigned_payment_id = $1 WHERE id = $2', [
      b.id,
      a.addressId,
    ]);
    await world.transfer(a.address, 1_000_000n, 100n);
    await cursor(100n, 0n);
    const r = head(await mk().tick());
    expect(r.problems.map((p) => p.paymentId)).toEqual([a.id]);
    expect(head(r.problems).problem).toMatch(/not assigned to this payment/);
    expect((await world.state(a.id)).state).toBe('pending');
    expect((await world.state(a.id)).received).toBe('0');
    // b owns the address and counts the deposit; exactly one settlement.
    expect((await world.state(b.id)).state).toBe('detected');
    expect((await world.state(b.id)).received).toBe('1000000');
  });
});

describe('malformed outbox rows (verifier round 2026-11-17: chain-wide liveness)', () => {
  it('a malformed credit fails this payment closed and leaves every other payment advancing', async () => {
    const a = await world.payment();
    const b = await world.payment();
    // A poison row: a JSON-number amount where @gateway/shared's schema writes a string.
    const poisonId = newId('events');
    await owner.query(
      `INSERT INTO chain_events (id, chain, kind, dedupe_key, block_number, payload)
       VALUES ($1, $2, 'transfer_detected', $3, $4, $5::jsonb)`,
      [
        poisonId,
        CHAIN,
        'tok:optimism-sepolia:0xdead:0',
        '100',
        JSON.stringify({
          v: 1,
          event_id: poisonId,
          kind: 'transfer_detected',
          chain: CHAIN,
          family: 'evm',
          dedupe_key: 'tok:optimism-sepolia:0xdead:0',
          observed_at: new Date().toISOString(),
          provider: 'vendorA',
          finality_at_emit: 'latest',
          block: { number: '100', hash: '0xh', timestamp: Math.floor(Date.now() / 1000) },
          tx: { hash: '0xdead', log_index: 0, detector: 'logs' },
          asset: { kind: 'erc20', contract: USDC, code: 'USDC', decimals: 6 },
          from: '0x0'.padEnd(42, '1'),
          to: a.address,
          amount_base_units: 1_000_000, // a JSON number: not the schema's unsigned-integer string
          watch: { address_id: 'addr_x', payment_id: null },
        }),
      ],
    );
    await world.transfer(b.address, 1_000_000n, 100n);
    await cursor(100n, 0n);
    const r = head(await mk().tick()); // no throw: the chain tick completes
    expect(r.problems.map((p) => p.paymentId)).toEqual([a.id]);
    expect(head(r.problems).problem).toMatch(/malformed credit/);
    expect((await world.state(a.id)).state).toBe('pending');
    expect((await world.state(b.id)).state).toBe('detected'); // b still advanced
  });
});

/** An address no payment owns (02-lld §4.6: a stray deposit target). */
const STRAY_ADDRESS = `0x${'11'.repeat(20)}`;

describe('the durable chain freeze (GD-95, 02-lld §4.4)', () => {
  it('a reorg fork at the finalized frontier promotes the chain to frozen and skips the tick', async () => {
    const f = await world.payment();
    await world.transfer(f.address, 1_000_000n, 100n);
    await cursor(100n, 100n); // finalized 100: a fork AT 100 is at the frontier
    const f1 = head(await mk().tick());
    expect(f1.skip).toBeNull(); // healthy first tick
    expect((await world.state(f.id)).state).toBe('detected');

    // A catastrophic reorg: fork AT finalized (100 <= 100) -> freeze (I-3).
    const reorg = await world.reorgAt(100n);
    await world.orphanBy(reorg, []);
    const r = head(await mk().tick());
    expect(r.skip).toMatch(/frozen:fork_below_finalized/);
    expect((await world.status()).status).toBe('frozen');
    // Nothing moved on the frozen tick: the detected payment is left as it is.
    expect((await world.state(f.id)).state).toBe('detected');
  });

  it('a ring gap (a reorg the ring cannot cover) is unverifiable and promotes to frozen', async () => {
    await cursor(100n, 0n); // finalized 0: a fork of 50 is above finalized
    // No ring seeded -> ringOldest is null -> the rewind depth is unknown.
    const reorg = await world.reorgAt(50n);
    await world.orphanBy(reorg, []);
    const r = head(await mk().tick());
    expect(r.skip).toMatch(/frozen:ring_gap/);
    expect((await world.status()).status).toBe('frozen');
  });

  it('a fork ABOVE finalized with the ring intact proceeds (normal reorg, outbox recompute)', async () => {
    const f = await world.payment();
    const t = await world.transfer(f.address, 1_000_000n, 100n);
    await world.ring(95n, 100n); // ring covers 95..100
    await cursor(100n, 0n); // finalized 0: a fork of 99 is well above it
    await mk().tick();
    expect((await world.state(f.id)).state).toBe('detected');
    // A normal reorg at 99 orphans the credit (the outbox rewind) and the chain
    // is NOT catastrophic: the confirmator reverts the payment, stays active.
    const reorg = await world.reorgAt(99n);
    await world.orphanBy(reorg, [t.id]);
    const r = head(await mk().tick());
    expect(r.skip).toBeNull(); // proceeded, not frozen
    expect((await world.status()).status).toBe('active');
    expect((await world.state(f.id)).state).toBe('pending'); // reverted
  });

  it('clearFreeze: two distinct operators return a frozen chain to active', async () => {
    await cursor(100n, 0n);
    await world.setStatus('frozen', 'frozen:fork_below_finalized evt_x');
    const c = mk();
    // Same operator twice is refused (throws): the gate is two DISTINCT people.
    await expect(c.clearFreeze(CHAIN, ['ops-x', 'ops-x'])).rejects.toThrow(/distinct/);
    expect((await world.status()).status).toBe('frozen'); // unchanged
    // Two distinct operators: clears, and records both in the cursor.
    expect(await c.clearFreeze(CHAIN, ['ops-a', 'ops-b'])).toBe(true);
    expect((await world.status()).status).toBe('active');
    expect((await world.status()).haltReason).toMatch(/resumed:ops-a\|ops-b/);
  });

  it('clearFreeze on a non-frozen chain is a no-op (returns false)', async () => {
    await cursor(100n, 0n);
    expect(await mk().clearFreeze(CHAIN, ['ops-a', 'ops-b'])).toBe(false);
    expect((await world.status()).status).toBe('active');
  });

  it('a watcher halt (non-divergence) skips the tick but is not a promote', async () => {
    await cursor(100n, 0n);
    await world.setStatus('halted', 'vendor behind');
    const r = head(await mk().tick());
    expect(r.skip).toMatch(/skipped:halted:vendor behind/);
    expect((await world.status()).status).toBe('halted'); // not promoted to frozen
  });

  it('a watcher halt on a vendor divergence promotes to frozen', async () => {
    await cursor(100n, 0n);
    await world.setStatus('halted', 'vendor_divergence');
    const r = head(await mk().tick());
    expect(r.skip).toMatch(/frozen:vendor_divergence/);
    expect((await world.status()).status).toBe('frozen');
  });
});

describe('the §4.6 stray deposit queue (GD-96)', () => {
  it('a transfer to an address no live payment owns opens a manual_match row', async () => {
    await cursor(100n, 0n);
    await world.transfer(STRAY_ADDRESS, 500_000n, 100n, { detector: 'logs' });
    const r = head(await mk().tick());
    expect(r.straysOpened).toBe(1);
    const rows = await world.manualMatches();
    expect(rows).toHaveLength(1);
    expect(head(rows).status).toBe('open');
    expect(head(rows).address).toBe(STRAY_ADDRESS);
  });

  it("a transfer to a live payment is NOT a stray (it is that payment's credit)", async () => {
    const f = await world.payment();
    await cursor(100n, 0n);
    await world.transfer(f.address, 1_000_000n, 100n, { detector: 'logs' });
    const r = head(await mk().tick());
    expect(r.straysOpened).toBe(0);
    expect(await world.manualMatches()).toEqual([]);
  });

  it('manual_match is idempotent: a second tick does not re-open the same stray', async () => {
    await cursor(100n, 0n);
    await world.transfer(STRAY_ADDRESS, 500_000n, 100n, { detector: 'logs' });
    expect(head(await mk().tick()).straysOpened).toBe(1);
    expect(head(await mk().tick()).straysOpened).toBe(0);
    expect(await world.manualMatches()).toHaveLength(1);
  });

  it('a balance-detector transfer is never opened as a stray (§3.6: balance hits go to manual match only)', async () => {
    await cursor(100n, 0n);
    await world.transfer(STRAY_ADDRESS, 500_000n, 100n, { detector: 'balance' });
    const r = head(await mk().tick());
    expect(r.straysOpened).toBe(0);
  });
});

describe('worker shape', () => {
  it('a TRON chain is refused at construction (P2.T5)', () => {
    expect(
      () => new Confirmator({ db: app, snapshot: testSnapshot, clock, chains: ['tron'] }),
    ).toThrow(/only EVM chains/);
  });

  it('a pending payment with no live transfer is not a candidate', async () => {
    await world.payment(); // no transfer: stays out
    const busy = await world.payment();
    await world.transfer(busy.address, 1_000_000n, 100n);
    await cursor(110n, 100n);
    const r = head(await mk().tick());
    expect(r.evaluated).toBe(1); // only the one with a live transfer
    expect((await world.state(busy.id)).state).toBe('confirmed');
  });
});
