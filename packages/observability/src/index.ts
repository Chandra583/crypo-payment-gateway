/**
 * @gateway/observability
 *
 * OTel wiring, logger + CI-tested redaction deny-list, metric names. Continuous from P1.
 *
 * P1.T1.S2 creates this package as a buildable shell ONLY. It deliberately
 * exports no domain vocabulary, types or logic: inventing any here would
 * pre-empt the task that owns it, and §72 makes packages/shared "ONE source
 * for vocabulary" that consumers import rather than re-declare.
 */
export const PACKAGE_NAME = '@gateway/observability';
