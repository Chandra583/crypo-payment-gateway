/**
 * The chart of accounts, 04-lld §3.2. An account `code` is a structured key,
 * `<name>[:<merchant_id>|:<chain_id>]`; per-merchant and per-chain accounts are
 * minted on first posting (accounts.ts). Nothing else may name an account.
 *
 * `adj.clearing` is split by unit (operator ruling 2026-10-14, GD-75 i/ii): an
 * account holds one unit, so the USD side is `adj.clearing` and each chain's
 * crypto side is `adj.clearing:{chain}`. Cross-unit rules (R4, R5b, R6a by
 * stablecoin) complete each unit's sub-group through them (04-lld §3.1 rule 4).
 */
import {
  isChainKey,
  isId,
  type ChainKey,
  type LedgerAccountType,
  type LedgerCurrencyMode,
} from '@gateway/shared';
import { LedgerError } from './errors.js';

export interface AccountSpec {
  readonly code: string;
  readonly type: LedgerAccountType;
  readonly currencyMode: LedgerCurrencyMode;
  readonly merchantId: string | null;
  readonly chainId: ChainKey | null;
}

function merchant(id: string): string {
  if (!isId('merchants', id))
    throw new LedgerError('invalid_input', `not a merchant id: ${JSON.stringify(id)}`);
  return id;
}

function chain(id: string): ChainKey {
  if (!isChainKey(id))
    throw new LedgerError('invalid_input', `not a ChainKey: ${JSON.stringify(id)}`);
  return id;
}

const platformUsd = (code: string, type: LedgerAccountType): AccountSpec => ({
  code,
  type,
  currencyMode: 'fiat_usd',
  merchantId: null,
  chainId: null,
});
const merchantUsd = (name: string, type: LedgerAccountType, merchantId: string): AccountSpec => ({
  code: `${name}:${merchant(merchantId)}`,
  type,
  currencyMode: 'fiat_usd',
  merchantId,
  chainId: null,
});
const chainCrypto = (name: string, type: LedgerAccountType, chainId: string): AccountSpec => ({
  code: `${name}:${chain(chainId)}`,
  type,
  currencyMode: 'crypto',
  merchantId: null,
  chainId: chain(chainId),
});

/** One constructor per 04-lld §3.2 row (adj.clearing split by unit). */
export const chart = {
  arFees: (merchantId: string) => merchantUsd('ar.fees', 'asset', merchantId),
  arGas: (merchantId: string) => merchantUsd('ar.gas', 'asset', merchantId),
  revSubscription: () => platformUsd('rev.subscription', 'revenue'),
  revFees: () => platformUsd('rev.fees', 'revenue'),
  revGasRecovery: () => platformUsd('rev.gas_recovery', 'revenue'),
  cashStripe: () => platformUsd('cash.stripe', 'asset'),
  cashStablecoin: (chainId: string) => chainCrypto('cash.stablecoin', 'asset', chainId),
  gasWallet: (chainId: string) => chainCrypto('gas_wallet', 'asset', chainId),
  expGas: (chainId: string) => chainCrypto('exp.gas', 'expense', chainId),
  liabCredits: (merchantId: string) => merchantUsd('liab.credits', 'liability', merchantId),
  expWriteoff: () => platformUsd('exp.writeoff', 'expense'),
  adjClearing: () => platformUsd('adj.clearing', 'contra'),
  adjClearingCrypto: (chainId: string) => chainCrypto('adj.clearing', 'contra', chainId),
} as const;
