/**
 * Errors the chain-adapter layer raises. Adapter errors describe a bad call or
 * an unsupported operation; vendor errors describe a failing RPC vendor (the
 * pool's health scoring reads them); pool errors describe the 02-lld §1.3
 * consistency and budget guards. Every class carries a stable `code`.
 */

export abstract class ChainAdapterError extends Error {
  abstract readonly code: string;
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

// ── Adapter ──────────────────────────────────────────────────────────────────

/** An operation the chain family does not have (e.g. nonces on TRON, 02-lld §1.2 note). */
export class UnsupportedOnChain extends ChainAdapterError {
  readonly code = 'unsupported_on_chain';
}

/** A block number above the chain head. */
export class BlockNotFound extends ChainAdapterError {
  readonly code = 'block_not_found';
}

export class InvalidAddress extends ChainAdapterError {
  readonly code = 'invalid_address';
}

/** A malformed query: an inverted range, no contracts (would mean "all"), too many topic2 addresses. */
export class InvalidQuery extends ChainAdapterError {
  readonly code = 'invalid_query';
}

// ── Vendor ───────────────────────────────────────────────────────────────────

export class VendorError extends ChainAdapterError {
  readonly code: string = 'vendor_error';
}

/** HTTP 429 or the vendor's equivalent; implementations must map it here. */
export class VendorRateLimited extends VendorError {
  override readonly code = 'vendor_rate_limited';
}

export class VendorTimeout extends VendorError {
  override readonly code = 'vendor_timeout';
}

// ── Pool (02-lld §1.3) ───────────────────────────────────────────────────────

/** A vendor's chain id (or adapter chain) is not the configured one; a key/URL misconfiguration. */
export class ChainIdMismatch extends ChainAdapterError {
  readonly code = 'chain_id_mismatch';
}

/** The pool failed over while a range scan was in progress: nothing of the range may be committed. */
export class RangeAborted extends ChainAdapterError {
  readonly code = 'range_aborted';
}

/** The new vendor's head is below the cursor's last scanned block; retry later. */
export class VendorBehind extends ChainAdapterError {
  readonly code = 'vendor_behind';
}

/** The new vendor has a different hash at last_scanned, above finalized: run the reorg procedure. */
export class ReorgSuspected extends ChainAdapterError {
  readonly code = 'reorg_suspected';
  constructor(
    message: string,
    readonly blockNumber: bigint,
    readonly expectedHash: string,
    readonly actualHash: string,
  ) {
    super(message);
  }
}

/** Vendors disagree about an already-finalized hash: the chain is frozen with a P1 alert. */
export class VendorDivergence extends ChainAdapterError {
  readonly code = 'vendor_divergence';
}

/** The pool latched a freeze after a divergence; scans refuse until two operators acknowledge. */
export class ChainFrozen extends ChainAdapterError {
  readonly code = 'chain_frozen';
}

/** The vendor's CU budget for this kind of operation is spent. */
export class BudgetExhausted extends ChainAdapterError {
  readonly code = 'budget_exhausted';
  constructor(
    message: string,
    readonly retryAfterMs: number,
    readonly opClass: string,
  ) {
    super(message);
  }
}
