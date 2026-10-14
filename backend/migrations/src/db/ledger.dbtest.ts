/**
 * Graph 08 against a real database: the ledger is append-only for every role,
 * every txn group balances per unit at COMMIT, a replayed posting is a no-op,
 * and the balance check cannot be fooled by a temp table (GD-68).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, errorMessage, inRolledBackTxn, sqlState, type Client } from './client.js';
import {
  insertLeg,
  makeLedgerAccounts,
  makeWorld,
  newGroup,
  type LedgerAccounts,
} from './fixtures.js';

let owner: Client;
let app: Client;
let acct: LedgerAccounts;

beforeAll(async () => {
  owner = await connect();
  acct = await makeLedgerAccounts(owner, await makeWorld(owner));
  app = await connect();
  await app.query('SET ROLE app_rw');
});
afterAll(async () => {
  await app.end();
  await owner.end();
});

async function legCount(group: string): Promise<number> {
  const r = await owner.query<{ n: string }>(
    'SELECT count(*)::text AS n FROM ledger_entries WHERE txn_group_id = $1',
    [group],
  );
  return Number(r.rows[0]?.n);
}

/** Runs `fn` in a transaction on `c` and returns the COMMIT error message, or 'committed'. */
async function commitOutcome(c: Client, fn: () => Promise<void>): Promise<string> {
  await c.query('BEGIN');
  try {
    await fn();
  } catch (error) {
    await c.query('ROLLBACK');
    throw error;
  }
  try {
    await c.query('COMMIT');
    return 'committed';
  } catch (error) {
    return (error as Error).message;
  }
}

describe('balanced groups (04-lld §3.4 invariant 1)', () => {
  it('a balanced fiat group commits; each leg alone is unbalanced until COMMIT (deferred)', async () => {
    const g = newGroup();
    const outcome = await commitOutcome(app, async () => {
      await insertLeg(app, { group: g, account: acct.usdA, direction: 'debit', minor: '1500' });
      await insertLeg(app, { group: g, account: acct.usdB, direction: 'credit', minor: '1500' });
    });
    expect(outcome).toBe('committed');
    expect(await legCount(g)).toBe(2);
  });

  it('an unbalanced group fails at COMMIT and leaves nothing behind', async () => {
    const g = newGroup();
    const outcome = await commitOutcome(app, async () => {
      await insertLeg(app, { group: g, account: acct.usdA, direction: 'debit', minor: '1500' });
      await insertLeg(app, { group: g, account: acct.usdB, direction: 'credit', minor: '1499' });
    });
    expect(outcome).toContain(`unbalanced ledger group ${g}`);
    expect(await legCount(g)).toBe(0);
  });

  it('balances per unit: equal numbers in different units do not balance', async () => {
    const g = newGroup();
    const outcome = await commitOutcome(app, async () => {
      await insertLeg(app, { group: g, account: acct.usdA, direction: 'debit', minor: '700' });
      await insertLeg(app, { group: g, account: acct.cryptoB, direction: 'credit', base: '700' });
    });
    expect(outcome).toContain('unbalanced ledger group');
  });

  it('a crypto-only group is checked too (no fiat leg to trip the check)', async () => {
    const g = newGroup();
    const outcome = await commitOutcome(app, async () => {
      await insertLeg(app, { group: g, account: acct.cryptoA, direction: 'debit', base: '100' });
      await insertLeg(app, { group: g, account: acct.cryptoB, direction: 'credit', base: '1' });
    });
    expect(outcome).toContain(`unbalanced ledger group ${g}`);
    expect(await legCount(g)).toBe(0);
  });

  it('NaN on both sides cannot balance an unbalanced group (the refuter attack, end to end)', async () => {
    const g = newGroup();
    await inRolledBackTxn(app, async () => {
      await insertLeg(app, { group: g, account: acct.cryptoA, direction: 'debit', base: '100' });
      await insertLeg(app, { group: g, account: acct.cryptoB, direction: 'credit', base: '1' });
      expect(
        await sqlState(
          insertLeg(app, {
            group: g,
            account: acct.cryptoA,
            direction: 'debit',
            base: 'NaN',
            eventType: 'credit_consumed',
          }),
        ),
      ).toBe('23514');
    });
    expect(await legCount(g)).toBe(0);
  });

  it('a balanced two-unit group commits (uint256-scale crypto amounts)', async () => {
    const g = newGroup();
    const big = '115792089237316195423570985008687907853269984665640564039457584007913129639935';
    const outcome = await commitOutcome(app, async () => {
      await insertLeg(app, { group: g, account: acct.usdA, direction: 'debit', minor: '1' });
      await insertLeg(app, { group: g, account: acct.usdB, direction: 'credit', minor: '1' });
      await insertLeg(app, { group: g, account: acct.cryptoA, direction: 'debit', base: big });
      await insertLeg(app, { group: g, account: acct.cryptoB, direction: 'credit', base: big });
    });
    expect(outcome).toBe('committed');
  });

  it('a later transaction cannot unbalance an already-committed group', async () => {
    const g = newGroup();
    await commitOutcome(app, async () => {
      await insertLeg(app, { group: g, account: acct.usdA, direction: 'debit', minor: '10' });
      await insertLeg(app, { group: g, account: acct.usdB, direction: 'credit', minor: '10' });
    });
    const outcome = await commitOutcome(app, async () => {
      await insertLeg(app, {
        group: g,
        account: acct.usdA,
        direction: 'debit',
        minor: '5',
        eventType: 'credit_topup',
      });
    });
    expect(outcome).toContain(`unbalanced ledger group ${g}`);
    expect(await legCount(g)).toBe(2);
  });
});

describe('post-once (04-lld §3.4 invariant 4)', () => {
  it('a replay of a posted event hits ledger_entries_once_uq; ON CONFLICT DO NOTHING makes it a no-op', async () => {
    const g = newGroup();
    const src = `pay_${g}`;
    const legs = [
      { account: acct.usdA, direction: 'debit', minor: '250' },
      { account: acct.usdB, direction: 'credit', minor: '250' },
    ] as const;
    await commitOutcome(app, async () => {
      for (const l of legs)
        await insertLeg(app, { ...l, group: g, eventType: 'overage_fee_accrued', sourceId: src });
    });
    // A retried job mints a fresh group id; the index still recognises the business event.
    const replay = newGroup();
    await inRolledBackTxn(app, async () => {
      expect(
        await sqlState(
          insertLeg(app, {
            ...legs[0],
            group: replay,
            eventType: 'overage_fee_accrued',
            sourceId: src,
          }),
        ),
      ).toBe('23505');
    });
    let inserted = 0;
    const outcome = await commitOutcome(app, async () => {
      for (const l of legs)
        inserted += (
          await insertLeg(
            app,
            { ...l, group: replay, eventType: 'overage_fee_accrued', sourceId: src },
            true,
          )
        ).inserted;
    });
    expect([outcome, inserted]).toEqual(['committed', 0]);
  });

  it('an R9 reversal (reversal_of set) mirrors the legs and balances', async () => {
    const g = newGroup();
    const ids: string[] = [];
    await commitOutcome(app, async () => {
      ids.push(
        (
          await insertLeg(app, {
            group: g,
            account: acct.usdA,
            direction: 'debit',
            minor: '90',
            eventType: 'value_cap_fee_accrued',
            sourceId: g,
          })
        ).id,
      );
      ids.push(
        (
          await insertLeg(app, {
            group: g,
            account: acct.usdB,
            direction: 'credit',
            minor: '90',
            eventType: 'value_cap_fee_accrued',
            sourceId: g,
          })
        ).id,
      );
    });
    const r = newGroup();
    const outcome = await commitOutcome(app, async () => {
      await insertLeg(app, {
        group: r,
        account: acct.usdA,
        direction: 'credit',
        minor: '90',
        eventType: 'entry_reversed',
        sourceId: g,
        reversalOf: ids[0] as string,
      });
      await insertLeg(app, {
        group: r,
        account: acct.usdB,
        direction: 'debit',
        minor: '90',
        eventType: 'entry_reversed',
        sourceId: g,
        reversalOf: ids[1] as string,
      });
    });
    expect(outcome).toBe('committed');
  });

  it('GD-75 (iii), migration 005: a leg can be reversed only once', async () => {
    const g = newGroup();
    let debit = '';
    let credit = '';
    await commitOutcome(app, async () => {
      debit = (
        await insertLeg(app, {
          group: g,
          account: acct.usdA,
          direction: 'debit',
          minor: '30',
          eventType: 'subscription_charge',
          sourceId: g,
        })
      ).id;
      credit = (
        await insertLeg(app, {
          group: g,
          account: acct.usdB,
          direction: 'credit',
          minor: '30',
          eventType: 'subscription_charge',
          sourceId: g,
        })
      ).id;
    });
    const reverse = (r: string) => async () => {
      await insertLeg(app, {
        group: r,
        account: acct.usdA,
        direction: 'credit',
        minor: '30',
        eventType: 'entry_reversed',
        sourceId: g,
        reversalOf: debit,
      });
      await insertLeg(app, {
        group: r,
        account: acct.usdB,
        direction: 'debit',
        minor: '30',
        eventType: 'entry_reversed',
        sourceId: g,
        reversalOf: credit,
      });
    };
    expect(await commitOutcome(app, reverse(newGroup()))).toBe('committed');
    // The second reversal hits ledger_entries_reversal_once_uq (it committed before 005).
    await inRolledBackTxn(app, async () => {
      expect(await sqlState(reverse(newGroup())())).toBe('23505');
    });
  });
});

describe('leg shape: CHECKs and the amount-form trigger (migration 005)', () => {
  it.each([
    // [name, account, amounts, SQLSTATE]: P0001 is the 005 amount-form trigger,
    // which runs before the CHECKs; 23514 is a CHECK.
    ['no amount', 'usdA', {}, 'P0001'],
    ['both amounts', 'usdA', { minor: '5', base: '5' }, 'P0001'],
    ['a crypto amount on a USD account', 'usdA', { base: '5' }, 'P0001'],
    ['a USD amount on a crypto account', 'cryptoA', { minor: '5' }, 'P0001'],
    ['zero', 'usdA', { minor: '0' }, '23514'],
    ['negative', 'usdA', { minor: '-5' }, '23514'],
    // NaN sorts above every number, so `> 0` alone admits it and the §3.4 check
    // then balances any group (P1.T5 refuter).
    ['NaN', 'cryptoA', { base: 'NaN' }, '23514'],
  ] as const)('rejects %s', async (_name, account, amounts, state) => {
    await inRolledBackTxn(app, async () => {
      expect(
        await sqlState(
          insertLeg(app, {
            group: newGroup(),
            account: acct[account],
            direction: 'debit',
            ...amounts,
          }),
        ),
      ).toBe(state);
    });
  });

  it('rejects a crypto leg whose asset is not on the account chain, and an unknown event type', async () => {
    await inRolledBackTxn(owner, async () => {
      await owner.query(
        `INSERT INTO chains (id, chain_family, display_name, is_testnet, explorer_tx_url)
         VALUES ('tron-nile', 'tron', 'TRON Nile', true, 'https://nile.tronscan.org/#/transaction/{txid}')
         ON CONFLICT DO NOTHING`,
      );
      await owner.query(
        `INSERT INTO assets (id, chain_id, symbol, kind, decimals)
         VALUES ('asset_trx_tron_nile', 'tron-nile', 'TRX', 'native', 6) ON CONFLICT DO NOTHING`,
      );
      await owner.query('SAVEPOINT s');
      expect(
        await errorMessage(
          owner.query(
            `INSERT INTO ledger_entries (id, txn_group_id, account_id, direction, amount_base, asset_id, event_type, source_type, source_id)
             VALUES ($1, $2, $3, 'debit', 5, 'asset_trx_tron_nile', 'adjustment', 'test', $2)`,
            [`led_${newGroup()}`, newGroup(), acct.cryptoA],
          ),
        ),
      ).toMatch(/is not on the account's chain/);
      await owner.query('ROLLBACK TO SAVEPOINT s');
      expect(
        await sqlState(
          owner.query(
            `INSERT INTO ledger_entries (id, txn_group_id, account_id, direction, amount_minor, event_type, source_type, source_id)
             VALUES ($1, $2, $3, 'debit', 5, 'misc', 'test', $2)`,
            [`led_${newGroup()}`, newGroup(), acct.usdA],
          ),
        ),
      ).toBe('23514');
    });
  });
});

describe('append-only (04-lld §2.7, §3.4 invariant 2)', () => {
  let leg = '';
  beforeAll(async () => {
    const g = newGroup();
    await commitOutcome(app, async () => {
      leg = (
        await insertLeg(app, { group: g, account: acct.usdA, direction: 'debit', minor: '11' })
      ).id;
      await insertLeg(app, { group: g, account: acct.usdB, direction: 'credit', minor: '11' });
    });
  });

  it('app_rw has no UPDATE, DELETE or TRUNCATE', async () => {
    for (const sql of [
      `UPDATE ledger_entries SET description = 'x' WHERE id = $1`,
      'DELETE FROM ledger_entries WHERE id = $1',
    ]) {
      await inRolledBackTxn(app, async () => {
        expect(await sqlState(app.query(sql, [leg]))).toBe('42501');
      });
    }
    await inRolledBackTxn(app, async () => {
      expect(await sqlState(app.query('TRUNCATE ledger_entries'))).toBe('42501');
    });
  });

  it('the owner is stopped by the triggers: UPDATE, DELETE and TRUNCATE all raise', async () => {
    const cases: readonly (readonly [string, string])[] = [
      [
        `UPDATE ledger_entries SET description = 'x' WHERE id = $1`,
        'append-only: UPDATE on ledger_entries',
      ],
      ['DELETE FROM ledger_entries WHERE id = $1', 'append-only: DELETE on ledger_entries'],
    ];
    for (const [sql, message] of cases) {
      await inRolledBackTxn(owner, async () => {
        expect(await errorMessage(owner.query(sql, [leg]))).toBe(message);
      });
    }
    await inRolledBackTxn(owner, async () => {
      expect(await errorMessage(owner.query('TRUNCATE ledger_entries'))).toBe(
        'append-only: TRUNCATE on ledger_entries',
      );
    });
    expect(await legCount(newGroup())).toBe(0);
    const still = await owner.query<{ n: string }>(
      'SELECT count(*)::text AS n FROM ledger_entries WHERE id = $1',
      [leg],
    );
    expect(still.rows[0]?.n).toBe('1');
  });
});

describe('GD-68: the balance check reads public.ledger_entries, whatever the session shadows', () => {
  const shadow = `CREATE TEMP TABLE ledger_entries
    (txn_group_id text, asset_id text, direction text, amount_minor bigint, amount_base numeric)`;

  it('a temp table named ledger_entries does not hide an unbalanced group', async () => {
    const attacker = await connect();
    try {
      await attacker.query('SET ROLE app_rw');
      await attacker.query(shadow);
      const g = newGroup();
      const outcome = await commitOutcome(attacker, async () => {
        await attacker.query(
          `INSERT INTO public.ledger_entries (id, txn_group_id, account_id, direction, amount_minor, event_type, source_type, source_id)
           VALUES ($1, $2, $3, 'debit', 999, 'adjustment', 'test', $2)`,
          [`led_${newGroup()}`, g, acct.usdA],
        );
      });
      expect(outcome).toContain(`unbalanced ledger group ${g}`);
      expect(await legCount(g)).toBe(0);
    } finally {
      await attacker.end();
    }
  });

  it('control: with the pin removed the same attack passes (the pin is load-bearing)', async () => {
    const lab = await connect();
    const attack = async (): Promise<void> => {
      await lab.query('SET LOCAL ROLE app_rw');
      await lab.query(shadow);
      await lab.query(
        `INSERT INTO public.ledger_entries (id, txn_group_id, account_id, direction, amount_minor, event_type, source_type, source_id)
         VALUES ($1, $2, $3, 'debit', 999, 'adjustment', 'test', $2)`,
        [`led_${newGroup()}`, newGroup(), acct.usdA],
      );
      // Fire the deferred check now instead of at COMMIT.
      await lab.query('SET CONSTRAINTS ledger_balance_chk IMMEDIATE');
    };
    try {
      await lab.query('BEGIN');
      // Positive control for the mechanism: with the pin, SET CONSTRAINTS … IMMEDIATE
      // does fire the check, and it reads the real table.
      await lab.query('SAVEPOINT pinned');
      expect(await errorMessage(attack())).toContain('unbalanced ledger group');
      await lab.query('ROLLBACK TO SAVEPOINT pinned');
      // Without the pin, the check reads the empty temp table and the attack passes.
      await lab.query('ALTER FUNCTION assert_group_balanced() RESET search_path');
      await attack();
      await lab.query('ROLLBACK');
    } finally {
      await lab.end();
    }
    const config = await owner.query<{ config: string[] | null }>(
      `SELECT proconfig AS config FROM pg_proc WHERE proname = 'assert_group_balanced'`,
    );
    expect(config.rows[0]?.config).toEqual(['search_path=public, pg_temp']);
  });
});
