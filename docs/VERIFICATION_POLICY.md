# VERIFICATION_POLICY.md — How work is proven done in this repo

**Sources:** `docs/design/bootstrap/03-graph-os-core.md` ("03") §§7–9 (node contract, result states), §54 (failure model), §55 (evidence model), §71 (output standard); DESIGN III.4 (test strategy lanes); `docs/design/bootstrap/02-project-bootstrap.md` §27 (test classes); `docs/design/bootstrap/04-graph-catalog-roles.md` §0.2–0.3 (defaults). Summarize-and-point; the package stays authoritative. Authored at P0.T10, 2026-10-07.

**Load-bearing premise (03 §55):** *agent statements are not evidence by themselves.* Every claim of done resolves to a deterministic artifact. **Never disable tests to obtain a green build** (02 §27; A.3-R4 generalizes: agents may not disable, skip, or threshold-loosen any blocking gate or invariant — such changes are human-reviewed PRs).

## 1. Result states (03 §9 — adopted verbatim)

`PASS · FAIL · REFUTED · UNVERIFIABLE · BLOCKED · AWAITING_HUMAN` — used consistently in every node output, milestone gate, task evidence note, and report (PHASES.md status legend binds task `done` to these: `UNVERIFIABLE` is never recorded as done).

**Conversion prohibitions (kept verbatim):**
- **Never convert UNVERIFIABLE into PASS.**
- **Never convert UNKNOWN into FAIL without evidence.**

Gateway bindings: UNVERIFIABLE on a money path ⇒ *hold state + alert + explicit resolution* (DESIGN I.4 principle 8); UNKNOWN financial outcomes route to reconciliation/manual-match (02 §39), never to a guess; AWAITING_HUMAN names its gate from `docs/HUMAN_GATES.md` (03 §53). Vendor disagreement on a finalized hash is the catastrophic-freeze input (02-lld §4.4) — never a shrug.

## 2. Node contract (03 §§7–8)

Every graph: Goal, Inputs, Context, Nodes (specialists + verifier), Dependencies, Typed hand-offs, Evidence, Gates, Failure paths, Final artifact. Every important node declares: NODE NAME, ROLE, OBJECTIVE, INPUTS, ALLOWED CONTEXT, TOOLS, OUTPUT, EVIDENCE, ACCEPTANCE CRITERIA, FAILURE STATES, RETRY POLICY, NEXT NODE. A node must never output simply "Looks valid." Typed hand-offs use only the frozen interfaces (chain-event schema 02-lld §2.6; signer API + P-06 refusal enum; webhook envelope II.3.4; `sweeps.finality` P-01; `gas_cost` DTO CR-09; error catalog P-02). Worked example (`blockchain-verifier`, incl. TRON variant): 03 §8.

## 3. Worker/verifier separation (03 §8; 04-catalog §0.3)

The worker node **never self-certifies**. Each graph names its verification node; the Independent Verifier never shares context with the worker and is never the agent that wrote the code under test; it prefers deterministic evidence over re-reasoning. For compact graphs the verifier may be the built-in `/code-review` + `/security-review` pair **plus deterministic evidence** (none of it authored by the worker) — the §57 smallest-sufficient-graph rule; the moment a compact graph acquires a money-path side effect it re-acquires a spawned Independent Verifier. High-risk claims additionally get an Adversarial Refuter; REFUTED findings are recorded, never dropped. Human four-eyes applies on the III.5 shared surfaces (signer guards, posting rules, destination lifecycle).

## 4. Failure model (03 §54 — kept; already pinned)

- **TRANSIENT** → retry per the pinned queue policies (DESIGN II.4.7 backoff tables).
- **PERMANENT** (deterministic: validation, wrong chain, signature failure, reverted tx) → short-circuit to the real `{queue}.dlq` on attempt 1 + a finding; never retried into place.
- **UNKNOWN** → retry / investigation / reconciliation / human review — **never guessed**: `sw_failed_operator` parks funds for RB-03 instead of auto-terminating; ambiguity holds state + alerts; provider disagreement on finalized hashes freezes the chain.

## 5. Evidence model (03 §55) — the deterministic evidence catalog

Reports reference these classes, never bare assertions:

| Evidence class | Our artifact |
|---|---|
| Test/lint/typecheck output | **CI L1 runs** (III.4 layer 1): property tests, posting-rule tests vs the balanced-group trigger, signer policy-guard tables |
| Golden vectors | HMAC canonicalization + webhook signature computed examples (DESIGN II.2.2/II.3.4) as CI fixtures; OpenAPI golden request/response pairs |
| Security scans | The six blocking gates' outputs: secret, dependency, SAST, bundle scan, CSP/header test, IaC scan (05-lld §2.4) |
| Migration result | node-pg-migrate CI run (expand/contract; II.4.9) |
| Blockchain receipt/logs | chain-adapter `getTxStatus` + receipt/log re-fetch on the vendor pair; `chain_txs` rows; cursor history |
| Confirmation state | `confirming (n/N)` history + policy-table basis reached |
| Webhook delivery record | `webhook_deliveries` attempts + DLQ state; redelivery byte-identity check |
| Ledger entry | `ledger_entries` groups per `txn_group_id` (Σdebits = Σcredits trigger) |
| Reconciliation comparison | **Queries (a)–(d)** daily results + zero-drift day count (DoD 8) |
| Dwell | **`sweep_dwell_seconds` histograms per chain** vs the NFR-5 table (DoD 2) |
| Signing decisions | Append-only hash-chained `signing_audit` rows incl. refusals (P-06) |
| Browser test result | Playwright runs on the crown-jewel flows (S7) |
| Deployment health | Canary/health checks + post-deploy smoke (S11); drill reports (S8) |
| Load/perf | k6 run vs NFR-1/NFR-2 (DoD 21) |

## 6. Test lanes (DESIGN III.4 ∪ 02 §27 — the classes, so none is lost)

- **L1 — Unit/integration in CI (per PR, blocking, minutes):** state machines as property tests (every charter §2.7 transition legal/illegal; CAS idempotency under double delivery); ledger posting rules R1–R9 vs the DEFERRED balanced-group trigger (an unbalanced commit dies in test); HMAC golden vectors (both sign and verify paths); OpenAPI contract tests (golden pairs validated both ways); chain-sim ring-buffer reorg fixtures driving the 02-lld §4.4 paths; signer policy-guard table tests incl. every refusal code; SSRF / log-redaction / bundle-scan assertions; idempotency-store replay tests. Plus the webhook/ledger/reconciliation integration classes (02 §27).
- **L2 — Testnet E2E (nightly + pre-release):** full lifecycle `created → settled` on all 7 testnets via real RPC vendors; harness consumer verifies signatures and dedupes on `Webhook-Id`; TRON energy delegation + forced burn-fallback; under/over/expiry via the simulator (P-11); Woo plugin CI suite runs here.
- **L3 — Chaos/ops drills (scheduled; III.4 L3):** RDS failover with no-double-sweep (RB-09); Redis flush + requeue ≤10 min; RPC vendor kill + failover + gap re-scan (RB-01); signer outage fail-closed (RB-04); webhook blackhole → DLQ → bulk redelivery (RB-07); SEV1 game day. Evidence feeds DoD 2/3/8/14/15.
- **L4 — Load/perf (pre-GA; P-13e):** k6 against a production-shaped stage proving NFR-1/NFR-2 (DoD 21).

**Release cut rule (III.4, kept verbatim-in-spirit):** a release is cut only when L1 is green, L2 is green on all 7 chains, and the most recent scheduled L3 drill passed; GA additionally requires the L4 run.

## 7. Graph output standard (03 §71)

Every major graph run (and B.5 step-19 pre-commit self-check, and each bootstrap-report phase section) produces the 11-field report: **summary · work performed · files changed · decisions made (new GD rows cited) · tests executed · security checks · evidence (§5 classes, with refs) · failed checks · remaining uncertainty (⚠/GD items) · required human approval (named §53 gate) · final status (§1 state).** Never "Done."
