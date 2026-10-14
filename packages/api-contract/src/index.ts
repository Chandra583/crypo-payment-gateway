/**
 * @gateway/api-contract — openapi.yaml (THE source of truth, DESIGN II.2.1) and
 * its generated types (P1.T7.S1).
 *
 * - ../openapi.yaml           the contract; additive-only in /v1 (RULES.md §5.1)
 * - ./generated/schema.ts     openapi-typescript output, committed, drift-checked in CI
 * - ../.spectral.yaml         lint ruleset the CI gate runs
 * - ../CHANGELOG.md           every spec change ships an entry (DESIGN II.6.3)
 * - ../golden/*.json          request/response pairs validated both ways (RULES.md §8.6)
 *
 * Vocabulary (states, chains, events, slugs, scopes) is owned by @gateway/shared;
 * contract.spec.ts asserts the spec's enums equal it.
 */
export const PACKAGE_NAME = '@gateway/api-contract';

/** The dated schema revision echoed in webhook envelopes (03-lld §1.2). */
export const API_VERSION = '2026-10-01';

export type { components, operations, paths } from './generated/schema.js';

import type { components, operations } from './generated/schema.js';

/** Convenience aliases over the generated component schemas. */
export type Schemas = components['schemas'];
export type Payment = Schemas['Payment'];
export type PaymentCreateRequest = Schemas['PaymentCreateRequest'];
export type PaymentList = Schemas['PaymentList'];
export type PaymentLink = Schemas['PaymentLink'];
export type Invoice = Schemas['Invoice'];
export type App = Schemas['App'];
export type ApiKey = Schemas['ApiKey'];
export type ApiKeyWithSecret = Schemas['ApiKeyWithSecret'];
export type WebhookEndpoint = Schemas['WebhookEndpoint'];
export type Event = Schemas['Event'];
export type Problem = Schemas['Problem'];
export type Balance = Schemas['Balance'];
export type OperationId = keyof operations;
