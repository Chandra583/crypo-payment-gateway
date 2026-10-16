import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  CHAIN_EVENT_KINDS,
  CHAIN_EVENT_SCHEMA_VERSION,
  FINALITY_AT_EMIT,
  TRANSFER_DETECTORS,
  balanceDedupeKey,
  cursorJobId,
  finalityJobId,
  isChainEventKind,
  nativeDedupeKey,
  reorgJobId,
  tokenDedupeKey,
  type ChainEventV1,
  type TransferDetectedEvent,
} from './index.js';

describe('chain-event schema v1 (02-lld §2.6)', () => {
  it('has the four frozen kinds, finality tags and detectors, verbatim', () => {
    expect(CHAIN_EVENT_SCHEMA_VERSION).toBe(1);
    expect(CHAIN_EVENT_KINDS).toEqual([
      'transfer_detected',
      'transfer_finality_update',
      'reorg_detected',
      'cursor_advanced',
    ]);
    expect(FINALITY_AT_EMIT).toEqual(['latest', 'safe', 'finalized']);
    expect(TRANSFER_DETECTORS).toEqual(['logs', 'blockscan', 'balance']);
    expect(isChainEventKind('reorg_detected')).toBe(true);
    expect(isChainEventKind('payment.detected')).toBe(false);
  });

  it('the §2.6 example is a TransferDetectedEvent field for field', () => {
    const example = {
      v: 1,
      event_id: 'evt_01JD0000000000000000000000',
      kind: 'transfer_detected',
      chain: 'polygon',
      family: 'evm',
      dedupe_key: 'polygon:0xabc:17',
      observed_at: '2026-10-01T12:00:00.000Z',
      provider: 'vendorA',
      finality_at_emit: 'latest',
      block: { number: '65012345', hash: '0xb10c', timestamp: 1769900000 },
      tx: { hash: '0xabc', log_index: 17, detector: 'logs' },
      asset: { kind: 'erc20', contract: '0xc0', code: 'USDT', decimals: 6 },
      from: '0xf0',
      to: '0x70',
      amount_base_units: '25000000',
      watch: {
        address_id: 'addr_01JD0000000000000000000000',
        payment_id: 'pay_01JD000000000000000000000',
      },
    } satisfies TransferDetectedEvent;
    expectTypeOf(example).toMatchTypeOf<ChainEventV1>();
    expect(Object.keys(example)).toHaveLength(16);
  });
});

describe('§2.5 dedupe keys and P-03 job ids', () => {
  it('token: chain:tx:log_index', () => {
    expect(tokenDedupeKey('polygon', '0xabc', 17)).toBe('polygon:0xabc:17');
    expect(tokenDedupeKey('base-sepolia', '0xabc', 0)).toBe('base-sepolia:0xabc:0');
  });

  it('native: chain:tx:native:to', () => {
    expect(nativeDedupeKey('bsc', '0xabc', '0x70')).toBe('bsc:0xabc:native:0x70');
  });

  it('balance: chain:address:balance:epoch', () => {
    expect(balanceDedupeKey('ethereum', '0x70', 123n)).toBe('ethereum:0x70:balance:123');
  });

  it('reorg, cursor and TRON finality job ids', () => {
    expect(reorgJobId('base', '0xb10c')).toBe('base:reorg:0xb10c');
    expect(cursorJobId('base', 99n)).toBe('base:cursor:99');
    expect(finalityJobId('tron', 'ab12')).toBe('tron:ab12:fin');
  });

  it('refuses parts that would make two keys collide or read ambiguously', () => {
    expect(() => tokenDedupeKey('base', 'a:b', 1)).toThrow(RangeError);
    expect(() => tokenDedupeKey('base', '', 1)).toThrow(RangeError);
    expect(() => tokenDedupeKey('base', '0xabc', -1)).toThrow(RangeError);
    expect(() => tokenDedupeKey('base', '0xabc', 1.5)).toThrow(RangeError);
    expect(() => nativeDedupeKey('base', '0xabc', 'x:y')).toThrow(RangeError);
    expect(() => balanceDedupeKey('base', '0x70', -1n)).toThrow(RangeError);
    expect(() => cursorJobId('base', -1n)).toThrow(RangeError);
  });
});
