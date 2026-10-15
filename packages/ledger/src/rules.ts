/**
 * Posting rules R1–R9, 04-lld §3.3: the only ways money appears in the
 * ledger, and the package's only write API. Each function runs as one
 * all-or-nothing step of the caller's transaction (`withPosting`), turns one
 * business event into one balanced group and writes it through `postGroup`.
 * A rule whose amount comes to zero posts nothing (`nothing_to_post`): a zero
 * leg would violate the amount CHECK (GD-75 iv).
 *
 * Inputs the database already knows are checked against it: a payment's
 * merchant (R2, R2b, R3), a sweep's payment, chain and recorded gas cost (R3),
 * an asset's chain and stablecoin flag (R5b, R6a). Plan values, invoice splits
 * and the daily position come from the caller (GD-79), because the billing
 * tables arrive with P5.
 */
import { isId, type ChainKey } from '@gateway/shared';
import { accountById, assetInfo, nativeAssetOf, resolveAccount } from './accounts.js';
import { creditBalance, debitBalance } from './balances.js';
import { chart, specOf, type AccountSpec, type ChartRef } from './chart.js';
import { str, strOrNull, type Queryable } from './db.js';
import { LedgerError } from './errors.js';
import { parseGasCostDto } from './gas-cost.js';
import { basisPointsFloor, BASIS_POINTS_DENOMINATOR, mulDivFloor, scaleOf } from './money.js';
import {
  boundedMerchants,
  lockMerchantLedgers,
  postGroup,
  withPosting,
  type Amount,
  type Leg,
  type PostResult,
} from './post.js';

const NOTHING: PostResult = { status: 'nothing_to_post' };

/**
 * Takes the merchant's ledger lock before a rule mints or reads any of its
 * accounts (post.ts module comment): one order for every posting of a merchant.
 */
async function lockMerchant(tx: Queryable, merchantId: string): Promise<void> {
  await lockMerchantLedgers(tx, boundedMerchants([chart.arFees(merchantId).code]));
}
const usd = (minor: bigint): Amount => ({ unit: 'usd', minor });
const crypto = (base: bigint, assetId: string): Amount => ({ unit: 'crypto', base, assetId });

type IdTable = Parameters<typeof isId>[0];
function requireId(table: IdTable, value: string, what: string): string {
  if (!isId(table, value)) {
    throw new LedgerError(
      'invalid_input',
      `${what} is not a ${table} id: ${JSON.stringify(value)}`,
    );
  }
  return value;
}
function nonNegative(value: bigint, what: string): bigint {
  if (typeof value !== 'bigint') throw new LedgerError('invalid_input', `${what} must be a bigint`);
  if (value < 0n)
    throw new LedgerError('invalid_input', `${what} must not be negative, got ${value}`);
  return value;
}
/** A fee rate above 100 % of the value is a caller bug, not a price (P5 plans will CHECK it too). */
function feeBp(bp: number, what: string): number {
  if (!Number.isSafeInteger(bp) || bp < 0 || BigInt(bp) > BASIS_POINTS_DENOMINATOR) {
    throw new LedgerError('invalid_input', `${what} must be an integer in 0..10000, got ${bp}`);
  }
  return bp;
}

/** The payment exists and belongs to `merchantId` (fees and gas bill the payment's own merchant). */
async function assertPaymentOf(
  tx: Queryable,
  paymentId: string,
  merchantId: string,
): Promise<void> {
  const result = await tx.query('SELECT merchant_id FROM payments WHERE id = $1', [paymentId]);
  const row = result.rows[0];
  if (row === undefined) throw new LedgerError('not_found', `payment ${paymentId}`);
  if (str(row, 'merchant_id') !== merchantId) {
    throw new LedgerError('invalid_input', `payment ${paymentId} belongs to another merchant`);
  }
}

/** R1 `subscription_charge`: Dr ar.fees:{mer} / Cr rev.subscription. */
export function postSubscriptionCharge(
  tx: Queryable,
  input: { merchantId: string; subscriptionId: string; period: string; amountMinor: bigint },
): Promise<PostResult> {
  return withPosting(tx, async () => {
    requireId('subscriptions', input.subscriptionId, 'subscriptionId');
    if (!/^[0-9A-Za-z_-]{1,64}$/.test(input.period))
      throw new LedgerError('invalid_input', 'period');
    const amount = nonNegative(input.amountMinor, 'amountMinor');
    if (amount === 0n) return NOTHING;
    await lockMerchant(tx, input.merchantId);
    const ar = await resolveAccount(tx, chart.arFees(input.merchantId));
    const rev = await resolveAccount(tx, chart.revSubscription());
    return postGroup(tx, {
      sourceType: 'subscription',
      sourceId: `${input.subscriptionId}:${input.period}`,
      legs: [
        { account: ar, direction: 'debit', amount: usd(amount), eventType: 'subscription_charge' },
        {
          account: rev,
          direction: 'credit',
          // RULES.md §8.11 proof (do not merge): one minor unit short, so R1 is unbalanced.
          amount: usd(amount - 1n),
          eventType: 'subscription_charge',
        },
      ],
    });
  });
}

/**
 * R2 `overage_fee_accrued`: the settled payment is beyond the plan's daily
 * allowance (`dailyPosition` > N, re-derived in the settle transaction, P-01).
 * Fee = floor(usd_value_minor × overage_bp / 10 000) (GD-78).
 */
export function postOverageFee(
  tx: Queryable,
  input: {
    merchantId: string;
    paymentId: string;
    usdValueMinor: bigint;
    dailyPosition: number;
    includedDailyCount: number;
    overageBp: number;
  },
): Promise<PostResult> {
  return withPosting(tx, async () => {
    requireId('payments', input.paymentId, 'paymentId');
    if (!Number.isSafeInteger(input.dailyPosition) || input.dailyPosition < 1) {
      throw new LedgerError('invalid_input', 'dailyPosition is a 1-based count');
    }
    if (!Number.isSafeInteger(input.includedDailyCount) || input.includedDailyCount < 0) {
      throw new LedgerError('invalid_input', 'includedDailyCount');
    }
    const value = nonNegative(input.usdValueMinor, 'usdValueMinor');
    const bp = feeBp(input.overageBp, 'overageBp');
    await assertPaymentOf(tx, input.paymentId, input.merchantId);
    if (input.dailyPosition <= input.includedDailyCount) return NOTHING;
    const fee = basisPointsFloor(value, bp);
    if (fee === 0n) return NOTHING;
    return feeGroup(tx, input.merchantId, input.paymentId, 'overage_fee_accrued', fee);
  });
}

/**
 * R2b `value_cap_fee_accrued`: the payment is above the plan's per-payment
 * ceiling. Fee = floor((usd_value_minor − value_cap_minor) × value_cap_bp / 10 000).
 */
export function postValueCapFee(
  tx: Queryable,
  input: {
    merchantId: string;
    paymentId: string;
    usdValueMinor: bigint;
    valueCapMinor: bigint;
    valueCapBp: number;
  },
): Promise<PostResult> {
  return withPosting(tx, async () => {
    requireId('payments', input.paymentId, 'paymentId');
    const value = nonNegative(input.usdValueMinor, 'usdValueMinor');
    const cap = nonNegative(input.valueCapMinor, 'valueCapMinor');
    const bp = feeBp(input.valueCapBp, 'valueCapBp');
    await assertPaymentOf(tx, input.paymentId, input.merchantId);
    if (value <= cap) return NOTHING;
    const fee = basisPointsFloor(value - cap, bp);
    if (fee === 0n) return NOTHING;
    return feeGroup(tx, input.merchantId, input.paymentId, 'value_cap_fee_accrued', fee);
  });
}

async function feeGroup(
  tx: Queryable,
  merchantId: string,
  paymentId: string,
  eventType: 'overage_fee_accrued' | 'value_cap_fee_accrued',
  fee: bigint,
): Promise<PostResult> {
  await lockMerchant(tx, merchantId);
  const ar = await resolveAccount(tx, chart.arFees(merchantId));
  const rev = await resolveAccount(tx, chart.revFees());
  return postGroup(tx, {
    sourceType: 'payment',
    sourceId: paymentId,
    legs: [
      { account: ar, direction: 'debit', amount: usd(fee), eventType },
      { account: rev, direction: 'credit', amount: usd(fee), eventType },
    ],
  });
}

/**
 * The USD re-bill of a gas spend: floor(native_total × price_minor / 10^decimals)
 * (GD-78). Exported so the sweeper records `sweeps.gas_cost_usd_minor` and the
 * P-01 payload's `usd_minor` with this same function (GD-79 a).
 */
export function gasRebillUsdMinor(
  nativeTotal: bigint,
  priceMinorPerCoin: bigint,
  decimals: number,
): bigint {
  return mulDivFloor(nativeTotal, priceMinorPerCoin, scaleOf(decimals));
}

/**
 * R3a `gas_spent` + R3b `gas_rebill_accrued`, one group (04-lld §3.3): the
 * native spend (Dr exp.gas:{ch} / Cr gas_wallet:{ch}) and its USD re-bill
 * (Dr ar.gas:{mer} / Cr rev.gas_recovery), each unit balanced on its own.
 *
 * The frozen `gas_cost` DTO (02-lld §7.3) travels through a queue, so it is
 * bound to Postgres truth before anything posts: its sweep must exist and be
 * this payment's, on this chain, for this merchant, and the amounts must equal
 * the ones the sweep recorded (`sweeps.gas_cost_native`, `gas_cost_usd_minor`:
 * the §3.3 amount sources; RULES.md §6.2, Redis never changes a money decision).
 */
export function postGasCost(tx: Queryable, payload: unknown): Promise<PostResult> {
  return withPosting(tx, async () => {
    const dto = parseGasCostDto(payload);
    await assertPaymentOf(tx, dto.payment_id, dto.merchant_id);
    const sweep = await tx.query(
      `SELECT payment_id, merchant_id, chain_id, gas_cost_native::text AS gas_cost_native,
              gas_cost_usd_minor::text AS gas_cost_usd_minor
         FROM sweeps WHERE id = $1`,
      [dto.sweep_id],
    );
    const row = sweep.rows[0];
    if (row === undefined) throw new LedgerError('not_found', `sweep ${dto.sweep_id}`);
    if (
      str(row, 'payment_id') !== dto.payment_id ||
      str(row, 'merchant_id') !== dto.merchant_id ||
      str(row, 'chain_id') !== dto.chain
    ) {
      throw new LedgerError(
        'invalid_input',
        `sweep ${dto.sweep_id} is not this payment's sweep on ${dto.chain}`,
      );
    }
    const native = await nativeAssetOf(tx, dto.chain);
    if (native.symbol !== dto.native_code) {
      throw new LedgerError(
        'invalid_input',
        `native_code ${dto.native_code} ≠ ${dto.chain}'s native ${native.symbol}`,
      );
    }
    const total = BigInt(dto.native_total_base_units);
    const usdMinor = gasRebillUsdMinor(
      total,
      BigInt(dto.usd_quote.price_minor_units),
      native.decimals,
    );
    if (strOrNull(row, 'gas_cost_native') !== total.toString()) {
      throw new LedgerError(
        'invalid_input',
        `the DTO total ≠ sweeps.gas_cost_native of ${dto.sweep_id}`,
      );
    }
    if (strOrNull(row, 'gas_cost_usd_minor') !== usdMinor.toString()) {
      throw new LedgerError(
        'invalid_input',
        `the DTO re-bill ≠ sweeps.gas_cost_usd_minor of ${dto.sweep_id}`,
      );
    }
    if (total === 0n) return NOTHING; // TRON delegation legs bill 0 at MVP (GD-19)
    await lockMerchant(tx, dto.merchant_id);
    const legs: Leg[] = [
      {
        account: await resolveAccount(tx, chart.expGas(dto.chain)),
        direction: 'debit',
        amount: crypto(total, native.id),
        eventType: 'gas_spent',
      },
      {
        account: await resolveAccount(tx, chart.gasWallet(dto.chain)),
        direction: 'credit',
        amount: crypto(total, native.id),
        eventType: 'gas_spent',
      },
    ];
    if (usdMinor > 0n) {
      legs.push(
        {
          account: await resolveAccount(tx, chart.arGas(dto.merchant_id)),
          direction: 'debit',
          amount: usd(usdMinor),
          eventType: 'gas_rebill_accrued',
        },
        {
          account: await resolveAccount(tx, chart.revGasRecovery()),
          direction: 'credit',
          amount: usd(usdMinor),
          eventType: 'gas_rebill_accrued',
        },
      );
    }
    return postGroup(tx, {
      sourceType: 'sweep',
      sourceId: dto.sweep_id,
      // The frozen DTO carries no quote id (GD-79 a): the price and its time stand in.
      description: `usd_quote ${dto.usd_quote.price_minor_units} minor/${dto.native_code} at ${dto.usd_quote.quoted_at}`,
      legs,
    });
  });
}

/** R4 `gas_wallet_funded`: Dr gas_wallet:{ch} / Cr adj.clearing:{ch}, native coin (dual control). */
export function postGasWalletFunded(
  tx: Queryable,
  input: { chain: ChainKey; amountBase: bigint; dualControlRequestId: string },
): Promise<PostResult> {
  return withPosting(tx, async () => {
    requireId('dual_control_requests', input.dualControlRequestId, 'dualControlRequestId');
    const amount = nonNegative(input.amountBase, 'amountBase');
    if (amount === 0n) return NOTHING;
    const native = await nativeAssetOf(tx, input.chain);
    return postGroup(tx, {
      sourceType: 'dual_control_request',
      sourceId: input.dualControlRequestId,
      legs: [
        {
          account: await resolveAccount(tx, chart.gasWallet(input.chain)),
          direction: 'debit',
          amount: crypto(amount, native.id),
          eventType: 'gas_wallet_funded',
        },
        {
          account: await resolveAccount(tx, chart.adjClearingCrypto(input.chain)),
          direction: 'credit',
          amount: crypto(amount, native.id),
          eventType: 'gas_wallet_funded',
        },
      ],
    });
  });
}

/** The receivable credit legs of a fee-invoice settlement, zero parts skipped. */
async function receivableCredits(
  tx: Queryable,
  merchantId: string,
  feesMinor: bigint,
  gasMinor: bigint,
  eventType: 'fee_invoice_settled_stripe' | 'fee_invoice_settled_stablecoin' | 'credit_consumed',
): Promise<Leg[]> {
  const legs: Leg[] = [];
  if (feesMinor > 0n) {
    legs.push({
      account: await resolveAccount(tx, chart.arFees(merchantId)),
      direction: 'credit',
      amount: usd(feesMinor),
      eventType,
    });
  }
  if (gasMinor > 0n) {
    legs.push({
      account: await resolveAccount(tx, chart.arGas(merchantId)),
      direction: 'credit',
      amount: usd(gasMinor),
      eventType,
    });
  }
  return legs;
}

/** R5a `fee_invoice_settled_stripe`: Dr cash.stripe / Cr ar.fees + ar.gas, split per claim lines. */
export function postFeeInvoicePaidStripe(
  tx: Queryable,
  input: { merchantId: string; feeInvoiceId: string; feesMinor: bigint; gasMinor: bigint },
): Promise<PostResult> {
  return withPosting(tx, async () => {
    requireId('fee_invoices', input.feeInvoiceId, 'feeInvoiceId');
    const fees = nonNegative(input.feesMinor, 'feesMinor');
    const gas = nonNegative(input.gasMinor, 'gasMinor');
    if (fees + gas === 0n) return NOTHING;
    await lockMerchant(tx, input.merchantId);
    return postGroup(tx, {
      sourceType: 'fee_invoice',
      sourceId: input.feeInvoiceId,
      legs: [
        {
          account: await resolveAccount(tx, chart.cashStripe()),
          direction: 'debit',
          amount: usd(fees + gas),
          eventType: 'fee_invoice_settled_stripe',
        },
        ...(await receivableCredits(tx, input.merchantId, fees, gas, 'fee_invoice_settled_stripe')),
      ],
    });
  });
}

interface StablecoinReceipt {
  readonly chain: ChainKey;
  readonly assetId: string;
  readonly receivedBase: bigint;
  /** The `pricing` quote that values the receipt (04-lld §3.1 rule 4). */
  readonly quoteRef: string;
}

/**
 * The crypto sub-group of a stablecoin receipt (04-lld §3.1 rule 4; operator
 * ruling 2026-10-14): Dr cash.stablecoin:{ch} / Cr adj.clearing:{ch}. The USD
 * sub-group, under the same txn_group_id, debits adj.clearing.
 */
async function stablecoinReceiptLegs(
  tx: Queryable,
  receipt: StablecoinReceipt,
  eventType: 'fee_invoice_settled_stablecoin' | 'credit_topup',
): Promise<Leg[]> {
  const received = nonNegative(receipt.receivedBase, 'receivedBase');
  if (received === 0n) throw new LedgerError('invalid_input', 'a stablecoin receipt of zero');
  if (!/^[A-Za-z0-9_:.-]{1,128}$/.test(receipt.quoteRef))
    throw new LedgerError('invalid_input', 'quoteRef');
  const asset = await assetInfo(tx, receipt.assetId);
  if (asset.chainId !== receipt.chain) {
    throw new LedgerError('unit_mismatch', `asset ${receipt.assetId} is not on ${receipt.chain}`);
  }
  if (!asset.isStablecoin) {
    throw new LedgerError(
      'invalid_input',
      `asset ${receipt.assetId} is not a stablecoin (cash.stablecoin holds only those)`,
    );
  }
  return [
    {
      account: await resolveAccount(tx, chart.cashStablecoin(receipt.chain)),
      direction: 'debit',
      amount: crypto(received, receipt.assetId),
      eventType,
    },
    {
      account: await resolveAccount(tx, chart.adjClearingCrypto(receipt.chain)),
      direction: 'credit',
      amount: crypto(received, receipt.assetId),
      eventType,
    },
  ];
}

/**
 * R5b `fee_invoice_settled_stablecoin`: the invoice's own deposit address
 * settled. Crypto: Dr cash.stablecoin:{ch} / Cr adj.clearing:{ch} (received
 * base units). USD: Dr adj.clearing / Cr ar.fees + ar.gas (invoice total).
 * Over/short tolerance is billing policy (GD-31), not a posting here.
 */
export function postFeeInvoicePaidStablecoin(
  tx: Queryable,
  input: StablecoinReceipt & {
    merchantId: string;
    feeInvoiceId: string;
    feesMinor: bigint;
    gasMinor: bigint;
  },
): Promise<PostResult> {
  return withPosting(tx, async () => {
    requireId('fee_invoices', input.feeInvoiceId, 'feeInvoiceId');
    const fees = nonNegative(input.feesMinor, 'feesMinor');
    const gas = nonNegative(input.gasMinor, 'gasMinor');
    if (fees + gas === 0n) throw new LedgerError('invalid_input', 'an invoice total of zero');
    await lockMerchant(tx, input.merchantId);
    return postGroup(tx, {
      sourceType: 'fee_invoice',
      sourceId: input.feeInvoiceId,
      description: `quote:${input.quoteRef}`,
      legs: [
        ...(await stablecoinReceiptLegs(tx, input, 'fee_invoice_settled_stablecoin')),
        {
          account: await resolveAccount(tx, chart.adjClearing()),
          direction: 'debit',
          amount: usd(fees + gas),
          eventType: 'fee_invoice_settled_stablecoin',
        },
        ...(await receivableCredits(
          tx,
          input.merchantId,
          fees,
          gas,
          'fee_invoice_settled_stablecoin',
        )),
      ],
    });
  });
}

/**
 * R6a `credit_topup` (credits are dormant at MVP, GD-33): Dr cash.* /
 * Cr liab.credits:{mer}; by stablecoin through adj.clearing as R5b.
 */
export function postCreditTopup(
  tx: Queryable,
  input: { merchantId: string; creditLotId: string; amountMinor: bigint } & (
    { via: 'stripe' } | ({ via: 'stablecoin' } & StablecoinReceipt)
  ),
): Promise<PostResult> {
  return withPosting(tx, async () => {
    requireId('credits', input.creditLotId, 'creditLotId');
    const amount = nonNegative(input.amountMinor, 'amountMinor');
    if (amount === 0n) return NOTHING;
    await lockMerchant(tx, input.merchantId);
    const credit: Leg = {
      account: await resolveAccount(tx, chart.liabCredits(input.merchantId)),
      direction: 'credit',
      amount: usd(amount),
      eventType: 'credit_topup',
    };
    const legs: Leg[] =
      input.via === 'stripe'
        ? [
            {
              account: await resolveAccount(tx, chart.cashStripe()),
              direction: 'debit',
              amount: usd(amount),
              eventType: 'credit_topup',
            },
            credit,
          ]
        : [
            ...(await stablecoinReceiptLegs(tx, input, 'credit_topup')),
            {
              account: await resolveAccount(tx, chart.adjClearing()),
              direction: 'debit',
              amount: usd(amount),
              eventType: 'credit_topup',
            },
            credit,
          ];
    return postGroup(tx, {
      sourceType: 'credit',
      sourceId: input.creditLotId,
      ...(input.via === 'stablecoin' ? { description: `quote:${input.quoteRef}` } : {}),
      legs,
    });
  });
}

/**
 * R6b `credit_consumed`: Dr liab.credits:{mer} / Cr ar.fees + ar.gas. The
 * fees/gas split is billing's call (P5, GD-79 c); a first posting may not
 * exceed the derived credit balance, read after the merchant's bounded
 * accounts are locked.
 */
export function postCreditConsumed(
  tx: Queryable,
  input: { merchantId: string; feeInvoiceId: string; feesMinor: bigint; gasMinor: bigint },
): Promise<PostResult> {
  return withPosting(tx, async () => {
    requireId('fee_invoices', input.feeInvoiceId, 'feeInvoiceId');
    const fees = nonNegative(input.feesMinor, 'feesMinor');
    const gas = nonNegative(input.gasMinor, 'gasMinor');
    if (fees + gas === 0n) return NOTHING;
    const credits = chart.liabCredits(input.merchantId);
    await lockMerchant(tx, input.merchantId);
    // A replay is this merchant's own consumption leg for this invoice; only a
    // first posting is bounded by the balance.
    const replay = await tx.query(
      `SELECT 1 FROM ledger_entries e JOIN ledger_accounts a ON a.id = e.account_id
        WHERE e.event_type = 'credit_consumed' AND e.source_id = $1 AND a.code = $2
          AND e.direction = 'debit' AND e.reversal_of IS NULL`,
      [input.feeInvoiceId, credits.code],
    );
    if (replay.rows.length === 0) {
      const available = await creditBalance(tx, credits);
      if (fees + gas > available) {
        throw new LedgerError('insufficient_balance', `credits ${available} < ${fees + gas}`);
      }
    }
    return postGroup(tx, {
      sourceType: 'fee_invoice',
      sourceId: input.feeInvoiceId,
      legs: [
        {
          account: await resolveAccount(tx, credits),
          direction: 'debit',
          amount: usd(fees + gas),
          eventType: 'credit_consumed',
        },
        ...(await receivableCredits(tx, input.merchantId, fees, gas, 'credit_consumed')),
      ],
    });
  });
}

/**
 * The already-posted group for (event_type, source_id), if any, with the code
 * of the account its credit leg names (so a caller can tell a retry from a
 * reused source id).
 */
async function postedGroup(
  tx: Queryable,
  eventType: string,
  sourceId: string,
): Promise<{ result: PostResult; creditCode: string } | undefined> {
  const result = await tx.query(
    `SELECT e.id, e.txn_group_id, e.direction, a.code
       FROM ledger_entries e JOIN ledger_accounts a ON a.id = e.account_id
      WHERE e.txn_group_id = (SELECT txn_group_id FROM ledger_entries
                               WHERE event_type = $1 AND source_id = $2 AND reversal_of IS NULL LIMIT 1)
      ORDER BY e.id`,
    [eventType, sourceId],
  );
  const first = result.rows[0];
  if (first === undefined) return undefined;
  const credit = result.rows.find((r) => str(r, 'direction') === 'credit');
  return {
    result: {
      status: 'already_posted',
      txnGroupId: str(first, 'txn_group_id'),
      legIds: result.rows.map((r) => str(r, 'id')),
    },
    creditCode: credit === undefined ? '' : str(credit, 'code'),
  };
}

/**
 * R7 `receivable_written_off`: Dr exp.writeoff / Cr ar.fees or ar.gas, for
 * the whole derived outstanding balance of that receivable (step-up + audit;
 * GD-79 d). One audit row may write off both receivables (the source is
 * `<audit>:<receivable>`), and a retry returns the original write-off rather
 * than re-deriving an amount that may have moved since.
 */
export function postReceivableWrittenOff(
  tx: Queryable,
  input: { merchantId: string; receivable: 'fees' | 'gas'; auditLogId: string },
): Promise<PostResult> {
  return withPosting(tx, async () => {
    requireId('audit_log', input.auditLogId, 'auditLogId');
    if (input.receivable !== 'fees' && input.receivable !== 'gas') {
      throw new LedgerError('invalid_input', 'receivable is fees or gas');
    }
    const sourceId = `${input.auditLogId}:${input.receivable}`;
    const spec =
      input.receivable === 'fees' ? chart.arFees(input.merchantId) : chart.arGas(input.merchantId);
    await lockMerchant(tx, input.merchantId);
    const posted = await postedGroup(tx, 'receivable_written_off', sourceId);
    if (posted !== undefined) {
      // A retry of this write-off returns it; the same audit row used for
      // another merchant's receivable is a caller error, never a silent no-op.
      if (posted.creditCode !== spec.code) {
        throw new LedgerError(
          'invalid_input',
          `audit ${input.auditLogId} already wrote off ${posted.creditCode}, not ${spec.code}`,
        );
      }
      return posted.result;
    }
    const outstanding = await debitBalance(tx, spec);
    if (outstanding <= 0n) return NOTHING;
    return postGroup(tx, {
      sourceType: 'audit_log',
      sourceId,
      description: `audit:${input.auditLogId}`,
      legs: [
        {
          account: await resolveAccount(tx, chart.expWriteoff()),
          direction: 'debit',
          amount: usd(outstanding),
          eventType: 'receivable_written_off',
        },
        {
          account: await resolveAccount(tx, spec),
          direction: 'credit',
          amount: usd(outstanding),
          eventType: 'receivable_written_off',
        },
      ],
    });
  });
}

/**
 * R8 `adjustment`: Dr adj.clearing (the target's unit) / Cr target, the
 * direction 04-lld §3.3 gives. The target is named by a chart reference, never
 * a hand-built spec, and every adjustment references the admin `audit_log`
 * row of its maker-checker approval (§3.4 invariant 3). One audit row may
 * adjust several targets (the source is `<audit>:<account code>`).
 */
export function postAdjustment(
  tx: Queryable,
  input: { target: ChartRef; amount: Amount; auditLogId: string },
): Promise<PostResult> {
  return withPosting(tx, async () => {
    requireId('audit_log', input.auditLogId, 'auditLogId');
    const target: AccountSpec = specOf(input.target);
    const clearing =
      target.currencyMode === 'fiat_usd'
        ? chart.adjClearing()
        : chart.adjClearingCrypto(target.chainId ?? '');
    if (input.amount.unit === 'crypto') {
      // cash.stablecoin holds stablecoins; gas_wallet and exp.gas hold the native coin.
      const asset = await assetInfo(tx, input.amount.assetId);
      const fits =
        input.target.account === 'cashStablecoin' ? asset.isStablecoin : asset.kind === 'native';
      if (!fits) {
        throw new LedgerError(
          'invalid_input',
          `asset ${input.amount.assetId} does not belong in ${target.code}`,
        );
      }
    }
    await lockMerchantLedgers(tx, boundedMerchants([target.code]));
    return postGroup(tx, {
      sourceType: 'audit_log',
      sourceId: `${input.auditLogId}:${target.code}`,
      description: `audit:${input.auditLogId}`,
      legs: [
        {
          account: await resolveAccount(tx, clearing),
          direction: 'debit',
          amount: input.amount,
          eventType: 'adjustment',
        },
        {
          account: await resolveAccount(tx, target),
          direction: 'credit',
          amount: input.amount,
          eventType: 'adjustment',
        },
      ],
    });
  });
}

/**
 * R9 `entry_reversed`: mirror every leg of a posted group, sides swapped,
 * `reversal_of` set per leg, under a new txn_group_id. A leg is reversed at
 * most once (migration 005), so a replay is a no-op. A first reversal may not
 * take a merchant's credit balance below zero (reversing a top-up whose
 * credits were already consumed).
 */
export function postReversal(
  tx: Queryable,
  input: { txnGroupId: string; auditLogId: string },
): Promise<PostResult> {
  return withPosting(tx, async () => {
    requireId('audit_log', input.auditLogId, 'auditLogId');
    const posted = await tx.query(
      `SELECT id, account_id, direction, amount_minor::text AS amount_minor,
              amount_base::text AS amount_base, asset_id
         FROM ledger_entries WHERE txn_group_id = $1 ORDER BY id`,
      [input.txnGroupId],
    );
    if (posted.rows.length === 0)
      throw new LedgerError('not_found', `no ledger group ${input.txnGroupId}`);
    const legs: Leg[] = [];
    for (const row of posted.rows) {
      const minor = strOrNull(row, 'amount_minor');
      const base = strOrNull(row, 'amount_base');
      const assetId = strOrNull(row, 'asset_id');
      const amount: Amount =
        minor !== null ? usd(BigInt(minor)) : crypto(BigInt(base ?? '0'), assetId ?? '');
      legs.push({
        account: await accountById(tx, str(row, 'account_id')),
        direction: str(row, 'direction') === 'debit' ? 'credit' : 'debit',
        amount,
        eventType: 'entry_reversed',
        reversalOf: str(row, 'id'),
      });
    }
    await lockMerchantLedgers(tx, boundedMerchants(legs.map((l) => l.account.code)));
    const reversed = await tx.query(
      `SELECT count(*)::text AS n FROM ledger_entries WHERE reversal_of = ANY($1)`,
      [legs.map((l) => l.reversalOf)],
    );
    if (str(reversed.rows[0], 'n') === '0') {
      for (const leg of legs) {
        if (
          leg.account.code.startsWith('liab.credits:') &&
          leg.direction === 'debit' &&
          leg.amount.unit === 'usd'
        ) {
          const available = await creditBalance(tx, leg.account);
          if (leg.amount.minor > available) {
            throw new LedgerError(
              'insufficient_balance',
              `reversing ${input.txnGroupId} would overdraw ${leg.account.code}`,
            );
          }
        }
      }
    }
    return postGroup(tx, {
      sourceType: 'ledger_group',
      sourceId: input.txnGroupId,
      description: `audit:${input.auditLogId}`,
      legs,
    });
  });
}
