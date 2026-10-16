/**
 * The conformance and scenario suites, run against the fakes for both
 * families, and once with a "vendor" that lacks the safe/finalized tags (so
 * they are synthesised).
 */
import { describe, it } from 'vitest';
import type { ChainKey } from '@gateway/shared';
import type { FinalityTag } from '../types.js';
import { describeChainAdapterConformance, type ConformanceSubject } from './conformance.js';
import { FAKE_TRANSFER_TOPIC0, FakeChainAdapter } from './fake-adapter.js';
import { FAKE_NUMERIC_CHAIN_ID, standardFixture } from './fixtures.js';
import { describeChainAdapterScenarios, type ScenarioHarness } from './scenarios.js';

const t = { describe, it };

function subject(chain: ChainKey, nativeTags?: FinalityTag[]): Promise<ConformanceSubject> {
  const f = standardFixture(chain);
  const adapter = new FakeChainAdapter(f.fake, nativeTags === undefined ? {} : { nativeTags });
  return Promise.resolve({
    adapter,
    fixture: {
      transferTopic0: FAKE_TRANSFER_TOPIC0,
      expectedNumericChainId: FAKE_NUMERIC_CHAIN_ID[chain],
      stableRange: f.stableRange,
      contracts: f.contracts,
      knownIncludedTx: f.knownIncludedTx,
      knownAddress: f.holder,
    },
  });
}

function harness(chain: ChainKey): Promise<ScenarioHarness> {
  const f = standardFixture(chain);
  const [contract] = f.contracts;
  const [recipient] = f.recipients;
  if (contract === undefined || recipient === undefined) throw new Error('incomplete fixture');
  return Promise.resolve({
    adapter: new FakeChainAdapter(f.fake),
    driver: f.fake,
    contract,
    sender: f.holder,
    recipient,
    topic0: FAKE_TRANSFER_TOPIC0,
  });
}

describeChainAdapterConformance(t, 'fake EVM (base-sepolia)', () => subject('base-sepolia'));
describeChainAdapterConformance(t, 'fake TRON (tron-nile)', () => subject('tron-nile'));
describeChainAdapterConformance(t, 'fake EVM without safe/finalized tags (synthesised)', () =>
  subject('ethereum-sepolia', ['latest']),
);
describeChainAdapterScenarios(t, 'fake EVM (base-sepolia)', () => harness('base-sepolia'));
describeChainAdapterScenarios(t, 'fake TRON (tron-nile)', () => harness('tron-nile'));
