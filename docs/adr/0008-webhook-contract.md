# ADR-0008 — Webhook contract: charter §2.9 verbatim (+ CR-02/CR-13/CR-14 refinements)

**Status:** Accepted (recorded from design, 2026-10-05) — pre-made by charter §2.9; records, does not re-open

## Context

Integrators ship against webhook contracts forever; the contract must be pinned before the first consumer exists. The teardown subject published no verifiable webhook contract at all (T §8).

## Decision

The charter §2.9 contract, verbatim: closed event list (`payment.created|detected|confirmed|completed|underpaid|overpaid|expired|failed`, `payout.created|sent|confirmed|failed`, `batch.completed`); HMAC-SHA256 over the raw body with a per-endpoint `whsec_` secret; headers `Webhook-Id`/`Webhook-Timestamp`/`Webhook-Signature: v1=<hex>`; ±5 min replay tolerance; retry ladder 1m, 5m, 30m, 2h, 6h, 24h → dead-letter ≈3 days; dashboard redelivery; multiple endpoints per app; consumer dedupe on `Webhook-Id`. Synthesis refinements (Appendix A): **CR-02** — `Webhook-Id` = the event's `evt_` ULID, stable across retries/redelivery and identical across endpoints; **CR-13** — dual `v1=` signatures space-separated during the 24 h rotation overlap; **CR-14** — **no ordering guarantee is ever contractual** (per-endpoint serialization is internal courtesy only); CR-15 — 90 d DLQ/delivery retention, 13-month `events`. Reliability rides the transactional outbox (ADR-0006); delivery/SSRF mechanics per DESIGN II.3.3.

## Consequences

`settled` state maps to the `payment.completed` event (the one asymmetry, reconciled at DESIGN II.2.3); redelivery is byte-identical; consumers get the verbatim guidance of DESIGN II.3.5 and the computed golden examples (II.3.4; 03-lld §6.6) as CI fixtures; no revert webhook exists by design — `payment.detected` is documented provisional; adding an event name is a contract change through the C-owned interface (DESIGN 0.4), not a code edit.

## Sources

`docs/design/00-design-charter.md` §2.9; `docs/design/DESIGN.md` II.3 (II.3.1–II.3.5), Appendix A CR-02/CR-13/CR-14/CR-15; `docs/design/03-lld-api-integrations.md` §6; `docs/design/bootstrap/02-project-bootstrap.md` §7.
