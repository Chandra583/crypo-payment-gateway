/**
 * @gateway/chain-adapter
 *
 * The frozen `ChainAdapter` interface (02-lld §1.2), address helpers, and the
 * RPC provider pool logic (02-lld §1.3). The viem (EVM) and TronWeb (TRON)
 * implementations arrive with P2.T3.S1 once the RPC vendors are signed
 * (GD-05). Test fakes and the conformance suite live in
 * `@gateway/chain-adapter/testing`.
 */
export const PACKAGE_NAME = '@gateway/chain-adapter';

export {
  ASSET_KINDS,
  FINALITY_TAGS,
  isBaseUnitString,
  type AssetKind,
  type AssetRef,
  type BlockRef,
  type BroadcastResult,
  type ChainAdapter,
  type ChainIdProbe,
  type FeeEstimate,
  type FinalityTag,
  type LogQuery,
  type NativeTx,
  type TransferIntent,
  type TransferLog,
  type TxStatus,
  type UnsignedTx,
} from './types.js';
export {
  BlockNotFound,
  BudgetExhausted,
  ChainAdapterError,
  ChainFrozen,
  ChainIdMismatch,
  InvalidAddress,
  InvalidQuery,
  RangeAborted,
  ReorgSuspected,
  UnsupportedOnChain,
  VendorBehind,
  VendorDivergence,
  VendorError,
  VendorRateLimited,
  VendorTimeout,
} from './errors.js';
export { isEvmAddress, normaliseEvmAddress } from './evm-address.js';
export {
  isTronAddress,
  normaliseTronAddress,
  tronBase58ToHex,
  tronHexToBase58,
} from './tron-address.js';
export { base58Decode, base58Encode } from './base58.js';
export { systemClock, type Clock } from './pool/clock.js';
export { DEFAULT_HEALTH, HealthTracker, type HealthConfig } from './pool/health.js';
export {
  DEFAULT_FAILOVER,
  FailoverPolicy,
  type FailoverConfig,
  type VendorSlot,
} from './pool/failover.js';
export {
  DEFAULT_SHARES_BP,
  VendorBudget,
  type BudgetAdvice,
  type BudgetConfig,
  type BudgetShare,
  type OpClass,
} from './pool/budget.js';
export {
  ADAPTER_METHODS,
  createProviderPool,
  ProviderPool,
  type AdapterMethod,
  type PoolVendor,
  type ProviderPoolOptions,
  type ScanCursor,
  type ScanSession,
  type VendorState,
} from './pool/pool.js';
