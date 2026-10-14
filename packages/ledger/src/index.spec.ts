import { describe, expect, it } from 'vitest';
import { newId } from '@gateway/shared';
import {
  PACKAGE_NAME,
  basisPointsFloor,
  chart,
  gasRebillUsdMinor,
  LedgerError,
  mulDivFloor,
  parseGasCostDto,
  parseUnsigned,
  postGroup,
  scaleOf,
  type Leg,
  type Queryable,
  type ResolvedAccount,
} from './index.js';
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
  ])('rejects %s', (_name, patch) => {
    expect(() => parseGasCostDto({ ...validDto(), ...patch })).toThrow(LedgerError);
  });
});

/** A connection that answers the asset lookup and records every statement. */
function fakeTx(assetChain: string): Queryable & { sql: string[] } {
  const sql: string[] = [];
  return {
    sql,
    query(text: string) {
      sql.push(text);
      const rows = text.startsWith('SELECT chain_id, decimals')
        ? [{ chain_id: assetChain, decimals: 6, kind: 'erc20', symbol: 'USDC' }]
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
