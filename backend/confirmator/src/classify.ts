/**
 * The confirmator's decision, as a pure function of Postgres facts (02-lld
 * §4.1–§4.3): a payment's live credits, the chain cursor, the chain's
 * confirmation policy and the asset's dust floor give the state the payment
 * should be in. Recomputed every tick from the outbox (operator ruling
 * 2026-10-16), so a replay, a double delivery or a reorg needs no memory:
 * the same facts give the same answer, and the store applies it by CAS.
 *
 * Amounts are integer base units of the payment's asset; the confirmator
 * evaluates in asset units only (§4.3).
 *   paid in full ⇔ R ≥ Q − ⌊Q × under_bp / 10 000⌋   (= ⌈Q × (1 − under)⌉)
 *   overpaid     ⇔ R > Q + max(⌊Q × over_bp / 10 000⌋, dust_floor)
 * `confirmed`/`overpaid` need EVERY counted credit at the final basis
 * (§4.2); the basis is the high-value one for every payment until the value
 * tier has a USD source (operator ruling 2026-10-16, GD-93). `underpaid` is
 * not decided here: a final partial stays `confirming` (deferred, GD-92).
 */
import type { ConfirmationBasis, ConfirmationPolicy } from '@gateway/config';
import { basisPointsFloor } from '@gateway/ledger';

/** What the watcher has told us about the chain (`chain_cursors`, P-04). */
export interface ChainCursor {
  readonly lastScanned: bigint;
  readonly safe: bigint | null;
  readonly finalized: bigint;
}

/** One live transfer to the payment's address, of its asset, on its chain. */
export interface Credit {
  readonly dedupeKey: string;
  readonly block: bigint;
  readonly amount: bigint;
}

export interface PaymentTerms {
  /** Q: `asset_amount_due`. */
  readonly amountDue: bigint;
  readonly underToleranceBp: number;
  readonly overToleranceBp: number;
}

export type Target = 'pending' | 'detected' | 'confirming' | 'confirmed' | 'overpaid';
export type AmountClass = 'none' | 'under' | 'paid' | 'over';

export interface Evaluation {
  readonly target: Target;
  /** R: the sum of the counted credits (`asset_amount_received`). */
  readonly received: bigint;
  readonly counted: readonly Credit[];
  readonly allFinal: boolean;
  readonly amountClass: AmountClass;
}

/** Confirmations: last_scanned − block + 1, or 0 when the block is not scanned. */
export function depthOf(block: bigint, cursor: ChainCursor): bigint {
  return cursor.lastScanned >= block ? cursor.lastScanned - block + 1n : 0n;
}

export function meetsBasis(block: bigint, cursor: ChainCursor, basis: ConfirmationBasis): boolean {
  const tag = basis.tag === 'safe' ? cursor.safe : cursor.finalized;
  if (tag === null) return false;
  return block + basis.belowTag <= tag && depthOf(block, cursor) >= basis.minDepth;
}

function checkTerms(t: PaymentTerms, dustFloor: bigint): void {
  const bp = (n: number) => Number.isSafeInteger(n) && n >= 0 && n <= 10_000;
  if (t.amountDue <= 0n) throw new RangeError(`amount due must be positive (${t.amountDue})`);
  if (!bp(t.underToleranceBp) || !bp(t.overToleranceBp))
    throw new RangeError('tolerances must be whole basis points in 0..10 000');
  if (dustFloor < 0n) throw new RangeError('the dust floor must not be negative');
}

export function classifyAmount(received: bigint, t: PaymentTerms, dustFloor: bigint): AmountClass {
  if (received <= 0n) return 'none';
  const overTolerance = basisPointsFloor(t.amountDue, t.overToleranceBp);
  const ceiling = t.amountDue + (overTolerance > dustFloor ? overTolerance : dustFloor);
  if (received > ceiling) return 'over';
  const floor = t.amountDue - basisPointsFloor(t.amountDue, t.underToleranceBp);
  return received >= floor ? 'paid' : 'under';
}

export function evaluate(
  terms: PaymentTerms,
  credits: readonly Credit[],
  cursor: ChainCursor,
  policy: ConfirmationPolicy,
  dustFloor: bigint,
): Evaluation {
  checkTerms(terms, dustFloor);
  // §4.2: detection needs an amount above the dust floor; dust is not a credit (GD-93).
  const counted = credits.filter((c) => c.amount > dustFloor);
  const received = counted.reduce((sum, c) => sum + c.amount, 0n);
  const amountClass = classifyAmount(received, terms, dustFloor);
  const allFinal =
    counted.length > 0 && counted.every((c) => meetsBasis(c.block, cursor, policy.highValueFinal));
  let target: Target;
  if (counted.length === 0) target = 'pending';
  else if (!counted.some((c) => depthOf(c.block, cursor) >= policy.provisionalDepth))
    target = 'detected';
  else if (!allFinal) target = 'confirming';
  else if (amountClass === 'over') target = 'overpaid';
  else if (amountClass === 'paid') target = 'confirmed';
  else target = 'confirming'; // a final partial: underpaid is deferred (GD-92)
  return { target, received, counted, allFinal, amountClass };
}
