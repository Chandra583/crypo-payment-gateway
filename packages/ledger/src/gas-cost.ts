/**
 * The `gas_cost` DTO — 02-lld §7.3, FROZEN (CR-09): the input `confirmator`
 * hands the posting library inside the settle transaction for R3a/R3b.
 * Field names and shape are the design's, verbatim; `parseGasCostDto`
 * validates an untrusted payload into this type and fails loudly otherwise.
 */
import { isChainKey, isId, type ChainKey } from '@gateway/shared';
import { LedgerError } from './errors.js';
import { parseUnsigned } from './money.js';

/**
 * `gas_topup`, `collect` and `energy_delegation` are the design's names; the
 * design gives TRON burn-fallback legs no purpose name, so `burn_fallback` is
 * taken from `energy_operations.kind` (GD-79).
 */
export const GAS_COST_LEG_PURPOSES = [
  'gas_topup',
  'collect',
  'energy_delegation',
  'burn_fallback',
] as const;
export type GasCostLegPurpose = (typeof GAS_COST_LEG_PURPOSES)[number];

export interface GasCostLeg {
  readonly purpose: GasCostLegPurpose;
  readonly txid: string;
  readonly native_base_units: string;
}

export interface GasCostDto {
  readonly v: 1;
  readonly event_id: string;
  readonly kind: 'gas.rebill';
  readonly payment_id: string;
  readonly merchant_id: string;
  readonly sweep_id: string;
  readonly chain: ChainKey;
  readonly legs: readonly GasCostLeg[];
  readonly native_code: string;
  readonly native_total_base_units: string;
  readonly usd_quote: {
    readonly price_minor_units: string;
    readonly currency: 'USD';
    readonly source: 'pricing';
    readonly quoted_at: string;
  };
  readonly cost_basis: 'execution';
  readonly dedupe_key: string;
}

const RFC3339 =
  /^([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2}):([0-9]{2})(\.[0-9]{1,9})?(Z|[+-]([0-9]{2}):([0-9]{2}))$/;

/** RFC 3339 §5.6 with real calendar values: no Feb 31, no 24:00, offsets within ±14:00. */
function isRfc3339(text: string): boolean {
  const m = RFC3339.exec(text);
  if (m === null) return false;
  const [y, mo, d, h, mi, sec] = [1, 2, 3, 4, 5, 6].map((i) => Number(m[i]));
  if (h === undefined || mi === undefined || sec === undefined) return false;
  if (h > 23 || mi > 59 || sec > 59) return false;
  const date = new Date(Date.UTC(y ?? 0, (mo ?? 0) - 1, d ?? 0));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() + 1 !== mo || date.getUTCDate() !== d)
    return false;
  if (m[8] !== 'Z') {
    const oh = Number(m[9]);
    const om = Number(m[10]);
    if (om > 59 || oh * 60 + om > 14 * 60) return false;
  }
  return true;
}
const EARLIEST_QUOTE_MS = Date.UTC(2020, 0, 1);
const LATEST_QUOTE_MS = Date.UTC(2100, 0, 1);

const fail = (message: string): never => {
  throw new LedgerError('invalid_input', `gas_cost DTO: ${message}`);
};
const record = (value: unknown, what: string): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : fail(`${what} must be an object`);
const unsigned = (value: unknown, what: string): bigint => {
  try {
    return parseUnsigned(value, what);
  } catch (error) {
    return fail((error as Error).message);
  }
};
const text = (o: Record<string, unknown>, key: string): string =>
  typeof o[key] === 'string' && o[key] !== '' ? o[key] : fail(`${key} must be a non-empty string`);

/** Validates an untrusted payload as a v1 `gas_cost` DTO. */
export function parseGasCostDto(input: unknown): GasCostDto {
  const o = record(input, 'payload');
  if (o['v'] !== 1) fail('v must be 1');
  if (o['kind'] !== 'gas.rebill') fail("kind must be 'gas.rebill'");
  if (o['cost_basis'] !== 'execution')
    fail("cost_basis must be 'execution' (priced at execution, 02-lld §7.3)");
  const eventId = text(o, 'event_id');
  const paymentId = text(o, 'payment_id');
  const merchantId = text(o, 'merchant_id');
  const sweepId = text(o, 'sweep_id');
  const chainKey = text(o, 'chain');
  if (!isId('events', eventId)) fail('event_id is not an evt_ id');
  if (!isId('payments', paymentId)) fail('payment_id is not a pay_ id');
  if (!isId('merchants', merchantId)) fail('merchant_id is not a mer_ id');
  if (!isId('sweeps', sweepId)) fail('sweep_id is not a swp_ id');
  if (!isChainKey(chainKey)) fail('chain is not a ChainKey');
  if (o['dedupe_key'] !== `gasrebill:${sweepId}`) fail('dedupe_key must be gasrebill:<sweep_id>');
  const nativeCode = text(o, 'native_code');
  const total = unsigned(o['native_total_base_units'], 'native_total_base_units');
  if (!Array.isArray(o['legs']) || o['legs'].length === 0) fail('legs must be a non-empty array');
  let sum = 0n;
  const legs = (o['legs'] as unknown[]).map((raw, i) => {
    const leg = record(raw, `legs[${i}]`);
    const purpose = leg['purpose'];
    if (!(GAS_COST_LEG_PURPOSES as readonly unknown[]).includes(purpose))
      fail(`legs[${i}].purpose is unknown`);
    const units = unsigned(leg['native_base_units'], `legs[${i}].native_base_units`);
    sum += units;
    return {
      purpose: purpose as GasCostLegPurpose,
      txid: text(leg, 'txid'),
      native_base_units: units.toString(),
    };
  });
  if (sum !== total) fail(`native_total_base_units ${total} ≠ the sum of the legs ${sum}`);
  const quote = record(o['usd_quote'], 'usd_quote');
  if (quote['currency'] !== 'USD') fail("usd_quote.currency must be 'USD'");
  if (quote['source'] !== 'pricing') fail("usd_quote.source must be 'pricing'");
  const quotedAt = text(quote, 'quoted_at');
  // RFC 3339 with an explicit offset, within a plausible range: "1" or
  // "9999-12-31" parse as dates but are not quote timestamps.
  if (!isRfc3339(quotedAt)) fail('usd_quote.quoted_at is not an RFC 3339 timestamp');
  const quotedMs = Date.parse(quotedAt);
  if (Number.isNaN(quotedMs) || quotedMs < EARLIEST_QUOTE_MS || quotedMs > LATEST_QUOTE_MS) {
    fail('usd_quote.quoted_at is out of range');
  }
  const price = unsigned(quote['price_minor_units'], 'usd_quote.price_minor_units');
  // A zero price would post the spend without its re-bill and block any
  // corrected re-delivery for the sweep (the post-once key is taken).
  if (price === 0n) fail('usd_quote.price_minor_units must be positive');
  // Hex txids are case-insensitive: 0xABC and 0xabc are one transaction.
  if (new Set(legs.map((l) => l.txid.toLowerCase())).size !== legs.length)
    fail('legs repeat a txid');
  return {
    v: 1,
    event_id: eventId,
    kind: 'gas.rebill',
    payment_id: paymentId,
    merchant_id: merchantId,
    sweep_id: sweepId,
    chain: chainKey as ChainKey,
    legs,
    native_code: nativeCode,
    native_total_base_units: total.toString(),
    usd_quote: {
      price_minor_units: price.toString(),
      currency: 'USD',
      source: 'pricing',
      quoted_at: quotedAt,
    },
    cost_basis: 'execution',
    dedupe_key: `gasrebill:${sweepId}`,
  };
}
