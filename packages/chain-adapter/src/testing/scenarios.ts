/**
 * Driven scenarios: behaviour that needs the chain to move (mine, reorg,
 * finality). A separate suite from conformance, so a live adapter is never
 * "skipped" past them (RULES.md §8.1): it runs them only with a driver, today
 * the fake chain, later a local devnet.
 */
import assert from 'node:assert/strict';
import type { ChainAdapter } from '../types.js';
import type { TestApi } from './conformance.js';
import type { FakeChain } from './fake-chain.js';

/** What a scenario may do to the chain. `FakeChain` provides it. */
export type ScenarioDriver = Pick<
  FakeChain,
  | 'submitTokenTransfer'
  | 'submitNative'
  | 'mine'
  | 'reorg'
  | 'setSafe'
  | 'setFinalized'
  | 'head'
  | 'finalized'
>;

export interface ScenarioHarness {
  adapter: ChainAdapter;
  driver: ScenarioDriver;
  contract: string;
  sender: string;
  recipient: string;
  topic0: string;
}

export function describeChainAdapterScenarios(
  t: TestApi,
  name: string,
  make: () => Promise<ScenarioHarness>,
): void {
  t.describe(`ChainAdapter scenarios: ${name}`, () => {
    t.it('pending → included → reorg that drops it → dropped', async () => {
      const h = await make();
      const tx = h.driver.submitTokenTransfer({
        contract: h.contract,
        from: h.sender,
        to: h.recipient,
        amount: 11n,
      });
      assert.deepEqual(await h.adapter.getTxStatus(tx), { state: 'pending' });
      h.driver.mine();
      assert.equal((await h.adapter.getTxStatus(tx)).state, 'included');
      h.driver.reorg(1, { drop: [tx] });
      assert.deepEqual(await h.adapter.getTxStatus(tx), { state: 'dropped' });
    });

    t.it('a reorg re-includes an orphan in a block with a new hash', async () => {
      const h = await make();
      const tx = h.driver.submitTokenTransfer({
        contract: h.contract,
        from: h.sender,
        to: h.recipient,
        amount: 12n,
      });
      h.driver.mine();
      const before = await h.adapter.getTxStatus(tx);
      h.driver.reorg(1);
      const after = await h.adapter.getTxStatus(tx);
      assert.ok(before.state === 'included' && after.state === 'included');
      if (before.state === 'included' && after.state === 'included') {
        assert.equal(after.block.number, before.block.number);
        assert.notEqual(after.block.hash, before.block.hash);
      }
    });

    t.it('orphaned logs disappear and balances revert', async () => {
      const h = await make();
      const balance = () => h.adapter.getTokenBalance(h.contract, h.recipient);
      const start = await balance();
      const tx = h.driver.submitTokenTransfer({
        contract: h.contract,
        from: h.sender,
        to: h.recipient,
        amount: 13n,
      });
      const [mined] = h.driver.mine();
      assert.ok(mined !== undefined);
      const range = {
        fromBlock: mined.number,
        toBlock: mined.number,
        contracts: [h.contract],
        topic0: h.topic0,
      };
      assert.ok((await h.adapter.getLogsRange(range)).some((l) => l.txHash === tx));
      assert.equal(await balance(), start + 13n);
      h.driver.reorg(1, { drop: [tx] });
      assert.ok(!(await h.adapter.getLogsRange(range)).some((l) => l.txHash === tx));
      assert.equal(await balance(), start);
    });

    t.it('finality never moves backwards, and a reorg may not cross it', async () => {
      const h = await make();
      h.driver.mine(5);
      const before = await h.adapter.getBlockRef('finalized');
      assert.throws(() => h.driver.setFinalized(h.driver.finalized - 1n));
      const depth = Number(h.driver.head - h.driver.finalized) + 1;
      assert.throws(() => h.driver.reorg(depth));
      // What the adapter reports did not move either.
      assert.deepEqual(await h.adapter.getBlockRef('finalized'), before);
    });

    t.it('a failed token transfer is included but emits no log', async () => {
      const h = await make();
      const tx = h.driver.submitTokenTransfer({
        contract: h.contract,
        from: h.sender,
        to: h.recipient,
        amount: 14n,
        success: false,
      });
      const [mined] = h.driver.mine();
      assert.ok(mined !== undefined);
      const status = await h.adapter.getTxStatus(tx);
      assert.ok(status.state === 'included' && !status.success);
      const logs = await h.adapter.getLogsRange({
        fromBlock: mined.number,
        toBlock: mined.number,
        contracts: [h.contract],
        topic0: h.topic0,
      });
      assert.ok(!logs.some((l) => l.txHash === tx));
    });

    t.it(
      'broadcasting the same hash twice: both accepted (idempotent), one pending tx, included once',
      async () => {
        const h = await make();
        const signed = {
          family: h.adapter.family,
          rawHex: '00',
          txHash: h.adapter.family === 'evm' ? `0x${'ab'.repeat(32)}` : 'cd'.repeat(32),
        };
        assert.equal((await h.adapter.broadcast(signed)).accepted, true);
        assert.equal((await h.adapter.broadcast(signed)).accepted, true);
        assert.deepEqual(await h.adapter.getTxStatus(signed.txHash), { state: 'pending' });
        const [mined] = h.driver.mine();
        assert.ok(mined !== undefined);
        const status = await h.adapter.getTxStatus(signed.txHash);
        assert.ok(status.state === 'included' && status.block.number === mined.number);
        // Mining again does not include it a second time.
        h.driver.mine();
        const again = await h.adapter.getTxStatus(signed.txHash);
        assert.ok(again.state === 'included' && again.block.number === mined.number);
      },
    );
  });
}
