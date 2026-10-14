/**
 * Ledger vocabulary — the posting-rule `event_type` names of 04-lld §3.3,
 * verbatim. These are the only values `ledger_entries.event_type` may hold
 * (migration 005 CHECKs them; P1.T6) and the only postings `@gateway/ledger`
 * can make. Adding one is a design change (R1–R9 are "the only ways money
 * appears"), not a code change.
 */
export const LEDGER_EVENT_TYPES = [
  'subscription_charge', // R1
  'overage_fee_accrued', // R2
  'value_cap_fee_accrued', // R2b
  'gas_spent', // R3a
  'gas_rebill_accrued', // R3b
  'gas_wallet_funded', // R4
  'fee_invoice_settled_stripe', // R5a
  'fee_invoice_settled_stablecoin', // R5b
  'credit_topup', // R6a
  'credit_consumed', // R6b
  'receivable_written_off', // R7
  'adjustment', // R8
  'entry_reversed', // R9
] as const;

export type LedgerEventType = (typeof LEDGER_EVENT_TYPES)[number];

export function isLedgerEventType(value: string): value is LedgerEventType {
  return (LEDGER_EVENT_TYPES as readonly string[]).includes(value);
}

/** `ledger_accounts.currency_mode` (04-lld §2.7): an account holds one unit kind. */
export const LEDGER_CURRENCY_MODES = ['fiat_usd', 'crypto'] as const;
export type LedgerCurrencyMode = (typeof LEDGER_CURRENCY_MODES)[number];

/** `ledger_accounts.type` (04-lld §2.7). */
export const LEDGER_ACCOUNT_TYPES = ['asset', 'liability', 'revenue', 'expense', 'contra'] as const;
export type LedgerAccountType = (typeof LEDGER_ACCOUNT_TYPES)[number];
