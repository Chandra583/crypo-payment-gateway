/**
 * P1.T6.S2 against real Postgres (04-lld §3.4; DoD 8 class), as app_rw:
 * every rule posts exactly its §3.3 legs as one balanced group (property,
 * seeded), an unbalanced group dies at COMMIT, replays no-op, partial or
 * different replays are refused and leave nothing, postings live and die with
 * the caller's transaction, R3 is bound to the recorded sweep, concurrency is
 * forced (the second session is seen waiting before the first commits), and
 * derived balances match a model.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newId, type ChainKey } from '@gateway/shared';
import {
  basisPointsFloor,
  chart,
  creditBalance,
  debitBalance,
  gasRebillUsdMinor,
  merchantOutstandingMinor,
  mulDivFloor,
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
  makeSweep,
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

/** A leg as `code|direction|event_type|unit|amount`, for exact comparison with §3.3. */
const L = (
  code: string,
  direction: 'debit' | 'credit',
  event: string,
  unit: string,
  amount: bigint,
): string => `${code}|${direction}|${event}|${unit}|${amount}`;

async function legsOf(group: string): Promise<string[]> {
  const r = await owner.query<{ leg: string }>(
    `SELECT a.code || '|' || e.direction || '|' || e.event_type || '|' || COALESCE(e.asset_id, 'USD') || '|' ||
            COALESCE(e.amount_minor::text, e.amount_base::text) AS leg
       FROM ledger_entries e JOIN ledger_accounts a ON a.id = e.account_id
      WHERE e.txn_group_id = $1`,
    [group],
  );
  // Sorted here, not by ORDER BY: the collation must not decide the order.
  return r.rows.map((x) => x.leg).sort();
}

/** The group holds exactly these legs (so it balances per unit iff they do). */
async function expectLegs(r: PostResult, legs: string[]): Promise<void> {
  expect(await legsOf(groupOf(r)), `seed ${SEED}`).toEqual([...legs].sort());
}

const amount = (max: bigint): bigint => rand.bigint(max) + 1n;

async function pidOf(c: Client): Promise<number> {
  return (await c.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0]?.pid ?? -1;
}

/** Resolves once session `pid` is waiting on a lock: the interleaving is forced, not hoped for. */
async function waitUntilBlocked(pid: number): Promise<void> {
  for (let i = 0; i < 200; i += 1) {
    const r = await owner.query<{ w: string | null }>(
      'SELECT wait_event_type AS w FROM pg_stat_activity WHERE pid = $1',
      [pid],
    );
    if (r.rows[0]?.w === 'Lock') return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`session ${pid} never waited on a lock`);
}

function gasDto(input: {
  merchant: string;
  payment: string;
  sweep: string;
  chain: ChainKey;
  total: bigint;
  price: bigint;
  code: string;
}) {
  return {
    v: 1,
    event_id: newId('events'),
    kind: 'gas.rebill',
    payment_id: input.payment,
    merchant_id: input.merchant,
    sweep_id: input.sweep,
    chain: input.chain,
    legs: [
      {
        purpose: 'gas_topup',
        txid: `0x${newId('chain_txs').slice(3)}`,
        native_base_units: input.total.toString(),
      },
      { purpose: 'collect', txid: `0x${newId('chain_txs').slice(3)}`, native_base_units: '0' },
    ],
    native_code: input.code,
    native_total_base_units: input.total.toString(),
    usd_quote: {
      price_minor_units: input.price.toString(),
      currency: 'USD',
      source: 'pricing',
      quoted_at: '2026-10-14T10:00:00Z',
    },
    cost_basis: 'execution',
    dedupe_key: `gasrebill:${input.sweep}`,
  };
}

/** A payment of `mer` with a recorded sweep whose gas costs match a DTO for them. */
async function sweptPayment(
  mer: Merchant,
  chain: ChainKey,
  total: bigint,
  price: bigint,
  decimals: number,
) {
  const payment = await makePayment(owner, mer);
  const usd = gasRebillUsdMinor(total, price, decimals);
  const sweep = await makeSweep(owner, mer, payment, chain, total, usd);
  return { payment, sweep, usd };
}

describe(`every rule posts exactly its §3.3 legs as one balanced group (property, seed ${SEED})`, () => {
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
      await expectLegs(r, [
        L(`ar.fees:${m.merchant}`, 'debit', 'subscription_charge', 'USD', x),
        L('rev.subscription', 'credit', 'subscription_charge', 'USD', x),
      ]);
    }
  });

  it('R2 overage_fee_accrued: only beyond the allowance, fee rounded down', async () => {
    for (let i = 0; i < ITERATIONS; i += 1) {
      const value = amount(10n ** 10n);
      const bp = rand.int(500) + 1;
      const n = rand.int(50);
      const payment = await makePayment(owner, m);
      const r = await inTx(app, () =>
        postOverageFee(app, {
          merchantId: m.merchant,
          paymentId: payment,
          usdValueMinor: value,
          dailyPosition: n + 1,
          includedDailyCount: n,
          overageBp: bp,
        }),
      );
      const fee = basisPointsFloor(value, bp);
      if (fee === 0n) expect(r.status).toBe('nothing_to_post');
      else {
        await expectLegs(r, [
          L(`ar.fees:${m.merchant}`, 'debit', 'overage_fee_accrued', 'USD', fee),
          L('rev.fees', 'credit', 'overage_fee_accrued', 'USD', fee),
        ]);
      }
      const another = await makePayment(owner, m);
      const within = await inTx(app, () =>
        postOverageFee(app, {
          merchantId: m.merchant,
          paymentId: another,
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
      const payment = await makePayment(owner, m);
      const r = await inTx(app, () =>
        postValueCapFee(app, {
          merchantId: m.merchant,
          paymentId: payment,
          usdValueMinor: value,
          valueCapMinor: cap,
          valueCapBp: bp,
        }),
      );
      const fee = basisPointsFloor(value - cap, bp);
      if (fee === 0n) expect(r.status).toBe('nothing_to_post');
      else {
        await expectLegs(r, [
          L(`ar.fees:${m.merchant}`, 'debit', 'value_cap_fee_accrued', 'USD', fee),
          L('rev.fees', 'credit', 'value_cap_fee_accrued', 'USD', fee),
        ]);
      }
    }
  });

  it('R3a + R3b: native spend and USD re-bill in one group, bound to the recorded sweep', async () => {
    for (let i = 0; i < ITERATIONS; i += 1) {
      const total = amount(10n ** 16n);
      const price = amount(100_000n);
      const s = await sweptPayment(m, BSC, total, price, 18);
      const r = await inTx(app, () =>
        postGasCost(
          app,
          gasDto({
            merchant: m.merchant,
            payment: s.payment,
            sweep: s.sweep,
            chain: BSC,
            total,
            price,
            code: 'BNB',
          }),
        ),
      );
      const crypto = [
        L(`exp.gas:${BSC}`, 'debit', 'gas_spent', BNB, total),
        L(`gas_wallet:${BSC}`, 'credit', 'gas_spent', BNB, total),
      ];
      const usd = [
        L(`ar.gas:${m.merchant}`, 'debit', 'gas_rebill_accrued', 'USD', s.usd),
        L('rev.gas_recovery', 'credit', 'gas_rebill_accrued', 'USD', s.usd),
      ];
      await expectLegs(r, s.usd > 0n ? [...crypto, ...usd] : crypto);
    }
  });

  it('R4 gas_wallet_funded: native coin through adj.clearing:{chain}', async () => {
    for (let i = 0; i < ITERATIONS; i += 1) {
      const chain = rand.pick([BSC, TRON] as const);
      const native = chain === BSC ? BNB : TRX;
      const x = amount(10n ** 20n);
      const r = await inTx(app, () =>
        postGasWalletFunded(app, {
          chain,
          amountBase: x,
          dualControlRequestId: newId('dual_control_requests'),
        }),
      );
      await expectLegs(r, [
        L(`gas_wallet:${chain}`, 'debit', 'gas_wallet_funded', native, x),
        L(`adj.clearing:${chain}`, 'credit', 'gas_wallet_funded', native, x),
      ]);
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
      const legs = [L('cash.stripe', 'debit', 'fee_invoice_settled_stripe', 'USD', fees + gas)];
      if (fees > 0n)
        legs.push(L(`ar.fees:${m.merchant}`, 'credit', 'fee_invoice_settled_stripe', 'USD', fees));
      if (gas > 0n)
        legs.push(L(`ar.gas:${m.merchant}`, 'credit', 'fee_invoice_settled_stripe', 'USD', gas));
      await expectLegs(r, legs);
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
      const gas = amount(10n ** 6n);
      const ev = 'fee_invoice_settled_stablecoin';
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
      await expectLegs(r, [
        L(`cash.stablecoin:${chain}`, 'debit', ev, asset, received),
        L(`adj.clearing:${chain}`, 'credit', ev, asset, received),
        L('adj.clearing', 'debit', ev, 'USD', fees + gas),
        L(`ar.fees:${m.merchant}`, 'credit', ev, 'USD', fees),
        L(`ar.gas:${m.merchant}`, 'credit', ev, 'USD', gas),
      ]);
    }
  });

  it('R6a credit_topup by Stripe and by stablecoin; R6b credit_consumed within the balance', async () => {
    const mer = await makeMerchant(owner);
    let balance = 0n;
    for (let i = 0; i < ITERATIONS; i += 1) {
      const x = amount(10n ** 7n);
      const viaStablecoin = rand.int(2) === 1;
      const base = x * 10n ** 12n;
      const r = await inTx(app, () =>
        viaStablecoin
          ? postCreditTopup(app, {
              merchantId: mer.merchant,
              creditLotId: newId('credits'),
              amountMinor: x,
              via: 'stablecoin',
              chain: BSC,
              assetId: USDC_BSC,
              receivedBase: base,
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
      const credit = L(`liab.credits:${mer.merchant}`, 'credit', 'credit_topup', 'USD', x);
      await expectLegs(
        r,
        viaStablecoin
          ? [
              L(`cash.stablecoin:${BSC}`, 'debit', 'credit_topup', USDC_BSC, base),
              L(`adj.clearing:${BSC}`, 'credit', 'credit_topup', USDC_BSC, base),
              L('adj.clearing', 'debit', 'credit_topup', 'USD', x),
              credit,
            ]
          : [L('cash.stripe', 'debit', 'credit_topup', 'USD', x), credit],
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
    await expectLegs(r, [
      L(`liab.credits:${mer.merchant}`, 'debit', 'credit_consumed', 'USD', fees + 1n),
      L(`ar.fees:${mer.merchant}`, 'credit', 'credit_consumed', 'USD', fees),
      L(`ar.gas:${mer.merchant}`, 'credit', 'credit_consumed', 'USD', 1n),
    ]);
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

  it('R7 receivable_written_off: the whole outstanding, both receivables under one audit row, retry-safe', async () => {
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
    const payment = await makePayment(owner, mer);
    const sweepTotal = 10n ** 18n;
    const s = await makeSweep(
      owner,
      mer,
      payment,
      BSC,
      sweepTotal,
      gasRebillUsdMinor(sweepTotal, 100n, 18),
    );
    await inTx(app, () =>
      postGasCost(
        app,
        gasDto({
          merchant: mer.merchant,
          payment,
          sweep: s,
          chain: BSC,
          total: sweepTotal,
          price: 100n,
          code: 'BNB',
        }),
      ),
    );
    const audit = newId('audit_log');
    const fees = await inTx(app, () =>
      postReceivableWrittenOff(app, {
        merchantId: mer.merchant,
        receivable: 'fees',
        auditLogId: audit,
      }),
    );
    await expectLegs(fees, [
      L('exp.writeoff', 'debit', 'receivable_written_off', 'USD', charged),
      L(`ar.fees:${mer.merchant}`, 'credit', 'receivable_written_off', 'USD', charged),
    ]);
    // The same audit row writes off the gas receivable too (100 cents re-billed above).
    const gas = await inTx(app, () =>
      postReceivableWrittenOff(app, {
        merchantId: mer.merchant,
        receivable: 'gas',
        auditLogId: audit,
      }),
    );
    await expectLegs(gas, [
      L('exp.writeoff', 'debit', 'receivable_written_off', 'USD', 100n),
      L(`ar.gas:${mer.merchant}`, 'credit', 'receivable_written_off', 'USD', 100n),
    ]);
    expect(await inTx(app, () => merchantOutstandingMinor(app, mer.merchant))).toBe(0n);
    // A retry after new accruals returns the original write-off instead of failing.
    await inTx(app, () =>
      postSubscriptionCharge(app, {
        merchantId: mer.merchant,
        subscriptionId: newId('subscriptions'),
        period: 'p2',
        amountMinor: 5n,
      }),
    );
    const retry = await inTx(app, () =>
      postReceivableWrittenOff(app, {
        merchantId: mer.merchant,
        receivable: 'fees',
        auditLogId: audit,
      }),
    );
    expect(retry).toMatchObject({ status: 'already_posted', txnGroupId: groupOf(fees) });
  });

  it('R8 adjustment: chart targets only, through the clearing account of the target unit', async () => {
    const usd = await inTx(app, () =>
      postAdjustment(app, {
        target: { account: 'arGas', merchantId: m.merchant },
        amount: { unit: 'usd', minor: 42n },
        auditLogId: newId('audit_log'),
      }),
    );
    await expectLegs(usd, [
      L('adj.clearing', 'debit', 'adjustment', 'USD', 42n),
      L(`ar.gas:${m.merchant}`, 'credit', 'adjustment', 'USD', 42n),
    ]);
    const crypto = await inTx(app, () =>
      postAdjustment(app, {
        target: { account: 'gasWallet', chainId: TRON },
        amount: { unit: 'crypto', base: 7n, assetId: TRX },
        auditLogId: newId('audit_log'),
      }),
    );
    await expectLegs(crypto, [
      L(`adj.clearing:${TRON}`, 'debit', 'adjustment', TRX, 7n),
      L(`gas_wallet:${TRON}`, 'credit', 'adjustment', TRX, 7n),
    ]);
    expect(
      await inTx(app, () =>
        refusal(
          postAdjustment(app, {
            target: { account: 'gasWallet', chainId: TRON },
            amount: { unit: 'usd', minor: 1n },
            auditLogId: newId('audit_log'),
          }),
        ),
      ),
    ).toBe('unit_mismatch');
    // A hand-built target (bypassing the type) cannot reach the chart: refused, nothing minted.
    const forged = { account: 'misc', code: 'treasury.anything' } as unknown as Parameters<
      typeof postAdjustment
    >[1]['target'];
    expect(
      await inTx(app, () =>
        refusal(
          postAdjustment(app, {
            target: forged,
            amount: { unit: 'usd', minor: 1n },
            auditLogId: newId('audit_log'),
          }),
        ),
      ),
    ).toBe('invalid_input');
  });

  it('R9 entry_reversed: USD, crypto and mixed groups net to zero; a reversal of a reversal restores; replays no-op', async () => {
    for (let i = 0; i < ITERATIONS; i += 1) {
      const mer = await makeMerchant(owner);
      const kind = i % 3;
      let original: PostResult;
      if (kind === 0) {
        original = await inTx(app, () =>
          postFeeInvoicePaidStripe(app, {
            merchantId: mer.merchant,
            feeInvoiceId: newId('fee_invoices'),
            feesMinor: amount(10n ** 6n),
            gasMinor: amount(10n ** 6n),
          }),
        );
      } else if (kind === 1) {
        const total = amount(10n ** 16n);
        const price = amount(100_000n) + 100_000n;
        const s = await sweptPayment(mer, BSC, total, price, 18);
        original = await inTx(app, () =>
          postGasCost(
            app,
            gasDto({
              merchant: mer.merchant,
              payment: s.payment,
              sweep: s.sweep,
              chain: BSC,
              total,
              price,
              code: 'BNB',
            }),
          ),
        );
      } else {
        original = await inTx(app, () =>
          postFeeInvoicePaidStablecoin(app, {
            merchantId: mer.merchant,
            feeInvoiceId: newId('fee_invoices'),
            chain: TRON,
            assetId: USDT_TRON,
            receivedBase: amount(10n ** 9n),
            feesMinor: amount(10n ** 6n),
            gasMinor: 0n,
            quoteRef: 'qt_r9',
          }),
        );
      }
      const reversal = await inTx(app, () =>
        postReversal(app, { txnGroupId: groupOf(original), auditLogId: newId('audit_log') }),
      );
      const shape = (legs: string[], flip: boolean) =>
        legs
          .map((leg) => {
            const [code, direction, , unit, amt] = leg.split('|');
            const d = flip ? (direction === 'debit' ? 'credit' : 'debit') : direction;
            return `${code ?? ''}|${d ?? ''}|${unit ?? ''}|${amt ?? ''}`;
          })
          .sort();
      const before = await legsOf(groupOf(original));
      const reversed = await legsOf(groupOf(reversal));
      expect(shape(reversed, false)).toEqual(shape(before, true));
      expect(reversed.every((l) => l.includes('|entry_reversed|'))).toBe(true);
      // Across the two groups every account nets to zero in every unit.
      const net = await owner.query<{ n: string }>(
        `SELECT count(*)::text AS n FROM (
           SELECT account_id, COALESCE(asset_id, 'USD')
             FROM ledger_entries WHERE txn_group_id IN ($1, $2)
            GROUP BY 1, 2
           HAVING SUM(CASE direction WHEN 'debit' THEN COALESCE(amount_minor, amount_base)
                                     ELSE -COALESCE(amount_minor, amount_base) END) <> 0) x`,
        [groupOf(original), groupOf(reversal)],
      );
      expect(net.rows[0]?.n, `seed ${SEED}`).toBe('0');
      const again = await inTx(app, () =>
        postReversal(app, { txnGroupId: groupOf(original), auditLogId: newId('audit_log') }),
      );
      expect(again).toMatchObject({ status: 'already_posted', txnGroupId: groupOf(reversal) });
      const restore = await inTx(app, () =>
        postReversal(app, { txnGroupId: groupOf(reversal), auditLogId: newId('audit_log') }),
      );
      expect(shape(await legsOf(groupOf(restore)), false)).toEqual(shape(before, false));
    }
  });
});

describe('refusals: replays, bindings and the database backstops', () => {
  it('a replay of the same business event is a no-op returning the original group; a different one is refused', async () => {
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
    expect(await inTx(app, () => postSubscriptionCharge(app, input))).toMatchObject({
      status: 'already_posted',
      txnGroupId: groupOf(first),
    });
    expect(await count()).toBe('2');
    expect(
      await inTx(app, () => refusal(postSubscriptionCharge(app, { ...input, amountMinor: 1235n }))),
    ).toBe('replay_mismatch');
  });

  it('a replay with fewer legs than the posted group, and one that would add legs, are refused and leave nothing', async () => {
    const invoice = newId('fee_invoices');
    await inTx(app, () =>
      postFeeInvoicePaidStripe(app, {
        merchantId: m.merchant,
        feeInvoiceId: invoice,
        feesMinor: 500n,
        gasMinor: 9n,
      }),
    );
    const rows = async (id: string) =>
      (
        await owner.query<{ n: string }>(
          'SELECT count(*)::text AS n FROM ledger_entries WHERE source_id = $1',
          [id],
        )
      ).rows[0]?.n;
    // The cash leg and the fee leg alone (gas 0) are not the three-leg posting that exists.
    expect(
      await inTx(app, () =>
        refusal(
          postFeeInvoicePaidStripe(app, {
            merchantId: m.merchant,
            feeInvoiceId: invoice,
            feesMinor: 500n,
            gasMinor: 0n,
          }),
        ),
      ),
    ).toBe('replay_mismatch');
    expect(await rows(invoice)).toBe('3');
    const invoice2 = newId('fee_invoices');
    await inTx(app, () =>
      postFeeInvoicePaidStripe(app, {
        merchantId: m.merchant,
        feeInvoiceId: invoice2,
        feesMinor: 500n,
        gasMinor: 0n,
      }),
    );
    expect(['partial_replay', 'replay_mismatch']).toContain(
      await inTx(app, () =>
        refusal(
          postFeeInvoicePaidStripe(app, {
            merchantId: m.merchant,
            feeInvoiceId: invoice2,
            feesMinor: 500n,
            gasMinor: 9n,
          }),
        ),
      ),
    );
    expect(await rows(invoice2)).toBe('2');
  });

  it('postings live and die with the caller; outside a transaction they are refused before anything is minted', async () => {
    const mer = await makeMerchant(owner);
    const sub = newId('subscriptions');
    await app.query('BEGIN');
    await postSubscriptionCharge(app, {
      merchantId: mer.merchant,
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
          merchantId: mer.merchant,
          subscriptionId: sub,
          period: 'auto',
          amountMinor: 77n,
        }),
      ),
    ).toBe('invalid_input');
    const minted = await owner.query<{ n: string }>(
      'SELECT count(*)::text AS n FROM ledger_accounts WHERE merchant_id = $1',
      [mer.merchant],
    );
    expect(minted.rows[0]?.n).toBe('0');
  });

  it('a refusal leaves the caller transaction usable (the savepoint is rolled back)', async () => {
    await app.query('BEGIN');
    try {
      expect(
        await refusal(
          postSubscriptionCharge(app, {
            merchantId: m.merchant,
            subscriptionId: 'sub_bad',
            period: 'x',
            amountMinor: 1n,
          }),
        ),
      ).toBe('invalid_input');
      expect((await app.query<{ one: number }>('SELECT 1 AS one')).rows[0]?.one).toBe(1);
    } finally {
      await app.query('ROLLBACK');
    }
  });

  it('REPEATABLE READ is refused; SERIALIZABLE is accepted', async () => {
    await app.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    expect(
      await refusal(
        postSubscriptionCharge(app, {
          merchantId: m.merchant,
          subscriptionId: newId('subscriptions'),
          period: 'rr',
          amountMinor: 1n,
        }),
      ),
    ).toBe('invalid_input');
    await app.query('ROLLBACK');
    await app.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
    const r = await postSubscriptionCharge(app, {
      merchantId: m.merchant,
      subscriptionId: newId('subscriptions'),
      period: 'sz',
      amountMinor: 1n,
    });
    await app.query('COMMIT');
    expect(r.status).toBe('posted');
  });

  it('two postings in flight on one connection: the second is refused, the first commits intact', async () => {
    await app.query('BEGIN');
    const a = postSubscriptionCharge(app, {
      merchantId: m.merchant,
      subscriptionId: newId('subscriptions'),
      period: 'c1',
      amountMinor: 3n,
    });
    const b = refusal(
      postSubscriptionCharge(app, {
        merchantId: m.merchant,
        subscriptionId: newId('subscriptions'),
        period: 'c2',
        amountMinor: 3n,
      }),
    );
    const [ra, rb] = await Promise.all([a, b]);
    await app.query('COMMIT');
    expect(rb).toBe('invalid_input');
    expect(await legsOf(groupOf(ra))).toHaveLength(2);
  });

  it('two wrapper objects around one connection are one session: the second is refused, the first survives', async () => {
    // Round-2 refuter: a guard keyed on the JS object let this lose R1 silently.
    const wrap = (): typeof app => ({ query: app.query.bind(app) }) as unknown as typeof app;
    const mer = await makeMerchant(owner);
    const sub = newId('subscriptions');
    await app.query('BEGIN');
    const [first, second] = await Promise.all([
      postSubscriptionCharge(wrap(), {
        merchantId: mer.merchant,
        subscriptionId: sub,
        period: 'w1',
        amountMinor: 9n,
      }),
      refusal(
        postCreditConsumed(wrap(), {
          merchantId: mer.merchant,
          feeInvoiceId: newId('fee_invoices'),
          feesMinor: 10n ** 9n,
          gasMinor: 0n,
        }),
      ),
    ]);
    await app.query('COMMIT');
    expect(first.status).toBe('posted');
    expect(second).toBe('invalid_input');
    expect(await legsOf(groupOf(first))).toHaveLength(2);
  });

  it('an unbalanced group written around the library dies at COMMIT', async () => {
    const acct = await owner.query<{ id: string }>(
      'SELECT id FROM ledger_accounts WHERE code = $1',
      [`ar.fees:${m.merchant}`],
    );
    await app.query('BEGIN');
    await app.query(
      `INSERT INTO ledger_entries (id, txn_group_id, account_id, direction, amount_minor, event_type, source_type, source_id)
       VALUES ($1, $2, $3, 'debit', 10, 'adjustment', 'audit_log', $4)`,
      [
        newId('ledger_entries'),
        newId('ledger_entries').slice(4),
        acct.rows[0]?.id ?? '',
        newId('audit_log'),
      ],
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

  it('R2/R2b bill only the payment own merchant, and refuse a rate above 100 %', async () => {
    const other = await makeMerchant(owner);
    const payment = await makePayment(owner, m);
    const base = {
      paymentId: payment,
      usdValueMinor: 1_000_000n,
      dailyPosition: 2,
      includedDailyCount: 1,
      overageBp: 100,
    };
    expect(
      await inTx(app, () => refusal(postOverageFee(app, { ...base, merchantId: other.merchant }))),
    ).toBe('invalid_input');
    expect(
      await inTx(app, () =>
        refusal(
          postOverageFee(app, { ...base, merchantId: m.merchant, paymentId: newId('payments') }),
        ),
      ),
    ).toBe('not_found');
    expect(
      await inTx(app, () =>
        refusal(postOverageFee(app, { ...base, merchantId: m.merchant, overageBp: 10_001 })),
      ),
    ).toBe('invalid_input');
    expect(
      await inTx(app, () =>
        refusal(
          postValueCapFee(app, {
            merchantId: other.merchant,
            paymentId: payment,
            usdValueMinor: 10n,
            valueCapMinor: 1n,
            valueCapBp: 10,
          }),
        ),
      ),
    ).toBe('invalid_input');
  });

  it('R3 is bound to the recorded sweep: payment, merchant, chain and both amounts must match', async () => {
    const total = 5_000_000_000_000_000n; // 0.005 BNB at $610.23 re-bills 305 cents
    const price = 61_023n;
    const s = await sweptPayment(m, BSC, total, price, 18);
    const ok = {
      merchant: m.merchant,
      payment: s.payment,
      sweep: s.sweep,
      chain: BSC,
      total,
      price,
      code: 'BNB',
    } as const;
    const other = await makeMerchant(owner);
    const otherPayment = await makePayment(owner, other);
    const tries: [string, ReturnType<typeof gasDto>][] = [
      ['a sweep that does not exist', gasDto({ ...ok, sweep: newId('sweeps') })],
      [
        'another merchant on this sweep',
        gasDto({ ...ok, merchant: other.merchant, payment: otherPayment }),
      ],
      ['another chain', gasDto({ ...ok, chain: TRON, code: 'TRX' })],
      ['an inflated spend', gasDto({ ...ok, total: total + 1n })],
      ['an inflated price', gasDto({ ...ok, price: price + price })],
      ['the wrong native coin', gasDto({ ...ok, code: 'ETH' })],
    ];
    for (const [name, dto] of tries) {
      expect(['not_found', 'invalid_input'], name).toContain(
        await inTx(app, () => refusal(postGasCost(app, dto))),
      );
    }
    expect((await inTx(app, () => postGasCost(app, gasDto(ok)))).status).toBe('posted');
  });

  it('R5b/R6a take only stablecoins into cash.stablecoin; R4 ignores a disabled second native asset', async () => {
    expect(
      await inTx(app, () =>
        refusal(
          postFeeInvoicePaidStablecoin(app, {
            merchantId: m.merchant,
            feeInvoiceId: newId('fee_invoices'),
            chain: TRON,
            assetId: TRX,
            receivedBase: 5n,
            feesMinor: 5n,
            gasMinor: 0n,
            quoteRef: 'q',
          }),
        ),
      ),
    ).toBe('invalid_input');
    await owner.query(
      `INSERT INTO assets (id, chain_id, symbol, kind, contract_address, decimals, enabled)
       VALUES ('asset_trx_old_tron_nile', $1, 'TRXOLD', 'native', NULL, 6, false) ON CONFLICT DO NOTHING`,
      [TRON],
    );
    const r = await inTx(app, () =>
      postGasWalletFunded(app, {
        chain: TRON,
        amountBase: 9n,
        dualControlRequestId: newId('dual_control_requests'),
      }),
    );
    expect(r.status).toBe('posted');
  });

  it('R6b: another merchant consuming against an invoice id already used is not a replay', async () => {
    const a = await makeMerchant(owner);
    const b = await makeMerchant(owner);
    await inTx(app, () =>
      postCreditTopup(app, {
        merchantId: a.merchant,
        creditLotId: newId('credits'),
        amountMinor: 100n,
        via: 'stripe',
      }),
    );
    const invoice = newId('fee_invoices');
    await inTx(app, () =>
      postCreditConsumed(app, {
        merchantId: a.merchant,
        feeInvoiceId: invoice,
        feesMinor: 50n,
        gasMinor: 0n,
      }),
    );
    expect(
      await inTx(app, () =>
        refusal(
          postCreditConsumed(app, {
            merchantId: b.merchant,
            feeInvoiceId: invoice,
            feesMinor: 1_000_000n,
            gasMinor: 0n,
          }),
        ),
      ),
    ).toBe('insufficient_balance');
  });

  it('GD-80 (characterisation, flip when ruled): a reversed event cannot be re-posted under its own source', async () => {
    const input = {
      merchantId: m.merchant,
      subscriptionId: newId('subscriptions'),
      period: 'gd80',
      amountMinor: 500n,
    };
    const original = await inTx(app, () => postSubscriptionCharge(app, input));
    await inTx(app, () =>
      postReversal(app, { txnGroupId: groupOf(original), auditLogId: newId('audit_log') }),
    );
    // The same amounts: the reversed original comes back as if still in force.
    expect(await inTx(app, () => postSubscriptionCharge(app, input))).toMatchObject({
      status: 'already_posted',
      txnGroupId: groupOf(original),
    });
    // Corrected amounts: refused, nothing re-booked.
    expect(
      await inTx(app, () => refusal(postSubscriptionCharge(app, { ...input, amountMinor: 450n }))),
    ).toBe('replay_mismatch');
  });

  it("R7: reusing one merchant's audit row for another merchant's write-off is refused", async () => {
    const a = await makeMerchant(owner);
    const b = await makeMerchant(owner);
    for (const mer of [a, b]) {
      await inTx(app, () =>
        postSubscriptionCharge(app, {
          merchantId: mer.merchant,
          subscriptionId: newId('subscriptions'),
          period: 'r7',
          amountMinor: 70n,
        }),
      );
    }
    const audit = newId('audit_log');
    await inTx(app, () =>
      postReceivableWrittenOff(app, {
        merchantId: a.merchant,
        receivable: 'fees',
        auditLogId: audit,
      }),
    );
    expect(
      await inTx(app, () =>
        refusal(
          postReceivableWrittenOff(app, {
            merchantId: b.merchant,
            receivable: 'fees',
            auditLogId: audit,
          }),
        ),
      ),
    ).toBe('invalid_input');
    expect(await inTx(app, () => debitBalance(app, chart.arFees(b.merchant)))).toBe(70n);
  });

  it('R8: cash.stablecoin takes only stablecoins, gas_wallet only the native coin', async () => {
    const tries: [Parameters<typeof postAdjustment>[1]['target'], string][] = [
      [{ account: 'cashStablecoin', chainId: BSC }, BNB],
      [{ account: 'gasWallet', chainId: BSC }, USDC_BSC],
      [{ account: 'expGas', chainId: BSC }, USDC_BSC],
    ];
    for (const [target, assetId] of tries) {
      expect(
        await inTx(app, () =>
          refusal(
            postAdjustment(app, {
              target,
              amount: { unit: 'crypto', base: 5n, assetId },
              auditLogId: newId('audit_log'),
            }),
          ),
        ),
        `${target.account} ${assetId}`,
      ).toBe('invalid_input');
    }
    const ok = await inTx(app, () =>
      postAdjustment(app, {
        target: { account: 'cashStablecoin', chainId: BSC },
        amount: { unit: 'crypto', base: 5n, assetId: USDC_BSC },
        auditLogId: newId('audit_log'),
      }),
    );
    expect(ok.status).toBe('posted');
  });

  it('R9 cannot overdraw credits already consumed', async () => {
    const mer = await makeMerchant(owner);
    const topup = await inTx(app, () =>
      postCreditTopup(app, {
        merchantId: mer.merchant,
        creditLotId: newId('credits'),
        amountMinor: 100n,
        via: 'stripe',
      }),
    );
    await inTx(app, () =>
      postCreditConsumed(app, {
        merchantId: mer.merchant,
        feeInvoiceId: newId('fee_invoices'),
        feesMinor: 80n,
        gasMinor: 0n,
      }),
    );
    expect(
      await inTx(app, () =>
        refusal(postReversal(app, { txnGroupId: groupOf(topup), auditLogId: newId('audit_log') })),
      ),
    ).toBe('insufficient_balance');
  });
});

describe('concurrency, with the interleaving forced', () => {
  it('the settle order (R3 then R2) against R6b on one merchant: serialised, no deadlock', async () => {
    // Round-2 refuter: per-posting lock order let these two deadlock (40P01).
    const mer = await makeMerchant(owner);
    await inTx(app, () =>
      postCreditTopup(app, {
        merchantId: mer.merchant,
        creditLotId: newId('credits'),
        amountMinor: 1000n,
        via: 'stripe',
      }),
    );
    const total = 5_000_000_000_000_000n;
    const s1 = await sweptPayment(mer, BSC, total, 61_023n, 18);
    const other = await connectAsApp();
    try {
      await app.query('BEGIN');
      await other.query('BEGIN');
      await postGasCost(
        app,
        gasDto({
          merchant: mer.merchant,
          payment: s1.payment,
          sweep: s1.sweep,
          chain: BSC,
          total,
          price: 61_023n,
          code: 'BNB',
        }),
      );
      const consume = postCreditConsumed(other, {
        merchantId: mer.merchant,
        feeInvoiceId: newId('fee_invoices'),
        feesMinor: 10n,
        gasMinor: 10n,
      });
      await waitUntilBlocked(await pidOf(other)); // on the merchant's ledger lock
      const fee = await postOverageFee(app, {
        merchantId: mer.merchant,
        paymentId: s1.payment,
        usdValueMinor: 1_000_000n,
        dailyPosition: 2,
        includedDailyCount: 1,
        overageBp: 100,
      });
      await app.query('COMMIT');
      expect(fee.status).toBe('posted');
      expect((await consume).status).toBe('posted');
      await other.query('COMMIT');
    } finally {
      await other.end();
    }
  });

  it('two sessions replaying one event: the second waits on the first, then sees it', async () => {
    const other = await connectAsApp();
    try {
      const payment = await makePayment(owner, m);
      const input = {
        merchantId: m.merchant,
        paymentId: payment,
        usdValueMinor: 1_000_000n,
        dailyPosition: 2,
        includedDailyCount: 1,
        overageBp: 100,
      };
      await app.query('BEGIN');
      await other.query('BEGIN');
      const first = await postOverageFee(app, input);
      const second = postOverageFee(other, input);
      await waitUntilBlocked(await pidOf(other)); // blocked on the post-once index
      await app.query('COMMIT');
      const late = await second;
      await other.query('COMMIT');
      expect(first.status).toBe('posted');
      expect(late).toMatchObject({ status: 'already_posted', txnGroupId: groupOf(first) });
    } finally {
      await other.end();
    }
  });

  it('R6b: two consumptions racing for one credit balance cannot overdraw it', async () => {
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
      await waitUntilBlocked(await pidOf(other)); // blocked on the account lock
      await app.query('COMMIT');
      expect(await b).toBe('insufficient_balance');
      await other.query('ROLLBACK');
      expect(a.status).toBe('posted');
      expect(await inTx(app, () => creditBalance(app, chart.liabCredits(mer.merchant)))).toBe(20n);
    } finally {
      await other.end();
    }
  });

  it('R7: a write-off racing a payment of the same receivable writes off only what is still owed', async () => {
    const mer = await makeMerchant(owner);
    await inTx(app, () =>
      postSubscriptionCharge(app, {
        merchantId: mer.merchant,
        subscriptionId: newId('subscriptions'),
        period: 'w',
        amountMinor: 100n,
      }),
    );
    const other = await connectAsApp();
    try {
      await app.query('BEGIN');
      await other.query('BEGIN');
      await postFeeInvoicePaidStripe(app, {
        merchantId: mer.merchant,
        feeInvoiceId: newId('fee_invoices'),
        feesMinor: 100n,
        gasMinor: 0n,
      });
      const w = postReceivableWrittenOff(other, {
        merchantId: mer.merchant,
        receivable: 'fees',
        auditLogId: newId('audit_log'),
      });
      await waitUntilBlocked(await pidOf(other)); // blocked on the receivable lock
      await app.query('COMMIT');
      expect((await w).status).toBe('nothing_to_post');
      await other.query('COMMIT');
      expect(await inTx(app, () => debitBalance(app, chart.arFees(mer.merchant)))).toBe(0n);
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
            target: { account: 'arGas', merchantId: mer.merchant },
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
