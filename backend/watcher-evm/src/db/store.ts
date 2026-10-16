/**
 * The watcher's Postgres side (02-lld §2.3): the cursor, the reorg ring
 * (`chain_recent_blocks`) and the outbox (`chain_events`, GD-69 (a)). Every
 * write that moves the cursor is one transaction that also writes its events
 * and ring rows, so a crash anywhere leaves either all of a range or none of
 * it, and recovery is "resume from the cursor".
 *
 * Each cursor write is a compare-and-swap on the cursor this process read: a
 * second replica, or a write this process does not know about, makes the
 * UPDATE match no row, and the whole transaction rolls back (`CursorConflict`).
 * Parameterised SQL only (gate 3).
 */
import type { ChainKey } from '@gateway/shared';
import type { ChainEventV1, ReorgDetectedEvent } from '@gateway/shared';
import { assertShape, assertTransition, type BlockId, type Cursor } from '../cursor.js';

export interface DbClient {
  query(text: string, values?: unknown[]): Promise<{ rows: unknown[]; rowCount: number | null }>;
  release(): void;
}

/** A `pg.Pool` satisfies it. Services connect as `app_rw`. */
export interface Db {
  connect(): Promise<DbClient>;
}

export class CursorConflict extends Error {
  readonly code = 'cursor_conflict';
}

/**
 * An address became watched (or was reassigned) after the watch set this
 * range was scanned with was loaded: committing would skip it for good when
 * another replica has already backfilled it (verifier V2). Nothing was
 * written; reload and rescan.
 */
export class WatchSetStale extends Error {
  readonly code = 'watch_set_stale';
}

/** Every row of a watch-set load: address ids and their assignment keys, `payment|watch_from`. */
export interface WatchKeys {
  readonly ids: readonly string[];
  readonly keys: readonly string[];
}

/** The ring disagrees with what a write assumed: nothing was written. */
export class StaleRing extends Error {
  readonly code = 'stale_ring';
}

export interface RingBlock {
  readonly number: bigint;
  readonly hash: string;
  readonly parentHash: string;
}

export interface WatchRow {
  readonly addressId: string;
  readonly address: string;
  readonly paymentId: string | null;
  /** The chain of the assigned payment's asset, when there is one. */
  readonly paymentChain: string | null;
  readonly watchFromBlock: bigint | null;
}

export interface TrackedAssetRow {
  readonly assetId: string;
  readonly code: string;
  readonly contract: string;
  readonly decimals: number;
}

type Row = Record<string, unknown>;

function text(row: Row, column: string): string {
  const v = row[column];
  if (typeof v !== 'string') throw new TypeError(`${column}: expected text, got ${typeof v}`);
  return v;
}
function textOrNull(row: Row, column: string): string | null {
  return row[column] === null ? null : text(row, column);
}
/** BIGINT arrives from pg as a decimal string. */
function big(row: Row, column: string): bigint {
  return BigInt(text(row, column));
}
function bigOrNull(row: Row, column: string): bigint | null {
  return row[column] === null ? null : big(row, column);
}

const INSERT_EVENT = `INSERT INTO chain_events (id, chain, kind, dedupe_key, block_number, payload)
  VALUES ($1, $2, $3, $4, $5, $6::jsonb)
  ON CONFLICT (dedupe_key) WHERE kind = 'transfer_detected' AND orphaned_by IS NULL DO NOTHING`;

const UPDATE_CURSOR = `UPDATE chain_cursors
  SET last_scanned_number = $2, last_scanned_hash = $3, safe_number = $4,
      finalized_number = $5, finalized_hash = $6, vendor_pinned = $7
  WHERE chain = $1 AND last_scanned_number = $8 AND last_scanned_hash = $9
    AND finalized_number = $10 AND finalized_hash = $11`;

/** The block an event is about, for the outbox's block_number column. */
function blockNumberOf(event: ChainEventV1): string {
  return event.kind === 'reorg_detected' ? event.fork_point.number : event.block.number;
}

export class WatcherStore {
  constructor(
    private readonly db: Db,
    readonly chain: ChainKey,
    private readonly ringSize: number,
  ) {}

  async readCursor(): Promise<Cursor | undefined> {
    const rows = await this.read(
      `SELECT last_scanned_number::text AS ls, last_scanned_hash AS lh, safe_number::text AS sf,
              finalized_number::text AS fn, finalized_hash AS fh, vendor_pinned AS vp
         FROM chain_cursors WHERE chain = $1`,
      [this.chain],
    );
    const row = rows[0];
    if (row === undefined) return undefined;
    const lh = textOrNull(row, 'lh');
    const fh = textOrNull(row, 'fh');
    if (lh === null || fh === null)
      throw new TypeError(
        `${this.chain}: the cursor row has no block hashes; it was not written by a watcher`,
      );
    const cursor: Cursor = {
      lastScanned: { number: big(row, 'ls'), hash: lh },
      safe: bigOrNull(row, 'sf'),
      finalized: { number: big(row, 'fn'), hash: fh },
      vendorPinned: textOrNull(row, 'vp'),
    };
    assertShape(cursor);
    return cursor;
  }

  /**
   * First start on a chain: the cursor and the ring begin at a finalized block
   * (GD-91). Addresses older than it are covered by late activation.
   */
  async bootstrap(at: RingBlock): Promise<void> {
    await this.tx(async (c) => {
      const made = await c.query(
        `INSERT INTO chain_cursors (chain, last_scanned_number, last_scanned_hash, safe_number, finalized_number, finalized_hash)
         VALUES ($1, $2, $3, $2, $2, $3) ON CONFLICT (chain) DO NOTHING`,
        [this.chain, at.number.toString(), at.hash],
      );
      if (made.rowCount === 1) {
        await c.query(
          'INSERT INTO chain_recent_blocks (chain, number, hash, parent_hash) VALUES ($1, $2, $3, $4)',
          [this.chain, at.number.toString(), at.hash, at.parentHash],
        );
      }
    });
  }

  async ringBlock(n: bigint): Promise<RingBlock | undefined> {
    const rows = await this.read(
      'SELECT hash, parent_hash FROM chain_recent_blocks WHERE chain = $1 AND number = $2',
      [this.chain, n.toString()],
    );
    const row = rows[0];
    return row === undefined
      ? undefined
      : { number: n, hash: text(row, 'hash'), parentHash: text(row, 'parent_hash') };
  }

  /** The lowest height the ring holds, or undefined when it is empty. */
  async ringFloor(): Promise<bigint | undefined> {
    const rows = await this.read(
      'SELECT min(number)::text AS n FROM chain_recent_blocks WHERE chain = $1',
      [this.chain],
    );
    const n = rows[0]?.['n'];
    return typeof n === 'string' ? BigInt(n) : undefined;
  }

  /** §2.7: the EVM plane's active and grace addresses (one address serves every EVM chain). */
  async loadWatchSet(): Promise<WatchRow[]> {
    const rows = await this.read(
      `SELECT d.id, d.address, d.assigned_payment_id, d.watch_from_block::text AS wf, a.chain_id AS pc
         FROM deposit_addresses d
         LEFT JOIN payments p ON p.id = d.assigned_payment_id
         LEFT JOIN assets a ON a.id = p.asset_id
        WHERE d.chain_family = 'evm' AND d.watch_status IN ('active', 'grace')`,
      [],
    );
    return rows.map((r) => ({
      addressId: text(r, 'id'),
      address: text(r, 'address'),
      paymentId: textOrNull(r, 'assigned_payment_id'),
      paymentChain: textOrNull(r, 'pc'),
      watchFromBlock: bigOrNull(r, 'wf'),
    }));
  }

  /** §2.1: the chain's enabled token contracts; decimals only from `assets` (RULES.md §2.2). */
  async loadTrackedAssets(): Promise<TrackedAssetRow[]> {
    const rows = await this.read(
      `SELECT id, symbol, contract_address, decimals FROM assets
        WHERE chain_id = $1 AND kind = 'erc20' AND enabled ORDER BY id`,
      [this.chain],
    );
    return rows.map((r) => {
      const decimals = r['decimals'];
      if (typeof decimals !== 'number') throw new TypeError('decimals: expected a number');
      return {
        assetId: text(r, 'id'),
        code: text(r, 'symbol'),
        contract: text(r, 'contract_address'),
        decimals,
      };
    });
  }

  /**
   * One scanned range: cursor CAS first (it takes the row lock), then the
   * ring rows, the ring trim, and the events. Returns how many transfer rows
   * were new (the rest were already recorded: replays die on the dedupe key).
   */
  async commitRange(input: {
    prev: Cursor;
    next: Cursor;
    blocks: readonly RingBlock[];
    events: readonly ChainEventV1[];
    /** The watch set the range was scanned with. */
    watchKeys: WatchKeys;
  }): Promise<{ newTransfers: number }> {
    assertTransition(input.prev, input.next, 'advance');
    return this.tx(async (c) => {
      await this.casCursor(c, input.prev, input.next);
      // Any watched assignment that could have a transfer in this range and is
      // not in the set it was scanned with refuses the commit (verifier V2).
      const missing = await c.query(
        `SELECT d.id FROM deposit_addresses d
          WHERE d.chain_family = 'evm' AND d.watch_status IN ('active', 'grace')
            AND (d.watch_from_block IS NULL OR d.watch_from_block <= $3)
            AND NOT EXISTS (
              SELECT 1 FROM unnest($1::text[], $2::text[]) AS k(id, key)
               WHERE k.id = d.id
                 AND k.key = coalesce(d.assigned_payment_id, '') || '|' || coalesce(d.watch_from_block::text, ''))
          LIMIT 1`,
        [input.watchKeys.ids, input.watchKeys.keys, input.next.lastScanned.number.toString()],
      );
      if ((missing.rowCount ?? 0) > 0)
        throw new WatchSetStale(`${this.chain}: the watch set changed since it was loaded`);
      if (input.blocks.length > 0) {
        await c.query(
          `INSERT INTO chain_recent_blocks (chain, number, hash, parent_hash)
           SELECT $1, b.n, b.h, b.p FROM unnest($2::bigint[], $3::text[], $4::text[]) AS b(n, h, p)`,
          [
            this.chain,
            input.blocks.map((b) => b.number.toString()),
            input.blocks.map((b) => b.hash),
            input.blocks.map((b) => b.parentHash),
          ],
        );
      }
      // The ring keeps the last `ringSize` blocks, and never drops a block at or
      // above finalized: a fork can be anywhere above it (GD-91).
      const window = input.next.lastScanned.number - BigInt(this.ringSize) + 1n;
      const keepFrom = window < input.next.finalized.number ? window : input.next.finalized.number;
      await c.query('DELETE FROM chain_recent_blocks WHERE chain = $1 AND number < $2', [
        this.chain,
        keepFrom.toString(),
      ]);
      let newTransfers = 0;
      for (const event of input.events) {
        const r = await this.insertEvent(c, event);
        if (event.kind === 'transfer_detected') newTransfers += r;
      }
      return { newTransfers };
    });
  }

  /**
   * The normal reorg procedure (02-lld §4.4, fork above finalized): one
   * `reorg_detected` naming every transfer recorded above the fork, those rows
   * marked orphaned (so a re-inclusion is recorded again), the ring and the
   * cursor rewound to the fork. Finalized is untouched.
   */
  async commitReorg(input: {
    prev: Cursor;
    fork: RingBlock;
    vendorId: string;
    event: (affectedDedupeKeys: string[]) => ReorgDetectedEvent;
  }): Promise<{ affected: string[] }> {
    const prev = input.prev;
    const safe =
      prev.safe === null ? null : prev.safe < input.fork.number ? prev.safe : input.fork.number;
    const next: Cursor = {
      lastScanned: { number: input.fork.number, hash: input.fork.hash },
      safe,
      finalized: prev.finalized,
      vendorPinned: input.vendorId,
    };
    assertTransition(prev, next, 'rewind');
    return this.tx(async (c) => {
      await this.casCursor(c, prev, next);
      const orphaned = (
        await c.query(
          `SELECT id, dedupe_key FROM chain_events
            WHERE chain = $1 AND kind = 'transfer_detected' AND orphaned_by IS NULL AND block_number > $2
            ORDER BY block_number, dedupe_key FOR UPDATE`,
          [this.chain, input.fork.number.toString()],
        )
      ).rows as Row[];
      const keys = orphaned.map((r) => text(r, 'dedupe_key'));
      const event = input.event(keys);
      await this.insertEvent(c, event);
      if (orphaned.length > 0) {
        await c.query('UPDATE chain_events SET orphaned_by = $1 WHERE id = ANY($2::text[])', [
          event.event_id,
          orphaned.map((r) => text(r, 'id')),
        ]);
      }
      await c.query('DELETE FROM chain_recent_blocks WHERE chain = $1 AND number > $2', [
        this.chain,
        input.fork.number.toString(),
      ]);
      return { affected: keys };
    });
  }

  /**
   * Late activation (§2.7.3): transfers found below the cursor for a newly
   * watched address. The cursor does not move; the write happens only if the
   * cursor is still where the scan assumed and every block the events sit in
   * still has the ring's hash (a reorg the main loop has not seen yet aborts
   * it with `StaleRing`). A block below the ring floor and below finalized is
   * final and needs no check.
   */
  async commitBackfill(input: {
    expect: BlockId;
    blocks: readonly BlockId[];
    events: readonly ChainEventV1[];
  }): Promise<{ newTransfers: number }> {
    return this.tx(async (c) => {
      const cur = (
        await c.query(
          `SELECT last_scanned_number::text AS ls, last_scanned_hash AS lh, finalized_number::text AS fn
             FROM chain_cursors WHERE chain = $1 FOR UPDATE`,
          [this.chain],
        )
      ).rows[0] as Row | undefined;
      if (
        cur === undefined ||
        big(cur, 'ls') !== input.expect.number ||
        textOrNull(cur, 'lh') !== input.expect.hash
      ) {
        throw new CursorConflict(`${this.chain}: the cursor moved during the backfill`);
      }
      const finalized = big(cur, 'fn');
      for (const b of input.blocks) {
        const ring = (
          await c.query('SELECT hash FROM chain_recent_blocks WHERE chain = $1 AND number = $2', [
            this.chain,
            b.number.toString(),
          ])
        ).rows[0] as Row | undefined;
        if (ring === undefined ? b.number >= finalized : text(ring, 'hash') !== b.hash) {
          throw new StaleRing(`${this.chain}: block ${b.number} is not the recorded one`);
        }
      }
      let newTransfers = 0;
      for (const event of input.events) newTransfers += await this.insertEvent(c, event);
      return { newTransfers };
    });
  }

  private async casCursor(c: DbClient, prev: Cursor, next: Cursor): Promise<void> {
    const r = await c.query(UPDATE_CURSOR, [
      this.chain,
      next.lastScanned.number.toString(),
      next.lastScanned.hash,
      next.safe === null ? null : next.safe.toString(),
      next.finalized.number.toString(),
      next.finalized.hash,
      next.vendorPinned,
      prev.lastScanned.number.toString(),
      prev.lastScanned.hash,
      prev.finalized.number.toString(),
      prev.finalized.hash,
    ]);
    if (r.rowCount !== 1)
      throw new CursorConflict(`${this.chain}: the cursor is not the one this scan started from`);
  }

  private async insertEvent(c: DbClient, event: ChainEventV1): Promise<number> {
    const r = await c.query(INSERT_EVENT, [
      event.event_id,
      event.chain,
      event.kind,
      event.dedupe_key,
      blockNumberOf(event),
      JSON.stringify(event),
    ]);
    return r.rowCount ?? 0;
  }

  private async read(sql: string, values: unknown[]): Promise<Row[]> {
    const c = await this.db.connect();
    try {
      return (await c.query(sql, values)).rows as Row[];
    } finally {
      c.release();
    }
  }

  private async tx<T>(fn: (c: DbClient) => Promise<T>): Promise<T> {
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      try {
        const value = await fn(c);
        await c.query('COMMIT');
        return value;
      } catch (error) {
        await c.query('ROLLBACK');
        throw error;
      }
    } finally {
      c.release();
    }
  }
}
