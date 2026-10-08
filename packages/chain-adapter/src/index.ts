/**
 * @gateway/chain-adapter
 *
 * Frozen ChainAdapter interface + viem/TronWeb impls + RPC pool. Filled in Phase 2.
 *
 * P1.T1.S2 creates this package as a buildable shell ONLY. It deliberately
 * exports no domain vocabulary, types or logic: inventing any here would
 * pre-empt the task that owns it, and §72 makes packages/shared "ONE source
 * for vocabulary" that consumers import rather than re-declare.
 */
export const PACKAGE_NAME = '@gateway/chain-adapter';
