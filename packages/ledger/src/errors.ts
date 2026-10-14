/** Every refusal the posting library makes, by code. */
export type LedgerErrorCode =
  | 'invalid_input'
  | 'unbalanced'
  | 'unit_mismatch'
  | 'account_mismatch'
  | 'unknown_asset'
  | 'replay_mismatch'
  | 'partial_replay'
  | 'insufficient_balance'
  | 'not_found';

export class LedgerError extends Error {
  constructor(
    readonly code: LedgerErrorCode,
    message: string,
  ) {
    super(`${code}: ${message}`);
    this.name = 'LedgerError';
  }
}
