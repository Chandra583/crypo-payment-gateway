/**
 * The watcher's pure parts, DB-free: config, adaptive range, cursor
 * invariants (GD-77 (ii), code only), topic2 chunking, the fork-point walk,
 * and the event builders against the frozen §2.6 shape.
 */
import { describe, expect, it } from 'vitest';
import {
  VendorError,
  VendorRateLimited,
  VendorTimeout,
  type BlockRef,
} from '@gateway/chain-adapter';
import { Prng } from '@gateway/chain-adapter/testing';
import { isId } from '@gateway/shared';
import { configFromEnv, rangeDefaultFor } from './config.js';
import { assertShape, assertTransition, CursorInvariantViolated, type Cursor } from './cursor.js';
import type { RingBlock } from './db/store.js';
import { cursorAdvanced, finalityOf, reorgDetected, transferDetected } from './scan/events.js';
import { AdaptiveRange, CLEAN_SCANS_TO_GROW, isRangeTooLarge } from './scan/range.js';
import { ChainHalted, findForkPoint, RangeInconsistent } from './scan/reorg.js';
import { topicChunks, TrackedAssets, WatchSet } from './scan/watch-set.js';

const TOPIC = `0x${'0'.repeat(63)}1`;

describe('config (02-lld §2.1)', () => {
  it('range defaults per chain; a testnet inherits its mainnet', () => {
    expect(rangeDefaultFor('ethereum')).toBe(500n);
    expect(rangeDefaultFor('ethereum-sepolia')).toBe(500n);
    expect(rangeDefaultFor('bsc-testnet')).toBe(1_000n);
    expect(rangeDefaultFor('polygon')).toBe(1_000n);
    expect(rangeDefaultFor('base-sepolia')).toBe(2_000n);
    expect(rangeDefaultFor('arbitrum')).toBe(2_000n);
    expect(() => rangeDefaultFor('tron')).toThrow(RangeError);
  });

  it('refuses a non-EVM or unknown chain and a malformed topic0', () => {
    expect(configFromEnv({ WATCHER_CHAIN: 'base-sepolia', TRANSFER_TOPIC0: TOPIC }).chain).toBe(
      'base-sepolia',
    );
    expect(() => configFromEnv({ WATCHER_CHAIN: 'tron-nile', TRANSFER_TOPIC0: TOPIC })).toThrow();
    expect(() => configFromEnv({ WATCHER_CHAIN: 'Base', TRANSFER_TOPIC0: TOPIC })).toThrow();
    expect(() => configFromEnv({ WATCHER_CHAIN: 'base', TRANSFER_TOPIC0: '0x12' })).toThrow();
    expect(() => configFromEnv({ WATCHER_CHAIN: 'base' })).toThrow();
  });
});

describe('adaptive range (§2.1)', () => {
  it('halves on a size error, never below 1', () => {
    const r = new AdaptiveRange(500n);
    r.onTooLarge();
    expect(r.size).toBe(250n);
    for (let i = 0; i < 20; i += 1) r.onTooLarge();
    expect(r.size).toBe(1n);
  });

  it('grows ×1.5 only after 10 clean scans, capped at 4× the default', () => {
    const r = new AdaptiveRange(1_000n);
    for (let i = 0; i < CLEAN_SCANS_TO_GROW - 1; i += 1) r.onClean();
    expect(r.size).toBe(1_000n);
    r.onClean();
    expect(r.size).toBe(1_500n);
    for (let i = 0; i < 100 * CLEAN_SCANS_TO_GROW; i += 1) r.onClean();
    expect(r.size).toBe(4_000n);
  });

  it('a size error resets the clean count', () => {
    const r = new AdaptiveRange(1_000n);
    for (let i = 0; i < CLEAN_SCANS_TO_GROW - 1; i += 1) r.onClean();
    r.onTooLarge();
    for (let i = 0; i < CLEAN_SCANS_TO_GROW - 1; i += 1) r.onClean();
    expect(r.size).toBe(500n);
  });

  it('classifies "more than" and timeouts as size errors, other vendor errors not', () => {
    expect(isRangeTooLarge(new VendorTimeout('slow'))).toBe(true);
    expect(isRangeTooLarge(new VendorError('query returned more than 10000 results'))).toBe(true);
    expect(isRangeTooLarge(new VendorRateLimited('429'))).toBe(false);
    expect(isRangeTooLarge(new VendorError('internal error'))).toBe(false);
    expect(isRangeTooLarge(new Error('query returned more than 10000 results'))).toBe(false);
  });
});

const cur = (last: bigint, safe: bigint | null, fin: bigint, tag = 'a'): Cursor => ({
  lastScanned: { number: last, hash: `${tag}${last}` },
  safe,
  finalized: { number: fin, hash: `${tag}${fin}` },
  vendorPinned: 'v',
});

describe('cursor invariants (GD-77 (ii), enforced in code)', () => {
  it('accepts a legal advance and a legal rewind', () => {
    expect(() => assertTransition(cur(10n, 8n, 5n), cur(20n, 18n, 15n), 'advance')).not.toThrow();
    expect(() => assertTransition(cur(10n, 8n, 5n), cur(7n, 7n, 5n), 'rewind')).not.toThrow();
  });

  it.each([
    ['finalized moves backwards', cur(10n, 8n, 5n), cur(20n, 18n, 4n), 'advance'],
    ['finalized hash changes at a height', cur(10n, 8n, 5n), cur(20n, 18n, 5n, 'b'), 'advance'],
    ['an advance that does not advance', cur(10n, 8n, 5n), cur(10n, 8n, 5n), 'advance'],
    ['a rewind that moves forward', cur(10n, 8n, 5n), cur(11n, 8n, 5n), 'rewind'],
    ['a rewind that touches finalized', cur(10n, 8n, 5n), cur(9n, 8n, 6n), 'rewind'],
    ['finalized above last_scanned', cur(10n, 8n, 5n), cur(20n, 20n, 21n), 'advance'],
    ['safe below finalized', cur(10n, 8n, 5n), cur(20n, 9n, 10n), 'advance'],
    ['safe above last_scanned', cur(10n, 8n, 5n), cur(20n, 21n, 10n), 'advance'],
  ] as const)('refuses: %s', (_name, prev, next, move) => {
    expect(() => assertTransition(prev, next, move)).toThrow(CursorInvariantViolated);
  });

  it('property: any sequence of accepted moves keeps finalized monotonic and ordered', () => {
    const prng = new Prng('cursor-property');
    let c = cur(100n, 100n, 100n);
    let accepted = 0;
    for (let i = 0; i < 2_000; i += 1) {
      // Moves near the current cursor, legal and illegal alike.
      const move = prng.int(2) === 0 ? 'advance' : 'rewind';
      const last = c.lastScanned.number + BigInt(prng.int(41)) - (move === 'rewind' ? 30n : 5n);
      const fin = c.finalized.number + BigInt(prng.int(9)) - 3n;
      const safe = prng.int(4) === 0 ? null : fin + BigInt(prng.int(21)) - 3n;
      const next = cur(last, safe, fin, prng.int(6) === 0 ? 'z' : 'a');
      try {
        assertTransition(c, next, move);
      } catch (e) {
        expect(e).toBeInstanceOf(CursorInvariantViolated);
        continue;
      }
      expect(next.finalized.number).toBeGreaterThanOrEqual(c.finalized.number);
      expect(() => assertShape(next)).not.toThrow();
      c = next;
      accepted += 1;
    }
    expect(accepted).toBeGreaterThan(10);
  });
});

describe('topic2 chunking (§2.1)', () => {
  const addrs = (n: number) =>
    Array.from({ length: n }, (_, i) => `0x${i.toString(16).padStart(40, '0')}`);
  it('chunks of ≤ 200, up to 8 chunks; above 1,600 one contract-only query', () => {
    expect(topicChunks([], 200, 8)).toEqual([]);
    expect(topicChunks(addrs(200), 200, 8).map((c) => c?.length)).toEqual([200]);
    expect(topicChunks(addrs(201), 200, 8).map((c) => c?.length)).toEqual([200, 1]);
    expect(topicChunks(addrs(1_600), 200, 8)).toHaveLength(8);
    expect(topicChunks(addrs(1_601), 200, 8)).toEqual([undefined]);
    expect(() => topicChunks(addrs(1), 0, 8)).toThrow(RangeError);
  });
});

describe('watch set and tracked assets', () => {
  const A = `0x${'Ab'.repeat(20)}`;
  it('normalises addresses to lower case and surfaces rows it cannot watch', () => {
    const s = new WatchSet([
      {
        addressId: 'addr_1',
        address: A,
        paymentId: null,
        paymentChain: null,
        watchFromBlock: null,
      },
      {
        addressId: 'addr_2',
        address: 'T-not-evm',
        paymentId: null,
        paymentChain: null,
        watchFromBlock: null,
      },
    ]);
    expect(s.size).toBe(1);
    expect(s.get(A.toLowerCase())?.addressId).toBe('addr_1');
    expect(s.get(A)).toBeUndefined();
    expect(s.rejected).toEqual([{ addressId: 'addr_2', address: 'T-not-evm' }]);
  });

  it('refuses a catalog contract that is not an address', () => {
    expect(
      () =>
        new TrackedAssets([{ assetId: 'asset_x', code: 'USDC', contract: 'nope', decimals: 6 }]),
    ).toThrow();
  });
});

const ref = (n: bigint, branch: string): BlockRef => ({
  number: n,
  hash: `${branch}${n}`,
  parentHash: `${branch}${n - 1n}`,
  timestamp: Number(n),
});

describe('fork-point walk (§4.4)', () => {
  const ring = (n: bigint): Promise<RingBlock | undefined> =>
    Promise.resolve(
      n >= 90n && n <= 110n ? { number: n, hash: `a${n}`, parentHash: `a${n - 1n}` } : undefined,
    );
  const finalized = { number: 95n, hash: 'a95' };

  it('finds the deepest block the vendor still agrees with', async () => {
    const vendor = (n: bigint) => Promise.resolve(ref(n, n <= 104n ? 'a' : 'b'));
    expect((await findForkPoint(vendor, ring, 110n, finalized)).number).toBe(104n);
  });

  it('a fork exactly at finalized is still a normal reorg', async () => {
    const vendor = (n: bigint) => Promise.resolve(ref(n, n <= 95n ? 'a' : 'b'));
    expect((await findForkPoint(vendor, ring, 110n, finalized)).number).toBe(95n);
  });

  it('a disagreement at finalized halts the chain', async () => {
    const vendor = (n: bigint) => Promise.resolve(ref(n, 'b'));
    await expect(findForkPoint(vendor, ring, 110n, finalized)).rejects.toBeInstanceOf(ChainHalted);
  });

  it('a vendor that agrees at the very block it disagreed at is inconsistent, not a fork (verifier V7)', async () => {
    const vendor = (n: bigint) => Promise.resolve(ref(n, 'a'));
    await expect(findForkPoint(vendor, ring, 110n, finalized)).rejects.toBeInstanceOf(
      RangeInconsistent,
    );
  });

  it('a gap in the ring halts the chain', async () => {
    const vendor = (n: bigint) => Promise.resolve(ref(n, 'b'));
    await expect(findForkPoint(vendor, ring, 120n, finalized)).rejects.toBeInstanceOf(ChainHalted);
  });
});

describe('event builders (§2.6 v1)', () => {
  const ctx = {
    chain: 'base-sepolia' as const,
    vendorId: 'vendorA',
    observedAt: '2026-10-16T00:00:00.000Z',
  };
  const block = ref(42n, 'a');
  const asset = { assetId: 'asset_usdc_base_sepolia', code: 'USDC', contract: '0xc0', decimals: 6 };
  const watch = {
    addressId: 'addr_1',
    address: '0x70',
    paymentId: 'pay_1',
    paymentChain: 'base-sepolia',
    watchFromBlock: 1n,
  };

  it('transfer_detected carries the frozen key and every §2.6 field', () => {
    const e = transferDetected(
      ctx,
      {
        txHash: '0xabc',
        logIndex: 3,
        block,
        contract: '0xc0',
        from: '0xf0',
        to: '0x70',
        amountBaseUnits: '25000000',
      },
      asset,
      watch,
      'latest',
    );
    expect(isId('events', e.event_id)).toBe(true);
    expect(e).toMatchObject({
      v: 1,
      kind: 'transfer_detected',
      chain: 'base-sepolia',
      family: 'evm',
      dedupe_key: 'base-sepolia:0xabc:3',
      provider: 'vendorA',
      finality_at_emit: 'latest',
      block: { number: '42', hash: 'a42', timestamp: 42 },
      tx: { hash: '0xabc', log_index: 3, detector: 'logs' },
      asset: { kind: 'erc20', contract: '0xc0', code: 'USDC', decimals: 6 },
      from: '0xf0',
      to: '0x70',
      amount_base_units: '25000000',
      watch: { address_id: 'addr_1', payment_id: 'pay_1' },
    });
    expect(Object.keys(e)).toHaveLength(16);
  });

  it('cursor_advanced and reorg_detected use the P-03 job ids', () => {
    const c = cursorAdvanced(ctx, block, cur(42n, 40n, 30n));
    expect(c.dedupe_key).toBe('base-sepolia:cursor:42');
    expect(c.cursor).toEqual({ last_scanned: '42', safe: '40', finalized: '30' });
    const r = reorgDetected(
      ctx,
      { number: 40n, hash: 'a40', parentHash: 'a39' },
      { number: 42n, hash: 'a42', parentHash: 'a41' },
      ref(43n, 'b'),
      ['k1'],
    );
    expect(r.dedupe_key).toBe('base-sepolia:reorg:a42');
    expect(r.fork_point).toEqual({ number: '40', hash: 'a40', parent_hash: 'a39' });
    expect(r.affected_dedupe_keys).toEqual(['k1']);
  });

  it('finality at emit follows the vendor tags', () => {
    expect(finalityOf(5n, 10n, 5n)).toBe('finalized');
    expect(finalityOf(6n, 10n, 5n)).toBe('safe');
    expect(finalityOf(11n, 10n, 5n)).toBe('latest');
    expect(finalityOf(11n, null, 5n)).toBe('latest');
  });
});
