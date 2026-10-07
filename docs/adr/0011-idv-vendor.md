# ADR-0011 — IDV / KYB vendor

**Status:** Proposed — awaiting **GD-03** (owner: E + procurement; procure in Q2 for Q3 KYB go-live — blocks KYB/live-key issuance, P-13a)

## Context

KYB is mandatory before live keys (hard server-side gate — DoD 10) and runs through an IDV vendor (Sumsub/Onfido/Veriff class — DESIGN I.9): review quality, sanctions/watchlist screening, audit trail. Contract must permit the **PII-stays-at-vendor split** (we store applicant/report refs + decision, never document images — asset A8 ⚠) and webhook signature/IP pinning per vendor docs; also decide whether **ongoing watchlist re-screening** rides the IDV contract at MVP or waits for the phase-2 screening vendor.

## Decision (pending)

Record here, when GD-03 closes: vendor, contract/DPA reference (DoD 25), the PII-split confirmation, webhook verification mechanics, re-screening stance, and statuses mapping into `kyb_records`.

## Consequences (expected)

Unblocks the Q3 KYB build and live-key gating (05-lld §3.1–§3.2); feeds the abuse-case controls (entity/director screening at MVP — 05-lld §1.3).

## Sources

GD-03 in `docs/DECISION_LOG.md` (= DESIGN IV.1); `docs/design/05-lld-security-dashboard-ops.md` §1.2 A8, §3.1–§3.2, §10.4; DESIGN II.5.3, IV.2 "Security / ops"; `docs/design/bootstrap/02-project-bootstrap.md` §42 P5.
