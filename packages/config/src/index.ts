/**
 * @gateway/config
 *
 * Typed env/config schemas per service, and the reviewed chain/asset catalog
 * (P1.T8.S1) that migration 007 loads. Vocabulary stays in @gateway/shared;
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
