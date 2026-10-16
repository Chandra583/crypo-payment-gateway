/**
 * Builders for the frozen §2.6 v1 events this watcher emits. EVM emits no
 * per-transaction finality update (P-04): `confirmator` compares a transfer's
 * height with the `cursor_advanced` numbers.
 */
import type { BlockRef, TransferLog } from '@gateway/chain-adapter';
import {
  CHAIN_EVENT_SCHEMA_VERSION,
  cursorJobId,
  newId,
  reorgJobId,
  tokenDedupeKey,
  type ChainKey,
  type CursorAdvancedEvent,
  type FinalityAtEmit,
  type ReorgDetectedEvent,
  type TransferDetectedEvent,
} from '@gateway/shared';
import type { Cursor } from '../cursor.js';
import type { RingBlock } from '../db/store.js';
import type { TrackedAsset, WatchEntry } from './watch-set.js';

export interface EmitContext {
  readonly chain: ChainKey;
  readonly vendorId: string;
  /** ISO-8601 UTC. */
  readonly observedAt: string;
}

const wireBlock = (b: BlockRef) => ({
  number: b.number.toString(),
  hash: b.hash,
  timestamp: b.timestamp,
});

const wireRef = (b: RingBlock) => ({
  number: b.number.toString(),
  hash: b.hash,
  parent_hash: b.parentHash,
});

/** The finality a block had when the event was emitted, from the vendor's tags. */
export function finalityOf(block: bigint, safe: bigint | null, finalized: bigint): FinalityAtEmit {
  if (block <= finalized) return 'finalized';
  if (safe !== null && block <= safe) return 'safe';
  return 'latest';
}

export function transferDetected(
  ctx: EmitContext,
  log: TransferLog,
  asset: TrackedAsset,
  watch: WatchEntry,
  finality: FinalityAtEmit,
): TransferDetectedEvent {
  return {
    v: CHAIN_EVENT_SCHEMA_VERSION,
    event_id: newId('events'),
    kind: 'transfer_detected',
    chain: ctx.chain,
    family: 'evm',
    dedupe_key: tokenDedupeKey(ctx.chain, log.txHash, log.logIndex),
    observed_at: ctx.observedAt,
    provider: ctx.vendorId,
    finality_at_emit: finality,
    block: wireBlock(log.block),
    tx: { hash: log.txHash, log_index: log.logIndex, detector: 'logs' },
    asset: { kind: 'erc20', contract: asset.contract, code: asset.code, decimals: asset.decimals },
    from: log.from,
    to: watch.address,
    amount_base_units: log.amountBaseUnits,
    watch: { address_id: watch.addressId, payment_id: watch.paymentId },
  };
}

export function cursorAdvanced(ctx: EmitContext, tip: BlockRef, next: Cursor): CursorAdvancedEvent {
  return {
    v: CHAIN_EVENT_SCHEMA_VERSION,
    event_id: newId('events'),
    kind: 'cursor_advanced',
    chain: ctx.chain,
    family: 'evm',
    dedupe_key: cursorJobId(ctx.chain, next.lastScanned.number),
    observed_at: ctx.observedAt,
    provider: ctx.vendorId,
    finality_at_emit: 'latest',
    block: wireBlock(tip),
    cursor: {
      last_scanned: next.lastScanned.number.toString(),
      safe: next.safe === null ? null : next.safe.toString(),
      finalized: next.finalized.number.toString(),
    },
  };
}

/** `dedupe_key` is the P-03 job id over the orphaned tip's hash (GD-91). */
export function reorgDetected(
  ctx: EmitContext,
  fork: RingBlock,
  oldTip: RingBlock,
  newTip: BlockRef,
  affected: string[],
): ReorgDetectedEvent {
  return {
    v: CHAIN_EVENT_SCHEMA_VERSION,
    event_id: newId('events'),
    kind: 'reorg_detected',
    chain: ctx.chain,
    family: 'evm',
    dedupe_key: reorgJobId(ctx.chain, oldTip.hash),
    observed_at: ctx.observedAt,
    provider: ctx.vendorId,
    finality_at_emit: 'latest',
    block: wireBlock(newTip),
    fork_point: wireRef(fork),
    old_tip: wireRef(oldTip),
    new_tip: wireRef({ number: newTip.number, hash: newTip.hash, parentHash: newTip.parentHash }),
    affected_dedupe_keys: affected,
  };
}
