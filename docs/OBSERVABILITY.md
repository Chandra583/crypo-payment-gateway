# OBSERVABILITY — Gateway

**Purpose:** what we measure, what we promise (SLOs incl. the published dwell SLO), when we page, what we log and never log, and how traces follow money.

**Sources (authoritative):** `docs/design/05-lld-security-dashboard-ops.md` §8 (metrics §8.1, SLOs §8.2, alerts §8.3, logs/redaction §8.4, tracing §8.5, map §8.6); `docs/design/DESIGN.md` II.5.8, I §1.3 NFR-5 (canonical dwell table, CR-01); `docs/design/bootstrap/02-project-bootstrap.md` §28; GD-52 (stack choice).

**Supersession:** This doc summarizes; docs/design/ governs until an explicit supersession note appears here.

## Stack (pinned mechanics, open vendor detail)

Structured JSON logs; OpenTelemetry traces/metrics → managed Grafana stack (default) + Sentry; BetterStack-class public status page (charter §2.14). Managed-Grafana vs CloudWatch-native = **GD-52** (owner E+A+cost, Q1; ADR stub `docs/adr/0012-observability-stack.md`).

## Key metrics by service (full table 05-lld §8.1 — names are contract)

`api` latency/5xx/auth-failures/rate-limit hits · `checkout` SSE connect % + status-update latency (≤5 s NFR-3) · watchers **`watcher_lag_blocks` / `watcher_lag_seconds`** + vendor failovers · `confirmator` queue depth + oldest-item age + reorg histogram · `sweeper` **`sweep_dwell_seconds` histogram per chain — THE custody-SLO metric** (measured `confirmed → settled`, NFR-5) + gas spread + bump count · `signer` op latency + **refusal count by reason (refusals page)** + KMS errors · `webhook-dispatcher` first-attempt and eventual delivery % + DLQ size + per-endpoint streaks · `billing` meter drift · treasury gas-runway days + energy-pool utilization · infra (RDS lag, Redis evictions, queue depths) · security signals (login-failure spikes, step-up failures, scope-denial rate, audit-chain status).

## SLOs (operational targets — 05-lld §8.2; published dwell = the Part I NFR-5 table, CR-01)

- `api` availability 99.9% monthly (NFR-7 edge-measured; inclusion rules 01-hld §9.5); latency p95 ≤250 ms reads / ≤400 ms writes internal (inside NFR-2's 300/500 contractual floor).
- Checkout status ≤5 s p95 (SSE + polling fallback).
- Detection freshness: `payment.detected` webhook ≤30 s p95 after inclusion (NFR-4 adjacent).
- Webhook delivery ≥99.5% within 5 min when the consumer is up; first-attempt ≥95% (NFR-6).
- `signer` 99.95%, sign p95 ≤200 ms. RPO ≤5 min / RTO ≤1 h, drilled quarterly (NFR-8).
- **Dwell (NFR-5, published monthly per chain):** T1 `bsc`/`polygon` p95 ≤10 min · T2 L2s p95 ≤25 min · T3 `tron` p95 ≤30 min · T4a ETH immediate lane p95 ≤60 min · T4b ETH batched lane ≤8 h · universal 24 h hard cap; p99 ≤ 2×p95 every tier.

## Alert ladder (condensed — full table 05-lld §8.3)

**SEV1 (page):** signer unavailable >2 min or KMS errors; **any signer policy refusal on sign-sweep**; watcher lag >2× block interval for 5 min or both vendors down; reorg beyond policy depth; api 5xx >1% or budget burn >2×/h; RDS failover/lag >60 s; audit-chain mismatch; gas runway <1 day; dwell p95 >4× SLO. **SEV2:** dwell p95 > SLO 15 min or sweep queue growing 30 min; gas runway <3 days; energy pool >80%; webhook first-attempt <90% global; login-failure/step-up spikes; billing meter drift >0.1%. **SEV3:** single-endpoint failure streaks (merchant notice), KYB vendor silence, DMARC/CT anomalies. Status-page comms per RB-10 (first post ≤15 min from SEV1).

## Logs and redaction

Structured JSON with request/correlation ids, `pay_` ids, tx hashes, chain, worker/job ids — and a **hard, CI-tested redaction deny-list**: no auth headers, cookies, secrets, TOTP, key material; the signer's serializer logs op metadata + hashes only; KYB payloads never logged (05-lld §8.4; the redaction test is a Layer-1 CI assertion).

## Tracing

W3C traceparent across HTTP **and queue hops** — one trace spans the whole payment life (`api.create_payment → signer.derive_address → watcher.detect → confirmator.evaluate → sweeper.plan → signer.sign_sweep → chain.broadcast → confirmator.settle → webhook.deliver`); `pay_` id as span attribute; **100% sampling on money paths** (volume ⚠ IV.2). Observability map diagram: 05-lld §8.6.

## Status page (public, trust surface)

Components: API · Hosted checkout · Dashboard · Webhook delivery · Detection per chain · Settlement (sweeps) per chain · Sandbox — with **per-chain monthly dwell numbers published** so the custody claim is auditable (T §11 inverted).

## Repo-operational notes

- `packages/observability` (P1.T1.S2) carries the OTel wiring; metric names above are frozen vocabulary.
- Observability is continuous from Q1; status page + pager live by Q2-exit (P-13a); DoD 14 (traces span queue hops, SEV1 game day, real monitors drive the status page).
- Open items: GD-50 (on-call tooling), GD-52 (stack), audit-read sampling rate ⚠, money-path trace volume ⚠. Live register: `docs/DECISION_LOG.md`.
