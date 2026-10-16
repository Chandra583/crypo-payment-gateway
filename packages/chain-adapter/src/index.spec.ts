import { describe, expect, it } from 'vitest';
import * as api from './index.js';
import * as testing from './testing/index.js';

describe('@gateway/chain-adapter', () => {
  it('builds and exports its identity', () => {
    expect(api.PACKAGE_NAME).toBe('@gateway/chain-adapter');
  });

  it('keeps fakes out of the production entry point (they live in ./testing)', () => {
    const names = Object.keys(api);
    expect(
      names.filter((n) => /^(Fake|ManualClock|describe|standardFixture|reorg)/.test(n)),
    ).toEqual([]);
    expect(Object.keys(testing)).toEqual(
      expect.arrayContaining([
        'FakeChain',
        'FakeChainAdapter',
        'describeChainAdapterConformance',
        'ManualClock',
      ]),
    );
  });
});
