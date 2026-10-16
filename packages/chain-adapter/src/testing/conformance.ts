/**
 * The conformance suite every `ChainAdapter` must pass: the fakes now, the
 * viem and TronWeb implementations later (against testnets, so every case only
 * reads a stable, finalized range). Framework-agnostic: assertions are
 * `node:assert/strict` and the caller passes its own `describe`/`it`, because
 * this module ships in `dist` (CommonJS), where vitest cannot be loaded.
 *
 * Errors are recognised by their `code`, so a copy of this package loaded
 * twice (workspace + dist) still matches.
 */
import assert from 'node:assert/strict';
import { CHAIN_FAMILY, isChainKey } from '@gateway/shared';
import { isTronAddress, tronHexToBase58 } from '../tron-address.js';
import {
  FINALITY_TAGS,
  isBaseUnitString,
  type ChainAdapter,
  type ChainIdProbe,
  type TransferLog,
} from '../types.js';
import { Prng } from './prng.js';

export interface TestApi {
  describe(name: string, fn: () => void): void;
  it(name: string, fn: () => Promise<void>): void;
}

export interface ConformanceFixture {
  /** The Transfer topic0 the adapter recognises. */
  transferTopic0: string;
  expectedNumericChainId: bigint;
  /** At or below finalized, with logs at both ends and in the middle. */
  stableRange: { from: bigint; to: bigint };
  contracts: string[];
  /** A transaction included in the stable range. */
  knownIncludedTx: string;
  /** An address with a balance (any non-negative value). */
  knownAddress: string;
}

export interface ConformanceSubject {
  adapter: ChainAdapter & Partial<ChainIdProbe>;
  fixture: ConformanceFixture;
}

const codeOf = (error: unknown): string | undefined =>
  typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : undefined;

async function rejectsWithCode(promise: Promise<unknown>, code: string): Promise<void> {
  try {
    await promise;
  } catch (error) {
    assert.equal(codeOf(error), code, `expected ${code}, got ${String(error)}`);
    return;
  }
  assert.fail(`expected a rejection with ${code}`);
}

const EVM_ADDRESS = /^0x[0-9a-f]{40}$/;
const EVM_HASH = /^0x[0-9a-f]{64}$/;
const TRON_HASH = /^[0-9a-f]{64}$/;

function assertAddress(adapter: ChainAdapter, value: string): void {
  if (adapter.family === 'evm')
    assert.match(value, EVM_ADDRESS, `EVM addresses are lower-case: ${value}`);
  else assert.ok(isTronAddress(value), `TRON addresses are base58: ${value}`);
}

function assertTxHash(adapter: ChainAdapter, value: string): void {
  assert.match(
    value,
    adapter.family === 'evm' ? EVM_HASH : TRON_HASH,
    `transaction hash format: ${value}`,
  );
}

function assertOrdered(logs: readonly TransferLog[]): void {
  for (let i = 1; i < logs.length; i += 1) {
    const a = logs[i - 1];
    const b = logs[i];
    if (a === undefined || b === undefined) continue;
    assert.ok(
      a.block.number < b.block.number ||
        (a.block.number === b.block.number && a.logIndex < b.logIndex),
      'logs strictly increase by (block, logIndex) (RULES.md §3.18)',
    );
  }
}

function query(
  s: ConformanceSubject,
  from: bigint,
  to: bigint,
  extra: { toAddresses?: string[] } = {},
) {
  return {
    fromBlock: from,
    toBlock: to,
    contracts: s.fixture.contracts,
    topic0: s.fixture.transferTopic0,
    ...extra,
  };
}

/** Registers the suite. `make` builds a fresh subject per case. */
export function describeChainAdapterConformance(
  t: TestApi,
  name: string,
  make: () => Promise<ConformanceSubject>,
): void {
  t.describe(`ChainAdapter conformance: ${name}`, () => {
    t.it('identity: a ChainKey and its family', async () => {
      const { adapter } = await make();
      assert.ok(isChainKey(adapter.chain));
      assert.equal(adapter.family, CHAIN_FAMILY[adapter.chain]);
    });

    t.it(
      'caps: known tags incl. latest; TRON lists no safe; a positive topic array max',
      async () => {
        const { adapter } = await make();
        for (const tag of adapter.caps.nativeTags)
          assert.ok((FINALITY_TAGS as readonly string[]).includes(tag));
        assert.ok(adapter.caps.nativeTags.includes('latest'));
        if (adapter.family === 'tron') assert.ok(!adapter.caps.nativeTags.includes('safe'));
        assert.ok(
          Number.isSafeInteger(adapter.caps.topicArrayMax) && adapter.caps.topicArrayMax > 0,
        );
      },
    );

    t.it('finalized ≤ safe ≤ latest', async () => {
      const { adapter } = await make();
      const f = await adapter.getBlockRef('finalized');
      const s = await adapter.getBlockRef('safe');
      const l = await adapter.getBlockRef('latest');
      assert.ok(f.number <= s.number && s.number <= l.number);
    });

    t.it("TRON: 'safe' is the solidified (finalized) block", async () => {
      const { adapter } = await make();
      if (adapter.family !== 'tron') return;
      const f1 = await adapter.getBlockRef('finalized');
      const s = await adapter.getBlockRef('safe');
      const f2 = await adapter.getBlockRef('finalized');
      assert.ok(f1.number <= s.number && s.number <= f2.number);
      assert.equal((await adapter.getBlockRef(s.number)).hash, s.hash);
    });

    t.it('blocks by number: the right number, linked by parent hash', async () => {
      const s = await make();
      const { from, to } = s.fixture.stableRange;
      let previous = await s.adapter.getBlockRef(from);
      assert.equal(previous.number, from);
      for (let n = from + 1n; n <= to; n += 1n) {
        const b = await s.adapter.getBlockRef(n);
        assert.equal(b.number, n);
        assert.equal(b.parentHash, previous.hash);
        assert.ok(
          Number.isSafeInteger(b.timestamp) && b.timestamp >= previous.timestamp,
          'timestamps in seconds, non-decreasing',
        );
        previous = b;
      }
    });

    t.it('a block above head is BlockNotFound', async () => {
      const { adapter } = await make();
      const head = await adapter.getBlockRef('latest');
      await rejectsWithCode(adapter.getBlockRef(head.number + 1_000_000n), 'block_not_found');
    });

    // A vendor that clamps a log query to a lagging node's head would return
    // fewer logs and the watcher would advance past a deposit; it must refuse
    // instead (watcher-evm verifier V6, GD-91).
    t.it(
      'a log query reaching above head is BlockNotFound, never a silently shorter answer',
      async () => {
        const s = await make();
        const head = await s.adapter.getBlockRef('latest');
        await rejectsWithCode(
          s.adapter.getLogsRange(query(s, s.fixture.stableRange.from, head.number + 1_000n)),
          'block_not_found',
        );
      },
    );

    t.it('block with transactions: the same ref, base-unit values', async () => {
      const s = await make();
      for (let n = s.fixture.stableRange.from; n <= s.fixture.stableRange.to; n += 1n) {
        const { ref, txs } = await s.adapter.getBlockWithTxs(n);
        assert.deepEqual(ref, await s.adapter.getBlockRef(n));
        for (const tx of txs) {
          assert.deepEqual(tx.block, ref);
          assert.ok(isBaseUnitString(tx.valueBaseUnits));
          assertTxHash(s.adapter, tx.txHash);
          assertAddress(s.adapter, tx.from);
          assertAddress(s.adapter, tx.to);
        }
      }
    });

    t.it('ranges are inclusive and split-invariant', async () => {
      const s = await make();
      const { from, to } = s.fixture.stableRange;
      const all = await s.adapter.getLogsRange(query(s, from, to));
      assert.ok(
        all.some((l) => l.block.number === from),
        'a log at fromBlock',
      );
      assert.ok(
        all.some((l) => l.block.number === to),
        'a log at toBlock',
      );
      const single = await s.adapter.getLogsRange(query(s, from, from));
      assert.deepEqual(
        single,
        all.filter((l) => l.block.number === from),
      );
      for (let mid = from; mid < to; mid += 1n) {
        const left = await s.adapter.getLogsRange(query(s, from, mid));
        const right = await s.adapter.getLogsRange(query(s, mid + 1n, to));
        assert.deepEqual([...left, ...right], all);
      }
    });

    t.it('logs are ordered by (block, logIndex) and carry the canonical block', async () => {
      const s = await make();
      const logs = await s.adapter.getLogsRange(
        query(s, s.fixture.stableRange.from, s.fixture.stableRange.to),
      );
      assert.ok(logs.length >= 2);
      assertOrdered(logs);
      for (const log of logs) {
        assert.equal(log.block.hash, (await s.adapter.getBlockRef(log.block.number)).hash);
        assert.ok(isBaseUnitString(log.amountBaseUnits));
        assertTxHash(s.adapter, log.txHash);
        assertAddress(s.adapter, log.contract);
        assertAddress(s.adapter, log.from);
        assertAddress(s.adapter, log.to);
      }
    });

    t.it('filters: contracts, recipients, topic0', async () => {
      const s = await make();
      const { from, to } = s.fixture.stableRange;
      const norm = (c: string) => (s.adapter.family === 'evm' ? c.toLowerCase() : c);
      const all = await s.adapter.getLogsRange(query(s, from, to));
      const contracts = new Set(s.fixture.contracts.map(norm));
      for (const log of all) assert.ok(contracts.has(log.contract));
      // The filter must exclude: the fixture has logs of more than one contract.
      assert.ok(
        new Set(all.map((l) => l.contract)).size >= 2,
        'the stable range has logs of two or more contracts',
      );
      const [only] = s.fixture.contracts;
      assert.ok(only !== undefined);
      const one = await s.adapter.getLogsRange({ ...query(s, from, to), contracts: [only] });
      assert.ok(one.length > 0 && one.length < all.length);
      assert.ok(one.every((l) => l.contract === norm(only)));
      const first = all[0];
      assert.ok(first !== undefined);
      const filtered = await s.adapter.getLogsRange(
        query(s, from, to, { toAddresses: [first.to] }),
      );
      assert.ok(filtered.length > 0 && filtered.every((l) => l.to === first.to));
      const wrongTopic = `0x${'0'.repeat(63)}1`;
      assert.deepEqual(
        await s.adapter.getLogsRange({ ...query(s, from, to), topic0: wrongTopic }),
        [],
      );
    });

    t.it('malformed queries are InvalidQuery', async () => {
      const s = await make();
      const { from, to } = s.fixture.stableRange;
      await rejectsWithCode(s.adapter.getLogsRange(query(s, to + 1n, from)), 'invalid_query');
      await rejectsWithCode(
        s.adapter.getLogsRange({ ...query(s, from, to), contracts: [] }),
        'invalid_query',
      );
      const prng = new Prng(`${s.adapter.chain}:too-many`);
      const many = Array.from({ length: s.adapter.caps.topicArrayMax + 1 }, () =>
        s.adapter.family === 'evm' ? `0x${prng.hex(20)}` : tronHexToBase58(prng.hex(20)),
      );
      await rejectsWithCode(
        s.adapter.getLogsRange(query(s, from, to, { toAddresses: many })),
        'invalid_query',
      );
    });

    t.it(
      'transaction status: included with its block and fee; unknown hash is unknown',
      async () => {
        const s = await make();
        const status = await s.adapter.getTxStatus(s.fixture.knownIncludedTx);
        assert.equal(status.state, 'included');
        if (status.state === 'included') {
          assert.equal(status.block.hash, (await s.adapter.getBlockRef(status.block.number)).hash);
          assert.ok(isBaseUnitString(status.feePaidBaseUnits));
        }
        const random = new Prng(`${s.adapter.chain}:unknown-tx`).hex(32);
        const unknown = await s.adapter.getTxStatus(
          s.adapter.family === 'evm' ? `0x${random}` : random,
        );
        assert.deepEqual(unknown, { state: 'unknown' });
      },
    );

    t.it('transaction count: EVM latest ≤ pending; TRON is UnsupportedOnChain', async () => {
      const s = await make();
      if (s.adapter.family === 'tron') {
        await rejectsWithCode(
          s.adapter.getTransactionCount(s.fixture.knownAddress, 'latest'),
          'unsupported_on_chain',
        );
        return;
      }
      const latest = await s.adapter.getTransactionCount(s.fixture.knownAddress, 'latest');
      const pending = await s.adapter.getTransactionCount(s.fixture.knownAddress, 'pending');
      assert.ok(Number.isSafeInteger(latest) && latest >= 0 && pending >= latest);
    });

    t.it('balances are non-negative bigints, with and without a tag', async () => {
      const s = await make();
      const [contract] = s.fixture.contracts;
      assert.ok(contract !== undefined);
      for (const value of [
        await s.adapter.getNativeBalance(s.fixture.knownAddress),
        await s.adapter.getNativeBalance(s.fixture.knownAddress, 'finalized'),
        await s.adapter.getTokenBalance(contract, s.fixture.knownAddress),
        await s.adapter.getTokenBalance(contract, s.fixture.knownAddress, 'finalized'),
      ]) {
        assert.equal(typeof value, 'bigint');
        assert.ok(value >= 0n);
      }
    });

    t.it('fee estimate: only the family’s own block, base units', async () => {
      const { adapter } = await make();
      const fee = await adapter.feeEstimate();
      if (adapter.family === 'evm') {
        assert.ok(fee.evm !== undefined && fee.tron === undefined);
        for (const v of Object.values(fee.evm)) assert.ok(isBaseUnitString(v));
        assert.ok(BigInt(fee.evm.suggestedMaxFee) >= BigInt(fee.evm.baseFee));
      } else {
        assert.ok(fee.tron !== undefined && fee.evm === undefined);
      }
    });

    t.it('buildTransfer: the family’s unsigned shape, and it does not broadcast', async () => {
      const s = await make();
      const [contract] = s.fixture.contracts;
      assert.ok(contract !== undefined);
      const kind = s.adapter.family === 'evm' ? 'erc20' : 'trc20';
      const tx = await s.adapter.buildTransfer({
        kind,
        contract,
        to: s.fixture.knownAddress,
        amountBaseUnits: '1',
      });
      assert.equal(tx.family, s.adapter.family);
      if (s.adapter.family === 'evm') {
        assert.ok(tx.evm !== undefined);
        assert.equal(BigInt(tx.evm.chainId), s.fixture.expectedNumericChainId);
        assert.equal(tx.evm.value, '0');
      } else {
        assert.ok(tx.tron !== undefined);
        assert.match(tx.tron.txID, TRON_HASH);
        assert.ok(tx.tron.expiresAt > 0);
        assert.deepEqual(await s.adapter.getTxStatus(tx.tron.txID), { state: 'unknown' });
      }
    });

    t.it('broadcast of the other family is refused, not sent', async () => {
      const { adapter } = await make();
      const other = adapter.family === 'evm' ? 'tron' : 'evm';
      const result = await adapter.broadcast({
        family: other,
        rawHex: '00',
        txHash: 'not-a-real-hash',
      });
      assert.equal(result.accepted, false);
    });

    t.it('chain id probe, when provided, reports the expected id', async () => {
      const s = await make();
      if (s.adapter.getChainId === undefined) return;
      assert.equal(await s.adapter.getChainId(), s.fixture.expectedNumericChainId);
    });
  });
}
