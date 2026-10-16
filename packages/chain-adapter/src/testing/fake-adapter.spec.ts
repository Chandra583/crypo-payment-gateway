import { describe, expect, it } from 'vitest';
import { FakeChainAdapter } from './fake-adapter.js';
import { FaultPlan } from './faults.js';
import { standardFixture } from './fixtures.js';
import { ManualClock } from './manual-clock.js';

describe('FakeChainAdapter specifics', () => {
  it('a missing tag is synthesised as head − depth and reported', async () => {
    const { fake } = standardFixture('ethereum-sepolia');
    const seen: string[] = [];
    const a = new FakeChainAdapter(fake, {
      nativeTags: ['latest'],
      syntheticDepth: { safe: 2n, finalized: 7n },
      onSynthetic: (tag) => seen.push(tag),
    });
    expect((await a.getBlockRef('finalized')).number).toBe(fake.head - 7n);
    expect((await a.getBlockRef('safe')).number).toBe(fake.head - 2n);
    expect(seen).toEqual(['finalized', 'safe']);
  });

  it('TRON never advertises safe, even if asked to', () => {
    const { fake } = standardFixture('tron-nile');
    const a = new FakeChainAdapter(fake, { nativeTags: ['latest', 'safe', 'finalized'] });
    expect(a.caps.nativeTags).toEqual(['latest', 'finalized']);
  });

  it('faults: scripted errors, 429s, latency on the clock, head lag', async () => {
    const { fake } = standardFixture('base-sepolia');
    const clock = new ManualClock(0);
    const faults = new FaultPlan()
      .failNext(1, 'rateLimit', 'getBlockRef')
      .setLatencyMs(250)
      .setHeadLag(3n);
    const a = new FakeChainAdapter(fake, { clock, faults });
    await expect(a.getBlockRef('latest')).rejects.toMatchObject({ code: 'vendor_rate_limited' });
    expect((await a.getBlockRef('latest')).number).toBe(fake.head - 3n);
    expect(clock.nowMs()).toBe(500);
    await expect(a.getBlockRef(fake.head)).rejects.toMatchObject({ code: 'block_not_found' });
  });

  it('builds an ERC-20 transfer call: selector, padded recipient and amount', async () => {
    const f = standardFixture('base-sepolia');
    const a = new FakeChainAdapter(f.fake);
    const [contract] = f.contracts;
    const to = f.recipients[0] ?? '';
    const tx = await a.buildTransfer({
      kind: 'erc20',
      contract: contract ?? '',
      to,
      amountBaseUnits: '255',
    });
    expect(tx.evm?.data).toBe(
      `0xa9059cbb${to.slice(2).padStart(64, '0')}${'ff'.padStart(64, '0')}`,
    );
    expect(tx.evm?.to).toBe(contract);
  });
});
