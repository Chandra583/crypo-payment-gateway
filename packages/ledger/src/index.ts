/**
 * @gateway/ledger — the posting library (P1.T6; 04-lld §3; DESIGN II.4.4–II.4.5).
 *
 * R1–R9 are the only ways money appears in the ledger (rules.ts). Each writes
 * one balanced group inside the caller's transaction (post.ts); accounts come
 * from the 04-lld §3.2 chart only (chart.ts, accounts.ts); balances are
 * derived, never stored (balances.ts); fees and USD conversions round down
 * (money.ts, GD-78). `confirmator` posts R2/R2b/R3 inside its settle
 * transaction; `billing` posts the rest.
 */
export const PACKAGE_NAME = '@gateway/ledger';

// The write API is R1–R9 only (rules.ts). The group writer and account
// resolution stay internal so nothing else can post (04-lld §3.3).
export { chart, chartSpecForCode, type AccountSpec, type ChartRef } from './chart.js';
export type { Amount, PostResult } from './post.js';
export {
  gasRebillUsdMinor,
  postAdjustment,
  postCreditConsumed,
  postCreditTopup,
  postFeeInvoicePaidStablecoin,
  postFeeInvoicePaidStripe,
  postGasCost,
  postGasWalletFunded,
  postOverageFee,
  postReceivableWrittenOff,
  postReversal,
  postSubscriptionCharge,
  postValueCapFee,
} from './rules.js';
export {
  creditBalance,
  debitBalance,
  merchantOutstandingMinor,
  totalsOf,
  type UnitTotals,
} from './balances.js';
export {
  GAS_COST_LEG_PURPOSES,
  parseGasCostDto,
  type GasCostDto,
  type GasCostLeg,
} from './gas-cost.js';
export { basisPointsFloor, mulDivFloor, parseUnsigned, scaleOf } from './money.js';
export { LedgerError, type LedgerErrorCode } from './errors.js';
export type { Queryable } from './db.js';
