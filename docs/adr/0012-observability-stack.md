# ADR-0012 — Observability stack

**Status:** Proposed — awaiting **GD-52** (owner: E + A + cost; needed by Q1; non-blocking — default stands)

## Context

The mechanics are pinned (OTel traces across HTTP + queue hops, structured JSON logs with a CI-tested redaction deny-list, Sentry, BetterStack-class status page — charter §2.14; 05-lld §8); the open question is only the metrics/dashboards backend: **managed Grafana stack (default) vs CloudWatch-native**, decided on cost + alert-routing ergonomics.

## Decision (pending)

Record here, when GD-52 closes: the chosen backend, alert-routing wiring (feeds GD-50 on-call tooling), dashboard-as-code location, and any deviation from the default.

## Consequences (expected)

Fixes where the frozen metric names (`sweep_dwell_seconds`, `watcher_lag_blocks`, signer refusals…) land and how the SEV ladder pages; `packages/observability` targets it from Q1 (observability is continuous from Q1; pager live by Q2-exit, P-13a).

## Sources

GD-52 in `docs/DECISION_LOG.md` (= DESIGN IV.1); `docs/design/00-design-charter.md` §2.14; `docs/design/05-lld-security-dashboard-ops.md` §8; `docs/OBSERVABILITY.md`; `docs/design/bootstrap/02-project-bootstrap.md` §28, §42 P5.
