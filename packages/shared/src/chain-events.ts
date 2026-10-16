/**
 * The chain-event schema, v1 — 02-lld §2.6 (FROZEN), with the dedupe keys of
 * §2.5 (FROZEN) and the BullMQ job ids of P-03. Watchers produce these rows
 * (the `chain_events` outbox, GD-69 (a)); `confirmator`, the status surface
 * and the ledger consume them. Changing a shape here is a design change.
 *
 * Wire conventions (from the §2.6 example): block numbers are decimal
 * strings, amounts are base-unit strings, timestamps are UNIX seconds.
 * `reorg_detected` carries `{fork_point, old_tip, new_tip,
 * affected_dedupe_keys}` and `cursor_advanced` the three cursor numbers; §2.6
 * names those fields without spelling their blocks, so the block refs there
 * are `{number, hash, parent_hash}`: what the watcher's reorg ring holds
 * (04-lld `chain_recent_blocks`), recorded as GD-91.
 */
import type { ChainFamily, ChainKey } from './chains.js';

export const CHAIN_EVENT_SCHEMA_VERSION = 1;

export const CHAIN_EVENT_KINDS = [
  'transfer_detected',
  'transfer_finality_update',
  'reorg_detected',
  'cursor_advanced',
] as const;
export type ChainEventKind = (typeof CHAIN_EVENT_KINDS)[number];

export const FINALITY_AT_EMIT = ['latest', 'safe', 'finalized'] as const;
export type FinalityAtEmit = (typeof FINALITY_AT_EMIT)[number];

export const TRANSFER_DETECTORS = ['logs', 'blockscan', 'balance'] as const;
export type TransferDetector = (typeof TRANSFER_DETECTORS)[number];

export const CHAIN_EVENT_ASSET_KINDS = ['native', 'erc20', 'trc20'] as const;
export type ChainEventAssetKind = (typeof CHAIN_EVENT_ASSET_KINDS)[number];

/** `block` of every event: the block the event is about. */
export interface ChainEventBlock {
  number: string;
  hash: string;
  timestamp: number;
}

/** A block in a reorg payload, as the reorg ring stores it. */
export interface ChainEventBlockRef {
  number: string;
  hash: string;
  parent_hash: string;
}

interface Envelope<K extends ChainEventKind> {
  v: typeof CHAIN_EVENT_SCHEMA_VERSION;
  /** `evt_` ULID (charter §2.11). */
  event_id: string;
  kind: K;
  chain: ChainKey;
  family: ChainFamily;
  /** §2.5 key for transfers; the P-03 job id for the other kinds. */
  dedupe_key: string;
  /** ISO-8601 UTC. */
  observed_at: string;
  /** The vendor the scan was pinned to. */
  provider: string;
  finality_at_emit: FinalityAtEmit;
  block: ChainEventBlock;
}

export interface TransferDetectedEvent extends Envelope<'transfer_detected'> {
  /** `hash` and `log_index` are null for balance-detector events (02-lld §2.2). */
  tx: { hash: string | null; log_index: number | null; detector: TransferDetector };
  asset: { kind: ChainEventAssetKind; contract: string | null; code: string; decimals: number };
  from: string | null;
  /** The watched deposit address. */
  to: string;
  amount_base_units: string;
  /** Resolved from the watch set at emit; `confirmator` re-checks it. */
  watch: { address_id: string; payment_id: string | null };
}

export interface ReorgDetectedEvent extends Envelope<'reorg_detected'> {
  fork_point: ChainEventBlockRef;
  old_tip: ChainEventBlockRef;
  new_tip: ChainEventBlockRef;
  /** Transfer events above the fork point on the orphaned branch. */
  affected_dedupe_keys: string[];
}

export interface CursorAdvancedEvent extends Envelope<'cursor_advanced'> {
  cursor: { last_scanned: string; safe: string | null; finalized: string };
}

/** TRON only (02-lld §3); EVM conveys finality through `cursor_advanced` (P-04). */
export interface TransferFinalityUpdateEvent extends Envelope<'transfer_finality_update'> {
  tx: { hash: string };
  finality: FinalityAtEmit;
}

export type ChainEventV1 =
  TransferDetectedEvent | ReorgDetectedEvent | CursorAdvancedEvent | TransferFinalityUpdateEvent;

export function isChainEventKind(value: string): value is ChainEventKind {
  return (CHAIN_EVENT_KINDS as readonly string[]).includes(value);
}

// ── §2.5 dedupe keys and P-03 job ids ────────────────────────────────────────

function part(name: string, value: string): string {
  if (value === '' || value.includes(':'))
    throw new RangeError(`${name} must be non-empty and contain no ':' (${JSON.stringify(value)})`);
  return value;
}

function height(name: string, value: bigint): string {
  if (value < 0n) throw new RangeError(`${name} must not be negative (${value})`);
  return value.toString();
}

/** Token transfer: `(chain, tx_hash, log_index)`; also its P-03 job id. */
export function tokenDedupeKey(chain: ChainKey, txHash: string, logIndex: number): string {
  if (!Number.isSafeInteger(logIndex) || logIndex < 0)
    throw new RangeError(`logIndex must be a non-negative integer (${logIndex})`);
  return `${chain}:${part('txHash', txHash)}:${logIndex}`;
}

/** Native transfer: `(chain, tx_hash, 'native', to)`; also its P-03 job id. */
export function nativeDedupeKey(chain: ChainKey, txHash: string, to: string): string {
  return `${chain}:${part('txHash', txHash)}:native:${part('to', to)}`;
}

/** Balance detector: `(chain, address, 'balance', balance_epoch)`, epoch = block of the read. */
export function balanceDedupeKey(chain: ChainKey, address: string, epoch: bigint): string {
  return `${chain}:${part('address', address)}:balance:${height('epoch', epoch)}`;
}

/** P-03: `{chain}:reorg:{block_hash}`. */
export function reorgJobId(chain: ChainKey, blockHash: string): string {
  return `${chain}:reorg:${part('blockHash', blockHash)}`;
}

/** P-03: `{chain}:cursor:{height}`. */
export function cursorJobId(chain: ChainKey, at: bigint): string {
  return `${chain}:cursor:${height('height', at)}`;
}

/** P-03 (TRON): `{chain}:{txid}:fin`. */
export function finalityJobId(chain: ChainKey, txHash: string): string {
  return `${chain}:${part('txHash', txHash)}:fin`;
}
