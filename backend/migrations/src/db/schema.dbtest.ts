/**
 * Schema behaviour on a real Postgres: CHECKs, FK actions, the payments ↔
 * deposit_addresses cycle, updated_at, citext, partitions and their window,
 * the outbox claim, idempotency rows, and that the hot partial indexes are
 * usable by the queries they exist for. Mutating DDL runs in rolled-back
 * transactions so the lifecycle fingerprint is never disturbed.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newId, newUlid } from '@gateway/shared';
import { asAppRwRolledBack, connect, errorMessage, sqlState, type Client } from './client.js';
import {
  ASSET,
  CHAIN,
  insertDepositAddress,
  insertPayment,
  makeWorld,
  type World,
} from './fixtures.js';

let c: Client;
let w: World;
beforeAll(async () => {
  c = await connect();
  w = await makeWorld(c);
});
afterAll(async () => {
  await c.end();
});

/** Runs `fn` in a transaction that is always rolled back. */
async function rolledBack(fn: () => Promise<void>): Promise<void> {
  await c.query('BEGIN');
  try {
    await fn();
  } finally {
    await c.query('ROLLBACK');
  }
}

const utcMonth = (offset: number, from = new Date()): string => {
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + offset, 1));
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

describe('CHECK constraints', () => {
  it('ULID prefix CHECK: wrong prefix, lower case and the overflowing first char are rejected', async () => {
    const body = newUlid();
    for (const bad of [
      `usr_${body}`,
      `mer_${body.toLowerCase()}`,
      `mer_8${body.slice(1)}`,
      `mer_${body}X`,
    ]) {
      await rolledBack(async () => {
        expect(
          await sqlState(
            c.query('INSERT INTO merchants (id, legal_name, display_name) VALUES ($1, $2, $2)', [
              bad,
              'x',
            ]),
          ),
        ).toBe('23514');
      });
    }
  });

  it('payment state and expiry_reason take only the charter §2.7 / 03-lld §2.1 literals', async () => {
    await rolledBack(async () => {
      expect(await sqlState(insertPayment(c, w, { state: 'refunded' }))).toBe('23514');
    });
    await rolledBack(async () => {
      // 'timeout' was retired by the 2026-10-05 senior review.
      expect(
        await sqlState(insertPayment(c, w, { state: 'expired', expiryReason: 'timeout' })),
      ).toBe('23514');
    });
    await rolledBack(async () => {
      await insertPayment(c, w, { state: 'energy_provisioning' });
      await insertPayment(c, w, { state: 'expired', expiryReason: 'window_elapsed' });
    });
  });

  it('events.type is the closed charter §2.9 catalog', async () => {
    const insert = (type: string) =>
      c.query(
        `INSERT INTO events (id, app_id, merchant_id, type, resource_type, resource_id, payload)
         VALUES ($1, $2, $3, $4, 'payment', $5, '{}')`,
        [newId('events'), w.app, w.merchant, type, newId('payments')],
      );
    await rolledBack(async () => {
      expect(await sqlState(insert('payment.refunded'))).toBe('23514');
    });
    await rolledBack(async () => {
      await insert('payment.completed');
    });
  });

  it('assets: a native coin has no contract; payment_links: fixed ⇔ amount', async () => {
    await rolledBack(async () => {
      expect(
        await sqlState(
          c.query(
            `INSERT INTO assets (id, chain_id, symbol, kind, contract_address, decimals)
             VALUES ('asset_bad_native', $1, 'BAD', 'native', '0xabc', 18)`,
            [CHAIN],
          ),
        ),
      ).toBe('23514');
    });
    await rolledBack(async () => {
      expect(
        await sqlState(
          c.query(
            `INSERT INTO payment_links (id, merchant_id, app_id, amount_type) VALUES ($1, $2, $3, 'fixed')`,
            [newId('payment_links'), w.merchant, w.app],
          ),
        ),
      ).toBe('23514');
    });
  });

  it('idempotency_key is at most 255 characters', async () => {
    const insert = (key: string) =>
      c.query(
        `INSERT INTO idempotency_keys (api_key_id, method, path, idempotency_key, request_fingerprint, expires_at)
         VALUES ($1, 'POST', '/v1/payments', $2, 'fp', now() + interval '24 hours')`,
        [w.apiKey, key],
      );
    await rolledBack(async () => {
      expect(await sqlState(insert('k'.repeat(256)))).toBe('23514');
    });
    await rolledBack(async () => {
      await insert('k'.repeat(255));
    });
  });
});

describe('foreign keys', () => {
  it('every FK is ON DELETE RESTRICT in the catalog, except the two 2FA CASCADEs', async () => {
    // Postgres reports RESTRICT and NO ACTION with the same SQLSTATE, so the
    // action itself is read from pg_constraint (r = RESTRICT, c = CASCADE).
    const r = await c.query<{ fk: string; action: string }>(
      `SELECT conrelid::regclass::text || '.' || a.attname AS fk, confdeltype::text AS action
         FROM pg_constraint k
         JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = k.conkey[1]
        WHERE k.contype = 'f' AND k.connamespace = 'public'::regnamespace
          AND NOT EXISTS (SELECT 1 FROM pg_inherits i WHERE i.inhrelid = k.conrelid)
        ORDER BY 1`,
    );
    const notRestrict = r.rows.filter((x) => x.action !== 'r').map((x) => `${x.fk}:${x.action}`);
    expect(notRestrict).toEqual(['recovery_codes.user_id:c', 'totp_credentials.user_id:c']);
    expect(r.rows.length).toBeGreaterThan(40);
  });

  it('ON DELETE RESTRICT: a merchant with an app cannot be deleted', async () => {
    await rolledBack(async () => {
      expect(await sqlState(c.query('DELETE FROM merchants WHERE id = $1', [w.merchant]))).toBe(
        '23503',
      );
    });
  });

  it('ON DELETE CASCADE only for 2FA child rows: deleting a user removes them', async () => {
    await rolledBack(async () => {
      const user = newId('users');
      await c.query('INSERT INTO users (id, email, password_hash) VALUES ($1, $2, $3)', [
        user,
        `${user}@example.test`,
        'h',
      ]);
      await c.query(
        `INSERT INTO totp_credentials (user_id, secret_enc, dek_id) VALUES ($1, '\\x00'::bytea, 'd')`,
        [user],
      );
      await c.query(
        `INSERT INTO recovery_codes (user_id, code_hash) VALUES ($1, 'h1'), ($1, 'h2')`,
        [user],
      );
      await c.query('DELETE FROM users WHERE id = $1', [user]);
      const left = await c.query<{ n: string }>(
        `SELECT ((SELECT count(*) FROM totp_credentials WHERE user_id = $1)
               + (SELECT count(*) FROM recovery_codes WHERE user_id = $1))::text AS n`,
        [user],
      );
      expect(left.rows[0]?.n).toBe('0');
    });
  });

  it('payments ↔ deposit_addresses: the FK added after both tables exists holds in both directions', async () => {
    await rolledBack(async () => {
      const payment = await insertPayment(c, w);
      const address = await insertDepositAddress(c, w, payment);
      await c.query('UPDATE payments SET deposit_address_id = $1 WHERE id = $2', [
        address,
        payment,
      ]);
      await c.query('SAVEPOINT s');
      expect(
        await sqlState(c.query('DELETE FROM deposit_addresses WHERE id = $1', [address])),
      ).toBe('23503');
      await c.query('ROLLBACK TO SAVEPOINT s');
      expect(
        await sqlState(
          c.query('UPDATE payments SET deposit_address_id = $1 WHERE id = $2', [
            newId('deposit_addresses'),
            payment,
          ]),
        ),
      ).toBe('23503');
    });
  });
});

describe('triggers and types', () => {
  it('updated_at moves on UPDATE (set_updated_at)', async () => {
    const merchant = newId('merchants');
    await c.query('INSERT INTO merchants (id, legal_name, display_name) VALUES ($1, $2, $2)', [
      merchant,
      'Clock Co',
    ]);
    await c.query(`UPDATE merchants SET display_name = 'Clock Co 2' WHERE id = $1`, [merchant]);
    const r = await c.query<{ moved: boolean }>(
      'SELECT updated_at > created_at AS moved FROM merchants WHERE id = $1',
      [merchant],
    );
    expect(r.rows[0]?.moved).toBe(true);
  });

  it('users.email is unique case-insensitively (citext)', async () => {
    await rolledBack(async () => {
      const email = `${newUlid()}@Example.test`;
      await c.query('INSERT INTO users (id, email, password_hash) VALUES ($1, $2, $3)', [
        newId('users'),
        email,
        'h',
      ]);
      expect(
        await sqlState(
          c.query('INSERT INTO users (id, email, password_hash) VALUES ($1, $2, $3)', [
            newId('users'),
            email.toLowerCase(),
            'h',
          ]),
        ),
      ).toBe('23505');
    });
  });

  it('events are insert-only for app_rw', async () => {
    await asAppRwRolledBack(c, async () => {
      expect(await sqlState(c.query(`UPDATE events SET payload = '{}'`))).toBe('42501');
    });
  });
});

describe('monthly partitions (RULES.md §6.8)', () => {
  const insertTx = (observedAt: string) =>
    c.query(
      `INSERT INTO chain_txs (id, chain_id, txid, direction, purpose, asset_id, amount, from_address, to_address, observed_at)
       VALUES ($1, $2, $3, 'in', 'deposit', $4, 1, '0xfrom', '0xto', $5::timestamptz)`,
      [newId('chain_txs'), CHAIN, `0x${newUlid()}`, ASSET, observedAt],
    );

  it('the window is four consecutive UTC months from the migration month, for both partitioned tables, with no DEFAULT', async () => {
    for (const parent of ['chain_txs', 'webhook_deliveries']) {
      const r = await c.query<{ name: string }>(
        `SELECT i.inhrelid::regclass::text AS name FROM pg_inherits i WHERE i.inhparent = $1::regclass ORDER BY 1`,
        [parent],
      );
      // The migration ran this month, or last month if the suite straddles a
      // UTC month boundary; the window starts at that month either way.
      const start = r.rows[0]?.name === `${parent}_p${utcMonth(-1)}` ? -1 : 0;
      expect(r.rows.map((x) => x.name)).toEqual(
        [0, 1, 2, 3].map((k) => `${parent}_p${utcMonth(start + k)}`),
      );
    }
    const defaults = await c.query<{ n: string }>(
      'SELECT count(*)::text AS n FROM pg_partitioned_table WHERE partdefid <> 0',
    );
    expect(defaults.rows[0]?.n).toBe('0');
  });

  it('a row inside the window lands; a row outside it fails loudly', async () => {
    await rolledBack(async () => {
      await insertTx(new Date().toISOString());
      await c.query('SAVEPOINT s');
      expect(await sqlState(insertTx(new Date(Date.now() + 200 * 86_400_000).toISOString()))).toBe(
        '23514',
      );
      await c.query('ROLLBACK TO SAVEPOINT s');
      expect(await sqlState(insertTx(new Date(Date.now() - 70 * 86_400_000).toISOString()))).toBe(
        '23514',
      );
    });
  });

  it('ensure_monthly_partitions is idempotent and extends the window from any as_of, across a year end', async () => {
    await rolledBack(async () => {
      await c.query(`SET LOCAL TimeZone = 'UTC'`);
      const again = await c.query<{ n: number }>(
        `SELECT ensure_monthly_partitions('chain_txs') AS n`,
      );
      expect(again.rows[0]?.n).toBe(0);
      const made = await c.query<{ n: number }>(
        `SELECT ensure_monthly_partitions('chain_txs', 1, '2031-12-20T10:00:00Z') AS n`,
      );
      expect(made.rows[0]?.n).toBe(2);
      const bounds = await c.query<{ name: string; b: string }>(
        `SELECT c.relname AS name, pg_get_expr(c.relpartbound, c.oid) AS b
           FROM pg_class c JOIN pg_inherits i ON i.inhrelid = c.oid
          WHERE i.inhparent = 'chain_txs'::regclass AND c.relname IN ('chain_txs_p203112', 'chain_txs_p203201')
          ORDER BY 1`,
      );
      expect(bounds.rows).toEqual([
        {
          name: 'chain_txs_p203112',
          b: "FOR VALUES FROM ('2031-12-01 00:00:00+00') TO ('2032-01-01 00:00:00+00')",
        },
        {
          name: 'chain_txs_p203201',
          b: "FOR VALUES FROM ('2032-01-01 00:00:00+00') TO ('2032-02-01 00:00:00+00')",
        },
      ]);
    });
  });

  it('keeps working under any session DateStyle (the upkeep job may run with another default)', async () => {
    for (const style of ['SQL, DMY', 'Postgres, MDY', 'German']) {
      await rolledBack(async () => {
        await c.query('SELECT set_config($1, $2, true)', ['DateStyle', style]);
        const r = await c.query<{ n: number }>(
          `SELECT ensure_monthly_partitions('chain_txs') AS n`,
        );
        expect(r.rows[0]?.n).toBe(0);
      });
    }
  });

  it('refuses bad input instead of guessing', async () => {
    await rolledBack(async () => {
      expect(
        await errorMessage(c.query(`SELECT ensure_monthly_partitions('chain_txs', 25)`)),
      ).toMatch(/months_ahead must be 0\.\.24/);
    });
    await rolledBack(async () => {
      expect(await errorMessage(c.query(`SELECT ensure_monthly_partitions('payments')`))).toMatch(
        /is not a partitioned table/,
      );
    });
    await rolledBack(async () => {
      // A same-named table that is not a partition must not be mistaken for one.
      await c.query('CREATE TABLE chain_txs_p203101 (id text)');
      expect(
        await errorMessage(
          c.query(`SELECT ensure_monthly_partitions('chain_txs', 0, '2031-01-15T00:00:00Z')`),
        ),
      ).toMatch(/exists but is not a partition of chain_txs/);
    });
    await rolledBack(async () => {
      // A partition named for February that covers January is not February's.
      await c.query(
        `CREATE TABLE chain_txs_p203102 PARTITION OF chain_txs
           FOR VALUES FROM ('2031-01-01 00:00:00+00') TO ('2031-02-01 00:00:00+00')`,
      );
      expect(
        await errorMessage(
          c.query(`SELECT ensure_monthly_partitions('chain_txs', 0, '2031-02-15T00:00:00Z')`),
        ),
      ).toMatch(/does not cover exactly its month/);
    });
  });
});

describe('outbox and idempotency storage', () => {
  it('the relay claim runs as app_rw with FOR UPDATE SKIP LOCKED; one row per (event, endpoint)', async () => {
    const event = newId('events');
    const endpoint = newId('webhook_endpoints');
    await rolledBack(async () => {
      await c.query(
        `INSERT INTO events (id, app_id, merchant_id, type, resource_type, resource_id, payload)
         VALUES ($1, $2, $3, 'payment.completed', 'payment', $4, '{}')`,
        [event, w.app, w.merchant, newId('payments')],
      );
      await c.query(
        `INSERT INTO webhook_endpoints (id, app_id, url, secret_enc, dek_id) VALUES ($1, $2, 'https://example.test/h', '\\x00'::bytea, 'd')`,
        [endpoint, w.app],
      );
      await c.query(`INSERT INTO webhook_outbox (id, event_id, endpoint_id) VALUES ($1, $2, $3)`, [
        newId('webhook_outbox'),
        event,
        endpoint,
      ]);
      await c.query('SAVEPOINT s');
      expect(
        await sqlState(
          c.query(`INSERT INTO webhook_outbox (id, event_id, endpoint_id) VALUES ($1, $2, $3)`, [
            newId('webhook_outbox'),
            event,
            endpoint,
          ]),
        ),
      ).toBe('23505');
      await c.query('ROLLBACK TO SAVEPOINT s');
      await c.query('SET LOCAL ROLE app_rw');
      const claimed = await c.query<{ id: string }>(
        `UPDATE webhook_outbox SET status = 'delivering'
          WHERE id IN (SELECT id FROM webhook_outbox
                        WHERE status IN ('pending','delivering') AND next_attempt_at <= now()
                        ORDER BY next_attempt_at LIMIT 10 FOR UPDATE SKIP LOCKED)
          RETURNING id`,
      );
      expect(claimed.rows.length).toBeGreaterThanOrEqual(1);
    });
  });

  it('idempotency rows: app_rw inserts, completes and purges them', async () => {
    await asAppRwRolledBack(c, async () => {
      const key = newUlid();
      await c.query(
        `INSERT INTO idempotency_keys (api_key_id, method, path, idempotency_key, request_fingerprint, expires_at)
         VALUES ($1, 'POST', '/v1/payments', $2, 'fp', now() + interval '24 hours')`,
        [w.apiKey, key],
      );
      expect(
        await sqlState(
          c.query(
            `INSERT INTO idempotency_keys (api_key_id, method, path, idempotency_key, request_fingerprint, expires_at)
             VALUES ($1, 'POST', '/v1/payments', $2, 'fp', now() + interval '24 hours')`,
            [w.apiKey, key],
          ),
        ),
      ).toBe('23505');
    });
    await asAppRwRolledBack(c, async () => {
      const key = newUlid();
      await c.query(
        `INSERT INTO idempotency_keys (api_key_id, method, path, idempotency_key, request_fingerprint, expires_at)
         VALUES ($1, 'POST', '/v1/payments', $2, 'fp', now() + interval '24 hours')`,
        [w.apiKey, key],
      );
      await c.query(
        `UPDATE idempotency_keys SET state = 'completed', response_status = 201, response_body = '{}' WHERE idempotency_key = $1`,
        [key],
      );
      const purged = await c.query('DELETE FROM idempotency_keys WHERE idempotency_key = $1', [
        key,
      ]);
      expect(purged.rowCount).toBe(1);
    });
  });
});

describe('GD-69 (characterisation): chain_txs_event_uq includes observed_at, so it does not dedupe', () => {
  it('the same (chain, txid, log_index) observed twice inserts twice', async () => {
    await rolledBack(async () => {
      const txid = `0x${newUlid()}`;
      const observe = (offsetSeconds: number) =>
        c.query(
          `INSERT INTO chain_txs (id, chain_id, txid, direction, purpose, asset_id, amount, from_address, to_address, observed_at)
           VALUES ($1, $2, $3, 'in', 'deposit', $4, 1, '0xf', '0xt', now() + make_interval(secs => $5))`,
          [newId('chain_txs'), CHAIN, txid, ASSET, offsetSeconds],
        );
      await observe(0);
      await observe(1);
      const n = await c.query<{ n: string }>(
        'SELECT count(*)::text AS n FROM chain_txs WHERE txid = $1',
        [txid],
      );
      // Still two rows: chain_txs is not where dedupe happens. GD-69 was ruled (a)
      // on 2026-10-16: the watcher outbox chain_events (008) holds the frozen key.
      expect(n.rows[0]?.n).toBe('2');
    });
  });
});

describe('chain_events: the watcher outbox (008, GD-69 (a))', () => {
  /** A minimal §2.6-shaped row: the payload carries what the CHECK ties it to. */
  function row(kind: string, dedupeKey: string, blockNumber: number | null) {
    const id = newId('events');
    const at = blockNumber === null ? undefined : { number: String(blockNumber) };
    const payload = JSON.stringify({
      v: 1,
      event_id: id,
      kind,
      chain: CHAIN,
      dedupe_key: dedupeKey,
      ...(kind === 'reorg_detected' ? { fork_point: at } : { block: at }),
    });
    return { id, args: [id, CHAIN, kind, dedupeKey, blockNumber, payload] as unknown[] };
  }
  const INSERT = `INSERT INTO chain_events (id, chain, kind, dedupe_key, block_number, payload)
                  VALUES ($1, $2, $3, $4, $5, $6::jsonb)`;
  const key = (suffix: string) => `${CHAIN}:0x${newUlid().toLowerCase()}:${suffix}`;

  it('a transfer key is recorded once; the duplicate is refused (23505) and ON CONFLICT absorbs it', async () => {
    await asAppRwRolledBack(c, async () => {
      const k = key('3');
      await c.query(INSERT, row('transfer_detected', k, 10).args);
      await c.query('SAVEPOINT dup');
      expect(await sqlState(c.query(INSERT, row('transfer_detected', k, 10).args))).toBe('23505');
      await c.query('ROLLBACK TO SAVEPOINT dup');
      const absorbed = await c.query(
        `${INSERT} ON CONFLICT (dedupe_key) WHERE kind = 'transfer_detected' AND orphaned_by IS NULL DO NOTHING`,
        row('transfer_detected', k, 11).args,
      );
      expect(absorbed.rowCount).toBe(0);
    });
  });

  it('a transfer orphaned by a reorg leaves the index, so its re-inclusion is recorded again', async () => {
    await asAppRwRolledBack(c, async () => {
      const k = key('0');
      const first = row('transfer_detected', k, 20);
      await c.query(INSERT, first.args);
      const reorg = row('reorg_detected', `${CHAIN}:reorg:0x${newUlid().toLowerCase()}`, 19);
      await c.query(INSERT, reorg.args);
      await c.query('UPDATE chain_events SET orphaned_by = $1 WHERE id = $2', [reorg.id, first.id]);
      await c.query(INSERT, row('transfer_detected', k, 21).args);
      const n = await c.query<{ n: string }>(
        'SELECT count(*)::text AS n FROM chain_events WHERE dedupe_key = $1',
        [k],
      );
      expect(n.rows[0]?.n).toBe('2');
    });
  });

  it('cursor and reorg rows are not deduped (their key is a job id)', async () => {
    await asAppRwRolledBack(c, async () => {
      const k = `${CHAIN}:cursor:${Date.now()}`;
      await c.query(INSERT, row('cursor_advanced', k, 7).args);
      await c.query(INSERT, row('cursor_advanced', k, 7).args);
    });
  });

  it('the payload must be an object agreeing with its row: id, kind, chain, key and block (verifier V5)', async () => {
    await asAppRwRolledBack(c, async () => {
      const refused = async (args: unknown[]): Promise<void> => {
        await c.query('SAVEPOINT a');
        expect(await sqlState(c.query(INSERT, args))).toBe('23514');
        await c.query('ROLLBACK TO SAVEPOINT a');
      };
      const r = row('transfer_detected', key('1'), 5);
      for (const payload of [
        '{}',
        '[1, 2]',
        JSON.stringify({
          event_id: r.id,
          kind: 'transfer_detected',
          chain: CHAIN,
          dedupe_key: 'other',
          block: { number: '5' },
        }),
        JSON.stringify({
          event_id: r.id,
          kind: 'transfer_detected',
          chain: CHAIN,
          dedupe_key: r.args[3],
          block: { number: '999' },
        }),
        JSON.stringify({
          event_id: r.id,
          kind: 'transfer_detected',
          chain: CHAIN,
          dedupe_key: r.args[3],
        }),
      ]) {
        const args = [...r.args];
        args[5] = payload;
        await refused(args);
      }
      await refused(row('transfer_detected', key('2'), null).args);
      await refused(row('payment.detected', 'k', 1).args);
      const wrongId = row('cursor_advanced', `${CHAIN}:cursor:1`, null);
      wrongId.args[0] = newId('chain_txs');
      await refused(wrongId.args);
      await c.query(INSERT, r.args);
    });
  });

  it('app_rw may change only orphaned_by (once, to a reorg on the chain) and relayed_at (verifier V5)', async () => {
    await asAppRwRolledBack(c, async () => {
      const t = row('transfer_detected', key('4'), 7);
      await c.query(INSERT, t.args);
      const cursor = row('cursor_advanced', `${CHAIN}:cursor:3`, 7);
      await c.query(INSERT, cursor.args);
      const reorg = row('reorg_detected', `${CHAIN}:reorg:0x${newUlid().toLowerCase()}`, 6);
      await c.query(INSERT, reorg.args);
      const refused = async (sql: string, args: unknown[]): Promise<void> => {
        await c.query('SAVEPOINT a');
        expect(await sqlState(c.query(sql, args))).toBe('P0001');
        await c.query('ROLLBACK TO SAVEPOINT a');
      };
      await refused(
        `UPDATE chain_events SET payload = jsonb_set(payload, '{amount_base_units}', '"1"') WHERE id = $1`,
        [t.id],
      );
      await refused('UPDATE chain_events SET block_number = 8 WHERE id = $1', [t.id]);
      await refused('UPDATE chain_events SET dedupe_key = $2 WHERE id = $1', [t.id, key('5')]);
      await refused('UPDATE chain_events SET orphaned_by = $2 WHERE id = $1', [t.id, cursor.id]);
      await refused('UPDATE chain_events SET orphaned_by = $2 WHERE id = $1', [
        t.id,
        newId('events'),
      ]);
      await c.query('UPDATE chain_events SET relayed_at = now() WHERE id = $1', [t.id]);
      await c.query('UPDATE chain_events SET orphaned_by = $2 WHERE id = $1', [t.id, reorg.id]);
      await refused('UPDATE chain_events SET orphaned_by = NULL WHERE id = $1', [t.id]);
      // Only transfers are orphaned (the table CHECK, behind the guard).
      await c.query('SAVEPOINT b');
      expect(
        await sqlState(
          c.query('UPDATE chain_events SET orphaned_by = $2 WHERE id = $1', [cursor.id, reorg.id]),
        ),
      ).toBe('23514');
      await c.query('ROLLBACK TO SAVEPOINT b');
    });
  });
});

describe('chain_recent_blocks: the reorg ring (008, 04-lld §2.11)', () => {
  it('one block per (chain, number); app_rw inserts, trims and rewinds it', async () => {
    await asAppRwRolledBack(c, async () => {
      const put = (n: number, hash: string) =>
        c.query(
          'INSERT INTO chain_recent_blocks (chain, number, hash, parent_hash) VALUES ($1, $2, $3, $4)',
          [CHAIN, n, hash, `p${hash}`],
        );
      await put(1, 'h1');
      await put(2, 'h2');
      await c.query('SAVEPOINT a');
      expect(await sqlState(put(2, 'h2b'))).toBe('23505');
      await c.query('ROLLBACK TO SAVEPOINT a');
      const gone = await c.query(
        'DELETE FROM chain_recent_blocks WHERE chain = $1 AND number > $2',
        [CHAIN, 1],
      );
      expect(gone.rowCount).toBe(1);
    });
  });
});

describe('hot partial indexes are usable by the queries they exist for', () => {
  const plan = async (sql: string): Promise<string> => {
    await c.query('SET LOCAL enable_seqscan = off');
    const r = await c.query<{ 'QUERY PLAN': unknown }>(sql);
    return JSON.stringify(r.rows);
  };
  it.each([
    [
      'webhook_outbox_due_ix',
      `EXPLAIN (FORMAT JSON) SELECT id FROM webhook_outbox
        WHERE status IN ('pending','delivering') AND next_attempt_at <= now() ORDER BY next_attempt_at LIMIT 100`,
    ],
    [
      'payments_hot_states_ix',
      `EXPLAIN (FORMAT JSON) SELECT id FROM payments
        WHERE state IN ('created','pending') AND expires_at <= now()`,
    ],
    [
      'ledger_entries_group_ix',
      `EXPLAIN (FORMAT JSON) SELECT 1 FROM ledger_entries WHERE txn_group_id = 'g'`,
    ],
    [
      'idempotency_keys_purge_ix',
      `EXPLAIN (FORMAT JSON) SELECT 1 FROM idempotency_keys WHERE expires_at < now()`,
    ],
  ] as const)('%s', async (index, sql) => {
    await rolledBack(async () => {
      expect(await plan(sql)).toContain(index);
    });
  });
});
