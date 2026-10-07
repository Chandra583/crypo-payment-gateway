# TEST_STRATEGY — Gateway

**Purpose:** the three test layers + the pre-GA load run, the draft's mandatory test classes mapped onto them (so no class is lost), golden-vector policy, and the release gate.

**Sources (authoritative):** `docs/design/DESIGN.md` III.4 (layers), III.3 (DoD 1–25), II.2.2/II.3.4 (computed examples that become fixtures); `docs/design/bootstrap/02-project-bootstrap.md` §27 (draft classes merged); `docs/design/05-lld-security-dashboard-ops.md` §2.4 (CI gates), §9 (drill runbooks).

**Supersession:** This doc summarizes; docs/design/ governs until an explicit supersession note appears here.

## Layer 1 — unit/integration in CI (minutes)

State machines as **property tests** (every charter §2.7 transition legal/illegal; CAS idempotency under double-delivery) · ledger posting rules vs the COMMIT-time balanced-group trigger (unbalanced group must die in test; replays no-op) · **HMAC canonicalization golden vectors** — the computed, verifying examples at DESIGN II.2.2 (API signing, 03-lld §1.4) and II.3.4 (webhook envelope) are committed CI fixtures validating sign AND verify paths (P1.T7.S2) · OpenAPI contract tests (golden request/response pairs validated both ways against `openapi.yaml`) · chain-sim reorg fixtures (synthetic ring-buffer forks driving the II.1 rollback paths) · signer policy-guard table tests incl. all P-06 refusal codes · SSRF guard, log-redaction, and bundle-scan assertions.

## Layer 2 — testnet E2E (nightly + pre-release)

Full lifecycle on **all 7 testnets through the real RPC vendors**: create → pay (faucet or simulator) → confirm → sweep → settle → webhooks received by a harness consumer that verifies signatures and dedupes on `Webhook-Id` · TRON energy delegation **+ forced burn-fallback** · under/over/expiry scenarios via the deposit simulator (P-11) · WooCommerce plugin CI suite runs here (against sandbox, like any integrator). Sandbox parity suite (every `/v1` endpoint + every event under `pk_test_` — NFR-12/DoD 7) lives in this layer.

## Layer 3 — chaos/ops drills (scheduled, from the runbooks)

RDS failover (RB-09) with **no-double-sweep assertion** · Redis flush + requeue-sweep recovery ≤10 min · RPC vendor kill → failover → gap re-scan (RB-01) · signer outage → fail-closed sweeps + address-pool depletion behavior (RB-04) · webhook consumer blackhole → DLQ → bulk redelivery (RB-07) · SEV1 game day (paging path, status page).

## Pre-GA load/perf run (P-13e; DoD 21)

One production-shaped stage run demonstrating NFR-1 (sustained daily volume, 10× burst headroom) and NFR-2 (20 rps burst at the latency floor).

## Draft classes → layers (02-bootstrap §27 enumeration — none lost)

| Draft class | Where it lands |
|---|---|
| Payment state machine (legal/illegal transitions, branches, expiry) | L1 property tests; L2 simulator scenarios |
| Blockchain verification (recipient/token/amount/confirmations/reorg) | L1 chain-sim fixtures; L2 real-testnet lifecycle; reorg drill = DoD 3 |
| Webhook security (signature, replay, dedupe, redelivery) | L1 golden vectors + SSRF tests; L2 harness consumer; RB-07 drill |
| Ledger (balanced groups, append-only, idempotent postings, derived balances) | L1 posting-rule + trigger tests (P1.T6.S2); reconciliation (a)–(d) zero-drift = DoD 8 |
| Idempotency (API replay, signer replay, job dedupe) | L1 store tests (DoD 5); L2 duplicate-delivery runs |
| Security (RBAC sweep, step-up, bundle scan, redaction, headers) | L1 assertions + the six blocking CI gates (05-lld §2.4); DoD 12/13/16/19 |
| E2E user flows (checkout, dashboard) | Playwright critical flows (02 §37); L2 nightly |
| Performance | The DoD 21 load/perf run |

## Release gate

A release is cut only when **L1 green + L2 green on all chains + the most recent scheduled L3 drill passed**; GA additionally requires the load/perf run and DoD items 1–25 individually evidenced (DESIGN III.3). **Never disable tests to obtain a green build** (02 §27; A.3 class) — agents may never weaken gates.

## Repo-operational notes

- Test lanes live under `tests/` per the 03-graph-os-core §72 tree; golden vectors under `packages/` fixtures (P1.T7.S2).
- Evidence classes for graph nodes (scan outputs, grounded-audit citations, drill logs) per 03-graph-os-core §55 — see `docs/VERIFICATION_POLICY.md` (sibling-owned).
- Deliberately-bad-PR checks (secret, unbalanced posting, breaking spec change each rejected) are the Phase-1 CI acceptance criterion (PHASES.md P1).
