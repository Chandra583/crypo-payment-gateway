/**
 * @gateway/config
 *
 * Typed env/config schemas per service, and the reviewed chain/asset catalog
 * (P1.T8.S1) that migration 007 loads, and the per-chain confirmation policy
 * (02-lld §4.1) the confirmator reads. Vocabulary stays in @gateway/shared;
 * this package only holds the reviewed reference data and its rules.
 */
export const PACKAGE_NAME = '@gateway/config';

export {
  CATALOG_ASSETS,
  CATALOG_CHAINS,
  CATALOG_POLICY,
  catalogProblems,
  type CatalogAsset,
  type CatalogChain,
  type CatalogPolicy,
} from './catalog.js';
export {
  CONFIRMATION_POLICY,
  confirmationPolicyProblems,
  type ConfirmationBasis,
  type ConfirmationPolicy,
  type ConfirmationTag,
} from './confirmation.js';
