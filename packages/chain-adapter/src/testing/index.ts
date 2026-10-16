/**
 * `@gateway/chain-adapter/testing`: fakes, fixtures and the reusable suites,
 * for tests in any workspace. Never import it from production code.
 */
export { ManualClock } from './manual-clock.js';
export { Prng } from './prng.js';
export { FaultPlan, type FaultKind } from './faults.js';
export { FakeChain, type FakeChainOptions, type FakeTx } from './fake-chain.js';
export { FakeChainAdapter, FAKE_TRANSFER_TOPIC0, type FakeAdapterOptions } from './fake-adapter.js';
export {
  addressMaker,
  FAKE_NUMERIC_CHAIN_ID,
  standardFixture,
  type StandardFixture,
} from './fixtures.js';
export {
  finalizedDivergencePair,
  reorgAtDepth,
  reorgDroppingTx,
  reorgReincludingAtNewIndex,
  type ReorgFixture,
} from './reorg-fixtures.js';
export {
  describeChainAdapterConformance,
  type ConformanceFixture,
  type ConformanceSubject,
  type TestApi,
} from './conformance.js';
export {
  describeChainAdapterScenarios,
  type ScenarioDriver,
  type ScenarioHarness,
} from './scenarios.js';
