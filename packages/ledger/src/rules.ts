/**
 * Posting rules R1–R9, 04-lld §3.3: the only ways money appears in the
 * ledger. Each function turns one business event into one balanced group and
 * writes it through `postGroup`, inside the caller's transaction. A rule whose
 * amount comes to zero posts nothing (`nothing_to_post`): a zero leg would
 * violate the amount CHECK (GD-75 iv).
 *
 * Amount sources are the design's; plan values, invoice splits and the daily
 * position come from the caller, because the billing tables arrive with P5.
 */
import { isId, type ChainKey } from '@gateway/shared';
import { accountById, assetInfo, nativeAssetOf, resolveAccount } from './accounts.js';
import { debitBalance, creditBalance } from './balances.js';
import { chart, type AccountSpec } from './chart.js';
import { str, strOrNull, type Queryable } from './db.js';
import { LedgerError } from './errors.js';
import { parseGasCostDto } from './gas-cost.js';
import { basisPointsFloor, mulDivFloor, scaleOf } from './money.js';
import { postGroup, type Amount, type Leg, type PostResult } from './post.js';

const NOTHING: PostResult = { status: 'nothing_to_post' };
const usd = (minor: bigint): Amount => ({ unit: 'usd', minor });
const crypto = (base: bigint, assetId: string): Amount => ({ unit: 'crypto', base, assetId });

type IdTable = Parameters<typeof isId>[0];
function requireId(table: IdTable, value: string, what: string): string {
  if (!isId(table, value))
    throw new LedgerError(
      'invalid_input',
      `${what} is not a ${table} id: ${JSON.stringify(value)}`,
    );
  return value;
}
function nonNegative(value: bigint, what: string): bigint {
  if (value < 0n)
    throw new LedgerError('invalid_input', `${what} must not be negative, got ${value}`);
  return value;
}

/**
 * Serialises balance-dependent rules (R6b, R7) per account. `app_rw` has no
 * UPDATE on `ledger_accounts`, so a row lock is unavailable; a transaction
 * advisory lock needs no privilege and is released at COMMIT or ROLLBACK.
 */
async function lockAccount(tx: Queryable, spec: AccountSpec): Promise<void> {
  await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [spec.code]);
}

/** R1 `subscription_charge`: Dr ar.fees:{mer} / Cr rev.subscription. */
export async function postSubscriptionCharge(
  tx: Queryable,
  input: { merchantId: string; subscriptionId: string; period: string; amountMinor: bigint },
): Promise<PostResult> {
  requireId('subscriptions', input.subscriptionId, 'subscriptionId');
  if (!/^[0-9A-Za-z:_-]{1,64}$/.test(input.period))
    throw new LedgerError('invalid_input', 'period');
  const amount = nonNegative(input.amountMinor, 'amountMinor');
  if (amount === 0n) return NOTHING;
  const ar = await resolveAccount(tx, chart.arFees(input.merchantId));
  const rev = await resolveAccount(tx, chart.revSubscription());
  return postGroup(tx, {
    sourceType: 'subscription',
    sourceId: `${input.subscriptionId}:${input.period}`,
    legs: [
      { account: ar, direction: 'debit', amount: usd(amount), eventType: 'subscription_charge' },
      { account: rev, direction: 'credit', amount: usd(amount), eventType: 'subscription_charge' },
    ],
  });
}

/**
 * R2 `overage_fee_accrued`: the settled payment is beyond the plan's daily
 * allowance (`dailyPosition` > N, re-derived in the settle transaction, P-01).
 * Fee = floor(usd_value_minor × overage_bp / 10 000) (GD-78).
 */
export async function postOverageFee(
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
  requireId('payments', input.paymentId, 'paymentId');
  if (!Number.isSafeInteger(input.dailyPosition) || input.dailyPosition < 1) {
    throw new LedgerError('invalid_input', 'dailyPosition is a 1-based count');
  }
  if (!Number.isSafeInteger(input.includedDailyCount) || input.includedDailyCount < 0) {
    throw new LedgerError('invalid_input', 'includedDailyCount');
  }
  if (input.dailyPosition <= input.includedDailyCount) return NOTHING;
  const fee = basisPointsFloor(nonNegative(input.usdValueMinor, 'usdValueMinor'), input.overageBp);
  if (fee === 0n) return NOTHING;
  return feeGroup(tx, input.merchantId, input.paymentId, 'overage_fee_accrued', fee);
}

/**
 * R2b `value_cap_fee_accrued`: the payment is above the plan's per-payment
 * ceiling. Fee = floor((usd_value_minor − value_cap_minor) × value_cap_bp / 10 000).
 */
export async function postValueCapFee(
  tx: Queryable,
  input: {
    merchantId: string;
    paymentId: string;
    usdValueMinor: bigint;
    valueCapMinor: bigint;
    valueCapBp: number;
  },
): Promise<PostResult> {
  requireId('payments', input.paymentId, 'paymentId');
  const value = nonNegative(input.usdValueMinor, 'usdValueMinor');
  const cap = nonNegative(input.valueCapMinor, 'valueCapMinor');
  if (value <= cap) return NOTHING;
  const fee = basisPointsFloor(value - cap, input.valueCapBp);
  if (fee === 0n) return NOTHING;
  return feeGroup(tx, input.merchantId, input.paymentId, 'value_cap_fee_accrued', fee);
}

async function feeGroup(
  tx: Queryable,
  merchantId: string,
  paymentId: string,
  eventType: 'overage_fee_accrued' | 'value_cap_fee_accrued',
  fee: bigint,
): Promise<PostResult> {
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
 * (GD-78). Exported so the sweeper computes the P-01 payload's `usd_minor`
 * with the same function (GD-79).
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
 * Input: the frozen `gas_cost` DTO (02-lld §7.3), validated here.
 */
export async function postGasCost(tx: Queryable, payload: unknown): Promise<PostResult> {
  const dto = parseGasCostDto(payload);
  // The spend is billed to the payment's own merchant, never to the one a
  // payload names (operator spends are never re-billable, 02-lld §7.3).
  const payment = await tx.query('SELECT merchant_id FROM payments WHERE id = $1', [
    dto.payment_id,
  ]);
  if (payment.rows[0] === undefined)
    throw new LedgerError('not_found', `payment ${dto.payment_id}`);
  if (str(payment.rows[0], 'merchant_id') !== dto.merchant_id) {
    throw new LedgerError('invalid_input', `payment ${dto.payment_id} belongs to another merchant`);
  }
  const native = await nativeAssetOf(tx, dto.chain);
  if (native.symbol !== dto.native_code) {
    throw new LedgerError(
      'invalid_input',
      `native_code ${dto.native_code} ≠ ${dto.chain}'s native ${native.symbol}`,
    );
  }
  const total = BigInt(dto.native_total_base_units);
  if (total === 0n) return NOTHING; // TRON delegation legs bill 0 at MVP (GD-19)
  const usdMinor = gasRebillUsdMinor(
    total,
    BigInt(dto.usd_quote.price_minor_units),
    native.decimals,
  );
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
    description: `usd_quote ${dto.usd_quote.price_minor_units} minor/${dto.native_code} at ${dto.usd_quote.quoted_at}`,
    legs,
  });
}

/** R4 `gas_wallet_funded`: Dr gas_wallet:{ch} / Cr adj.clearing:{ch}, native coin (dual control). */
export async function postGasWalletFunded(
  tx: Queryable,
  input: { chain: ChainKey; amountBase: bigint; dualControlRequestId: string },
): Promise<PostResult> {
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
export async function postFeeInvoicePaidStripe(
  tx: Queryable,
  input: { merchantId: string; feeInvoiceId: string; feesMinor: bigint; gasMinor: bigint },
): Promise<PostResult> {
  requireId('fee_invoices', input.feeInvoiceId, 'feeInvoiceId');
  const fees = nonNegative(input.feesMinor, 'feesMinor');
  const gas = nonNegative(input.gasMinor, 'gasMinor');
  if (fees + gas === 0n) return NOTHING;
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
export async function postFeeInvoicePaidStablecoin(
  tx: Queryable,
  input: StablecoinReceipt & {
    merchantId: string;
    feeInvoiceId: string;
    feesMinor: bigint;
    gasMinor: bigint;
  },
): Promise<PostResult> {
  requireId('fee_invoices', input.feeInvoiceId, 'feeInvoiceId');
  const fees = nonNegative(input.feesMinor, 'feesMinor');
  const gas = nonNegative(input.gasMinor, 'gasMinor');
  if (fees + gas === 0n) throw new LedgerError('invalid_input', 'an invoice total of zero');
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
}

/**
 * R6a `credit_topup` (credits are dormant at MVP, GD-33): Dr cash.* /
 * Cr liab.credits:{mer}; by stablecoin through adj.clearing as R5b.
 */
export async function postCreditTopup(
  tx: Queryable,
  input: { merchantId: string; creditLotId: string; amountMinor: bigint } & (
    { via: 'stripe' } | ({ via: 'stablecoin' } & StablecoinReceipt)
  ),
): Promise<PostResult> {
  requireId('credits', input.creditLotId, 'creditLotId');
  const amount = nonNegative(input.amountMinor, 'amountMinor');
  if (amount === 0n) return NOTHING;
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
}

/**
 * R6b `credit_consumed`: Dr liab.credits:{mer} / Cr ar.fees + ar.gas. The
 * fees/gas split is billing's call (P5); the total may not exceed the derived
 * credit balance, read under a per-account lock.
 */
export async function postCreditConsumed(
  tx: Queryable,
  input: { merchantId: string; feeInvoiceId: string; feesMinor: bigint; gasMinor: bigint },
): Promise<PostResult> {
  requireId('fee_invoices', input.feeInvoiceId, 'feeInvoiceId');
  const fees = nonNegative(input.feesMinor, 'feesMinor');
  const gas = nonNegative(input.gasMinor, 'gasMinor');
  if (fees + gas === 0n) return NOTHING;
  const credits = chart.liabCredits(input.merchantId);
  await lockAccount(tx, credits);
  const available = await creditBalance(tx, credits);
  const already = await tx.query(
    `SELECT 1 FROM ledger_entries WHERE event_type = 'credit_consumed' AND source_id = $1 AND reversal_of IS NULL LIMIT 1`,
    [input.feeInvoiceId],
  );
  // A replay re-posts nothing, so only a first posting is bounded by the balance.
  if (already.rows.length === 0 && fees + gas > available) {
    throw new LedgerError('insufficient_balance', `credits ${available} < ${fees + gas}`);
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
}

/**
 * R7 `receivable_written_off`: Dr exp.writeoff / Cr ar.fees or ar.gas, for
 * the whole derived outstanding balance of that receivable (step-up + audit).
 */
export async function postReceivableWrittenOff(
  tx: Queryable,
  input: { merchantId: string; receivable: 'fees' | 'gas'; auditLogId: string },
): Promise<PostResult> {
  requireId('audit_log', input.auditLogId, 'auditLogId');
  const spec =
    input.receivable === 'fees' ? chart.arFees(input.merchantId) : chart.arGas(input.merchantId);
  await lockAccount(tx, spec);
  const outstanding = await debitBalance(tx, spec);
  if (outstanding <= 0n) return NOTHING;
  return postGroup(tx, {
    sourceType: 'audit_log',
    sourceId: input.auditLogId,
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
}

/**
 * R8 `adjustment`: Dr adj.clearing (the target's unit) / Cr target, the
 * direction 04-lld §3.3 gives. Every adjustment references the admin
 * `audit_log` row of its maker-checker approval (§3.4 invariant 3).
 */
export async function postAdjustment(
  tx: Queryable,
  input: { target: AccountSpec; amount: Amount; auditLogId: string },
): Promise<PostResult> {
  requireId('audit_log', input.auditLogId, 'auditLogId');
  if (input.target.code.startsWith('adj.clearing')) {
    throw new LedgerError('invalid_input', 'adj.clearing cannot be its own adjustment target');
  }
  const clearing =
    input.target.currencyMode === 'fiat_usd'
      ? chart.adjClearing()
      : chart.adjClearingCrypto(input.target.chainId ?? '');
  return postGroup(tx, {
    sourceType: 'audit_log',
    sourceId: input.auditLogId,
    description: `audit:${input.auditLogId}`,
    legs: [
      {
        account: await resolveAccount(tx, clearing),
        direction: 'debit',
        amount: input.amount,
        eventType: 'adjustment',
      },
      {
        account: await resolveAccount(tx, input.target),
        direction: 'credit',
        amount: input.amount,
        eventType: 'adjustment',
      },
    ],
  });
}

/**
 * R9 `entry_reversed`: mirror every leg of a posted group, sides swapped,
 * `reversal_of` set per leg, under a new txn_group_id. A leg is reversed at
 * most once (migration 005), so a replay is a no-op.
 */
export async function postReversal(
  tx: Queryable,
  input: { txnGroupId: string; auditLogId: string },
): Promise<PostResult> {
  requireId('audit_log', input.auditLogId, 'auditLogId');
  const posted = await tx.query(
    `SELECT id, account_id, direction, amount_minor, amount_base, asset_id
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
      minor !== null ? usd(BigInt(minor)) : crypto(BigInt(base ?? ''), assetId ?? '');
    legs.push({
      account: await accountById(tx, str(row, 'account_id')),
      direction: str(row, 'direction') === 'debit' ? 'credit' : 'debit',
      amount,
      eventType: 'entry_reversed',
      reversalOf: str(row, 'id'),
    });
  }
  return postGroup(tx, {
    sourceType: 'ledger_group',
    sourceId: input.txnGroupId,
    description: `audit:${input.auditLogId}`,
    legs,
  });
}
