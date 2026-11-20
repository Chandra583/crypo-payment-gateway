/**
 * Fixtures for the confirmator DB suite, written by the owner the way the
 * other services would: a merchant, app and webhook endpoints; payments on
 * optimism-sepolia USDC (the catalog row of migration 007, dust 10 000) with
 * an assigned deposit address; the watcher's cursor and outbox rows, shaped
 * as `@gateway/shared` builds them.
 */
import { randomBytes, randomInt } from 'node:crypto';
import {
  CHAIN_EVENT_SCHEMA_VERSION,
  newId,
  reorgJobId,
  tokenDedupeKey,
  type ReorgDetectedEvent,
  type TransferDetectedEvent,
} from '@gateway/shared';
import type pg from 'pg';
import type { Payment } from '@gateway/api-contract';
import type { PaymentSnapshot } from '../confirmator.js';

export const CHAIN = 'optimism-sepolia';
export const USDC = '0x5fd84259d66cd46123540766be93dfe6d43130d7';
export const USDC_ASSET = 'asset_usdc_optimism_sepolia';
export const DUST = 10_000n;

const hex = (bytes: number) => `0x${randomBytes(bytes).toString('hex')}`;

/** A stand-in for the api service's Payment serializer: what the transaction sees, after the CAS. */
export const testSnapshot: PaymentSnapshot = async (tx, paymentId) => {
  const r = await tx.query(
    'SELECT state, asset_amount_received::text AS received FROM payments WHERE id = $1',
    [paymentId],
  );
  const row = r.rows[0] as { state: string; received: string };
  return {
    id: paymentId,
    object: 'payment',
    status: row.state,
    amount_paid: row.received,
  } as unknown as Payment;
};

export interface PaymentFixture {
  readonly id: string;
  readonly address: string;
  readonly addressId: string;
}

export class World {
  merchant = '';
  app = '';
  private readonly payments: string[] = [];
  private readonly addresses: string[] = [];
  private readonly endpoints: string[] = [];

  constructor(private readonly owner: pg.Client) {}

  async init(): Promise<void> {
    this.merchant = newId('merchants');
    this.app = newId('apps');
    await this.owner.query(
      'INSERT INTO merchants (id, legal_name, display_name) VALUES ($1, $2, $2)',
      [this.merchant, 'Confirmator Test Co'],
    );
    await this.owner.query(
      `INSERT INTO apps (id, merchant_id, name, environment) VALUES ($1, $2, $3, 'test')`,
      [this.app, this.merchant, `app ${this.app}`],
    );
  }

  async reset(): Promise<void> {
    const o = this.owner;
    await o.query(
      'DELETE FROM webhook_outbox WHERE event_id IN (SELECT id FROM events WHERE app_id = $1)',
      [this.app],
    );
    await o.query('DELETE FROM webhook_outbox WHERE endpoint_id = ANY($1::text[])', [
      this.endpoints,
    ]);
    await o.query('DELETE FROM events WHERE app_id = $1', [this.app]);
    await o.query('DELETE FROM webhook_endpoints WHERE id = ANY($1::text[])', [
      this.endpoints.splice(0),
    ]);
    await o.query(`DELETE FROM chain_events WHERE chain = $1 AND kind = 'transfer_detected'`, [
      CHAIN,
    ]);
    await o.query('DELETE FROM chain_events WHERE chain = $1', [CHAIN]);
    await o.query('DELETE FROM chain_recent_blocks WHERE chain = $1', [CHAIN]);
    await o.query('DELETE FROM chain_cursors WHERE chain = $1', [CHAIN]);
    await o.query('DELETE FROM manual_match WHERE chain = $1', [CHAIN]);
    await o.query('UPDATE payments SET deposit_address_id = NULL WHERE id = ANY($1::text[])', [
      this.payments,
    ]);
    await o.query('DELETE FROM deposit_addresses WHERE id = ANY($1::text[])', [
      this.addresses.splice(0),
    ]);
    await o.query('DELETE FROM payments WHERE id = ANY($1::text[])', [this.payments.splice(0)]);
  }

  async endpoint(enabledEvents: string[] = [], status = 'enabled'): Promise<string> {
    const id = newId('webhook_endpoints');
    await this.owner.query(
      `INSERT INTO webhook_endpoints (id, app_id, url, secret_enc, dek_id, enabled_events, status)
       VALUES ($1, $2, 'https://example.test/hook', '\\x00', 'dek', $3::text[], $4)`,
      [id, this.app, enabledEvents, status],
    );
    this.endpoints.push(id);
    return id;
  }

  /** A `pending` USDC payment of 1 USDC (tolerances 50/100 bp) with an assigned address. */
  async payment(
    options: {
      due?: bigint;
      watchFrom?: bigint | null;
      expiresInSeconds?: number;
      asset?: string;
    } = {},
  ): Promise<PaymentFixture> {
    const id = newId('payments');
    const addressId = newId('deposit_addresses');
    const address = hex(20);
    const index = randomInt(1, 2 ** 31);
    await this.owner.query(
      `INSERT INTO payments (id, merchant_id, app_id, state, fiat_amount_minor, fiat_currency, asset_id,
         asset_amount_due, quote_rate, quote_expires_at, expires_at, underpay_tolerance_bp, overpay_tolerance_bp)
       VALUES ($1, $2, $3, 'pending', 100, 'USD', $4, $5, 1, now() + interval '15 minutes',
         now() + make_interval(secs => $6), 50, 100)`,
      [
        id,
        this.merchant,
        this.app,
        options.asset ?? USDC_ASSET,
        (options.due ?? 1_000_000n).toString(),
        options.expiresInSeconds ?? 3_600,
      ],
    );
    this.payments.push(id);
    const watchFrom = options.watchFrom === undefined ? 0n : options.watchFrom;
    await this.owner.query(
      `INSERT INTO deposit_addresses (id, chain_family, address, derivation_path, derivation_index, merchant_id,
         status, assigned_payment_id, watch_status, watch_from_block)
       VALUES ($1, 'evm', $2, $3, $4, $5, 'assigned', $6, 'active', $7)`,
      [
        addressId,
        address,
        `m/44'/60'/0'/0/${index}`,
        index,
        this.merchant,
        id,
        watchFrom === null ? null : watchFrom.toString(),
      ],
    );
    this.addresses.push(addressId);
    await this.owner.query('UPDATE payments SET deposit_address_id = $2 WHERE id = $1', [
      id,
      addressId,
    ]);
    return { id, address, addressId };
  }

  /**
   * The watcher's cursor for the chain. A cursor advance means the watcher's
   * scan is healthy again, so the fast-path halt is cleared to `active`
   * (009's up shape keeps the column; a durable `frozen` is NOT cleared by an
   * advance — that is the point of the freeze: only a two-person resume).
   */
  async cursor(lastScanned: bigint, safe: bigint | null, finalized: bigint): Promise<void> {
    await this.owner.query(
      `INSERT INTO chain_cursors (chain, last_scanned_number, last_scanned_hash, safe_number, finalized_number, finalized_hash)
       VALUES ($1, $2, 'h', $3, $4, 'f')
       ON CONFLICT (chain) DO UPDATE SET last_scanned_number = $2, safe_number = $3, finalized_number = $4`,
      [CHAIN, lastScanned.toString(), safe === null ? null : safe.toString(), finalized.toString()],
    );
    // A scan means the watcher is healthy: clear the transient halt, keep a
    // durable frozen (009: only a two-person resume unfreezes, 02-lld §4.4).
    await this.owner.query(
      "UPDATE chain_cursors SET status = 'active', halt_reason = NULL WHERE chain = $1 AND status = 'halted'",
      [CHAIN],
    );
  }

  /** Seed the reorg ring with a run of blocks `[from, to]` (one fake hash each). */
  async ring(from: bigint, to: bigint, chain: string = CHAIN): Promise<void> {
    for (let n = from; n <= to; n += 1n) {
      await this.owner.query(
        `INSERT INTO chain_recent_blocks (chain, number, hash, parent_hash)
         VALUES ($1, $2, 'h' || $3, 'p' || $3)
         ON CONFLICT (chain, number) DO NOTHING`,
        [chain, n.toString(), n.toString()],
      );
    }
  }

  /** Set the cursor's freeze status directly (what a halt/freeze write leaves). */
  async setStatus(
    status: 'active' | 'halted' | 'frozen',
    haltReason: string | null = null,
  ): Promise<void> {
    await this.owner.query(
      'UPDATE chain_cursors SET status = $2, halt_reason = $3 WHERE chain = $1',
      [CHAIN, status, haltReason],
    );
  }

  /** The chain's `manual_match` rows (009, GD-96). */
  async manualMatches(): Promise<{ txRef: string; status: string; address: string }[]> {
    const r = await this.owner.query<{ tx_ref: string; status: string; address: string }>(
      'SELECT tx_ref, status, address FROM manual_match WHERE chain = $1 ORDER BY tx_ref',
      [CHAIN],
    );
    return r.rows.map((x) => ({ txRef: x.tx_ref, status: x.status, address: x.address }));
  }

  /** A `transfer_detected` row as the watcher writes it. Returns the event id. */
  async transfer(
    to: string,
    amount: bigint,
    block: bigint,
    options: {
      contract?: string;
      detector?: 'logs' | 'blockscan' | 'balance';
      timestamp?: number;
      chain?: string;
      logIndex?: number;
    } = {},
  ): Promise<{ id: string; dedupeKey: string }> {
    const chain = (options.chain ?? CHAIN) as typeof CHAIN;
    const txHash = hex(32);
    const dedupeKey = tokenDedupeKey(chain, txHash, options.logIndex ?? 0);
    const event: TransferDetectedEvent = {
      v: CHAIN_EVENT_SCHEMA_VERSION,
      event_id: newId('events'),
      kind: 'transfer_detected',
      chain,
      family: 'evm',
      dedupe_key: dedupeKey,
      observed_at: new Date().toISOString(),
      provider: 'vendorA',
      finality_at_emit: 'latest',
      block: {
        number: block.toString(),
        hash: hex(32),
        timestamp: options.timestamp ?? Math.floor(Date.now() / 1000),
      },
      tx: { hash: txHash, log_index: options.logIndex ?? 0, detector: options.detector ?? 'logs' },
      asset: { kind: 'erc20', contract: options.contract ?? USDC, code: 'USDC', decimals: 6 },
      from: hex(20),
      to,
      amount_base_units: amount.toString(),
      watch: { address_id: 'addr_x', payment_id: null },
    };
    await this.owner.query(
      `INSERT INTO chain_events (id, chain, kind, dedupe_key, block_number, payload)
       VALUES ($1, $2, 'transfer_detected', $3, $4, $5::jsonb)`,
      [event.event_id, chain, dedupeKey, block.toString(), JSON.stringify(event)],
    );
    return { id: event.event_id, dedupeKey };
  }

  /**
   * A `reorg_detected` row (what the watcher's rewind writes) at the given fork
   * point. Returns the reorg event id. Use `orphan` for the combined insert +
   * orphan-mark; use this when a test wants the reorg row alone (the freeze
   * gate reads it) and marks orphans separately.
   */
  async reorgAt(forkBlock: bigint): Promise<string> {
    const ref = { number: forkBlock.toString(), hash: hex(32), parent_hash: hex(32) };
    const event: ReorgDetectedEvent = {
      v: CHAIN_EVENT_SCHEMA_VERSION,
      event_id: newId('events'),
      kind: 'reorg_detected',
      chain: CHAIN,
      family: 'evm',
      dedupe_key: reorgJobId(CHAIN, ref.hash),
      observed_at: new Date().toISOString(),
      provider: 'vendorA',
      finality_at_emit: 'latest',
      block: { number: forkBlock.toString(), hash: ref.hash, timestamp: 0 },
      fork_point: ref,
      old_tip: ref,
      new_tip: ref,
      affected_dedupe_keys: [],
    };
    await this.owner.query(
      `INSERT INTO chain_events (id, chain, kind, dedupe_key, block_number, payload)
       VALUES ($1, $2, 'reorg_detected', $3, $4, $5::jsonb)`,
      [event.event_id, CHAIN, event.dedupe_key, forkBlock.toString(), JSON.stringify(event)],
    );
    return event.event_id;
  }

  /** A `reorg_detected` row that orphans the given transfer rows (the watcher's rewind). */
  async orphan(transferIds: string[], forkBlock: bigint): Promise<void> {
    const id = await this.reorgAt(forkBlock);
    await this.owner.query('UPDATE chain_events SET orphaned_by = $1 WHERE id = ANY($2::text[])', [
      id,
      transferIds,
    ]);
  }

  /** Orphan transfer rows by a reorg event written directly (for a ring-gap test). */
  async orphanBy(reorgEventId: string, transferIds: string[]): Promise<void> {
    await this.owner.query('UPDATE chain_events SET orphaned_by = $1 WHERE id = ANY($2::text[])', [
      reorgEventId,
      transferIds,
    ]);
  }

  /** The cursor's freeze columns (009). */
  async status(): Promise<{ status: string; haltReason: string | null }> {
    const r = await this.owner.query<{ status: string; halt_reason: string | null }>(
      `SELECT status, halt_reason FROM chain_cursors WHERE chain = $1`,
      [CHAIN],
    );
    if (r.rows[0] === undefined) return { status: 'active', haltReason: null };
    return { status: r.rows[0].status, haltReason: r.rows[0].halt_reason };
  }

  async state(paymentId: string): Promise<{ state: string; received: string }> {
    const r = await this.owner.query<{ state: string; received: string }>(
      'SELECT state, asset_amount_received::text AS received FROM payments WHERE id = $1',
      [paymentId],
    );
    const row = r.rows[0];
    if (row === undefined) throw new Error(`no payment ${paymentId}`);
    return row;
  }

  async events(
    paymentId: string,
  ): Promise<{ id: string; type: string; payload: Record<string, unknown> }[]> {
    const r = await this.owner.query<{
      id: string;
      type: string;
      payload: Record<string, unknown>;
    }>(`SELECT id, type, payload FROM events WHERE resource_id = $1 ORDER BY created_at, id`, [
      paymentId,
    ]);
    return r.rows;
  }

  async outbox(eventId: string): Promise<string[]> {
    const r = await this.owner.query<{ endpoint_id: string }>(
      'SELECT endpoint_id FROM webhook_outbox WHERE event_id = $1 ORDER BY endpoint_id',
      [eventId],
    );
    return r.rows.map((x) => x.endpoint_id);
  }
}
