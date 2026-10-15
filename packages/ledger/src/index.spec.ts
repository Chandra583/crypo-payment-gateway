import { describe, expect, it } from 'vitest';
import { newId } from '@gateway/shared';
import {
  PACKAGE_NAME,
  basisPointsFloor,
  chart,
  chartSpecForCode,
  gasRebillUsdMinor,
  LedgerError,
  mulDivFloor,
  parseGasCostDto,
  parseUnsigned,
  scaleOf,
  type Queryable,
} from './index.js';
import type { ResolvedAccount } from './accounts.js';
import { specOf } from './chart.js';
import { postGroup, withPosting, type Leg } from './post.js';
import { prng, seedFromEnv } from './testing/prng.js';

const SEED = seedFromEnv();

describe('@gateway/ledger', () => {
  it('builds and exports its identity', () => {
    expect(PACKAGE_NAME).toBe('@gateway/ledger');
  });
});

describe(`money: integers only, rounded down (GD-78) — seed ${SEED}`, () => {
  it('mulDivFloor is the floor of the exact quotient (property)', () => {
    const rand = prng(SEED);
    for (let i = 0; i < 2000; i += 1) {
      const x = rand.bigint(10n ** 30n);
      const num = rand.bigint(10n ** 12n);
      const den = rand.bigint(10n ** 20n) + 1n;
      const q = mulDivFloor(x, num, den);
      expect(q * den <= x * num, `seed ${SEED} i ${i}`).toBe(true);
      expect((q + 1n) * den > x * num, `seed ${SEED} i ${i}`).toBe(true);
    }
  });

  it('basis points round down, never up', () => {
    expect(basisPointsFloor(1003n, 50)).toBe(5n); // 5.015 → 5
    expect(basisPointsFloor(1999n, 50)).toBe(9n); // 9.995 → 9
    expect(basisPointsFloor(10_000n, 1)).toBe(1n);
    expect(basisPointsFloor(9_999n, 1)).toBe(0n);
    expect(() => basisPointsFloor(1n, -1)).toThrow(RangeError);
    expect(() => basisPointsFloor(1n, 1.5)).toThrow(RangeError);
    expect(() => mulDivFloor(-1n, 1n, 1n)).toThrow(RangeError);
    expect(() => mulDivFloor(1n, 1n, 0n)).toThrow(RangeError);
  });

  it('parses unsigned integer strings exactly and nothing else', () => {
    expect(parseUnsigned('0', 'x')).toBe(0n);
    expect(parseUnsigned('310000000000000', 'x')).toBe(310_000_000_000_000n);
    for (const bad of ['', '01', '-1', '1.5', ' 1', '1e18', 'NaN', 1, null, undefined]) {
      expect(() => parseUnsigned(bad, 'x')).toThrow(RangeError);
    }
    expect(scaleOf(18)).toBe(10n ** 18n);
    expect(() => scaleOf(37)).toThrow(RangeError);
  });

  it('gas re-bill: floor(native × price / 10^decimals)', () => {
    // 0.00031 BNB at $610.23 = 18.917… cents → 18.
    expect(gasRebillUsdMinor(310_000_000_000_000n, 61_023n, 18)).toBe(18n);
    expect(gasRebillUsdMinor(0n, 61_023n, 18)).toBe(0n);
  });
});

describe('chart of accounts (04-lld §3.2)', () => {
  const mer = newId('merchants');
  it('builds the design codes, units and types', () => {
    expect(chart.arFees(mer)).toEqual({
      code: `ar.fees:${mer}`,
      type: 'asset',
      currencyMode: 'fiat_usd',
      merchantId: mer,
      chainId: null,
    });
    expect(chart.revGasRecovery().code).toBe('rev.gas_recovery');
    expect(chart.gasWallet('tron-nile')).toEqual({
      code: 'gas_wallet:tron-nile',
      type: 'asset',
      currencyMode: 'crypto',
      merchantId: null,
      chainId: 'tron-nile',
    });
    expect(chart.adjClearing()).toMatchObject({
      code: 'adj.clearing',
      type: 'contra',
      currencyMode: 'fiat_usd',
    });
    expect(chart.adjClearingCrypto('bsc')).toMatchObject({
      code: 'adj.clearing:bsc',
      type: 'contra',
      currencyMode: 'crypto',
    });
  });
  it('refuses a malformed merchant id or chain key', () => {
    expect(() => chart.arFees('mer_bad')).toThrow(LedgerError);
    expect(() => chart.expGas('solana')).toThrow(LedgerError);
  });
  it('every chart account round-trips through its code, and nothing else is a chart code', () => {
    const specs = [
      chart.arFees(mer),
      chart.arGas(mer),
      chart.liabCredits(mer),
      chart.revSubscription(),
      chart.revFees(),
      chart.revGasRecovery(),
      chart.cashStripe(),
      chart.expWriteoff(),
      chart.adjClearing(),
      chart.cashStablecoin('bsc'),
      chart.gasWallet('tron'),
      chart.expGas('ethereum'),
      chart.adjClearingCrypto('polygon'),
    ];
    for (const spec of specs) expect(chartSpecForCode(spec.code)).toEqual(spec);
    for (const code of [
      'treasury',
      'rev.fees:bsc',
      `ar.fees:${mer}:x`,
      'ar.fees',
      'ar.fees:mer_bad',
      'gas_wallet:solana',
      `gas_wallet:${mer}`,
      `cash.stripe:${mer}`,
      '',
      'constructor',
      'toString',
      'valueOf',
      '__proto__',
      `constructor:${mer}`,
      `hasOwnProperty:${mer}`,
    ]) {
      expect(chartSpecForCode(code), code).toBeUndefined();
    }
  });
  it('an R8 target names a chart row; a hand-built one is refused', () => {
    expect(specOf({ account: 'arGas', merchantId: mer })).toEqual(chart.arGas(mer));
    expect(specOf({ account: 'gasWallet', chainId: 'tron' })).toEqual(chart.gasWallet('tron'));
    expect(specOf({ account: 'expWriteoff' })).toEqual(chart.expWriteoff());
    expect(() => specOf({ account: 'adjClearing' } as never)).toThrow(LedgerError);
    expect(() => specOf({ account: 'arGas', merchantId: 'mer_bad' })).toThrow(LedgerError);
  });
});

const validDto = () => {
  const sweep = newId('sweeps');
  return {
    v: 1,
    event_id: newId('events'),
    kind: 'gas.rebill',
    payment_id: newId('payments'),
    merchant_id: newId('merchants'),
    sweep_id: sweep,
    chain: 'bsc-testnet',
    legs: [
      { purpose: 'gas_topup', txid: '0xabc', native_base_units: '310000000000000' },
      { purpose: 'collect', txid: '0xdef', native_base_units: '0' },
    ],
    native_code: 'BNB',
    native_total_base_units: '310000000000000',
    usd_quote: {
      price_minor_units: '61023',
      currency: 'USD',
      source: 'pricing',
      quoted_at: '2026-10-01T12:03:04Z',
    },
    cost_basis: 'execution',
    dedupe_key: `gasrebill:${sweep}`,
  } as Record<string, unknown>;
};

describe('gas_cost DTO (02-lld §7.3, frozen)', () => {
  it('accepts the design shape', () => {
    expect(parseGasCostDto(validDto())).toMatchObject({
      v: 1,
      kind: 'gas.rebill',
      native_total_base_units: '310000000000000',
    });
  });
  it.each([
    '2024-02-29T00:00:00Z',
    '2026-10-01T23:59:59.123456789Z',
    '2026-10-01T05:30:00+05:30',
    '2026-10-01T00:00:00-14:00',
  ])('accepts quoted_at %s', (quotedAt) => {
    const dto = validDto();
    dto['usd_quote'] = {
      price_minor_units: '61023',
      currency: 'USD',
      source: 'pricing',
      quoted_at: quotedAt,
    };
    expect(parseGasCostDto(dto).usd_quote.quoted_at).toBe(quotedAt);
  });
  it.each([
    ['a wrong version', { v: 2 }],
    ['a wrong kind', { kind: 'gas.refund' }],
    ['invoice-time pricing', { cost_basis: 'invoice' }],
    ['a non-ChainKey chain', { chain: 'solana' }],
    ['a malformed sweep id', { sweep_id: 'swp_1' }],
    ['a dedupe key for another sweep', { dedupe_key: 'gasrebill:swp_x' }],
    ['a total that is not the sum of the legs', { native_total_base_units: '310000000000001' }],
    ['a float amount', { native_total_base_units: '3.1e14' }],
    [
      'a non-USD quote',
      {
        usd_quote: {
          price_minor_units: '1',
          currency: 'EUR',
          source: 'pricing',
          quoted_at: '2026-10-01T00:00:00Z',
        },
      },
    ],
    [
      'an unknown leg purpose',
      { legs: [{ purpose: 'tip', txid: '0x1', native_base_units: '310000000000000' }] },
    ],
    ['no legs', { legs: [] }],
    [
      'a zero price',
      {
        usd_quote: {
          price_minor_units: '0',
          currency: 'USD',
          source: 'pricing',
          quoted_at: '2026-10-01T00:00:00Z',
        },
      },
    ],
    ...[
      '1',
      '2026-10-01',
      '2026-10-01T00:00:00',
      '1999-01-01T00:00:00Z',
      '9999-12-31T00:00:00Z',
      '2026-02-31T00:00:00Z',
      '2026-10-01T24:00:00Z',
      '2026-10-01T23:59:60Z',
      '2026-10-01T00:00:00+23:59',
      '2026-10-01T00:00:00+05:60',
    ].map((quotedAt) => [
      `quoted_at ${quotedAt}`,
      {
        usd_quote: {
          price_minor_units: '1',
          currency: 'USD',
          source: 'pricing',
          quoted_at: quotedAt,
        },
      },
    ]),
    [
      'a repeated txid',
      {
        legs: [
          { purpose: 'gas_topup', txid: '0xabc', native_base_units: '300000000000000' },
          { purpose: 'collect', txid: '0xabc', native_base_units: '10000000000000' },
        ],
      },
    ],
    [
      'a txid repeated in another letter case',
      {
        legs: [
          { purpose: 'gas_topup', txid: '0xABC', native_base_units: '300000000000000' },
          { purpose: 'collect', txid: '0xabc', native_base_units: '10000000000000' },
        ],
      },
    ],
  ] as [string, Record<string, unknown>][])('rejects %s', (_name, patch) => {
    expect(() => parseGasCostDto({ ...validDto(), ...patch })).toThrow(LedgerError);
  });
});

/** A connection that answers the asset and isolation lookups and records every statement. */
function fakeTx(
  assetChain: string,
  isolation = 'read committed',
  savepoint: 'ok' | 'no transaction' = 'ok',
): Queryable & { sql: string[] } {
  const sql: string[] = [];
  // The session's gateway.ledger_posting flag, as Postgres would hold it.
  const session = { posting: false };
  return {
    sql,
    query(text: string) {
      sql.push(text);
      if (text.includes("set_config('gateway.ledger_posting', 'on', true)")) {
        if (session.posting) return Promise.resolve({ rows: [], rowCount: 0 });
        session.posting = true;
        return Promise.resolve({ rows: [{ flag: 'on' }], rowCount: 1 });
      }
      if (text.includes("set_config('gateway.ledger_posting', '', true)")) {
        session.posting = false;
        return Promise.resolve({ rows: [{ flag: '' }], rowCount: 1 });
      }
      if (text.startsWith('SAVEPOINT') && savepoint === 'no transaction') {
        return Promise.reject(
          Object.assign(new Error('SAVEPOINT can only be used in transaction blocks'), {
            code: '25P01',
          }),
        );
      }
      const rows = text.startsWith('SELECT chain_id, decimals')
        ? [
            {
              chain_id: assetChain,
              decimals: 6,
              kind: 'erc20',
              symbol: 'USDC',
              is_stablecoin: true,
            },
          ]
        : text.includes('transaction_isolation')
          ? [{ level: isolation }]
          : [];
      return Promise.resolve({ rows, rowCount: rows.length });
    },
  };
}

const usdAccount = (id: string): ResolvedAccount => ({
  id,
  code: `x:${id}`,
  currencyMode: 'fiat_usd',
  chainId: null,
});
const cryptoAccount = (id: string, chainId: string): ResolvedAccount => ({
  id,
  code: `y:${id}`,
  currencyMode: 'crypto',
  chainId,
});
const leg = (account: ResolvedAccount, direction: 'debit' | 'credit', minor: bigint): Leg => ({
  account,
  direction,
  amount: { unit: 'usd', minor },
  eventType: 'adjustment',
});

describe('postGroup refuses before touching the database', () => {
  const a = usdAccount('acct_a');
  const b = usdAccount('acct_b');
  const refused = async (legs: Leg[], code: string) => {
    const tx = fakeTx('bsc');
    await expect(
      postGroup(tx, { sourceType: 'audit_log', sourceId: 'aud_x', legs }),
    ).rejects.toMatchObject({ code });
    expect(tx.sql.filter((s) => s.includes('INSERT'))).toEqual([]);
  };
  it('an unbalanced group', () =>
    refused([leg(a, 'debit', 100n), leg(b, 'credit', 99n)], 'unbalanced'));
  it('a single leg', () => refused([leg(a, 'debit', 100n)], 'unbalanced'));
  it('a zero or negative leg', async () => {
    await refused([leg(a, 'debit', 0n), leg(b, 'credit', 0n)], 'invalid_input');
    await refused([leg(a, 'debit', -5n), leg(b, 'credit', -5n)], 'invalid_input');
  });
  it('a USD amount on a crypto account, and a crypto asset on another chain', async () => {
    await refused(
      [leg(cryptoAccount('acct_c', 'bsc'), 'debit', 5n), leg(b, 'credit', 5n)],
      'unit_mismatch',
    );
    const c = cryptoAccount('acct_c', 'polygon');
    const d = cryptoAccount('acct_d', 'polygon');
    const tx = fakeTx('bsc');
    const crypto = (account: ResolvedAccount, direction: 'debit' | 'credit'): Leg => ({
      account,
      direction,
      amount: { unit: 'crypto', base: 5n, assetId: 'asset_usdc_bsc' },
      eventType: 'adjustment',
    });
    await expect(
      postGroup(tx, {
        sourceType: 'audit_log',
        sourceId: 'aud_x',
        legs: [crypto(c, 'debit'), crypto(d, 'credit')],
      }),
    ).rejects.toMatchObject({ code: 'unit_mismatch' });
  });
  it('equal numbers in different units', async () => {
    const c = cryptoAccount('acct_c', 'bsc');
    const tx = fakeTx('bsc');
    await expect(
      postGroup(tx, {
        sourceType: 'audit_log',
        sourceId: 'aud_x',
        legs: [
          leg(a, 'debit', 5n),
          {
            account: c,
            direction: 'credit',
            amount: { unit: 'crypto', base: 5n, assetId: 'asset_usdc_bsc' },
            eventType: 'adjustment',
          },
        ],
      }),
    ).rejects.toMatchObject({ code: 'unbalanced' });
  });
  it('two legs on the same account and side (the post-once index would split them)', () =>
    refused([leg(a, 'debit', 5n), leg(a, 'debit', 5n), leg(b, 'credit', 10n)], 'invalid_input'));
  it('reversal_of on a non-reversal leg, or an unknown event type', async () => {
    await refused(
      [{ ...leg(a, 'debit', 5n), reversalOf: 'led_x' }, leg(b, 'credit', 5n)],
      'invalid_input',
    );
    await refused(
      [{ ...leg(a, 'debit', 5n), eventType: 'misc' as never }, leg(b, 'credit', 5n)],
      'invalid_input',
    );
  });
  it('an amount that is not a bigint (Postgres would cast and round it)', async () => {
    const as = (minor: unknown): Leg => ({
      account: a,
      direction: 'debit',
      amount: { unit: 'usd', minor: minor as bigint },
      eventType: 'adjustment',
    });
    for (const minor of ['5', 5, 4.6, null]) {
      const tx = fakeTx('bsc');
      await expect(
        postGroup(tx, {
          sourceType: 'audit_log',
          sourceId: 'aud_x',
          legs: [as(minor), leg(b, 'credit', 5n)],
        }),
      ).rejects.toMatchObject({ code: 'invalid_input' });
      expect(tx.sql.filter((q) => q.includes('INSERT'))).toEqual([]);
    }
  });
  it('a missing source', async () => {
    const tx = fakeTx('bsc');
    await expect(
      postGroup(tx, {
        sourceType: '',
        sourceId: 'x',
        legs: [leg(a, 'debit', 5n), leg(b, 'credit', 5n)],
      }),
    ).rejects.toMatchObject({
      code: 'invalid_input',
    });
  });
});

describe('withPosting: one all-or-nothing step of the caller transaction', () => {
  const ok = () => Promise.resolve('ran');
  const clear = "SELECT set_config('gateway.ledger_posting', '', true)";
  it('claims the session, runs inside a savepoint, releases it, clears the claim', async () => {
    const tx = fakeTx('bsc');
    await expect(withPosting(tx, ok)).resolves.toBe('ran');
    expect(tx.sql[0]).toContain("set_config('gateway.ledger_posting', 'on', true)");
    expect(tx.sql[1]).toBe('SAVEPOINT gateway_ledger_post');
    expect(tx.sql.slice(-2)).toEqual(['RELEASE SAVEPOINT gateway_ledger_post', clear]);
  });
  it('refuses autocommit (no transaction to join)', async () => {
    await expect(
      withPosting(fakeTx('bsc', 'read committed', 'no transaction'), ok),
    ).rejects.toMatchObject({
      code: 'invalid_input',
    });
  });
  it('refuses REPEATABLE READ and READ UNCOMMITTED; accepts SERIALIZABLE', async () => {
    for (const level of ['repeatable read', 'read uncommitted']) {
      const tx = fakeTx('bsc', level);
      await expect(withPosting(tx, ok)).rejects.toMatchObject({ code: 'invalid_input' });
      expect(tx.sql).toContain('ROLLBACK TO SAVEPOINT gateway_ledger_post');
    }
    await expect(withPosting(fakeTx('bsc', 'serializable'), ok)).resolves.toBe('ran');
  });
  it('a second posting on the same connection while one is in flight is refused', async () => {
    const tx = fakeTx('bsc');
    let release: () => void = () => undefined;
    const first = withPosting(
      tx,
      () => new Promise<string>((resolve) => (release = () => resolve('first'))),
    );
    await expect(withPosting(tx, ok)).rejects.toMatchObject({ code: 'invalid_input' });
    release();
    await expect(first).resolves.toBe('first');
    await expect(withPosting(tx, ok)).resolves.toBe('ran');
  });
  it('the guard is the session, not the JS object: two wrappers of one connection', async () => {
    const tx = fakeTx('bsc');
    const wrap = (): Queryable => ({
      query: (text: string, values?: unknown[]) => tx.query(text, values),
    });
    let release: () => void = () => undefined;
    const first = withPosting(
      wrap(),
      () => new Promise<string>((resolve) => (release = () => resolve('first'))),
    );
    await expect(withPosting(wrap(), ok)).rejects.toMatchObject({ code: 'invalid_input' });
    release();
    await expect(first).resolves.toBe('first');
    // The refused call touched nothing: no savepoint of its own, no rollback.
    expect(tx.sql.filter((q) => q.startsWith('SAVEPOINT'))).toHaveLength(1);
    expect(tx.sql.filter((q) => q.startsWith('ROLLBACK'))).toEqual([]);
  });
  it('a failure rolls back to the savepoint and rethrows the original error', async () => {
    const tx = fakeTx('bsc');
    const boom = new LedgerError('unbalanced', 'x');
    await expect(withPosting(tx, () => Promise.reject(boom))).rejects.toBe(boom);
    expect(tx.sql.slice(-3)).toEqual([
      'ROLLBACK TO SAVEPOINT gateway_ledger_post',
      'RELEASE SAVEPOINT gateway_ledger_post',
      clear,
    ]);
  });
});
