import { describe, expect, it } from 'vitest';
import {
  CHAIN_FAMILY,
  CHAIN_KEYS,
  ID_PREFIXES,
  MAINNET_CHAIN_KEYS,
  PACKAGE_NAME,
  PAYOUT_STATES,
  PAYOUT_STATUS,
  RESERVED_PAYOUT_STATUS_CODES,
  SERVICE_NAMES,
  TESTNET_CHAIN_KEYS,
  TEST_EVENT_ID_PREFIX,
  TOKEN_PREFIXES,
  WEBHOOK_EVENTS,
  healthPayload,
  idCheckSql,
  isChainKey,
  isId,
  isUlid,
  isWebhookEvent,
  newId,
  newUlid,
  parseId,
  payoutStateFromCode,
  resolveChainKey,
  ulidTimeMs,
  type IdTable,
  LEDGER_ACCOUNT_TYPES,
  LEDGER_CURRENCY_MODES,
  LEDGER_EVENT_TYPES,
  isLedgerEventType,
} from './index.js';

describe('@gateway/shared', () => {
  it('builds and exports its identity', () => {
    expect(PACKAGE_NAME).toBe('@gateway/shared');
  });
});

describe('ID-prefix registry (DESIGN IV.3)', () => {
  it('holds exactly the 39 registered table → prefix pairs, verbatim', () => {
    expect(ID_PREFIXES).toEqual({
      merchants: 'mer_',
      users: 'usr_',
      merchant_members: 'mm_',
      audit_log: 'aud_',
      apps: 'app_',
      api_keys: 'key_',
      payments: 'pay_',
      payment_links: 'link_',
      invoices: 'inv_',
      deposit_addresses: 'addr_',
      chain_txs: 'tx_',
      sweeps: 'swp_',
      gas_wallets: 'gw_',
      gas_topups: 'gt_',
      energy_operations: 'en_',
      payouts: 'po_',
      payout_batches: 'batch_',
      payout_destinations: 'dest_',
      webhook_endpoints: 'wh_',
      webhook_outbox: 'out_',
      webhook_deliveries: 'whd_',
      events: 'evt_',
      ledger_entries: 'led_',
      ledger_accounts: 'acct_',
      subscriptions: 'sub_',
      plans: 'plan_',
      usage_rollups: 'roll_',
      fee_invoices: 'finv_',
      credits: 'cred_',
      kyb_records: 'kyb_',
      screening_results: 'scr_',
      staff_users: 'sta_',
      staff_sessions: 'sts_',
      sessions: 'ses_',
      tos_acceptances: 'tos_',
      support_grants: 'grant_',
      dual_control_requests: 'dcr_',
      payout_approvals: 'poa_',
      manual_match: 'mmt_',
    });
  });

  it('every prefix is unique and of the form [a-z]+_', () => {
    const prefixes = Object.values(ID_PREFIXES);
    expect(new Set(prefixes).size).toBe(prefixes.length);
    for (const p of prefixes) expect(p).toMatch(/^[a-z]+_$/);
  });

  it('sweeps are swp_, chain_txs are tx_ (CR-05)', () => {
    expect(ID_PREFIXES.sweeps).toBe('swp_');
    expect(ID_PREFIXES.chain_txs).toBe('tx_');
  });

  it('credential prefixes are the registered set', () => {
    expect(Object.values(TOKEN_PREFIXES)).toEqual([
      'pk_live_',
      'pk_test_',
      'sk_live_',
      'sk_test_',
      'whsec_',
    ]);
  });
});

describe('ULID codec', () => {
  it('accepts the design sample id and decodes its parts', () => {
    const parsed = parseId('led_01M3VD2CD0EGPZ3YYRMZ03F5NG');
    expect(parsed).toMatchObject({
      table: 'ledger_entries',
      prefix: 'led_',
      ulid: '01M3VD2CD0EGPZ3YYRMZ03F5NG',
    });
    expect(isId('ledger_entries', 'led_01M3VD2CD0EGPZ3YYRMZ03F5NG')).toBe(true);
  });

  it('round-trips the timestamp, incl. both ends of the 48-bit range', () => {
    for (const t of [0, 1, 1_759_650_000_000, 2 ** 48 - 1]) {
      expect(ulidTimeMs(newUlid(t))).toBe(t);
    }
    expect(newUlid(0).slice(0, 10)).toBe('0000000000');
    expect(newUlid(2 ** 48 - 1).slice(0, 10)).toBe('7ZZZZZZZZZ');
  });

  it('rejects out-of-range or non-integer times', () => {
    for (const t of [-1, 2 ** 48, 1.5, Number.NaN]) expect(() => newUlid(t)).toThrow(RangeError);
  });

  it('mints canonical, parseable, unique ids for every table', () => {
    const seen = new Set<string>();
    for (const table of Object.keys(ID_PREFIXES) as IdTable[]) {
      for (let i = 0; i < 50; i++) {
        const id = newId(table);
        expect(isId(table, id)).toBe(true);
        expect(parseId(id)?.table).toBe(table);
        expect(seen.has(id)).toBe(false);
        seen.add(id);
      }
    }
  });

  it('rejects non-canonical bodies: lower case, excluded letters, wrong length, overflow', () => {
    const good = '01M3VD2CD0EGPZ3YYRMZ03F5NG';
    expect(isUlid(good)).toBe(true);
    for (const bad of [
      good.toLowerCase(),
      good.slice(0, 25),
      `${good}0`,
      `8${good.slice(1)}`, // time overflow
      `${good.slice(0, 25)}I`,
      `${good.slice(0, 25)}L`,
      `${good.slice(0, 25)}O`,
      `${good.slice(0, 25)}U`,
    ]) {
      expect(isUlid(bad), bad).toBe(false);
    }
  });

  it('rejects wrong, missing or unregistered prefixes', () => {
    const body = '01M3VD2CD0EGPZ3YYRMZ03F5NG';
    expect(isId('payments', `po_${body}`)).toBe(false);
    expect(isId('payouts', `pay_${body}`)).toBe(false);
    expect(parseId(body)).toBeUndefined();
    expect(parseId(`zzz_${body}`)).toBeUndefined();
    expect(parseId(`PAY_${body}`)).toBeUndefined();
  });

  it('evt_test_ synthetic ids are not storable event ids (IV.3)', () => {
    const synthetic = `${TEST_EVENT_ID_PREFIX}${newUlid()}`;
    expect(isId('events', synthetic)).toBe(false);
    expect(parseId(synthetic)).toBeUndefined();
  });

  it('idCheckSql builds the PK CHECK sharing the codec pattern, and refuses unsafe identifiers', () => {
    expect(idCheckSql('payments')).toBe("id ~ '^pay_[0-7][0-9A-HJKMNP-TV-Z]{25}$'");
    expect(idCheckSql('sweeps', 'sweep_id')).toBe("sweep_id ~ '^swp_[0-7][0-9A-HJKMNP-TV-Z]{25}$'");
    for (const bad of ['Id', 'id; DROP TABLE x', 'a-b', '1id', '']) {
      expect(() => idCheckSql('payments', bad)).toThrow(TypeError);
    }
  });
});

describe('ChainKeys (CR-02a)', () => {
  it('are the 7 mainnet + 7 testnet keys, verbatim', () => {
    expect(MAINNET_CHAIN_KEYS).toEqual([
      'ethereum',
      'bsc',
      'polygon',
      'arbitrum',
      'optimism',
      'base',
      'tron',
    ]);
    expect(TESTNET_CHAIN_KEYS).toEqual([
      'ethereum-sepolia',
      'bsc-testnet',
      'polygon-amoy',
      'arbitrum-sepolia',
      'optimism-sepolia',
      'base-sepolia',
      'tron-nile',
    ]);
    expect(CHAIN_KEYS).toHaveLength(14);
  });

  it('resolve each public slug to itself in live mode and to its testnet in test mode', () => {
    MAINNET_CHAIN_KEYS.forEach((slug, i) => {
      expect(resolveChainKey(slug, true)).toBe(slug);
      expect(resolveChainKey(slug, false)).toBe(TESTNET_CHAIN_KEYS[i]);
    });
  });

  it('classify exactly tron and tron-nile as the tron family', () => {
    expect(CHAIN_KEYS.filter((k) => CHAIN_FAMILY[k] === 'tron')).toEqual(['tron', 'tron-nile']);
  });

  it('isChainKey rejects near-misses', () => {
    for (const bad of ['Ethereum', 'eth', 'sepolia', 'op', 'arbitrum-one', 'bnb', 'nile', '']) {
      expect(isChainKey(bad), bad).toBe(false);
    }
  });
});

describe('webhook events (charter §2.9)', () => {
  it('are the closed 13-name catalog, verbatim', () => {
    expect(WEBHOOK_EVENTS).toEqual([
      'payment.created',
      'payment.detected',
      'payment.confirmed',
      'payment.completed',
      'payment.underpaid',
      'payment.overpaid',
      'payment.expired',
      'payment.failed',
      'payout.created',
      'payout.sent',
      'payout.confirmed',
      'payout.failed',
      'batch.completed',
    ]);
  });

  it('exclude internal signals and the state-named near-miss', () => {
    for (const bad of ['payment.detection_reverted', 'payment.settled', 'payout.broadcast']) {
      expect(isWebhookEvent(bad), bad).toBe(false);
    }
  });
});

describe('payout states (charter §2.7, DESIGN II.2.3)', () => {
  it('names and codes are the frozen enum; 7–8 unassigned', () => {
    expect(Object.fromEntries(PAYOUT_STATES.map((s) => [s, PAYOUT_STATUS[s].code]))).toEqual({
      created: 0,
      approved: 1,
      queued: 2,
      signed: 3,
      broadcast: 4,
      confirming: 5,
      confirmed: 6,
      failed: 9,
    });
    for (const code of RESERVED_PAYOUT_STATUS_CODES)
      expect(payoutStateFromCode(code)).toBeUndefined();
  });

  it('payout.sent fires at broadcast', () => {
    expect(PAYOUT_STATUS.broadcast.event).toBe('payout.sent');
  });
});

describe('service names (charter §2.5)', () => {
  it('are the 13 canonical services, verbatim', () => {
    expect(SERVICE_NAMES).toEqual([
      'api',
      'checkout',
      'dashboard',
      'admin',
      'watcher-evm',
      'watcher-tron',
      'confirmator',
      'sweeper',
      'payout',
      'signer',
      'webhook-dispatcher',
      'billing',
      'pricing',
    ]);
  });

  it('health payload is the minimal probe body', () => {
    expect(healthPayload('confirmator')).toEqual({ status: 'ok', service: 'confirmator' });
  });
});

describe('ledger vocabulary (04-lld §3.3, §2.7)', () => {
  it('holds the 13 posting-rule event types R1–R9, unique and snake_case', () => {
    expect(LEDGER_EVENT_TYPES).toHaveLength(13);
    expect(new Set(LEDGER_EVENT_TYPES).size).toBe(13);
    for (const t of LEDGER_EVENT_TYPES) expect(t).toMatch(/^[a-z]+(_[a-z]+)*$/);
    expect(isLedgerEventType('entry_reversed')).toBe(true);
    expect(isLedgerEventType('misc')).toBe(false);
  });

  it('names the account units and types of the ledger DDL', () => {
    expect(LEDGER_CURRENCY_MODES).toEqual(['fiat_usd', 'crypto']);
    expect(LEDGER_ACCOUNT_TYPES).toEqual(['asset', 'liability', 'revenue', 'expense', 'contra']);
  });
});
