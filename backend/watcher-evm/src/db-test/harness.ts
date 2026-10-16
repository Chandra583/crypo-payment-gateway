/**
 * A watcher on a fake base-sepolia with two fake vendors, writing to the
 * throwaway Postgres as app_rw. The tracked token is the catalog's real
 * base-sepolia USDC row (migration 007); a second contract on the fake chain
 * is not in the catalog, so the watcher must ignore it.
 */
import { randomInt } from 'node:crypto';
import {
  createProviderPool,
  DEFAULT_SHARES_BP,
  type BlockRef,
  type ChainAdapter,
  type ChainIdProbe,
  type LogQuery,
  type ProviderPool,
  type TransferLog,
} from '@gateway/chain-adapter';
import {
  addressMaker,
  FAKE_NUMERIC_CHAIN_ID,
  FAKE_TRANSFER_TOPIC0,
  FakeChain,
  FakeChainAdapter,
  ManualClock,
} from '@gateway/chain-adapter/testing';
import { newId } from '@gateway/shared';
import type pg from 'pg';
import { RING_SIZE } from '../config.js';
import { WatcherStore, type Db } from '../db/store.js';
import { Watcher } from '../watcher.js';

export const CHAIN = 'base-sepolia';
export const USDC = '0x036cbd53842c5426634e7929541ec2318f3dcf7e';
export const USDC_ASSET = 'asset_usdc_base_sepolia';

/** A ChainAdapter that delegates to a fake and can run a hook before answering getLogsRange. */
export class HookedAdapter implements ChainAdapter, ChainIdProbe {
  beforeLogs: ((q: LogQuery) => Promise<void>) | undefined;
  constructor(readonly inner: FakeChainAdapter) {}
  get chain() {
    return this.inner.chain;
  }
  get family() {
    return this.inner.family;
  }
  get caps() {
    return this.inner.caps;
  }
  getChainId() {
    return this.inner.getChainId();
  }
  getBlockRef(at: Parameters<ChainAdapter['getBlockRef']>[0]): Promise<BlockRef> {
    return this.inner.getBlockRef(at);
  }
  getBlockWithTxs(n: bigint) {
    return this.inner.getBlockWithTxs(n);
  }
  async getLogsRange(q: LogQuery): Promise<TransferLog[]> {
    const hook = this.beforeLogs;
    if (hook !== undefined) {
      this.beforeLogs = undefined;
      await hook(q);
    }
    return this.inner.getLogsRange(q);
  }
  getNativeBalance(addr: string, at?: Parameters<ChainAdapter['getNativeBalance']>[1]) {
    return this.inner.getNativeBalance(addr, at);
  }
  getTokenBalance(c: string, addr: string, at?: Parameters<ChainAdapter['getTokenBalance']>[2]) {
    return this.inner.getTokenBalance(c, addr, at);
  }
  getTxStatus(h: string) {
    return this.inner.getTxStatus(h);
  }
  getTransactionCount(addr: string, at: 'latest' | 'pending') {
    return this.inner.getTransactionCount(addr, at);
  }
  feeEstimate() {
    return this.inner.feeEstimate();
  }
  buildTransfer(...args: Parameters<ChainAdapter['buildTransfer']>) {
    return this.inner.buildTransfer(...args);
  }
  broadcast(...args: Parameters<ChainAdapter['broadcast']>) {
    return this.inner.broadcast(...args);
  }
}

export interface EventRow {
  id: string;
  kind: string;
  dedupe_key: string;
  block_number: string | null;
  orphaned_by: string | null;
  payload: Record<string, unknown>;
}

export interface World {
  fake: FakeChain;
  /** Vendor B's chain: the same object as `fake` unless the test gave B its own. */
  fakeB: FakeChain;
  clock: ManualClock;
  a: HookedAdapter;
  b: HookedAdapter;
  pool: ProviderPool;
  store: WatcherStore;
  watcher: Watcher;
  holder: string;
  other: string;
  next: () => string;
  /** A deposit address assigned to a base-sepolia USDC payment, watched from `watchFrom`. */
  watch(address: string, watchFrom?: bigint | null): Promise<string>;
  send(to: string, amount: bigint, options?: { contract?: string; success?: boolean }): string;
  events(kind?: string): Promise<EventRow[]>;
  ring(): Promise<bigint[]>;
  /** Steps until idle (at most `max` steps); returns the results. */
  drain(max?: number): Promise<Awaited<ReturnType<Watcher['step']>>[]>;
}

export interface WorldOptions {
  rangeDefault?: bigint;
  ringSize?: number;
  /** Give vendor B an independent copy of the chain (to make the vendors disagree). */
  cloneForB?: boolean;
  label?: string;
}

export class Fixtures {
  private merchant = '';
  private app = '';
  private readonly addresses: string[] = [];
  private readonly payments: string[] = [];

  constructor(
    private readonly owner: pg.Client,
    private readonly db: Db,
  ) {}

  async init(): Promise<void> {
    this.merchant = newId('merchants');
    this.app = newId('apps');
    await this.owner.query(
      'INSERT INTO merchants (id, legal_name, display_name) VALUES ($1, $2, $2)',
      [this.merchant, 'Watcher Test Co'],
    );
    await this.owner.query(
      `INSERT INTO apps (id, merchant_id, name, environment) VALUES ($1, $2, $3, 'test')`,
      [this.app, this.merchant, `app ${this.app}`],
    );
  }

  /** Removes everything a world wrote, so each test starts from an empty chain. */
  async reset(): Promise<void> {
    // Transfers first: an orphaned transfer references its reorg event.
    await this.owner.query(
      `DELETE FROM chain_events WHERE chain = $1 AND kind = 'transfer_detected'`,
      [CHAIN],
    );
    await this.owner.query('DELETE FROM chain_events WHERE chain = $1', [CHAIN]);
    await this.owner.query('DELETE FROM chain_recent_blocks WHERE chain = $1', [CHAIN]);
    await this.owner.query('DELETE FROM chain_cursors WHERE chain = $1', [CHAIN]);
    await this.owner.query('DELETE FROM deposit_addresses WHERE id = ANY($1::text[])', [
      this.addresses.splice(0),
    ]);
    await this.owner.query('DELETE FROM payments WHERE id = ANY($1::text[])', [
      this.payments.splice(0),
    ]);
  }

  async world(options: WorldOptions = {}): Promise<World> {
    const clock = new ManualClock();
    const next = addressMaker(CHAIN, options.label ?? 'watcher');
    const holder = next();
    const otherContract = next();
    const fake = new FakeChain({
      chain: CHAIN,
      numericChainId: FAKE_NUMERIC_CHAIN_ID[CHAIN],
      autoLag: { safe: 2n, finalized: 5n },
      // The holder pays fees in the native coin; without it every transfer fails.
      genesis: {
        native: { [holder]: 10n ** 24n },
        tokens: { [USDC]: { [holder]: 10n ** 15n }, [otherContract]: { [holder]: 10n ** 15n } },
      },
    });
    // Same salt: B mines the same blocks as A until a test makes them diverge.
    const fakeB = options.cloneForB === true ? fake.clone() : fake;
    const a = new HookedAdapter(new FakeChainAdapter(fake, { vendorId: 'vendorA', clock }));
    const b = new HookedAdapter(new FakeChainAdapter(fakeB, { vendorId: 'vendorB', clock }));
    const pool = await createProviderPool({
      chain: CHAIN,
      expectedChainId: FAKE_NUMERIC_CHAIN_ID[CHAIN],
      primary: { vendorId: 'vendorA', weight: 1, adapter: a },
      secondary: { vendorId: 'vendorB', weight: 1, adapter: b },
      clock,
      budget: { cuPerSecond: 10n ** 9n, cuPerDay: 10n ** 12n, sharesBp: DEFAULT_SHARES_BP },
      costOf: () => 1n,
    });
    const ringSize = options.ringSize ?? RING_SIZE;
    const store = new WatcherStore(this.db, CHAIN, ringSize);
    const watcher = new Watcher({
      config: {
        chain: CHAIN,
        rangeDefault: options.rangeDefault ?? 2_000n,
        transferTopic0: FAKE_TRANSFER_TOPIC0,
        ringSize,
        watchSetReloadMs: 60_000,
      },
      pool,
      store,
      clock,
    });
    const owner = this.owner;
    const { merchant, app: appId, addresses, payments } = this;
    return {
      fake,
      fakeB,
      clock,
      a,
      b,
      pool,
      store,
      watcher,
      holder,
      other: otherContract,
      next,
      async watch(address, watchFrom = 0n) {
        const payment = newId('payments');
        await owner.query(
          `INSERT INTO payments (id, merchant_id, app_id, fiat_amount_minor, fiat_currency, asset_id,
             asset_amount_due, quote_rate, quote_expires_at, expires_at)
           VALUES ($1, $2, $3, 1000, 'USD', $4, 10000000, 1, now() + interval '15 minutes', now() + interval '1 hour')`,
          [payment, merchant, appId, USDC_ASSET],
        );
        payments.push(payment);
        const id = newId('deposit_addresses');
        const index = randomInt(1, 2 ** 31);
        await owner.query(
          `INSERT INTO deposit_addresses (id, chain_family, address, derivation_path, derivation_index, merchant_id,
             status, assigned_payment_id, watch_status, watch_from_block)
           VALUES ($1, 'evm', $2, $3, $4, $5, 'assigned', $6, 'active', $7)`,
          [
            id,
            address,
            `m/44'/60'/0'/0/${index}`,
            index,
            merchant,
            payment,
            watchFrom === null ? null : watchFrom.toString(),
          ],
        );
        addresses.push(id);
        return id;
      },
      send(to, amount, opts = {}) {
        return fake.submitTokenTransfer({
          contract: opts.contract ?? USDC,
          from: holder,
          to,
          amount,
          ...(opts.success === undefined ? {} : { success: opts.success }),
        });
      },
      async events(kind) {
        const r = await owner.query<EventRow>(
          `SELECT id, kind, dedupe_key, block_number::text AS block_number, orphaned_by, payload
             FROM chain_events WHERE chain = $1 AND ($2::text IS NULL OR kind = $2)
            ORDER BY block_number NULLS LAST, id`,
          [CHAIN, kind ?? null],
        );
        return r.rows;
      },
      async ring() {
        const r = await owner.query<{ n: string }>(
          'SELECT number::text AS n FROM chain_recent_blocks WHERE chain = $1 ORDER BY number',
          [CHAIN],
        );
        return r.rows.map((x) => BigInt(x.n));
      },
      async drain(max = 50) {
        const out = [];
        for (let i = 0; i < max; i += 1) {
          const r = await watcher.step();
          out.push(r);
          if (r.kind === 'idle') return out;
        }
        throw new Error(
          `not idle after ${max} steps: ${JSON.stringify(out.slice(-3), (_k, v: unknown) => (typeof v === 'bigint' ? v.toString() : v))}`,
        );
      },
    };
  }
}
