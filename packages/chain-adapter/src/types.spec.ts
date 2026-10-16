/**
 * Pins the frozen 02-lld §1.2 interface: a signature drifting from the design
 * fails to compile here.
 */
import { describe, expect, expectTypeOf, it } from 'vitest';
import type { ChainFamily, ChainKey } from '@gateway/shared';
import {
  ASSET_KINDS,
  FINALITY_TAGS,
  isBaseUnitString,
  type AssetKind,
  type AssetRef,
  type BlockRef,
  type BroadcastResult,
  type ChainAdapter,
  type FeeEstimate,
  type FinalityTag,
  type LogQuery,
  type NativeTx,
  type TransferIntent,
  type TransferLog,
  type TxStatus,
  type UnsignedTx,
} from './types.js';

describe('the frozen ChainAdapter interface (02-lld §1.2)', () => {
  it('has exactly the designed members and signatures', () => {
    expectTypeOf<ChainAdapter['chain']>().toEqualTypeOf<ChainKey>();
    expectTypeOf<ChainAdapter['family']>().toEqualTypeOf<ChainFamily>();
    expectTypeOf<ChainAdapter['caps']>().toEqualTypeOf<{
      nativeTags: FinalityTag[];
      traces: boolean;
      topicArrayMax: number;
    }>();
    expectTypeOf<ChainAdapter['getBlockRef']>().toEqualTypeOf<
      (at: FinalityTag | bigint) => Promise<BlockRef>
    >();
    expectTypeOf<ChainAdapter['getBlockWithTxs']>().toEqualTypeOf<
      (n: bigint) => Promise<{ ref: BlockRef; txs: NativeTx[] }>
    >();
    expectTypeOf<ChainAdapter['getLogsRange']>().toEqualTypeOf<
      (q: LogQuery) => Promise<TransferLog[]>
    >();
    expectTypeOf<ChainAdapter['getNativeBalance']>().toEqualTypeOf<
      (addr: string, at?: FinalityTag) => Promise<bigint>
    >();
    expectTypeOf<ChainAdapter['getTokenBalance']>().toEqualTypeOf<
      (contract: string, addr: string, at?: FinalityTag) => Promise<bigint>
    >();
    expectTypeOf<ChainAdapter['getTxStatus']>().toEqualTypeOf<
      (txHash: string) => Promise<TxStatus>
    >();
    expectTypeOf<ChainAdapter['getTransactionCount']>().toEqualTypeOf<
      (addr: string, at: 'latest' | 'pending') => Promise<number>
    >();
    expectTypeOf<ChainAdapter['feeEstimate']>().toEqualTypeOf<() => Promise<FeeEstimate>>();
    expectTypeOf<ChainAdapter['buildTransfer']>().toEqualTypeOf<
      (i: TransferIntent, opts?: { feeLimitSun?: number }) => Promise<UnsignedTx>
    >();
    expectTypeOf<ChainAdapter['broadcast']>().toEqualTypeOf<
      (signed: { family: ChainFamily; rawHex: string; txHash: string }) => Promise<BroadcastResult>
    >();
  });

  it('pins every data shape, field by field', () => {
    expectTypeOf<AssetRef>().toEqualTypeOf<{
      chain: ChainKey;
      kind: AssetKind;
      contract: string | null;
      code: string;
      decimals: number;
    }>();
    expectTypeOf<BlockRef>().toEqualTypeOf<{
      number: bigint;
      hash: string;
      parentHash: string;
      timestamp: number;
    }>();
    expectTypeOf<LogQuery>().toEqualTypeOf<{
      fromBlock: bigint;
      toBlock: bigint;
      contracts: string[];
      topic0: string;
      toAddresses?: string[];
    }>();
    expectTypeOf<TransferLog>().toEqualTypeOf<{
      txHash: string;
      logIndex: number;
      block: BlockRef;
      contract: string;
      from: string;
      to: string;
      amountBaseUnits: string;
    }>();
    expectTypeOf<NativeTx>().toEqualTypeOf<{
      txHash: string;
      block: BlockRef;
      from: string;
      to: string;
      valueBaseUnits: string;
      success: boolean;
    }>();
    expectTypeOf<TxStatus>().toEqualTypeOf<
      | { state: 'unknown' }
      | { state: 'pending' }
      | { state: 'included'; block: BlockRef; success: boolean; feePaidBaseUnits: string }
      | { state: 'dropped' }
    >();
    expectTypeOf<FeeEstimate>().toEqualTypeOf<{
      evm?: { baseFee: string; priorityP50: string; priorityP90: string; suggestedMaxFee: string };
      tron?: {
        energyPriceSun: number;
        bandwidthPriceSun: number;
        estEnergyForTrc20: number | null;
      };
    }>();
    expectTypeOf<TransferIntent>().toEqualTypeOf<
      | { kind: 'native'; to: string; amountBaseUnits: string }
      | { kind: 'erc20' | 'trc20'; contract: string; to: string; amountBaseUnits: string }
    >();
    expectTypeOf<UnsignedTx>().toEqualTypeOf<{
      family: ChainFamily;
      evm?: { to: string; data: string; value: string; gasLimit: string; chainId: number };
      tron?: { rawDataHex: string; txID: string; expiresAt: number; feeLimitSun: number };
    }>();
    expectTypeOf<BroadcastResult>().toEqualTypeOf<{
      accepted: boolean;
      txHash: string;
      providerError?: string;
    }>();
  });

  it('TxStatus has exactly four states', () => {
    const name = (s: TxStatus): string => {
      switch (s.state) {
        case 'unknown':
        case 'pending':
        case 'included':
        case 'dropped':
          return s.state;
        default: {
          const never: never = s;
          return never;
        }
      }
    };
    expect(name({ state: 'dropped' })).toBe('dropped');
  });

  it('pins the §1.1 vocabularies', () => {
    expect([...FINALITY_TAGS]).toEqual(['latest', 'safe', 'finalized']);
    expect([...ASSET_KINDS]).toEqual(['native', 'erc20', 'trc20']);
  });

  it('base-unit strings: unsigned integers, no leading zeros', () => {
    for (const ok of ['0', '1', '1000000000000000000000000'])
      expect(isBaseUnitString(ok)).toBe(true);
    for (const bad of ['', '01', '-1', '1.5', '1e18', ' 1', '0x10'])
      expect(isBaseUnitString(bad)).toBe(false);
  });
});
