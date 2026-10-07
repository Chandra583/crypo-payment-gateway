# ADR-0014 — Price-feed vendor

**Status:** Proposed — awaiting **GD-59** (owner: C (pricing) + operator/procurement; needed by Q2 — first live checkout quotes; non-blocking: sandbox runs on a stub)

## Context

Quote mechanics are pinned (locked quotes as records, TTL ~15 min, staleness ceiling ~60 s, fail-fast on stale feed — DESIGN II.2.6/I.8; knobs = GD-23), but the fiat-price source `pricing` consumes is not. GD-59 was minted by the 2026-10-05 senior review because the vendor has procurement weight equal to GD-03/GD-05 but had no register row. The **dual-source/fallback posture** (principle 9: "two of everything external") is evaluated in the same decision.

## Decision (pending)

Record here, when GD-59 closes: the vendor (and any second source/fallback), SLA + rate limits, the asset/fiat pair coverage vs our catalog, the staleness-ceiling fit, and the quote-id persistence interplay with gas re-billing (GD-29).

## Consequences (expected)

Unblocks first live quotes at checkout (Q2); sandbox remains on the stub meanwhile; carried on the procurement list with GD-03 (IDV) and GD-05 (RPC) per the intake report.

## Sources

GD-59 in `docs/DECISION_LOG.md` (= DESIGN IV.1, appended 2026-10-05); `docs/design/DESIGN.md` II.2.6, II.2.3, I.8, I.4 #9; `docs/EXCHANGE_RATES.md`; `docs/design/bootstrap/02-project-bootstrap.md` §11, §42 P5.
