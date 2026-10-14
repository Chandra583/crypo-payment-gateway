/**
 * P1.T6.S2 against real Postgres (04-lld §3.4; DoD 8 class), as app_rw:
 * every rule posts balanced groups (property, seeded), an unbalanced group
 * dies at COMMIT, replays no-op, partial replays are refused, postings live
 * and die with the caller's transaction, balances are derived and match a
 * model, and there is no balance column anywhere.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newId, type ChainKey } from '@gateway/shared';
import {
  chart,
  debitBalance,
  creditBalance,
  gasRebillUsdMinor,
  merchantOutstandingMinor,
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
  basisPointsFloor,
  mulDivFloor,
  type PostResult,
} from '../index.js';
import { prng, seedFromEnv, type Prng } from '../testing/prng.js';
import { connect, connectAsApp, inTx, refusal, type Client } from './connection.js';
import {
  BNB,
  BSC,
  TRON,
  TRX,
  USDC_BSC,
  USDT_TRON,
  makeCatalog,
  makeMerchant,
  makePayment,
  type Merchant,
} from './world.js';

const SEED = seedFromEnv();
const ITERATIONS = 8;

let owner: Client;
let app: Client;
let m: Merchant;
let rand: Prng;

beforeAll(async () => {
  owner = await connect();
  await makeCatalog(owner);
  m = await makeMerchant(owner);
  app = await connectAsApp();
  rand = prng(SEED);
});
afterAll(async () => {
  await app.end();
  await owner.end();
});

const groupOf = (r: PostResult): string => {
  if (r.status === 'nothing_to_post') throw new Error('expected a posting');
  return r.txnGroupId;
};

/** Per-unit debit and credit totals of one group, read by the owner. */
async function unitsOf(
  group: string,
): Promise<{ unit: string; d: string; c: string; legs: string }[]> {
  const r = await owner.query<{ unit: string; d: string; c: string; legs: string }>(
    `SELECT COALESCE(asset_id, 'USD') AS unit,
            SUM(CASE direction WHEN 'debit' THEN COALESCE(amount_minor, amount_base) ELSE 0 END)::text AS d,
            SUM(CASE direction WHEN 'credit' THEN COALESCE(amount_minor, amount_base) ELSE 0 END)::text AS c,
            count(*)::text AS legs
       FROM ledger_entries WHERE txn_group_id = $1 GROUP BY 1 ORDER BY 1`,
    [group],
  );
  return r.rows;
}

async function expectBalanced(group: string, units: Record<string, bigint>): Promise<void> {
  const rows = await unitsOf(group);
  expect(Object.fromEntries(rows.map((r) => [r.unit, BigInt(r.d)])), `seed ${SEED}`).toEqual(units);
  for (const r of rows) expect(r.d, `seed ${SEED}: ${r.unit} balanced`).toBe(r.c);
}

const amount = (max: bigint): bigint => rand.bigint(max) + 1n;

const gasDto = (
  merchant: string,
  payment: string,
  chain: ChainKey,
  total: bigint,
  price: bigint,
  code: string,
) => {
  const sweep = newId('sweeps');
  return {
    v: 1,
    event_id: newId('events'),
    kind: 'gas.rebill',
    payment_id: payment,
    merchant_id: merchant,
    sweep_id: sweep,
    chain,
    legs: [
      {
        purpose: 'gas_topup',
        txid: `0x${newId('chain_txs').slice(3)}`,
        native_base_units: total.toString(),
      },
      { purpose: 'collect', txid: `0x${newId('chain_txs').slice(3)}`, native_base_units: '0' },
    ],
    native_code: code,
    native_total_base_units: total.toString(),
    usd_quote: {
      price_minor_units: price.toString(),
      currency: 'USD',
      source: 'pricing',
      quoted_at: '2026-10-14T10:00:00Z',
    },
    cost_basis: 'execution',
    dedupe_key: `gasrebill:${sweep}`,
  };
};

describe(`every rule posts one balanced group (property, seed ${SEED})`, () => {
  it('R1 subscription_charge', async () => {
    for (let i = 0; i < ITERATIONS; i += 1) {
      const x = amount(10n ** 9n);
      const r = await inTx(app, () =>
        postSubscriptionCharge(app, {
          merchantId: m.merchant,
          subscriptionId: newId('subscriptions'),
          period: '2026-11',
          amountMinor: x,
        }),
      );
      await expectBalanced(groupOf(r), { USD: x });
    }
  });

  it('R2 overage_fee_accrued: only beyond the allowance, fee rounded down', async () => {
    for (let i = 0; i < ITERATIONS; i += 1) {
      const value = amount(10n ** 10n);
      const bp = rand.int(500) + 1;
      const n = rand.int(50);
      const r = await inTx(app, () =>
        postOverageFee(app, {
          merchantId: m.merchant,
          paymentId: newId('payments'),
          usdValueMinor: value,
          dailyPosition: n + 1,
          includedDailyCount: n,
          overageBp: bp,
        }),
      );
      const fee = basisPointsFloor(value, bp);
      if (fee === 0n) expect(r.status).toBe('nothing_to_post');
      else await expectBalanced(groupOf(r), { USD: fee });
      const within = await inTx(app, () =>
        postOverageFee(app, {
          merchantId: m.merchant,
          paymentId: newId('payments'),
          usdValueMinor: value,
          dailyPosition: n + 1,
          includedDailyCount: n + 1,
          overageBp: bp,
        }),
      );
      expect(within.status).toBe('nothing_to_post');
    }
  });

  it('R2b value_cap_fee_accrued: only on the part above the cap', async () => {
    for (let i = 0; i < ITERATIONS; i += 1) {
      const cap = amount(10n ** 8n);
      const value = cap + amount(10n ** 8n);
      const bp = rand.int(300) + 1;
      const r = await inTx(app, () =>
        postValueCapFee(app, {
          merchantId: m.merchant,
          paymentId: newId('payments'),
          usdValueMinor: value,
          valueCapMinor: cap,
          valueCapBp: bp,
        }),
      );
      const fee = basisPointsFloor(value - cap, bp);
      if (fee === 0n) expect(r.status).toBe('nothing_to_post');
      else await expectBalanced(groupOf(r), { USD: fee });
    }
  });

  it('R3a + R3b: native spend and USD re-bill in one group, each unit balanced', async () => {
    for (let i = 0; i < ITERATIONS; i += 1) {
      const payment = await makePayment(owner, m);
      const total = amount(10n ** 16n);
      const price = amount(100_000n);
      const r = await inTx(app, () =>
        postGasCost(app, gasDto(m.merchant, payment, BSC, total, price, 'BNB')),
      );
      const usd = gasRebillUsdMinor(total, price, 18);
      await expectBalanced(groupOf(r), usd > 0n ? { USD: usd, [BNB]: total } : { [BNB]: total });
    }
  });

  it('R4 gas_wallet_funded: native coin through adj.clearing:{chain}', async () => {
    for (let i = 0; i < ITERATIONS; i += 1) {
      const chain = rand.pick([BSC, TRON] as const);
      const x = amount(10n ** 20n);
      const r = await inTx(app, () =>
        postGasWalletFunded(app, {
          chain,
          amountBase: x,
          dualControlRequestId: newId('dual_control_requests'),
        }),
      );
      await expectBalanced(groupOf(r), { [chain === BSC ? BNB : TRX]: x });
    }
  });

  it('R5a fee_invoice_settled_stripe', async () => {
    for (let i = 0; i < ITERATIONS; i += 1) {
      const fees = rand.bigint(10n ** 8n);
      const gas = fees === 0n ? amount(10n ** 6n) : rand.bigint(10n ** 6n);
      const r = await inTx(app, () =>
        postFeeInvoicePaidStripe(app, {
          merchantId: m.merchant,
          feeInvoiceId: newId('fee_invoices'),
          feesMinor: fees,
          gasMinor: gas,
        }),
      );
      await expectBalanced(groupOf(r), { USD: fees + gas });
    }
  });

  it('R5b fee_invoice_settled_stablecoin: two sub-groups, one txn_group_id (§3.1 rule 4)', async () => {
    for (let i = 0; i < ITERATIONS; i += 1) {
      const [chain, asset] = rand.pick([
        [BSC, USDC_BSC],
        [TRON, USDT_TRON],
      ] as const);
      const received = amount(10n ** 24n);
      const fees = amount(10n ** 8n);
      const gas = rand.bigint(10n ** 6n);
      const r = await inTx(app, () =>
        postFeeInvoicePaidStablecoin(app, {
          merchantId: m.merchant,
          feeInvoiceId: newId('fee_invoices'),
          chain,
          assetId: asset,
          receivedBase: received,
          feesMinor: fees,
          gasMinor: gas,
          quoteRef: `qt_${i}`,
        }),
      );
      await expectBalanced(groupOf(r), { USD: fees + gas, [asset]: received });
    }
  });

  it('R6a credit_topup by Stripe and by stablecoin; R6b credit_consumed within the balance', async () => {
    const mer = await makeMerchant(owner);
    let balance = 0n;
    for (let i = 0; i < ITERATIONS; i += 1) {
      const x = amount(10n ** 7n);
      const viaStablecoin = rand.int(2) === 1;
      const r = await inTx(app, () =>
        viaStablecoin
          ? postCreditTopup(app, {
              merchantId: mer.merchant,
              creditLotId: newId('credits'),
              amountMinor: x,
              via: 'stablecoin',
              chain: BSC,
              assetId: USDC_BSC,
              receivedBase: x * 10n ** 12n,
              quoteRef: 'qt_topup',
            })
          : postCreditTopup(app, {
              merchantId: mer.merchant,
              creditLotId: newId('credits'),
              amountMinor: x,
              via: 'stripe',
            }),
      );
      balance += x;
      await expectBalanced(
        groupOf(r),
        viaStablecoin ? { USD: x, [USDC_BSC]: x * 10n ** 12n } : { USD: x },
      );
    }
    expect(await inTx(app, () => creditBalance(app, chart.liabCredits(mer.merchant)))).toBe(
      balance,
    );
    const fees = mulDivFloor(balance, 1n, 3n);
    const r = await inTx(app, () =>
      postCreditConsumed(app, {
        merchantId: mer.merchant,
        feeInvoiceId: newId('fee_invoices'),
        feesMinor: fees,
        gasMinor: 1n,
      }),
    );
    await expectBalanced(groupOf(r), { USD: fees + 1n });
    expect(
      await inTx(app, () =>
        refusal(
          postCreditConsumed(app, {
            merchantId: mer.merchant,
            feeInvoiceId: newId('fee_invoices'),
            feesMinor: balance,
            gasMinor: 0n,
          }),
        ),
      ),
    ).toBe('insufficient_balance');
  });

  it('R7 receivable_written_off: the whole outstanding, then nothing', async () => {
    const mer = await makeMerchant(owner);
    const charged = amount(10n ** 6n);
    await inTx(app, () =>
      postSubscriptionCharge(app, {
        merchantId: mer.merchant,
        subscriptionId: newId('subscriptions'),
        period: 'p1',
        amountMinor: charged,
      }),
    );
    const r = await inTx(app, () =>
      postReceivableWrittenOff(app, {
        merchantId: mer.merchant,
        receivable: 'fees',
        auditLogId: newId('audit_log'),
      }),
    );
    await expectBalanced(groupOf(r), { USD: charged });
    expect(await inTx(app, () => debitBalance(app, chart.arFees(mer.merchant)))).toBe(0n);
    const again = await inTx(app, () =>
      postReceivableWrittenOff(app, {
        merchantId: mer.merchant,
        receivable: 'fees',
        auditLogId: newId('audit_log'),
      }),
    );
    expect(again.status).toBe('nothing_to_post');
  });

  it('R8 adjustment: through the clearing account of the target unit', async () => {
    const usd = await inTx(app, () =>
      postAdjustment(app, {
        target: chart.arGas(m.merchant),
        amount: { unit: 'usd', minor: 42n },
        auditLogId: newId('audit_log'),
      }),
    );
    await expectBalanced(groupOf(usd), { USD: 42n });
    const crypto = await inTx(app, () =>
      postAdjustment(app, {
        target: chart.gasWallet(TRON),
        amount: { unit: 'crypto', base: 7n, assetId: TRX },
        auditLogId: newId('audit_log'),
      }),
    );
    await expectBalanced(groupOf(crypto), { [TRX]: 7n });
    expect(
      await inTx(app, () =>
        refusal(
          postAdjustment(app, {
            target: chart.gasWallet(TRON),
            amount: { unit: 'usd', minor: 1n },
            auditLogId: newId('audit_log'),
          }),
        ),
      ),
    ).toBe('unit_mismatch');
  });

  it('R9 entry_reversed: mirrors a group so every account nets to zero; a second reversal is a no-op', async () => {
    for (let i = 0; i < ITERATIONS; i += 1) {
      const mer = await makeMerchant(owner);
      const fees = amount(10n ** 6n);
      const gas = amount(10n ** 6n);
      const original = await inTx(app, () =>
        postFeeInvoicePaidStripe(app, {
          merchantId: mer.merchant,
          feeInvoiceId: newId('fee_invoices'),
          feesMinor: fees,
          gasMinor: gas,
        }),
      );
      const audit = newId('audit_log');
      const reversal = await inTx(app, () =>
        postReversal(app, { txnGroupId: groupOf(original), auditLogId: audit }),
      );
      await expectBalanced(groupOf(reversal), { USD: fees + gas });
      expect(await inTx(app, () => debitBalance(app, chart.arFees(mer.merchant)))).toBe(0n);
      expect(await inTx(app, () => debitBalance(app, chart.arGas(mer.merchant)))).toBe(0n);
      const again = await inTx(app, () =>
        postReversal(app, { txnGroupId: groupOf(original), auditLogId: newId('audit_log') }),
      );
      expect(again).toMatchObject({ status: 'already_posted', txnGroupId: groupOf(reversal) });
    }
  });
});

describe('replays, partial replays and the database backstops', () => {
  it('a replay of the same business event is a no-op returning the original group', async () => {
    const input = {
      merchantId: m.merchant,
      subscriptionId: newId('subscriptions'),
      period: 'replay',
      amountMinor: 1234n,
    };
    const first = await inTx(app, () => postSubscriptionCharge(app, input));
    const count = async () =>
      (
        await owner.query<{ n: string }>(
          'SELECT count(*)::text AS n FROM ledger_entries WHERE source_id = $1',
          [`${input.subscriptionId}:replay`],
        )
      ).rows[0]?.n;
    expect(await count()).toBe('2');
    const second = await inTx(app, () => postSubscriptionCharge(app, input));
    expect(second).toEqual({
      status: 'already_posted',
      txnGroupId: groupOf(first),
      legIds: expect.any(Array) as unknown,
    });
    expect(await count()).toBe('2');
    // The same event with a different amount is a bug, not a replay.
    expect(
      await inTx(app, () => refusal(postSubscriptionCharge(app, { ...input, amountMinor: 1235n }))),
    ).toBe('replay_mismatch');
  });

  it('a replay that would add legs is refused and leaves nothing behind (partial replay)', async () => {
    const invoice = newId('fee_invoices');
    await inTx(app, () =>
      postFeeInvoicePaidStripe(app, {
        merchantId: m.merchant,
        feeInvoiceId: invoice,
        feesMinor: 500n,
        gasMinor: 0n,
      }),
    );
    const before = await owner.query<{ n: string }>(
      'SELECT count(*)::text AS n FROM ledger_entries WHERE source_id = $1',
      [invoice],
    );
    // cash.stripe and ar.fees exist, ar.gas would be new: the savepoint is rolled back.
    const code = await inTx(app, async () => {
      const c = await refusal(
        postFeeInvoicePaidStripe(app, {
          merchantId: m.merchant,
          feeInvoiceId: invoice,
          feesMinor: 500n,
          gasMinor: 9n,
        }),
      );
      return c;
    });
    expect(['partial_replay', 'replay_mismatch']).toContain(code);
    const after = await owner.query<{ n: string }>(
      'SELECT count(*)::text AS n FROM ledger_entries WHERE source_id = $1',
      [invoice],
    );
    expect(after.rows[0]?.n).toBe(before.rows[0]?.n);
  });

  it('postings live and die with the caller transaction; outside one they are refused', async () => {
    const sub = newId('subscriptions');
    await app.query('BEGIN');
    await postSubscriptionCharge(app, {
      merchantId: m.merchant,
      subscriptionId: sub,
      period: 'rb',
      amountMinor: 77n,
    });
    await app.query('ROLLBACK');
    const left = await owner.query<{ n: string }>(
      'SELECT count(*)::text AS n FROM ledger_entries WHERE source_id = $1',
      [`${sub}:rb`],
    );
    expect(left.rows[0]?.n).toBe('0');
    expect(
      await refusal(
        postSubscriptionCharge(app, {
          merchantId: m.merchant,
          subscriptionId: sub,
          period: 'auto',
          amountMinor: 77n,
        }),
      ),
    ).toBe('invalid_input');
  });

  it('an unbalanced group written around the library dies at COMMIT', async () => {
    const acct = await owner.query<{ id: string }>(
      `SELECT id FROM ledger_accounts WHERE code = $1`,
      [`ar.fees:${m.merchant}`],
    );
    const id = acct.rows[0]?.id ?? '';
    await app.query('BEGIN');
    await app.query(
      `INSERT INTO ledger_entries (id, txn_group_id, account_id, direction, amount_minor, event_type, source_type, source_id)
       VALUES ($1, $2, $3, 'debit', 10, 'adjustment', 'audit_log', $4)`,
      [newId('ledger_entries'), newId('ledger_entries').slice(4), id, newId('audit_log')],
    );
    let message = '';
    try {
      await app.query('COMMIT');
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/unbalanced ledger group/);
  });

  it('an account row that contradicts the chart is refused, never reused', async () => {
    const mer = await makeMerchant(owner);
    await owner.query(
      `INSERT INTO ledger_accounts (id, code, type, merchant_id, currency_mode) VALUES ($1, $2, 'liability', $3, 'fiat_usd')`,
      [newId('ledger_accounts'), `ar.fees:${mer.merchant}`, mer.merchant],
    );
    expect(
      await inTx(app, () =>
        refusal(
          postSubscriptionCharge(app, {
            merchantId: mer.merchant,
            subscriptionId: newId('subscriptions'),
            period: 'x',
            amountMinor: 1n,
          }),
        ),
      ),
    ).toBe('account_mismatch');
  });

  it('R3 bills only the payment own merchant, checks the native coin, and posts nothing for a zero spend', async () => {
    const payment = await makePayment(owner, m);
    const other = await makeMerchant(owner);
    expect(
      await inTx(app, () =>
        refusal(postGasCost(app, gasDto(other.merchant, payment, BSC, 5n, 100n, 'BNB'))),
      ),
    ).toBe('invalid_input');
    expect(
      await inTx(app, () =>
        refusal(postGasCost(app, gasDto(m.merchant, payment, BSC, 5n, 100n, 'ETH'))),
      ),
    ).toBe('invalid_input');
    const zero = await inTx(app, () =>
      postGasCost(app, gasDto(m.merchant, payment, TRON, 0n, 100n, 'TRX')),
    );
    expect(zero.status).toBe('nothing_to_post');
  });

  it('two concurrent replays: exactly one posts, the other sees it', async () => {
    const other = await connectAsApp();
    try {
      const input = {
        merchantId: m.merchant,
        paymentId: newId('payments'),
        usdValueMinor: 1_000_000n,
        dailyPosition: 2,
        includedDailyCount: 1,
        overageBp: 100,
      };
      await app.query('BEGIN');
      await other.query('BEGIN');
      const first = await postOverageFee(app, input);
      const second = postOverageFee(other, input); // waits on the unique index
      await app.query('COMMIT');
      const late = await second;
      await other.query('COMMIT');
      expect(first.status).toBe('posted');
      expect(late).toMatchObject({ status: 'already_posted', txnGroupId: groupOf(first) });
    } finally {
      await other.end();
    }
  });

  it('two concurrent credit consumptions cannot overdraw the derived balance', async () => {
    const mer = await makeMerchant(owner);
    await inTx(app, () =>
      postCreditTopup(app, {
        merchantId: mer.merchant,
        creditLotId: newId('credits'),
        amountMinor: 100n,
        via: 'stripe',
      }),
    );
    const other = await connectAsApp();
    try {
      await app.query('BEGIN');
      await other.query('BEGIN');
      const a = await postCreditConsumed(app, {
        merchantId: mer.merchant,
        feeInvoiceId: newId('fee_invoices'),
        feesMinor: 80n,
        gasMinor: 0n,
      });
      const b = refusal(
        postCreditConsumed(other, {
          merchantId: mer.merchant,
          feeInvoiceId: newId('fee_invoices'),
          feesMinor: 80n,
          gasMinor: 0n,
        }),
      );
      await app.query('COMMIT');
      expect(await b).toBe('insufficient_balance');
      await other.query('ROLLBACK');
      expect(a.status).toBe('posted');
    } finally {
      await other.end();
    }
  });
});

describe(`derived balances match a model (property, seed ${SEED})`, () => {
  it('a random sequence of postings keeps every receivable equal to its model', async () => {
    const mer = await makeMerchant(owner);
    const model = { fees: 0n, gas: 0n };
    const groups: { id: string; fees: bigint; gas: bigint }[] = [];
    for (let i = 0; i < 40; i += 1) {
      const step = rand.int(5);
      if (step === 0) {
        const x = amount(10n ** 6n);
        const r = await inTx(app, () =>
          postSubscriptionCharge(app, {
            merchantId: mer.merchant,
            subscriptionId: newId('subscriptions'),
            period: `s${i}`,
            amountMinor: x,
          }),
        );
        model.fees += x;
        groups.push({ id: groupOf(r), fees: x, gas: 0n });
      } else if (step === 1) {
        const x = amount(10n ** 5n);
        const r = await inTx(app, () =>
          postAdjustment(app, {
            target: chart.arGas(mer.merchant),
            amount: { unit: 'usd', minor: x },
            auditLogId: newId('audit_log'),
          }),
        );
        model.gas -= x; // R8 credits its target
        groups.push({ id: groupOf(r), fees: 0n, gas: -x });
      } else if (step === 2 && model.fees > 0n) {
        const fees = rand.bigint(model.fees) + 1n;
        const r = await inTx(app, () =>
          postFeeInvoicePaidStripe(app, {
            merchantId: mer.merchant,
            feeInvoiceId: newId('fee_invoices'),
            feesMinor: fees,
            gasMinor: 0n,
          }),
        );
        model.fees -= fees;
        groups.push({ id: groupOf(r), fees: -fees, gas: 0n });
      } else if (step === 3 && groups.length > 0) {
        const g = rand.pick(groups);
        const r = await inTx(app, () =>
          postReversal(app, { txnGroupId: g.id, auditLogId: newId('audit_log') }),
        );
        if (r.status === 'posted') {
          model.fees -= g.fees;
          model.gas -= g.gas;
        }
      } else if (step === 4) {
        const r = await inTx(app, () =>
          postReceivableWrittenOff(app, {
            merchantId: mer.merchant,
            receivable: 'fees',
            auditLogId: newId('audit_log'),
          }),
        );
        if (r.status === 'posted') model.fees = 0n;
      }
      const [fees, gas, owed] = await inTx(app, async () => [
        await debitBalance(app, chart.arFees(mer.merchant)),
        await debitBalance(app, chart.arGas(mer.merchant)),
        await merchantOutstandingMinor(app, mer.merchant),
      ]);
      expect([fees, gas, owed], `seed ${SEED} step ${i}`).toEqual([
        model.fees,
        model.gas,
        model.fees + model.gas,
      ]);
    }
  });

  it('no column anywhere stores a balance (04-lld §3.4 invariant 5)', async () => {
    const r = await owner.query<{ col: string }>(
      `SELECT table_name || '.' || column_name AS col FROM information_schema.columns
        WHERE table_schema = 'public' AND column_name ~ '(^|_)balances?($|_)'`,
    );
    expect(r.rows).toEqual([]);
  });
});
