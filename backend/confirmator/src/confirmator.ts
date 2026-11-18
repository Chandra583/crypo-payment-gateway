/**
 * confirmator, first slice (P2.T6.S1; 02-lld §4): drives EVM payments
 * `pending → detected → confirming → confirmed | overpaid`, and back by the
 * three allowed reorg reverts, from the watcher's outbox (`chain_events`) and
 * cursor (`chain_cursors`). No BullMQ yet: a tick polls Postgres (operator
 * ruling 2026-10-16: recompute from the outbox).
 *
 * One transaction per payment per tick, holding the payment's row lock:
 *   1. re-read the payment; leave it unless it is `pending|detected|confirming`;
 *   2. read the cursor, the dust floor (`chain_policy`, uncached, in this
 *      transaction: GD-81 iv) and the live credits;
 *   3. evaluate (classify.ts) and walk the legal edges (path.ts), each a CAS
 *      on `(payment_id, state)` (RULES.md §6.11) that also writes
 *      `asset_amount_received`;
 *   4. for an edge into a state with a webhook (not a reorg revert), the
 *      `events` row and one `webhook_outbox` row per enabled endpoint, in the
 *      same transaction (RULES.md §7.2). The resource snapshot comes from an
 *      injected `PaymentSnapshot` (operator ruling 2026-10-16): the api
 *      service owns the Payment shape, and until its serializer exists
 *      nothing can construct a Confirmator outside tests (GD-93).
 *
 * A credit is a live (not orphaned) `transfer_detected` row of the payment's
 * chain whose recipient is the payment's deposit address, whose token is the
 * payment's asset, found by the logs or block-scan detector (a balance hit
 * never credits: RULES.md §3.6), at or after the address's
 * `watch_from_block`, in a block no later than `expires_at` + 15 min (§4.3).
 *
 * Deferred (GD-92/GD-93): `underpaid` and expiry, the sweep job on
 * `confirmed` (GD-74), TRON (per-transaction finality, P2.T5), `chain_txs`,
 * the durable chain freeze, settlement.
 */
import type { Payment } from '@gateway/api-contract';
import { API_VERSION } from '@gateway/api-contract';
import { CONFIRMATION_POLICY, type ConfirmationPolicy } from '@gateway/config';
import { parseUnsigned } from '@gateway/ledger';
import {
  CHAIN_FAMILY,
  newId,
  PAYMENT_STATUS,
  type ChainKey,
  type PaymentState,
} from '@gateway/shared';
import { evaluate, type ChainCursor, type Credit, type Evaluation } from './classify.js';
import { categorizeFreeze } from './freeze.js';
import { isLiveState, pathTo } from './path.js';

export interface DbClient {
  query(text: string, values?: unknown[]): Promise<{ rows: unknown[]; rowCount: number | null }>;
  release(): void;
}

/** A `pg.Pool` satisfies it. Services connect as `app_rw`. */
export interface Db {
  connect(): Promise<DbClient>;
}

/** The Payment resource as the API serves it, read inside the transaction after the state change. */
export type PaymentSnapshot = (tx: Pick<DbClient, 'query'>, paymentId: string) => Promise<Payment>;

export interface ConfirmatorDeps {
  readonly db: Db;
  readonly snapshot: PaymentSnapshot;
  readonly clock: { nowMs(): number };
  /** The chains this worker serves: EVM only in this slice. */
  readonly chains: readonly ChainKey[];
  /** Payments evaluated per chain per tick. */
  readonly batch?: number;
  /** Stray transfers (02-lld §4.6, GD-96) opened into `manual_match` per chain per tick. */
  readonly strayBatch?: number;
}

/** §4.3: credits count until `expires_at` + this (default 15 min). */
export const ACCUMULATION_GRACE_SECONDS = 15n * 60n;

export interface Move {
  readonly paymentId: string;
  readonly from: PaymentState;
  readonly to: PaymentState;
}

export interface TickResult {
  readonly chain: ChainKey;
  readonly evaluated: number;
  readonly moves: readonly Move[];
  /** Payments that could not be evaluated (fail closed), with why. */
  readonly problems: readonly { paymentId: string; problem: string }[];
  /**
   * GD-95: non-null when this chain's tick was skipped by the durable freeze
   * (`frozen`) or the watcher's halt (`halted`), or when this tick PROMOTED
   * the chain to `frozen` (the verdict's reason). No payment moved.
   */
  readonly skip: string | null;
  /** GD-96: stray deposits opened into `manual_match` this tick (0 when the chain is skipped). */
  readonly straysOpened: number;
}

/** A payment the confirmator cannot evaluate: left as it is, and surfaced. */
export class Unevaluable extends Error {
  readonly code = 'unevaluable';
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
function int(row: Row, column: string): number {
  const v = row[column];
  if (typeof v !== 'number') throw new TypeError(`${column}: expected a number`);
  return v;
}

export class Confirmator {
  private readonly batch: number;
  private readonly strayBatch: number;

  constructor(private readonly deps: ConfirmatorDeps) {
    for (const chain of deps.chains) {
      if (CHAIN_FAMILY[chain] !== 'evm')
        throw new RangeError(`${chain}: only EVM chains in this slice (TRON needs P2.T5)`);
    }
    this.batch = deps.batch ?? 500;
    this.strayBatch = deps.strayBatch ?? 500;
  }

  async tick(): Promise<TickResult[]> {
    const out: TickResult[] = [];
    for (const chain of this.deps.chains) out.push(await this.tickChain(chain));
    return out;
  }

  private async tickChain(chain: ChainKey): Promise<TickResult> {
    // GD-95: the durable freeze gate. Under the cursor's row lock, read the
    // chain's frozen/halted status, its latest reorg, and the ring floor, and
    // categorize. A catastrophic fact (fork at/below finalized, a ring gap, a
    // vendor divergence) is promoted to `frozen` in this same transaction —
    // the in-memory watcher latch becomes the durable record (closes GD-91 ix).
    const gate = await this.freezeGate(chain);
    if (gate !== undefined) return gate;
    const policy = CONFIRMATION_POLICY[chain];
    const ids = await this.candidates(chain);
    const moves: Move[] = [];
    const problems: { paymentId: string; problem: string }[] = [];
    for (const id of ids) {
      try {
        moves.push(...(await this.evaluatePayment(chain, policy, id)));
      } catch (error) {
        if (!(error instanceof Unevaluable)) throw error;
        problems.push({ paymentId: id, problem: error.message });
      }
    }
    const strays = await this.openStrays(chain);
    return { chain, evaluated: ids.length, moves, problems, skip: null, straysOpened: strays };
  }

  /**
   * The GD-95 freeze gate. Reads the cursor (held `FOR UPDATE` so the
   * `frozen` write is atomic with the decision), the latest live
   * `reorg_detected` row, and the ring's oldest block; categorizes; and —
   * when it promotes `active`/`halted` to `frozen` — writes the new status
   * and commits in this transaction, then returns a skip `TickResult`.
   * Returns `undefined` to proceed.
   */
  private async freezeGate(chain: ChainKey): Promise<TickResult | undefined> {
    const c = await this.deps.db.connect();
    try {
      await c.query('BEGIN');
      try {
        const cur = (
          await c.query(
            `SELECT status, halt_reason, finalized_number::text AS fn
               FROM chain_cursors WHERE chain = $1 FOR UPDATE`,
            [chain],
          )
        ).rows[0] as Row | undefined;
        if (cur === undefined) {
          // No cursor yet: the watcher has not started this chain. Nothing to
          // freeze; the payment tick will find no cursor and stay put (S1 path).
          await c.query('COMMIT');
          return undefined;
        }
        const status = text(cur, 'status') as 'active' | 'halted' | 'frozen';
        const haltReason = textOrNull(cur, 'halt_reason');
        const finalized = BigInt(text(cur, 'fn'));
        // The FOR UPDATE above serializes the gate across confirmator
        // replicas: two replicas cannot both read 'active' and both promote.
        const reorg = await this.latestReorg(c, chain);
        const ringOldest = await this.ringOldest(c, chain);
        const verdict = categorizeFreeze({ status, haltReason, finalized, reorg, ringOldest });
        if (verdict.kind === 'promote') {
          await c.query('UPDATE chain_cursors SET status = $2, halt_reason = $3 WHERE chain = $1', [
            chain,
            'frozen',
            verdict.reason,
          ]);
        }
        // A skip (frozen / halted) and a promote both stop this chain's tick
        // for this tick: no candidate read, no payment may move. The promote
        // is committed with the decision that found it.
        if (verdict.kind !== 'proceed') {
          await c.query('COMMIT');
          const skip =
            verdict.kind === 'promote'
              ? verdict.reason
              : `skipped:${verdict.reason}${
                  verdict.reason === 'halted' && haltReason !== null ? `:${haltReason}` : ''
                }`;
          return { chain, evaluated: 0, moves: [], problems: [], skip, straysOpened: 0 };
        }
        await c.query('COMMIT');
        return undefined;
      } catch (error) {
        await c.query('ROLLBACK');
        throw error;
      }
    } finally {
      c.release();
    }
  }

  /** The chain's latest live `reorg_detected` row, or null. */
  private async latestReorg(
    c: DbClient,
    chain: ChainKey,
  ): Promise<{ eventId: string; forkNumber: bigint | null } | null> {
    const row = (
      await c.query(
        `SELECT id, payload->'fork_point'->>'number' AS fork
           FROM chain_events
          WHERE chain = $1 AND kind = 'reorg_detected' AND orphaned_by IS NULL
          ORDER BY observed_at DESC, id DESC LIMIT 1`,
        [chain],
      )
    ).rows[0] as Row | undefined;
    if (row === undefined) return null;
    const fork = textOrNull(row, 'fork');
    return { eventId: text(row, 'id'), forkNumber: fork === null ? null : BigInt(fork) };
  }

  /** The reorg ring's oldest surviving block (`02-lld §4.4` window floor). */
  private async ringOldest(c: DbClient, chain: ChainKey): Promise<bigint | null> {
    const row = (
      await c.query(`SELECT MIN(number)::text AS n FROM chain_recent_blocks WHERE chain = $1`, [
        chain,
      ])
    ).rows[0] as Row | undefined;
    const n = row === undefined ? null : textOrNull(row, 'n');
    return n === null ? null : BigInt(n);
  }

  /**
   * GD-96 (02-lld §4.6): a **stray** is a live, logs- or block-scan-detected
   * erc20 transfer whose (recipient address, token) pair no live payment
   * (`pending|detected|confirming`) on the chain expects — a late,
   * wrong-asset, or no-payment deposit. It is never auto-credited: one
   * `manual_match` row per `(chain, tx_ref)` is opened for the ops review
   * (the console that attaches or dismisses lands in P5). Idempotent — the
   * partial unique index makes a second tick a no-op while a row is open.
   * Counts the rows this tick opened.
   */
  private async openStrays(chain: ChainKey): Promise<number> {
    const c = await this.deps.db.connect();
    let opened = 0;
    try {
      const rows = (
        await c.query(
          `SELECT e.payload->>'to' AS dst, e.dedupe_key AS key
             FROM chain_events e
            WHERE e.chain = $1 AND e.kind = 'transfer_detected' AND e.orphaned_by IS NULL
              AND e.payload->'asset'->>'kind' = 'erc20'
              AND e.payload->'tx'->>'detector' IN ('logs','blockscan')
              AND NOT EXISTS (
                    SELECT 1 FROM payments p
                       JOIN assets a ON a.id = p.asset_id
                       JOIN deposit_addresses d ON d.id = p.deposit_address_id
                      WHERE p.state IN ('pending','detected','confirming')
                        AND a.chain_id = e.chain
                        AND a.kind = 'erc20'
                        AND a.contract_address = e.payload->'asset'->>'contract'
                        AND lower(d.address) = lower(e.payload->>'to'))
            ORDER BY e.block_number, e.dedupe_key
            LIMIT $2`,
          [chain, this.strayBatch],
        )
      ).rows as Row[];
      for (const row of rows) {
        const dst = textOrNull(row, 'dst');
        const key = textOrNull(row, 'key');
        if (dst === null || key === null) continue;
        const r = await c.query(
          `INSERT INTO manual_match (id, chain, address, tx_ref, status)
           VALUES ($1, $2, $3, $4, 'open')
           ON CONFLICT (chain, tx_ref) WHERE status = 'open' DO NOTHING`,
          [newId('manual_match'), chain, dst, key],
        );
        opened += r.rowCount ?? 0;
      }
      return opened;
    } finally {
      c.release();
    }
  }

  /**
   * GD-95: the two-person resume of a `frozen` chain. `ackedBy` must name two
   * DISTINCT operator ids; the same id twice is refused. The chain's `status`
   * returns to `active`, `halt_reason` is cleared, and the resume is recorded
   * in the cursor's `halt_reason` (the audit_log table lands with P2.T1/signer;
   * until then the durable record is here). Returns true when it cleared.
   */
  async clearFreeze(chain: ChainKey, ackedBy: readonly [string, string]): Promise<boolean> {
    const [a, b] = ackedBy;
    if (a === undefined || b === undefined)
      throw new RangeError('clearFreeze needs two operator ids');
    if (a === b) throw new RangeError('the two resume acks must be distinct operators');
    const c = await this.deps.db.connect();
    try {
      await c.query('BEGIN');
      try {
        const r = await c.query(
          `UPDATE chain_cursors
              SET status = 'active', halt_reason = $2
            WHERE chain = $1 AND status = 'frozen'`,
          [chain, `resumed:${a}|${b}`],
        );
        if (r.rowCount !== 1) {
          await c.query('ROLLBACK');
          return false; // not frozen (or no cursor): nothing to clear
        }
        await c.query('COMMIT');
        return true;
      } catch (error) {
        await c.query('ROLLBACK');
        throw error;
      }
    } finally {
      c.release();
    }
  }

  /**
   * `detected` and `confirming` payments always; `pending` ones only once a
   * live transfer to their address exists (most pending payments have none).
   */
  private async candidates(chain: ChainKey): Promise<string[]> {
    const c = await this.deps.db.connect();
    try {
      const r = await c.query(
        `SELECT p.id FROM payments p
           JOIN assets a ON a.id = p.asset_id
           JOIN deposit_addresses d ON d.id = p.deposit_address_id
          WHERE a.chain_id = $1
            AND (p.state IN ('detected', 'confirming')
                 OR (p.state = 'pending' AND EXISTS (
                      SELECT 1 FROM chain_events e
                       WHERE e.chain = $1 AND e.kind = 'transfer_detected' AND e.orphaned_by IS NULL
                         AND e.block_number >= coalesce(d.watch_from_block, 0)
                         AND e.payload->>'to' = lower(d.address))))
          ORDER BY p.id LIMIT $2`,
        [chain, this.batch],
      );
      return (r.rows as Row[]).map((row) => text(row, 'id'));
    } finally {
      c.release();
    }
  }

  private async evaluatePayment(
    chain: ChainKey,
    policy: ConfirmationPolicy,
    paymentId: string,
  ): Promise<Move[]> {
    const c = await this.deps.db.connect();
    try {
      await c.query('BEGIN');
      try {
        const moves = await this.inTransaction(c, chain, policy, paymentId);
        await c.query('COMMIT');
        return moves;
      } catch (error) {
        await c.query('ROLLBACK');
        throw error;
      }
    } finally {
      c.release();
    }
  }

  private async inTransaction(
    c: DbClient,
    chain: ChainKey,
    policy: ConfirmationPolicy,
    paymentId: string,
  ): Promise<Move[]> {
    const p = (
      await c.query(
        `SELECT p.state, p.app_id, p.merchant_id, p.asset_id, p.asset_amount_due::text AS due,
                p.asset_amount_received::text AS received, p.underpay_tolerance_bp AS under_bp,
                p.overpay_tolerance_bp AS over_bp, extract(epoch FROM p.expires_at)::bigint::text AS expires,
                a.chain_id, a.kind, a.contract_address, d.address, d.watch_from_block::text AS watch_from,
                d.assigned_payment_id AS assigned_to
           FROM payments p
           JOIN assets a ON a.id = p.asset_id
           LEFT JOIN deposit_addresses d ON d.id = p.deposit_address_id
          WHERE p.id = $1
          FOR UPDATE OF p`,
        [paymentId],
      )
    ).rows[0] as Row | undefined;
    if (p === undefined) return [];
    const state = text(p, 'state');
    if (!isLiveState(state) || text(p, 'chain_id') !== chain) return [];
    const address = textOrNull(p, 'address');
    const watchFrom = textOrNull(p, 'watch_from');
    const contract = textOrNull(p, 'contract_address');
    if (address === null) throw new Unevaluable('no deposit address');
    // GD-70: one watch_from_block per address; without it a reused address's old transfers could count.
    if (watchFrom === null) throw new Unevaluable('the deposit address has no watch_from_block');
    // A live deposit address is assigned to exactly one payment (the allocator's invariant, GD-70):
    // if it is no longer this payment, its transfers belong to another and counting them into
    // this one would double-settle. Two LIVE payments can share one address, so the guard is
    // per-payment, in the same transaction as the CAS, not a unique index on the address.
    if (textOrNull(p, 'assigned_to') !== paymentId)
      throw new Unevaluable(
        `deposit address ${address} is not assigned to this payment (a second live payment may have taken it: verify with the allocator)`,
      );
    if (text(p, 'kind') !== 'erc20' || contract === null)
      throw new Unevaluable('only token payments in this slice (native detection is later)');

    const cursor = await this.cursorOf(c, chain);
    if (cursor === undefined) return [];
    const dustFloor = await this.dustFloorOf(c, chain, text(p, 'asset_id'));
    const credits = await this.creditsOf(c, chain, {
      address: address.toLowerCase(),
      contract: contract.toLowerCase(),
      watchFrom: BigInt(watchFrom),
      lastSecond: BigInt(text(p, 'expires')) + ACCUMULATION_GRACE_SECONDS,
    });
    let result: Evaluation;
    try {
      result = evaluate(
        {
          amountDue: parseUnsigned(text(p, 'due'), 'asset_amount_due'),
          underToleranceBp: int(p, 'under_bp'),
          overToleranceBp: int(p, 'over_bp'),
        },
        credits,
        cursor,
        policy,
        dustFloor,
      );
    } catch (error) {
      if (error instanceof RangeError) throw new Unevaluable(error.message);
      throw error;
    }

    const moves: Move[] = [];
    let at: PaymentState = state;
    for (const edge of pathTo(state, result.target, CHAIN_FAMILY[chain])) {
      const r = await c.query(
        `UPDATE payments SET state = $3, asset_amount_received = $4 WHERE id = $1 AND state = $2`,
        [paymentId, edge.from, edge.to, result.received.toString()],
      );
      // Under the row lock this cannot miss; if it does, nothing of this payment commits.
      if (r.rowCount !== 1) throw new Error(`${paymentId}: CAS ${edge.from} → ${edge.to} missed`);
      const event = PAYMENT_STATUS[edge.to].event;
      // Reorg reverts emit nothing: the catalog has no revert event (02-lld §4.4).
      if (event !== null && edge.kind !== 'reorg_revert')
        await this.emit(c, paymentId, text(p, 'app_id'), text(p, 'merchant_id'), event);
      moves.push({ paymentId, from: at, to: edge.to });
      at = edge.to;
    }
    if (moves.length === 0 && text(p, 'received') !== result.received.toString()) {
      await c.query('UPDATE payments SET asset_amount_received = $3 WHERE id = $1 AND state = $2', [
        paymentId,
        state,
        result.received.toString(),
      ]);
    }
    return moves;
  }

  private async cursorOf(c: DbClient, chain: ChainKey): Promise<ChainCursor | undefined> {
    const row = (
      await c.query(
        `SELECT last_scanned_number::text AS ls, safe_number::text AS sf, finalized_number::text AS fn
           FROM chain_cursors WHERE chain = $1`,
        [chain],
      )
    ).rows[0] as Row | undefined;
    if (row === undefined) return undefined;
    const safe = textOrNull(row, 'sf');
    return {
      lastScanned: BigInt(text(row, 'ls')),
      safe: safe === null ? null : BigInt(safe),
      finalized: BigInt(text(row, 'fn')),
    };
  }

  /** GD-81: the asset's own row; a token without one is unconfigured and refused, never defaulted. */
  private async dustFloorOf(c: DbClient, chain: ChainKey, assetId: string): Promise<bigint> {
    const row = (
      await c.query(
        `SELECT dust_floor_base_units::text AS dust FROM chain_policy WHERE chain_id = $1 AND asset_id = $2`,
        [chain, assetId],
      )
    ).rows[0] as Row | undefined;
    if (row === undefined) throw new Unevaluable(`no chain_policy row for ${assetId}`);
    return parseUnsigned(text(row, 'dust'), 'dust_floor_base_units');
  }

  private async creditsOf(
    c: DbClient,
    chain: ChainKey,
    q: { address: string; contract: string; watchFrom: bigint; lastSecond: bigint },
  ): Promise<Credit[]> {
    const rows = (
      await c.query(
        `SELECT dedupe_key, block_number::text AS block, payload FROM chain_events
          WHERE chain = $1 AND kind = 'transfer_detected' AND orphaned_by IS NULL
            AND block_number >= $2 AND payload->>'to' = $3
          ORDER BY block_number, dedupe_key`,
        [chain, q.watchFrom.toString(), q.address],
      )
    ).rows as Row[];
    const credits: Credit[] = [];
    for (const row of rows) {
      const payload = row['payload'] as {
        chain?: unknown;
        to?: unknown;
        block?: { timestamp?: unknown };
        tx?: { detector?: unknown };
        asset?: { kind?: unknown; contract?: unknown };
        amount_base_units?: unknown;
      };
      if (payload.chain !== chain || payload.to !== q.address) continue;
      if (payload.asset?.kind !== 'erc20' || payload.asset.contract !== q.contract) continue;
      // A balance-detector hit goes to manual match, never to a credit (RULES.md §3.6, 02-lld §4.6).
      if (payload.tx?.detector !== 'logs' && payload.tx?.detector !== 'blockscan') continue;
      const ts = payload.block?.timestamp;
      if (typeof ts !== 'number' || !Number.isSafeInteger(ts) || ts < 0)
        throw new Unevaluable(`credit ${text(row, 'dedupe_key')} has no block timestamp`);
      if (BigInt(ts) > q.lastSecond) continue; // after the accumulation window: not this payment's
      try {
        credits.push({
          dedupeKey: text(row, 'dedupe_key'),
          block: BigInt(text(row, 'block')),
          amount: parseUnsigned(payload.amount_base_units, 'amount_base_units'),
        });
      } catch (error) {
        // A malformed outbox row (a JSON-number amount where the schema writes an
        // unsigned-integer string, or a non-string block number) must not abort the whole
        // chain's tick: it fails THIS payment closed (left as it is, surfaced in
        // TickResult.problems) and every other payment still advances.
        const key = typeof row['dedupe_key'] === 'string' ? row['dedupe_key'] : '<unknown>';
        throw new Unevaluable(
          `malformed credit ${key}: ${error instanceof Error ? error.message : 'not an Error instance'}`,
        );
      }
    }
    return credits;
  }

  /** The `events` row and its fan-out, in the caller's transaction (RULES.md §7.2). */
  private async emit(
    c: DbClient,
    paymentId: string,
    appId: string,
    merchantId: string,
    type: NonNullable<(typeof PAYMENT_STATUS)[PaymentState]['event']>,
  ): Promise<void> {
    const object = await this.deps.snapshot(c, paymentId);
    const id = newId('events');
    const createdAt = new Date(this.deps.clock.nowMs()).toISOString();
    const envelope = {
      id,
      type,
      created_at: createdAt,
      api_version: API_VERSION,
      data: { object },
    };
    await c.query(
      `INSERT INTO events (id, app_id, merchant_id, type, resource_type, resource_id, payload, created_at)
       VALUES ($1, $2, $3, $4, 'payment', $5, $6::jsonb, $7)`,
      [id, appId, merchantId, type, paymentId, JSON.stringify(envelope), createdAt],
    );
    const endpoints = (
      await c.query(
        `SELECT id FROM webhook_endpoints
          WHERE app_id = $1 AND status = 'enabled'
            AND (cardinality(enabled_events) = 0 OR $2 = ANY(enabled_events))
          ORDER BY id`,
        [appId, type],
      )
    ).rows as Row[];
    for (const e of endpoints) {
      await c.query('INSERT INTO webhook_outbox (id, event_id, endpoint_id) VALUES ($1, $2, $3)', [
        newId('webhook_outbox'),
        id,
        text(e, 'id'),
      ]);
    }
  }
}
