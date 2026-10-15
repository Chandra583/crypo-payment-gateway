# PHASES.md — Gateway consolidated end-to-end build plan (living tracker)

Author: P1 (Implementation Planner, Release Engineer hat), 2026-10-07. Status: **APPROVED-WITH-EDITS by P2 (Principal Architect) adversarial review, 2026-10-07 — plan of record (see §14 Review log); execution may begin at Phase 0 upon operator approval.**

**Live execution state (2026-10-08):** Phase 0 `done` — operator approved `docs/BOOTSTRAP_REPORT.md` on 2026-10-08, closing the phase's one human gate. **Phase 1 (Foundations) is active**, entry criterion satisfied, starting at P1.T1. Operator-track items O1/O2 (GD-05/GD-10) are being chased in parallel per the §3 entry criteria; **O7/GD-56 remains open and is surfaced here per 02 §12**.

## 0. Purpose, precedence, status legend

**Purpose.** The single consolidated, executable build plan for Gateway, empty folder → GA → phase-2 shelf: phases → tasks → subtasks at file/package level against the §72 repository tree (03-graph-os-core §72), so a fresh session can pick any `pending` task and know exactly what to build, from which design section, and how to prove it done.

**Precedence.** `00-design-charter.md` → `FIX-PLAN.md` → `DESIGN.md` → `01…05-lld` → `RULES.md` (to-be) → **this file** (01-stack authority order). **PHASES.md sequences; it never re-decides.** A conflict between a task here and a pinned decision is a defect in this file (03 §73 step 15). New scope is a GD-register entry, never a task edit (charter §1).

**Status legend (per task):** `pending` · `in_progress` · `blocked` (name the blocker: GD/O item or task id) · `done` (evidence ref required) · `AWAITING_HUMAN` (name the 03 §53 gate). Evidence verdicts use the 03 §9 states; `UNVERIFIABLE` is never recorded as done.

**Lifecycle.** At bootstrap this file seeds `docs/IMPLEMENTATION_PLAN.md` (03 §73 steps 14+17; graph state rides it on the §6 fallback) and the repo copy becomes the live tracker; updating it is part of **every milestone's definition of done** (01-stack B.5 step 18; 03 §60). This file and the two milestone tables (02 §42 P7; 03 §10) must not drift — any change edits all three.

**Diagram sync (added 2026-10-08).** A task's definition of done also includes regenerating the matching `docs/flow/` diagram **in the same change**, whenever the change touches the payment or payout lifecycle, the canonical service set, sweep/settlement flow, the ledger or posting rules R1–R9, the webhook contract, or the chain list. `docs/flow/README.md` holds the trigger table and says which flows are authored there versus pointed at — a flow that resolves to `docs/design/DIAGRAMS.md` needs a pointer check, not a redraw (02 §24 "do not redraw what exists"; RULES §1.8, §11.7).

**Citation key.** "02 §n" = `bootstrap/02-project-bootstrap.md`; "03 §n" = `bootstrap/03-graph-os-core.md`; "04-catalog §n" = `bootstrap/04-graph-catalog-roles.md`; "01-stack" = `bootstrap/01-stack-and-workflow.md`; "charter", "DESIGN", "0n-lld", "FIX-PLAN"/P-nn, CR-nn, GD-nn, DoD n, I-n, R-n, RB-nn, NFR-n, O-n as defined in the package (DESIGN IV.5 glossary; senior-review §6 for O1–O12).

**M-namespace note (03 §10):** "Maps to" uses the **graph-OS M0–M18 namespace**; DESIGN III.2's M1–M9 are **months**; Appendix A reconciles the graph-OS M0–M18 labels to these phases — the bootstrap draft's *different* M0–M15 namespace is reconciled by 02 §42 P7, not here (never conflate the three — 03 §10 label hygiene). Execution authority is always DESIGN Part III.

**Parallelism.** Phases are swim-lanes, not serial blocks: the chain lane (Engineer 1 / B hat: P2→P3) and the surface lane (Engineer 2 / C-D-E hats: P3.T1, P4, P5) overlap per DESIGN III.1 note 2 / III.5. **Exit gates are strictly ordered even where work overlaps.** A "Depends on" entry gates the named tasks and the phase's **exit**, never the start of explicitly-marked parallel-lane tasks (P2 review ruling, 2026-10-07).

---

## 1. Phase overview

| # | Name | Maps to (03 §10 M-ids · DESIGN III.2 quarter) | Duration est. (2-eng baseline) | Depends on | Exit gate |
|---|---|---|---|---|---|
| 0 | Repo bootstrap | pre-M0 (unified bootstrap, 03 §73) | 2–4 days | Design package + teardown source present at intake (02 §19; both vendored under `docs/design/`, source trees pruned 2026-10-07) | **SATISFIED 2026-10-08** — `BOOTSTRAP_REPORT.md` issued + **operator approval** received; §74 checklist complete |
| 1 | Foundations | M0 + M4 + M9 (ledger pulled into Foundations, DESIGN III.1-1) · Q1 | 4–6 wks | Phase 0 approved | Six CI gates blocking; migrations 001–004 applied; posting-library property tests + HMAC golden vectors green in CI |
| 2 | Chain spine on testnets | M6 + M7 (consumes M4) · Q1 → early Q2 | 6–10 wks (overlaps P1 tail from ~wk 4) | P1.T1–T8; **O1/GD-05**, **O2/GD-10** | **Q1 exit (DESIGN III.2):** `created → confirmed` E2E on 2 EVM testnets with events+outbox rows; then detection live on all 7 testnets |
| 3 | Money movement | M5 + M12 + M11 (recast per 03 §10 corrections) · Q2 | 6–8 wks (E2 API lane starts during P2) | P2.T6 confirmator; P1.T6 ledger | `created → settled` on all 7 testnets incl. `energy_provisioning` + exercised burn-fallback; `sweep_dwell_seconds` instrumented |
| 4 | Integrator surface | M8 + M16 (sandbox = permanent staging, NFR-12) · Q2 | 5–7 wks (parallel, E2 lane) | P1.T5 outbox schema; P3.T1 payments API | Webhook golden vectors verify from Node + PHP (DoD 6); sandbox parity suite green (DoD 7); docs site live |
| 5 | Merchant platform | M1 + M2 + M3 (UI slice) + M13 · Q2 → Q3 | 8–12 wks (parallel, E2-led; P-13d pull-ins) | P1.T5 identity schema; P4.T1 dispatcher (redelivery UI) | DoD 9/10/11/12/13 items individually evidenced; admin dual control live |
| 6 | Hardening & alpha | M10 + M14 + M15 (+ M9 verification) · Q2-exit → Q3 | 7–10 wks incl. 30-day soak | P3 settled path; **P5.T2 destination lifecycle**; **O6 partial/GD-01**, **O7/GD-56** (O7 needed at T7 ceremony design) | **S9 alpha gate passed (AWAITING_HUMAN)** → mainnet alpha live; DoD 1 mainnet half + DoD 2 + DoD 8 windows accumulating; all drill classes passed |
| 7 | GA | M17 + HUMAN APPROVAL + M18 · Q3 (plan commitment month 9; estimate late month 6–9) | 3–5 wks | P6 soak evidence complete | **S10:** DoD items 1–25 each checked/signed-off + **GD-01 full counsel sign-off** → S11 deploy + post-deploy verify green |
| 8 | Phase-2 backlog | Q4+ (designed, **not scheduled**) | — | GA | Per-item: own GD/ADR gate before any build |

**Duration basis.** Calendar estimates for the ~2-engineer team of DESIGN III.5, consistent with III.2's envelope (≈28–44 one-builder weeks ⇒ 5–7 months to MVP; GA late month 6–9, month 9 the planning commitment). Critical path P0 → P1 → P2 → P3 → P6 → P7 ≈ 26–35 weeks; P4/P5 ride the parallel surface lane.

**Agent-accelerated assumption (estimate, not design).** With role agents running the B.5 loop, authoring-heavy work (scaffolds, migrations transcribed from 04-lld §2, docs, fixtures) may compress 30–50%. **Calendar-bound items do not compress:** procurement/counsel lead times (O1–O12), the 30-day dwell soak (DoD 2), the 14-day zero-drift window (DoD 8), pen-test scheduling (DoD 19), WP.org review (DoD 24), the cooldown/undo mechanics under test. Plan gates against the uncompressed ranges; treat acceleration as upside only.

---

## 2. Phase 0 — Repo bootstrap

**Objective.** Stand up the engineering operating system — governance, docs tree, ADRs, graph OS — by *transcribing* the finished design package into repo artifacts (02-bootstrap §0). **No product code in this phase** (03 §73 rule, kept from both source lists). Ends in a hard STOP for operator approval.

**Owner hats / graphs.** Orchestrator + role agents (01-stack Part C). This *is* the bootstrap graph: catalog graph 00, merged into the unified 18-step order (04-catalog §1 row 00 → 03 §73).

**Entry criteria.** Fresh empty repo; `gateway-design/` and `cryptrum/` supplied adjacent to/inside the checkout — **if absent, stop and ask the operator; never reconstruct from memory** (02 §19). *(Satisfied at intake; post-approval curation 2026-10-07 removed both source trees — the vendored copies at `docs/design/` and `docs/design/teardown/` are the copy of record, originals recoverable from git history; `docs/INITIAL_AUDIT.md` §8.)*

**Tasks (T1–T18 = unified steps 1–18, 03 §73; content authority per phase = 02-bootstrap §42).**

- [x] **P0.T1.S1** — (step 1, P1 intake) `git init` + create the §72 root skeleton (README stub, `pnpm-workspace.yaml`/`turbo.json` placeholders); vendor `gateway-design/` → `docs/design/` (charter, DESIGN.md, 01–05 LLDs, FIX-PLAN, full `bootstrap/` set incl. `senior-review.md` + `inputs/`) and `cryptrum/synthesis-final.md` → `docs/design/teardown/` so every "T §n" citation resolves (02 §19).
- [x] **P0.T1.S2** — Write `docs/INITIAL_AUDIT.md` (intake report: asset inventory, binding order, frozen-interface list per DESIGN 0.4, blockers GD-56/GD-01/GD-05/GD-10, design→repo plan) and run the **retired-literal grep** (e.g. `timeout` expiry literal, `§3.7` citation class — 02 §42 P1; senior-review F7 precedent).
- [x] **P0.T2.S1** — (step 2) Tool audit per 01-stack A.1: verify built-ins; A.0-2 9-point gate on each `research-at-bootstrap` row (ECC, gstack, ToB-general, crypto-payments, UI/UX Pro Max, TRON MCP); **O3/O4** defaults on operator silence; produce `docs/CLAUDE_CODE_STACK.md` (02 §17; A.0-5: unresolved ⇒ not installed).
- [x] **P0.T3.S1** — (step 3) Graph-tooling verification: test `.claude/workflows/` + `.claude/graph-state/` support in the installed version; record verdict in `CLAUDE_CODE_STACK.md`; on unsupported, adopt the 03 §6 fallback (specs in `docs/GRAPH_ENGINEERING.md`, state in `IMPLEMENTATION_PLAN.md`/`DECISION_LOG.md`) — **never invent a runner**.
- [x] **P0.T4.S1** — (step 4, P6 baseline) `.env.example` (placeholders only, grouped per service), hardened `.gitignore` (env/keys/seeds/certs), dependency policy (lockfile-only + audit gate), CI gate **skeleton wired to fail from day one** per 05-lld §2.4 (02 §42 P6).
- [x] **P0.T5.S1** — (step 5) `CLAUDE.md` per 02 §20 (concise; §3 financial rules by reference + the five Gateway additions inline; document hierarchy §41; never-do list §15).
- [x] **P0.T6.S1** — (step 6) `RULES.md` (12 sections, MUST/MUST NOT, seeded from charter §2 pins, 02 §3, 05-lld §2.4, invariants I-1…I-12, II.4.8 caching rule — 02 §21) + `.claude/rules/*`: security, payments, blockchain, database, api, testing, frontend, git **+ `graph.md` + `production.md`** (02 §22; `smart-contracts.md` omitted, GD-12).
- [x] **P0.T7.S1** — (step 7, P4 docs) Author the §19 content docs in the P4 order (the 21 docs below; the remaining rows of the 30-row §19 tree are produced by their owning steps — T1.S2, T2.S1, T7.S2, T8–T12, T14/T17, T18 — so all 30 rows exist by phase end) (PRD → ARCHITECTURE → PAYMENT_STATE_MACHINE → BLOCKCHAIN_SPEC → DATABASE → LEDGER → IDEMPOTENCY → WEBHOOK_SECURITY → API_SPEC → EXCHANGE_RATES → RECONCILIATION → WALLET_SECURITY → ADMIN_SECURITY → THREAT_MODEL → TEST_STRATEGY → OBSERVABILITY → DEPLOYMENT → DISASTER_RECOVERY → RUNBOOK → SECURITY → DECISION_LOG), each summarize-and-point with a "Sources" header (02 §19 regime; no forked design content).
- [x] **P0.T7.S2** — `docs/DECISION_LOG.md` = live copy of the GD register (59 open + 6 closed, GD-01…GD-59) + the IV.2 ⚠ list (02 §40).
- [x] **P0.T8.S1** — (step 8, P5 ADRs) `docs/adr/`: 0001–0008 decided-recording (custody, chains, ledger, DB, events, signer, webhooks) + stubs 0009–0014 bound to GD-05/56/03/52/01/59 (02 §42 P5).
- [x] **P0.T9.S1** — (step 9) `docs/AGENT_ROLES.md` ← 04-catalog §4 registry + 01-stack Part C/B.4 (incl. TRON Specialist, Treasury Operator, dormant contract rows).
- [x] **P0.T10.S1** — (step 10) `docs/VERIFICATION_POLICY.md` ← 03 §§7–9/54–55 + DESIGN III.4 + 02 §27.
- [x] **P0.T11.S1** — (step 11) `docs/HUMAN_GATES.md` ← 03 §53 (G1/G2/G5 recorded **satisfied with evidence**; G3 = GD-56 open; G4 dormant; G6 as the dated sequence).
- [x] **P0.T12.S1** — (step 12) `docs/GRAPH_ENGINEERING.md` ← 03 §§1–11/56–60/71/76–78 + 04-catalog workflow shapes.
- [x] **P0.T13.S1** — (step 13) Instantiate only the Q1-needed workflow shortlist (graphs 02, 03, 05, 06, 08, 19, 27 from 04-catalog; §57 cost rule), stored per the step-3 verdict.
- [x] **P0.T14.S1** — (step 14) Master goal graph: deposit the 03 §10 M0–M18 roadmap table (+ this file's phases) into `docs/IMPLEMENTATION_PLAN.md` as a skeleton.
- [x] **P0.T15.S1** — (step 15) Validate every roadmap/graph edge against the DESIGN III.1 spine (`F→S→W→CFM→SW→TR`, A1 parallel); contradictions fixed in the graph, never the spine.
- [x] **P0.T16.S1** — (step 16) One review pass, two checklists: `/security-review` over governance files + CI config; 03 §§43–45 invariant lists (INV1–18, TRON rows, security additions) cross-checked complete; A.3 R1–R8 restated in RULES.md §10 verified.
- [x] **P0.T17.S1** — (step 17, P7) Complete `docs/IMPLEMENTATION_PLAN.md` = DESIGN Part III by reference + the P7/§10 milestone mappings + **this file's phase/task tables as the tracker body**.
- [x] **P0.T18.S1** — (step 18, P8) `docs/BOOTSTRAP_REPORT.md` per 02 §43 / 03 §75 (23-section format; operator table O1–O12 carried into "Decisions requiring product input") → **STOP. Status `AWAITING_HUMAN` until the operator approves.**

**Acceptance criteria.** 03 §74 checklist: every row checked or carrying its pre-satisfied evidence pointer; retired-literal grep clean; CI skeleton demonstrably failing-closed; no `apps/`/`services/` product code exists.

**Evidence expected.** `INITIAL_AUDIT.md`, `CLAUDE_CODE_STACK.md`, grep transcript, `/security-review` output, `BOOTSTRAP_REPORT.md` (03 §55 classes: scan outputs + grounded-audit citations).

**Exit gate.** Operator approval of the bootstrap report (the one human gate of this phase). First implementation node after approval = DESIGN III.1 Foundations — nothing ahead of the spine.

> **GATE CLOSED — Phase 0 status `done`, 2026-10-08.** The operator approved `docs/BOOTSTRAP_REPORT.md`; the report was accepted as issued, with no section re-opened. Phase 1's sole entry criterion ("Phase 0 approved") is therefore satisfied and execution proceeds at **P1.T1**, which is also the report's §22 recommended first graph. Evidence: `docs/BOOTSTRAP_REPORT.md` header approval record; `docs/IMPLEMENTATION_PLAN.md` §3 status log; `docs/DECISION_LOG.md` Live updates; `docs/HUMAN_GATES.md` §2. Nothing in `docs/design/**` was touched by the approval — the package stays frozen.

---

## 3. Phase 1 — Foundations (M0)

**Objective.** The monorepo, infra baseline, blocking CI, the day-one schema (catalog/identity, money-in, **ledger**, events/outbox — DESIGN III.1-1/III.1-4: `chain_cursors` + outbox exist before the first watcher; `ledger_entries` + posting library before the first sweep), and the spec-first API substrate. Everything later writes through what this phase lays down.

**Owner hats / graphs.** D (data-billing) + E (security-ops) lead; A (architect) on structure; B/C contribute package skeletons. Both engineers **shared on schema/ledger, deliberately** (DESIGN III.5). Graphs: 03 (feature loop), 19 (migration), 08 (ledger), 20 (dependency) (04-catalog §2.3/§2.17/§2.8/§2.21).

**Entry criteria.** Phase 0 approved. O1 (GD-05) and O2 (GD-10) being chased in parallel — both **block Phase 2's exit**, so procurement starts now (senior-review §7).

**Tasks.**

- [x] **P1.T1.S1** — Monorepo per the §72 tree: `pnpm-workspace.yaml`, `turbo.json`, Node 22, TS strict config; `apps/{api,checkout,dashboard,admin}` and `services/{watcher-evm,watcher-tron,confirmator,sweeper,payout,webhook-dispatcher,billing,pricing,signer}` as NestJS/Next.js skeletons with health endpoints only — canonical names **verbatim**, 13 services (charter §2.5; 03 §72). *Owner: A+E2.*
- [x] **P1.T1.S2** — `packages/{chain-adapter,ledger,shared,api-contract,auth,observability,config}` skeletons; no domain grab-bag — shared code only where ≥2 services import (03 §72 rule). *(S1+S2 `done` 2026-10-08 — commit `ac3658e`; evidence: cold `turbo --force` build/typecheck/lint/test 20/20 each, 13/13 `GET /v1/health`, §72 conformance diff, no-domain-logic sweep, `pnpm audit` clean; code review + independent verification both run pre-commit, 13 findings fixed. Packages are buildable shells only — their content belongs to T2/T6/T7/Phase 2.)*
- [x] **P1.T2.S1** — `packages/shared`: ULID prefix registry (DESIGN IV.3) with codec + prefix CHECK helpers; canonical state enums (charter §2.7 verbatim, numeric codes + labels per DESIGN II.2.3, codes 8–9 reserved); ChainKeys `ethereum|bsc|polygon|arbitrum|optimism|base|tron` + 7 testnet keys (CR-02a); closed event-name list (charter §2.9). **The one vocabulary source** — consumers import, never re-declare. *Owner: D+C.* *(`done` 2026-10-08 — evidence: `@gateway/shared` typecheck/lint clean, 45 tests green incl. the exhaustive 288-case `(from, to, family)` transition check against a hand-written oracle + seeded random walks; mutation check rejected all 5 planted defects; GD-60 ruled by the operator and encoded, GD-61 minted for `status_label` with the draft as pinned default. Not in scope: rewiring the 13 per-service health copies onto `services.ts` (touches `services/signer`; separate change).)*
- [ ] **P1.T3.S1** — `infrastructure/terraform/`: env skeletons (dev/sandbox/prod), ECS/RDS/ElastiCache/CloudFront-WAF module stubs, **signer no-egress subnet as policy-as-code with CODEOWNERS** (charter §2.14; 05-lld §2.4 gate 6; A.3-R2); `infrastructure/docker/` local compose with PG16 + Redis 7. *Owner: E.*
- [ ] **P1.T3.S2** — GitHub Actions + OIDC pipeline skeleton (no long-lived cloud keys) → ECR/ECS lanes stubbed (02 §35).
- [ ] **P1.T4.S1** — The **six blocking CI gates** live and un-skippable (05-lld §2.4; DoD 16): 1 secret scan (diffs+history), 2 dependency/supply-chain audit + Renovate, 3 semgrep SAST (no dynamic SQL, no client `process.env`, crypto-misuse), 4 **custom post-build bundle scanner** for `checkout`/`dashboard` (non-allowlisted env vars, secret formats, entropy — a deliverable we write, 01-stack A.1), 5 headers/CSP integration test, 6 IaC scan. Plus Spectral + OpenAPI breaking-change + changelog enforcement (DESIGN II.6.3). *Owner: E; agents may never weaken these (A.3-R4).*
- [ ] **P1.T5.S1** — `backend/migrations/` (location per ADR-0015) with node-pg-migrate (raw SQL, forward-only shared envs, expand/contract — 04-lld §7.4). The four migrations create the 28 tables that close every foreign key of the money-in core (operator decision 2026-10-14; corrected 2026-10-14 — this line used to list a `quotes` table, which is not in the 04-lld §0 registry, and section numbers that did not match 04-lld): **001 catalog + identity** (§2.2 chains, assets; §2.8 merchants, users, sessions, totp_credentials, recovery_codes; §2.12 tos_acceptances; §2.4 apps, api_keys), **002 money-in core** (§2.9 payment_links, invoices, payout_destinations; §2.10 gas_wallets, gas_topups, energy_operations; §2.3 payments, deposit_addresses, sweeps, chain_txs with monthly partitioning; §2.11 chain_cursors), **003 ledger** (§2.7 ledger_accounts + append-only ledger_entries: REVOKE + trigger, deferred balanced-group trigger §3.4, partial-unique posting index), **004 events/outbox** (§2.4 events; §2.10 webhook_endpoints, webhook_deliveries; §2.5 webhook_outbox frozen contract; §2.11 idempotency_keys). *Owner: D (CODEOWNERS human review on every migration — 02 §34; RULES.md §6.10).* *(built 2026-10-14; status AWAITING_HUMAN: a named human reviews every migration (RULES.md §6.10) and signs off node-pg-migrate + pg (A.0-2); GD-67…GD-77 record the design gaps found (GD-76 must close before the first shared apply, GD-77 before P2.T1). Two review rounds (graph-03 nodes 9 and 12 + adversarial refuter; then a round-2 verifier) found and fixed a NaN hole in the ledger's balanced-group check and 27 ways past the DB-free rules (DECISION_LOG 2026-10-14). Evidence: `infrastructure/ci/migrations/db-gate.sh` PASS on the compose image (postgres:16.15, same digest): up → up no-op → down all → up → 80 DB tests (catalog fingerprint identical after down/up; down refused on an unmarked database, by the runner and by the SQL itself, temp-table catalog shadowing included; app_rw privilege matrix incl. column-level grants; append-only for app_rw and owner incl. TRUNCATE; balanced groups per unit at COMMIT; NaN legs rejected; a crypto-only unbalanced group refused; the temp-table shadow attack blocked and shown to succeed without the GD-68 pin; every trigger enabled and every function's search_path pinned; partitions, window and bounds under any DateStyle); 101 DB-free tests (DDL equals 04-lld text except the listed deviations; 66 planted rule defects incl. both review rounds' 27 bypasses, and 9 planted design drifts, each caught); new CI job `migrations` in `ci-gates-complete`.)*
- [ ] **P1.T5.S2** — Conventions enforced in SQL per 04-lld §2.1: typed-prefix CHECK on every PK, `NUMERIC(78,0)` + `asset_id` FK, TEXT state columns CHECKed against charter §2.7 vocabulary, FKs `ON DELETE RESTRICT`, `timestamptz` UTC. *(built 2026-10-14 with S1, same status; enforced by `backend/migrations/src/check/rules.ts`: ID CHECK = `idCheckSql`, state/event/family CHECKs = `@gateway/shared` constants, explicit `ON DELETE RESTRICT` (CASCADE only on the two 2FA child tables 04-lld writes it on), no `balance` column, money/time types, `updated_at` triggers, grant classes, `search_path` pinned on every function (GD-68), no DEFAULT partition; deny-by-default statement shapes and hash-pinned function and DO-block bodies since the review round.)*
- [ ] **P1.T5.S3** — Follow-on migrations for `chain_policy` (P-07, 04-lld §2.11) and remaining registry tables as their phases need them — 53-table registry names **verbatim**, never re-normalized (04-lld §0; 02 §26). *(`chain_policy` built 2026-10-15 as migration 006, created empty (values: P1.T8); status AWAITING_HUMAN (RULES.md §6.10 named review). Operator rulings 2026-10-15, GD-81 (i)–(iii): a chain-wide dust floor covers the native coin only, `app_rw` read-only, range CHECKs (NaN refused) and an asset-on-chain FK; (iv)–(vi) open with defaults. Evidence: `db-gate.sh` PASS (6 up, 91 migration DB tests incl. 8 for `chain_policy`; 34 ledger DB tests); 129 DB-free tests (87 rule mutations, 15 design drifts); an independent verifier (2026-10-15) answered PASS on fidelity, constraints, grants, rule changes, Down and docs, and its 5 LOW findings are fixed. The remaining 24 registry tables stay with their phases; this line stays open for them.)*
- [ ] **P1.T6.S1** — `packages/ledger`: posting library implementing **R1–R9 as the only ways money appears** (DESIGN II.4.5; 04-lld §3.3), chart-of-accounts resolution (04-lld §3.2), `txn_group_id` discipline, in-transaction call contract, and the frozen `gas_cost` DTO type (CR-09; 02-lld §7.3). *Owner: D, paired with E1 (III.5 shared surface).* *(built 2026-10-14; status AWAITING_HUMAN: named review of the posting library and migration 005. Operator rulings 2026-10-14: round down (GD-78), per-unit `adj.clearing` for cross-unit rules, migration 005 hardening (GD-75 i–v), no new test dependency. Evidence: R1–R9 in `packages/ledger/src/rules.ts`, one balanced group per call through a savepoint-guarded parameterised INSERT; `LEDGER_EVENT_TYPES` in `@gateway/shared`, asserted equal to the 04-lld §3.3 table; migration 005 (reversal-once index, `event_type` CHECK, amount-form trigger); GD-79 records the caller contracts. A graph-03 review round (security review, `/code-review`, independent verifier: FAIL, adversarial refuter: G1–G6 REFUTED) found the group writer and free account specs exported, R3 not bound to the recorded sweep, R2/R2b not bound to the payment's merchant, isolation-level and same-connection dependence, R7 retries and R9 credit overdraw unguarded, and the race tests not forced; all fixed in the same branch (DECISION_LOG 2026-10-14), re-posting after a reversal minted as GD-80. A round-2 re-verification (2026-10-15) refuted the per-object connection guard (HIGH) and R7's cross-merchant replay (MEDIUM) and found a cross-posting deadlock; fixed with a per-session claim and one ledger lock per merchant (DECISION_LOG 2026-10-15).)*
- [ ] **P1.T6.S2** — Property tests: every R-rule posts balanced groups; an unbalanced group **dies on the COMMIT trigger in test**; replayed postings no-op on the partial-unique index; derived-balance query — **no `balance` column exists anywhere** (04-lld §3.4; DoD 8 class). *(built 2026-10-14 with S1, same status; evidence: 34 DB tests run by `infrastructure/ci/migrations/db-gate.sh` as `app_rw`: every rule posts exactly its 04-lld §3.3 legs as one balanced group (seeded property tests; the gate logs every run's seed; also run with fixed seeds 1 and 2718281828), an unbalanced group dies at COMMIT, replays no-op and different, shorter or longer replays are refused and leave nothing, postings roll back with the caller and a refusal leaves its transaction usable, autocommit / REPEATABLE READ / a second posting on one database session (also through two wrapper objects) are refused, R3 bound to the `sweeps` row, four races forced via `pg_stat_activity` incl. the settle order R3-then-R2 against R6b (negative controls: with the lock removed the R6b and R7 races fail; with per-code locks the settle order deadlocks; without the session claim both same-connection tests fail), derived balances match a model over random sequences, no balance column, and a GD-80 characterisation test; plus 53 DB-free tests for money arithmetic, the chart and its round-trip, the DTO validator, the group writer's refusals and `withPosting`.)*
- [ ] **P1.T7.S1** — `packages/api-contract/openapi.yaml` skeleton (OpenAPI 3.1 source of truth, DESIGN II.2.1) + typed-client codegen; `packages/auth`: HMAC canonical-string signing/verify (±300 s window), key lookup, RFC 9457 problem+json with the **closed 20-slug error catalog** (P-02), idempotency store per DESIGN II.2.4 (24 h, body fingerprint, `Idempotency-Replayed`, 409 conflict/in-flight). *Owner: C.* *(built 2026-10-13; graph-03 review 2026-10-14 found and fixed gate and auth defects; status AWAITING_HUMAN until the operator signs off the OpenAPI toolchain (A.0-2) and reviews the auth package (CODEOWNERS); evidence: spec with 41 operations over the full 03-lld §2 surface, `.spectral.yaml`, `CHANGELOG.md`, committed `openapi-typescript` types with a drift check; `@gateway/auth` hmac / api-key (pinned order 1–5) / problems / idempotency; catalog + scopes added to `@gateway/shared`; the CI `api-contract` job is real (Spectral → codegen drift → oasdiff → changelog) so every job in `ci-gates-complete` is now a real check. Evidence: 43 auth + 25 contract + 52 shared tests green; `gate.sh origin/main` PASS locally; breaking-change proof (removed endpoint + new required field ⇒ exit 1, additive ⇒ 0); 6 checker tests; `pnpm audit` clean after moving Spectral to a digest-pinned image. Postman collection deferred to the docs-site task.)*
- [ ] **P1.T7.S2** — **HMAC golden vectors from 03-lld §1.4** (the worked example whose values verify) committed as CI fixtures validating both sign and verify paths (DESIGN II.2.2; III.4 L1). Plus the **OpenAPI contract-test rig**: golden request/response pairs validated both ways against `openapi.yaml` (III.4 L1; 03 §55 evidence class), seeded with the first endpoints. *(built 2026-10-13; graph-03 review 2026-10-14 found and fixed gate and auth defects; status AWAITING_HUMAN until the operator signs off the OpenAPI toolchain (A.0-2) and reviews the auth package (CODEOWNERS); evidence: `packages/auth/fixtures/hmac-vectors.json` carries both §1.4 examples verbatim; `hmac.spec.ts` reproduces the body hash, canonical string and signature (sign path) and verifies the published signature while rejecting a flipped digit, a wrong secret and a changed body (verify path). `packages/api-contract/golden/` seeds createPayment (201 pending, 201 created-no-rail, 409 idempotency_conflict verbatim from §4.3, and a NEGATIVE pair that must be rejected), getPayment (the two §6.6 objects verbatim), listPayments (the §4.1 cursor) and simulatePayment (P-11); `contract.spec.ts` validates request bodies and response bodies against the spec with ajv 2020-12 and asserts every closed enum equals `@gateway/shared`. Replay against a spun-up `api` attaches when `backend/api` gains handlers (P2).)*
- [ ] **P1.T8.S1** — Seed `chains` + `assets` + `chain_policy` from a reviewed catalog file in `packages/config`: canonical USDT/USDC contracts + decimals per chain and testnet equivalents — **GD-10 bites here (O2)**: operator confirms the list; decimals live only in `assets` (02-lld §1.2); tolerances/dust/value-tier in `chain_policy` (P-07, CR-16). *Owner: B+D; status `blocked(O2)` until confirmed.* *(GD-10 RULED 2026-10-15: the operator confirmed `docs/ASSET_CATALOG.md`; O2 no longer blocks. The AVG token is out of launch scope, GD-82.)* *(built 2026-10-15 as migration 007, generated from `packages/config/src/catalog.ts`; status AWAITING_HUMAN (named review, RULES.md §6.10). Operator rulings: data migration, dust ≈ $0.01, explorer check now and `chain-adapter` check after P1.T9 (GD-83). Evidence: explorer cross-check 17/18 tokens (Amoy USDC unverified), 14/14 chain ids; `db-gate.sh` PASS (7 up; 95 migration DB tests (3 lifecycle tests now in the gate's fresh-schema step 4, after CI's file order showed 007's Down meeting test ledger rows) incl. the catalog equal to `@gateway/config` field by field; 34 ledger DB tests); 140 DB-free migrations tests (95 rule mutations), 21 config tests (15 planted catalog defects); an independent verifier found no wrong address or decimals, and its 2 MEDIUM / 2 LOW findings are fixed (007 frozen, data rows from 007 only, POL dust 10¹⁷, quoted numbers refused, a whole-table catalog step 4 in the gate).)*
- [ ] **P1.T9.S1** — RPC vendor contracts — **GD-05 bites here (O1)**: two managed vendors per chain signed (incl. a demonstrated-BSC-coverage pair; TRON pair TronGrid/TronStack-class, ⚠ `gettransactioninfobyblocknum` compat); dev keys for the 7 testnets in Secrets Manager; `packages/config` vendor-pool config shape. *Owner: operator/procurement + B + A; blocks P2 exit.*

**Acceptance criteria.** CI fully blocking on a deliberately-bad PR (secret, unbalanced posting, breaking spec change each rejected); migrations 001–004 apply + rollback-in-expand cleanly on compose PG16; P1.T6.S2 and P1.T7.S2 suites green; idempotency-store replay test green (same key + same fingerprint ⇒ stored response + `Idempotency-Replayed`, different fingerprint ⇒ 409 — the **DoD 5 API half**, DESIGN II.2.4); `turbo run build/test/lint` green across the workspace; state-machine transition table (legal/illegal per charter §2.7) property-tested in `packages/shared`.

**Evidence expected (03 §55).** CI run links (L1 + six gates), node-pg-migrate output, posting-rule test output vs the trigger, golden-vector fixture results, Terraform plan for the signer subnet.

**Exit gate.** All above green; GD-58 (signer fee-cap semantics — absolute `chain_policy` value vs `fee_cap_ratio_bps`) resolved or explicitly defaulted before P2.T1 implements the guard. No human gate. *(2026-10-15: GD-58 RULED — absolute caps in the signer's own reviewed config. Exit audit: `docs/PHASE1_EXIT_AUDIT.md`, AWAITING_HUMAN; new blocker GD-84, required status checks unavailable on this repo's GitHub plan.)*

**Rollback/notes.** Everything here is pre-money; rollback = revert PRs. Migrations are forward-only in shared envs from the moment sandbox exists (04-lld §7.4).

---

## 4. Phase 2 — Chain spine on testnets

**Objective.** The pinned spine `S → W → CFM` (DESIGN III.1): signer v1, address service + pools, EVM watchers (two testnets first, then all six), TRON watcher on Nile, and the confirmator — proving `created → confirmed` end-to-end on testnets. TRON detection lands here; TRON *sweeping* is Phase 3 — a documented interpretation of III.1-5 ("TRON last within the chain spine"): the constraint's operative content — the energy manager, the novel piece, lands only after EVM sweeps prove the pipeline — is preserved by P3.T5 depending on P3.T2–T3; detection-only TRON in late P2 matches III.2 Q2's own listing (watcher-tron alongside the remaining EVM watchers) and moves no money.

**Owner hats / graphs.** B (chain, 02-lld) = Engineer 1 lane; E pairs on signer policy (III.5 four-eyes). Graphs: 05 blockchain-ingestion, 06 confirmation-finality (deposit side), blockchain-verifier node (03 §8) as the independent verifier (04-catalog §2.5/§2.6).

**Entry criteria.** P1.T1–T8 done; O1/O2 closed (vendor keys + asset catalog real). **Seam ruling (P2 review, 2026-10-07, adjudicating §13 item 1):** the minimal payment-create slice stays owned by **P3.T1.S1** — no duplicate task, 03-lld §2.1 has one owner. It starts on the parallel E2 lane **once P2.T1 lands** (III.1 note 2: `A1` parallelizes only after `S`) and is an entry criterion of **P2.T7.S1 only** — the spine tasks P2.T1–T6 never wait on it.

**Tasks.**

- [ ] **P2.T1.S1** — `backend/signer` v1: envelope-encrypted master seed under KMS, mlock'd in-process decrypt, HD planes `m/44'/60'` + `m/44'/195'`; **sandbox seed ceremony executed + documented** per 02-lld §9.3 (production ceremony is P6.T7); frozen 4-op API `DeriveAddress/SignSweep/SignPayout/SignGasTopup` (02-lld §9.1) — no export, no sign-blob, ever (§9.6; charter §2.6). *Owner: B+E paired.*
- [ ] **P2.T1.S2** — Policy guards §9.5 at the signature boundary (a-1 from re-derives, a-3 destination = live registered binding, (b) gas-topup to our deposit addresses only, (c) payout allowlist/approval_ref, (d) derive only on pool refill) + **refusal-code enum (P-06)** with paging on refusal; guard-table tests incl. every refusal code (III.4 L1).
- [ ] **P2.T1.S3** — mTLS CN allowlist (§9.4), append-only hash-chained `signing_audit` (§9.10), nonce contract + `chain_nonces.max_observed_pending` (§9.9, P-05), sign idempotency `sweep_id:leg:attempt` returning byte-identical bytes (§9.7; DoD 5); own deploy pipeline to the no-egress subnet; **never agent-reachable** (A.3-R2, NFR-11).
- [ ] **P2.T2.S1** — Address service (module in `api` per DESIGN II.1.4): per-plane Postgres index sequences (gaps allowed, I-7), pre-derived pool ~200 unassigned per plane (CR-18), binding/expiry/reuse policy (charter §2.3; 02-lld §5.3), watch-set lifecycle + sync protocol with watchers — pub/sub deltas + 60 s full reconcile (CR-19; 02-lld §2.7/§5.4). *Owner: B.*
- [ ] **P2.T3.S1** — `packages/chain-adapter`: the **frozen `ChainAdapter` interface** (02-lld §1.2), viem implementation, RPC pool with health-scored failover + vendor-divergence guard (02-lld §1.3); per-vendor `eth_getLogs` chunk constants measured and configured (GD-06 ⚠). *Owner: B.*
- [ ] **P2.T4.S1** — `backend/watcher-evm` on **two testnets first** (Base Sepolia + Sepolia per DESIGN III.2 Q1): cursor semantics `finalized ≤ safe ≤ last_scanned ≤ head` (02-lld §2.3), ranged Transfer-topic scans with local membership re-check + native full-tx scan + balance backstop → **manual-match, heuristics never move money** (DESIGN II.1.2), frozen dedupe keys (02-lld §2.5), chain-event schema v1 (§2.6), events + cursor advance in ONE Postgres tx, `chain.events.{chain_id}` queues (CR-08) with P-03 job ids, **no per-tx EVM finality events** — finality via `cursor_advanced` (P-04). *Owner: B.*
- [ ] **P2.T4.S2** — Backfill/catch-up mode (02-lld §2.4) + crash recovery resume-from-cursor (replays die on dedupe keys, I-8); then roll out the **remaining four EVM testnet deployments by config** (one codebase, NFR-10).
- [ ] **P2.T5.S1** — `backend/watcher-tron` on Nile: head loop (provisional) + solidified loop (final basis = ≤ solidified AND depth ≥ 19), per-block TRC-20 log fetch + native TransferContract, TVM↔base58 conversion, reverted-transfer exclusion via tx result, per-tx `transfer_finality_update` events (02-lld §3; 03 §44 TRON rows). *Owner: B (TRON lane).*
- [ ] **P2.T6.S1** — `backend/confirmator`: config-driven per-chain policy table (02-lld §4.1 incl. tag fallbacks ⚠ GD-07 and ≥$50k value-tier via `chain_policy`), provisional-vs-final first-class (`confirming (n/N)`), CAS transitions under the CR-11 writer map, amount policy CR-16 (under 50 bps / over `max(100 bps, dust_floor)`; multi-tx accumulation to `expires_at + 15 min`), branch states `underpaid`/`overpaid`. *Owner: B.*
- [ ] **P2.T6.S2** — Reorg handling: ring-buffer parent-hash checks, allowed reverts **exactly** `detected → pending` and `confirming → detected|pending`, tombstone + re-credit under new keys, R9 ledger compensation, catastrophic freeze on fork-below-finalized/vendor divergence (02-lld §4.4; I-3, I-18-class); manual-match flow (§4.6); chain-sim ring-buffer fork fixtures in CI (III.4 L1).
- [ ] **P2.T7.S1** — Testnet E2E detection run: a payment runs `created → pending → detected → confirming → confirmed` on **2 EVM testnets** with `events` + `webhook_outbox` rows written (the Q1 exit, DESIGN III.2 verbatim); then detection green on **all 7 testnets**. Harness in `tests/testnet-e2e/` (the III.4 L2 lane — nightly + pre-release cadence from here, 01-stack S6). *Entry: P3.T1.S1 minimal create slice live in sandbox (seam ruling above).* *Owner: B + QA.*

**Acceptance criteria.** Charter §2.7 **state legality** property suite green (every legal/illegal transition + CAS idempotency under double delivery); signer guard tables green incl. refusal codes (P-06); I-3/I-7/I-8/I-10 each have a test or monitor stub; blockchain-verifier node (03 §8) re-confirms a sampled credit from the **second** vendor and reproduces the amount classification independently; dedupe/job-id replay tests prove exactly-once effect (DESIGN II.1.8).

**Evidence expected.** CI L1 runs; testnet run artifacts (payment rows, `events`/`webhook_outbox` rows, cursor history); signer audit rows incl. a forced refusal; fork-fixture results; second-vendor cross-check transcript.

**Exit gate.** Q1 exit criterion met + all-7 detection; **no human gate** (testnet development — 03 §11). GD-05/GD-10 must be closed (they block this exit).

**Rollback/notes.** Policies are config — revert by config change; code by normal deploy; **no data rewrite ever** — mis-states correct via compensating entries + manual-match (03 §11 rollback plan).

---

## 5. Phase 3 — Money movement

**Objective.** Money moves: the public payment-creation surface with locked quotes, then the sweep spine `CFM → SW → TR` — EVM direct sweeps with gas fronting, the `sweeps.finality` seam making `confirmator` the sole `settled` writer, TRON energy management, and the single-send payout lane for overpay refunds. Exit = `created → settled` on all 7 testnets.

**Owner hats / graphs.** B (sweeper/gas/energy/TRON — E1 lane); C (payments API/pricing — E2 lane, starts during P2 per III.1 note 2); D (postings/metering). Graphs: 04 payment-creation, 11 SWEEP (sole owner of failed-sweep mechanics), 06 (settled write on `final` only), 10 refund-MVP, 14 treasury-ops (04-catalog §2.4/§2.11/§2.6/§2.10/§2.14).

**Entry criteria.** P2.T6 confirmator live on testnets; P1.T6 posting library green; destination rows exist in sandbox form (full lifecycle UI is P5.T2 — mainnet sweeps additionally gated on it, DESIGN III.1-3).

**Tasks.**

- [ ] **P3.T1.S1** — `backend/api` payments resource (03-lld §2.1; DESIGN II.2.3–II.2.5): `POST /v1/payments` with scope `write:payments` (CR-10), validation against the chain/asset matrix (CR-21), billing-enforcement read path stub (04-lld §4.5; Rule 4 boundaries), rail resolution, address bind from the pool, **ONE Postgres tx: payment row + events + webhook_outbox** (DESIGN II.3.2); cancel → `expired` with `expiry_reason: "canceled"` (else `window_elapsed`); GET/list with cursor pagination. *Owner: C. (Minimal create slice — create + address bind + state read — lands early on the E2 lane once P2.T1 is done, as the entry criterion of P2.T7.S1; seam ruling in Phase 2 entry criteria.)*
- [ ] **P3.T1.S2** — `backend/pricing` v1: cached feed reads, ~60 s staleness ceiling ⚠, quote TTL 15 min default (GD-23), quote block `{fiat_amount, crypto_amount, asset_decimals, rate, quote_expires_at}` **locked at select and persisted — a record, never a calculator** (DESIGN II.2.3; checkout-side lock/refresh UX II.2.6); `GET /v1/rates` non-binding preview. **GD-59 bites (O8):** sandbox runs on a stub; live quotes need the vendor. *Owner: C; `blocked(O8)` for live quotes only.*
- [ ] **P3.T1.S3** — `payment_links` + `invoices` resources (03-lld §2.2–2.3) with their ID prefixes and expiry semantics (checkout rendering is P4.T3).
- [ ] **P3.T2.S1** — `backend/sweeper` (EVM): job created at `confirmed`, BullMQ id `swp:{sweep_id}` (P-03), **destination snapshot taken at job creation**, `sw_*` state machine with CAS on `sweeps.state` (02-lld §6.1–6.2), gas-then-collect: `SignGasTopup` (guard b) → top-up confirm → `SignSweep` (guard a: live binding == snapshot == to) → broadcast → self-poll `getTxStatus` (**watchers never watch payout addresses**), bump ×1.25 ≤3, 5-attempt cap → `sw_failed_operator` parking (never auto-abandon; RB-03). *Owner: B.*
- [ ] **P3.T2.S2** — Thresholds/dust/ETH batching window (02-lld §6.4; GD-18 defaults 4/day + p35), `sw_deferred` max 24 h — **the dwell SLO outranks gas thrift** (02-lld §6.2 note 5); crash recovery re-polls before any re-send (§6.7; 02 §39).
- [ ] **P3.T3.S1** — The **`sweeps.finality` seam (P-01, frozen)**: sweeper emits `{status: final|failed}` + the `gas_cost` DTO; `confirmator` consumes as **sole `settled` writer** — one Postgres tx: `settled` + `payment.completed` event/outbox + postings R2/R2b/R3a/R3b via the shared library + `settled_at`; **metering Lua post-commit** (04-lld §4.2–4.3; CR-11). On `failed`: confirmator does **nothing** — payment stays pre-settled; all retry/`sw_failed_operator` mechanics belong to the sweeper/graph 11 alone (senior ruling, 04-catalog §2.6/§2.11). *Owner: B+D paired.*
- [ ] **P3.T4.S1** — Gas management (in `backend/sweeper`, metrics via `packages/observability`): per-chain operator gas wallets, float math `sweeps/day × avg_gas × 2.0 × 3d` with runway alerts <1.5 d warn/<0.5 d page (02-lld §7.1–7.2), gas re-billing hook at execution — **re-billed ≤ spent (I-12)**, USD-priced at spend (CR-09; GD-29 persistence detail). *Owner: B.*
- [ ] **P3.T5.S1** — TRON: `energy_provisioning` state inserted `confirmed → sweeping`; energy manager (02-lld §8): JIT DelegateResource at estEnergy ×1.3, **120 s timeout → burn fallback**, undelegate after sweep, TRON rebuild-not-bump on expiry (§9.8), stake sizing + burn ceiling per GD-20; weekly constant recalibration job (GD-11 ⚠). *Depends: P3.T2–T3 green — EVM sweeps prove the pipeline before the energy manager (III.1-5).* *Owner: B (TRON lane).*
- [ ] **P3.T6.S1** — `backend/payout` single-send lane (MVP): overpaid surplus return via `SignPayout` guard (c) (address-book or `approval_ref`; amount ≤ approval), payout machine `created → approved → queued → signed → broadcast → confirming → confirmed|failed`, `payout.*` events; `POST /v1/payments/{id}/resolve` `accept_partial|write_off` for underpaid (03-lld §2.1; 02 §1 refund stance — **no refund state machine; principal refunds manual/out-of-band**). *Owner: C+B.*
- [ ] **P3.T7.S1** — Money-movement E2E: `created → settled` on **all 7 testnets** incl. `energy_provisioning` and an **exercised burn-fallback** (DoD 1 testnet half); `sweep_dwell_seconds` histogram instrumented per chain and measured against the NFR-5 table for the first time (DESIGN III.2 Q2-exit). *Owner: B + QA.*

**Acceptance criteria.** Signer invariants **I-1, I-2, I-5, I-6, I-9, I-11, I-12** each have a passing test or live monitor (02-lld §11.1); a red-team `SignSweep` to an unregistered destination **fails and pages** (DoD 4 rehearsal); replayed `SignSweep` returns byte-identical bytes without burning a nonce (DoD 5); R2/R2b/R3a/R3b postings balanced + idempotent under redelivery; `settled` written only by `confirmator` (CR-11 writer-map test); payout cannot double-send (per-item `client_reference` + sign idempotency, INV11).

**Evidence expected.** 7-chain lifecycle harness artifacts (incl. TRON delegation + forced burn); signer audit chain for a sampled sweep (audit ↔ broadcast ↔ finality ↔ postings, 04-catalog §2.11 verify); dwell histograms; refusal-page alert test; ledger groups per `txn_group_id`.

**Exit gate.** All-7 `settled` E2E green (this is the chain half of the DESIGN III.2 Q2 exit; the alpha decision itself is Phase 6). No human gate on per-sweep execution — **deliberately**: the human-controlled policy is the signer guards + destination lifecycle, not per-tx clicks (04-catalog §2.11 gate ruling).

**Rollback/notes.** `sw_failed_operator` parks funds on platform-controlled addresses — ops queue, never terminal; no history rewrite; gas-float exhaustion degrades to `sw_deferred` with payments safe at `confirmed` (02-lld §11.4).

---

## 6. Phase 4 — Integrator surface

**Objective.** Everything an integrator touches: webhook delivery on the pinned contract, the events reconciliation backstop, hosted checkout, the public sandbox (which **is** the permanent staging surface, NFR-12), and the docs site. Events have been accumulating in the outbox since Phase 2 — delivery becomes real here, retroactively deliverable (DESIGN III.1-4).

**Owner hats / graphs.** C (API/checkout/webhooks — E2 lane); E on CSP/SSRF. Graphs: 07 webhook, 22 checkout-e2e, 13 api-key-security (verification sweep) (04-catalog §2.7/§2.18/§2.13).

**Entry criteria.** P1.T5 outbox schema; P3.T1 payments API live; GD-04 (O5) needed for docs-site domain/branding — content work proceeds, publication blocks on it.

**Tasks.**

- [ ] **P4.T1.S1** — `backend/webhook-dispatcher`: outbox claim `FOR UPDATE SKIP LOCKED` → `webhooks.deliver` (Redis is accelerator only — Redis loss loses no webhooks), POST stored bytes, 10 s timeout, HTTPS-only, 3xx = failure, **SSRF guard** (DNS resolve + RFC1918/metadata reject + resolved-IP pinning ⚠), retry ladder 1m/5m/30m/2h/6h/24h + jitter → DLQ ≈3 d (90 d retention, CR-15), per-endpoint serialization as internal courtesy — **no ordering promise (CR-14)** (DESIGN II.3.3; 03-lld §6). *Owner: C.*
- [ ] **P4.T1.S2** — Contract mechanics verbatim (charter §2.9): HMAC-SHA256 over raw body per-endpoint `whsec_`, headers `Webhook-Id` (= `evt_` ULID, stable across retries, CR-02) / `Webhook-Timestamp` / `Webhook-Signature: v1=<hex>` with space-separated dual values during rotation (CR-13), ±5 min tolerance; secret rotation dual-validity 24 h (03-lld §6.7).
- [ ] **P4.T2.S1** — `GET /v1/events` in `backend/api` (exact delivered envelope bytes — the merchant reconciliation backstop, DESIGN II.2.3) + dashboard-facing redelivery hooks (byte-identical envelope, fresh timestamp/signature; 03-lld §6.5). *Owner: C.*
- [ ] **P4.T3.S1** — `frontend/checkout` (pay.<domain>, 03-lld §5): session contract F6, routes, rail picker, quote lock/countdown/refresh on same address, **SSE with polling fallback ≤5 s** (charter §2.15), **locally rendered QR** (T Avoid), payer projection whitelist (no `metadata`/`app_id`/ledger data), under/overpay UX (top-up on same address; success-with-notice + refund-address capture), "payment seen" ≠ paid; single "Confirmed — finishing up" over `confirmed/energy_provisioning/sweeping` (DESIGN II.2.6). *Owner: C (+frontend-design, Q2 adopt).*
- [ ] **P4.T3.S2** — Checkout hardening: strict CSP, `frame-ancestors 'none'` (GD-51 MVP), no third-party origins/analytics, zero bundle secrets (gate 4 enforces), Lighthouse a11y ≥95 in CI (02 §37).
- [ ] **P4.T4.S1** — Sandbox public: same `/v1` surface under `pk_test_` routed to the 7 testnets (NFR-12); **simulate endpoint** `POST /v1/test/payments/{id}/simulate` driving all five scenarios (P-11) + **signature-debug endpoint** (P-10); faucet/simulator docs pages; sandbox parity suite in CI (every endpoint + every event type under `pk_test_` — DoD 7). *Owner: C.*
- [ ] **P4.T5.S1** — Docs site + OpenAPI publishing (DESIGN II.6.3): spec → Spectral/breaking-change CI → docs site (vendor ⚠, blocked on GD-04/O5) + Postman collection with signing pre-request + typed TS client, deployed from the same PRs; launch content: quickstart (<10 min first test payment), signing guide (03-lld §1.4 worked example verbatim), webhook guide + verifier snippets, error-catalog URLs resolving, under/overpayment guide, changelog with RSS (spec-diff ⇒ changelog-diff CI-enforced) — together with P4.T4's faucet/simulator pages this is the **DoD 17** content set. *Owner: C; publication `blocked(O5)` until branding/domain.*

**Acceptance criteria.** **Webhook golden vector (DESIGN II.3.4 computed example) verifies from Node AND PHP in CI**; redelivery byte-identical; DLQ + redeliver-range exercised; SSRF guard proven against RFC1918/metadata/redirect fixtures (all DoD 6); sandbox parity suite green + simulate drives all five scenarios (DoD 7); Playwright checkout lane live via simulate — **never a driven wallet** — incl. the QR-decode tamper tripwire (decoded QR == shown address == API address; 04-catalog §2.18); checkout never implies success before backend verification (02 §37); the `tests/testnet-e2e/` harness gains its **signature-verifying, `Webhook-Id`-deduping webhook consumer** (the III.4 L2 lane definition / 01-stack S6 — delivery now exists to consume).

**Evidence expected.** CI fixture outputs (Node+PHP verifier), `webhook_deliveries` attempt logs + DLQ/redelivery transcript, Playwright run artifacts, Lighthouse report, parity-suite run, published docs URL.

**Exit gate.** DoD 6 + DoD 7 evidence recorded; **DoD 17** docs live (or publication consciously parked on O5 with the gap logged — DoD 17 then stays open on the tracker and must close before the P7.T3 S10 walk). No human gate.

---

## 7. Phase 5 — Merchant platform

**Objective.** The merchant-facing platform and the staff console: auth/TOTP/step-up, the crown-jewel payout-destination lifecycle, RBAC + audit, apps/keys/webhooks UI, KYB with the live-key hard gate, billing (engine + collection + dunning), and admin v1 trimmed to support + treasury (P-13d). RBAC/audit plumbing is pulled into Q2 per P-13d; KYB/billing/admin mature into Q3.

**Owner hats / graphs.** E (auth/RBAC/step-up/admin, 05-lld) + C (dashboard surfaces) + D (billing) — E2-led lane. Graphs: 12 merchant-onboarding, 13 api-key-security, 08 ledger (billing postings) (04-catalog §2.12/§2.13/§2.8).

**Entry criteria.** P1 identity schema; P4.T1 dispatcher (for webhook-endpoint UI + redelivery); O9 (GD-03 IDV vendor) procured in Q2 for the KYB go-live; O10 (plan values) needed before billing numbers freeze.

**Tasks.**

- [ ] **P5.T1.S1** — `frontend/dashboard` auth per 05-lld §3.1–3.2: signup → email verify → **versioned ToS/Privacy/AUP acceptance** (signup refuses without published docs) → mandatory TOTP (locally rendered QR, 10 hashed recovery codes) → **sandbox unlocked immediately** (`pk_test_` before KYB); session contract §3.4 (HttpOnly/SameSite, rotate at login+elevation, mass revoke); login throttles per-IP/per-account. *Owner: E+C.*
- [ ] **P5.T1.S2** — Step-up "sudo mode" (05-lld §3.5): 10-min elevated window, enforced in middleware on the exact §3.5 deny-by-default list — destination add/replace/disable, webhook-secret reveal/rotate, API-key create, member-role change/removal/ownership transfer, data export, 2FA/password/email changes, org security-policy changes (DoD 12 half).
- [ ] **P5.T2.S1** — **Payout-destination lifecycle — the crown-jewel control; BLOCKS Phase 6 alpha** (DESIGN III.1-3): Settings screen per 05-lld §5.3 — step-up add, **24 h activation cooldown** with first-binding exception, all-admin notice, **7-day undo** (session revoke + risk hold + dual-control release), first-use notice, **zero public-API surface**, signer guard a-3 reads the live binding (CR-06; DESIGN II.5.4). *Owner: E, paired (III.5 shared surface).*
- [ ] **P5.T3.S1** — RBAC + audit plumbing (Q2 pull-in, P-13d): `can()` middleware over the frozen 24-row × 5-role matrix, deny-by-default (05-lld §4); audit events in-transaction on every mutating route per the §7.2 taxonomy; hash-chain + verification job (§7.3); API-key scopes mapped to the same action space — **no scope reaches destinations/team/KYB/exports/org security** (§4.3; RULES 11). *Owner: E.*
- [ ] **P5.T4.S1** — Apps / API keys / webhook-endpoints UI (03-lld §2.5/§2.5a/§2.6): key pair create with one-time secret display, envelope-encrypted `secret_enc` (CR-03 — not a hash), scopes immutable, 24 h rotation overlap, 60 s revocation cache ceiling with `key.revoked` pub/sub; endpoint CRUD + secret rotation + redelivery UI (consumes P4.T2). *Owner: C.*
- [ ] **P5.T5.S1** — KYB flow (05-lld §3.1; **GD-03 bites — O9**): IDV vendor integration (PII stays at vendor ⚠), statuses `pending/approved/rejected/needs-info`, vendor webhook signature-verified; **`pk_live_` issuance hard-gated server-side on `kyb = approved`, including staff paths** (overrides = dual-control status changes). *Owner: E; `blocked(O9)` until vendor contract.*
- [ ] **P5.T6.S1** — `backend/billing` engine (04-lld §4): Redis counter keys §4.1, **atomic check-and-increment Lua** §4.3 called post-commit from the settle tx (metering unit = one settled inbound payment — charter §2.12, nothing else ever counts), durable `usage_rollups` §4.4 (hourly whole-day idempotent recompute), enforcement read path at creation §4.5 with the P-02 three-way `billing_suspended/daily_limit_reached/account_suspended`; plans/subscriptions DDL §2.6; **plan catalog numbers = O10** (engine ships with placeholder config). *Owner: D.*
- [ ] **P5.T6.S2** — Collection + dunning: Stripe (signature-verified inbound webhooks) + **per-invoice stablecoin addresses — never a pooled custodial balance** (charter §2.12), fee invoices, dunning state machine §4.7 → suspension; **enforcement 402s flag-OFF until two weeks of clean reconciliation (a)–(d)** (DESIGN III.1-6); **Rule 4 test: a suspended merchant's in-flight payments still confirm, sweep, settle** (04-lld §4.7 rule 4; DoD 9).
- [ ] **P5.T7.S1** — `frontend/admin` v1 (separate origin, SSO + hardware keys, 05-lld §6.1; **trimmed to support + treasury screens, P-13d** — risk queues are Phase 8): merchant/payment search, webhook ops + redelivery, sweeps/settlement view, per-chain status, treasury/gas floats; staff identity `staff_users`/`staff_sessions` (`sta_`/`sts_`, P-08). *Owner: E.*
- [ ] **P5.T7.S2** — **Consented view-as** (granted or ticket-bound, banner-disclosed both sides, read-only, secrets/KYB masked, `admin.view_as.*` audited — 05-lld §6.3) + **dual control** (`dual_control_requests`, initiator ≠ approver server-enforced CHECK, `params_hash`, 24 h TTL — §6.4) on treasury ops, suspensions, KYB overrides, risk-hold release, destination-lock removal. This is the 03 §53 **G8** mechanism (emergency financial operations) — live with `admin` v1, as §53 requires.

**Acceptance criteria (wired to DoD numbers).** DoD 10: live-key issuance impossible pre-approval via API, dashboard, **and** staff path (three-way fail-closed test, 04-catalog §2.12). DoD 11: cooldown + first-binding exception + undo (revoke + risk hold + dual-control release) exercised end-to-end. DoD 12: deny-by-default sweep across all 24×5 cells; step-up list enforced in middleware. DoD 13: every mutating route emits its taxonomy event in-transaction + hash-chain job green. DoD 9: Rule 4 verified. Key-abuse sweep per 04-catalog §2.13 (wrong merchant → `not_found`; revoked ≤60 s; wrong scope → `permission_denied` + `required_scope`).

**Evidence expected.** Playwright crown-jewel runs (destination change with step-up/cooldown/undo, apps/keys, webhook redelivery — 01-stack S7 scope), RBAC sweep output, audit coverage report + chain verification, Rule-4 test transcript, dual-control request rows, KYB fail-closed test.

**Exit gate.** DoD 9/10/11/12/13 individually evidenced. Human-gate mechanics (G7 class: KYB overrides, production migrations) become **live** from here. P5.T2 done is a named precondition of the Phase 6 alpha gate.

---

## 8. Phase 6 — Hardening & alpha

**Objective.** Prove the system against its own invariants: reconciliation running daily, observability/SLOs/status page live, drills passed, load proven, internal security audit done, the Woo reference plugin built, runbooks walked — then the **S9 alpha gate** and a design-partner mainnet alpha with small amounts, accumulating the 30-day dwell and 14-day zero-drift evidence GA needs.

**Owner hats / graphs.** E (drills/observability/audit) + B (invariant monitors, chain drills) + D (reconciliation) + QA (evidence); operator/leadership/counsel at the gate. Graphs: 09 reconciliation, 26 investigation, 17 application-security-audit, 18 incident-response, 21 performance, 28/29 drift (04-catalog §2.9/§2.19/§2.15/§2.16/§2.22/§2.24).

**Entry criteria.** P3 settled path on all 7 testnets; **P5.T2 destination lifecycle live** (III.1-3); O6 (counsel engaged since Q1) and O7 (GD-56) decisions in flight — O6 bites at T8; **O7 bites first at T7** (the seed-DR/KMS posture is an input to the production-ceremony design) and again at T8.

**Tasks.**

- [ ] **P6.T1.S1** — Reconciliation in production shape (04-lld §3.5): queries **(a)** AR vs dashboard, **(b)** `gas_wallet:{chain}` ledger vs **live on-chain balance** ± in-flight (direct RPC reads — never the event pipeline, 04-catalog §5.3 independence), **(c)** exactly one R2 overage per over-N settled payment, **(d)** `usage_rollups` vs `payments` recount — daily in `billing.rollup`, alert on any non-zero; meter-drift alarm; manual-match ops queue live; zero-drift day counter feeding DoD 8. *Owner: D.*
- [ ] **P6.T2.S1** — Observability/SLOs/alerts (05-lld §8): metric set live incl. `sweep_dwell_seconds` (THE custody-SLO histogram), `watcher_lag_blocks`, signer refusals (pages), webhook delivery %, DLQ size, meter drift, gas-runway days; W3C traces across HTTP **and queue hops**, 100% sampling on money paths; **CI-tested log-redaction deny-list**; SEV1/2/3 ladder per §8.3; status page components driven by real monitors; **on-call pager live** (P-13a, due since Q2-exit). *Owner: E.*
- [ ] **P6.T3.S1** — Drill program (III.4 L3; `tests/drills/`): **reorg drill** on an EVM testnet — forced `confirming → detected` rollback, tombstone + re-credit, nothing ≥ `confirmed` reverted (DoD 3); **RDS failover** with no-double-sweep + RPO ≤5 min / RTO ≤1 h evidence (RB-09; DoD 15); Redis flush + requeue sweep ≤10 min; RPC vendor kill + failover + gap re-scan (RB-01); signer outage fail-closed (RB-04); webhook blackhole → DLQ → bulk redelivery (RB-07); **SEV1 game day** paging path (DoD 14). *Owner: E+B.*
- [ ] **P6.T3.S2** — Runbooks RB-01…RB-10 written in **full text** from the 05-lld §9 skeletons and each walked once, tabletop or live (DoD 20). Risk-process/SAR content needs the named MLRO owner — **O11/GD-55** (operator track Q2; non-blocking for code, blocking for that runbook text).
- [ ] **P6.T4.S1** — Load/perf: k6 run against a production-shaped stage proving NFR-1 (10k payments/day sustained, 10× burst headroom) and NFR-2 (20 rps burst at the latency floor) (DoD 21; 01-stack A.1 k6 pin). *Owner: QA+A.*
- [ ] **P6.T5.S1** — Security-audit graph 17 full run (fan-out over assets A1–A12 + AI-plane rows; Independent Refuter per high finding; 04-catalog §2.15); **invariant coverage check: I-1…I-12 each has a monitor or test** + policy-refusal alert wired + the formal **red-team sign-to-unregistered-destination attempt fails and pages** (DoD 4). *Owner: E + paired engineer.*
- [ ] **P6.T6.S1** — WooCommerce plugin (`integrations/woocommerce/`, 03-lld §8): PHP ≥8.1/WP ≥6.4/Woo ≥8.x ⚠ floors, HPOS + Blocks/classic, zero runtime Composer deps, order-state mapping §8.5 (`process_refund()` returns the explanatory error — no refund rail), own CI lane running against **sandbox** (dogfooding, DESIGN III.1 note 3); WP.org submission prep — **slug blocked on GD-41/GD-04 (O5)** (DoD 24). *Owner: C.*
- [ ] **P6.T7.S1** — Production readiness for alpha: **production seed ceremony executed + documented** (02-lld §9.3) — `blocked(O7)` until the GD-56 posture is decided: the seed-DR/KMS-outage answer (KMS-durability-only vs multi-region replication vs sharded offline backup) shapes what the ceremony produces, so deciding it afterwards risks a re-ceremony; the ceremony then **completes before T8** so GD-56 timing holds (production ceremony done before alpha). Plus **KMS restore drill passed** (DoD 22); per-chain mainnet gas floats funded with low-balance alerts live (DoD 23); mainnet watcher/confirmator/sweeper config activated for the 7 mainnets; custody-disclosure page + ToS/Privacy/AUP **drafts** complete (P-13b — publication is Phase 7). *Owner: B+E+operator.*
- [ ] **P6.T8.S1** — **ALPHA GATE (S9) — status `AWAITING_HUMAN`:** GD-56 seed-DR/KMS-outage posture closed with leadership + B sign-off (**O7 — blocks alpha**) + **counsel's explicit written OK for small-amount mainnet alpha under the disclosed-custody posture (GD-01 partial, P-13c — O6)** + dwell SLO measured vs NFR-5. Then: design-partner mainnet alpha, small amounts. *Owner: operator + counsel + leadership + B (01-stack B.3 S9).*
- [ ] **P6.T8.S2** — **30-day soak + the DoD-1 mainnet half:** `created → settled` proven end-to-end on **all 7 mainnets** during alpha, incl. TRON `energy_provisioning` and an **exercised burn-fallback on mainnet** (DoD 1 — its testnet half closed at P3.T7); dwell within the NFR-5 table for 30 consecutive alpha days (deferred-lane + gas-spike exceptions logged and published as designed — DoD 2) and **14 consecutive zero-drift days under alpha load** (DoD 8); billing enforcement 402s may flip ON after the two clean weeks (III.1-6), with the Rule-4 test re-run under alpha load at the flip (DoD 9 re-verification).

**Acceptance criteria.** DoD **1 (mainnet half, accumulating through alpha)**, 2, 3, 4, 8 (accumulating), 14, 15, 20, 21, 22, 23 each evidenced; recon queries (a)–(d) zero-drift alerting proven on an injected drift fixture; graph-17 report with sev-highs remediated or accepted by named owner.

**Evidence expected.** Drill logs with timings, k6 report, dwell histograms per chain vs NFR-5, zero-drift day ledger, game-day paging transcript, ceremony + KMS-restore records, red-team refusal page, status-page history.

**Exit gate.** S9 passed and the soak windows complete (or completing with a dated forecast). **Rollback:** alpha rollback = freeze mainnet sweeps (payments park at `confirmed`, funds safe on deposit addresses), revert to testnet-only config; no ledger rewrite ever.

---

## 9. Phase 7 — GA

**Objective.** Close the loop: external pen test, the full DoD-25 walk, legal surface published, **GD-01 full counsel sign-off**, GA launch through the production gate, and post-deploy verification.

**Owner hats / graphs.** Operator (sign-off) + all hats (evidence); E on pen-test remediation (money paths with B per III.5). Graphs: 17 (pen-test consumption), **24+25 deploy + post-deploy verify** (merged, 04-catalog §2.23); the release gate itself is pipeline stages S9–S11 — deliberately *not* a separate graph (04-catalog §1 row 23).

**Entry criteria.** P6 soak evidence complete; pen test executed on schedule (booked in Q2 per P-13a — operator track). **De-serialization note (P2 review):** execution may overlap the P6 soak window once the internal audit (P6.T5) has run and the surface is frozen, so P7's critical path is **remediation**, not the test itself — III.2 pins only "booked Q2, run pre-GA".

**Tasks.**

- [ ] **P7.T1.S1** — External pen test run (scope incl. money paths, auth, admin, webhooks) + remediation of all sev-high+ findings; bundle scan + log-redaction tests green on the final build (DoD 19). *Owner: E+B.*
- [ ] **P7.T2.S1** — Legal/publication: ToS/Privacy/AUP + custody-disclosure page **published and acceptance-versioned** before the first external merchant (DESIGN III.2 Q3), DMARC ramped to `p=reject`, `security.txt` live (DoD 18); vendor DPAs collected — IDV, email, RPC, Stripe (DoD 25). *Owner: operator + counsel + E.*
- [ ] **P7.T2.S2** — **GD-01 full jurisdiction/licensing counsel sign-off obtained — GA blocks without it** (DoD 18; G6 sequence, 03 §53). Status `AWAITING_HUMAN`.
- [ ] **P7.T3.S1** — **DoD-25 full checklist walk (S10):** every DESIGN III.3 item 1–25 checked with an evidence reference, or consciously deferred with named sign-off (only item 24 WP.org carries that option); recorded in `docs/IMPLEMENTATION_PLAN.md`. *Owner: QA + operator (Release Engineer hat custody).*
- [ ] **P7.T4.S1** — GA launch (S11): GH Actions OIDC → ECS Fargate canary, health checks, expand/contract migration posture, rollback armed; smoke: API, checkout, webhook path, detection per chain. *Owner: E+A.*
- [ ] **P7.T5.S1** — Post-deploy verification (graph 24+25): monitors/traces green, **reconciliation pass (a)–(d) as the financial smoke** — deployment success does not imply financial-path correctness (04-catalog §2.23), release report in the 03 §71 11-field format; GA retro + Phase-8 intake queue opened. *Owner: E+D.*

**Acceptance criteria.** DoD 1–25 all green/signed; GD-01 + GD-56 sign-offs on file; canary + rollback rehearsed; post-deploy recon zero-drift.

**Evidence expected.** Pen-test report + remediation diffs, DoD walk table with per-item refs, counsel letters (GD-01 partial + full), deploy logs, post-deploy recon output, release report.

**Exit gate.** **S10 production gate** (DoD-25 + GD-01 + GD-56) → S11 deploy → post-deploy green. **Rollback:** canary rollback per the S11 deploy lane (01-stack B.3; deployment baseline charter §2.14); a failed financial smoke = incident (graph 18), never a quiet retry.

---

## 10. Phase 8 — Phase-2 backlog (designed, not scheduled)

**Objective.** The architecture-level-designed shelf (charter §1 phase-2; dashed everywhere). **Nothing here is scheduled**; each item enters work only through graph 01/02 intake with its GD/ADR gate. Listed so the tracker owns the whole horizon.

**Owner hats.** Per item below; operator prioritizes post-GA. No entry criteria beyond GA + the per-item gate.

- [ ] **P8.T1** — Batch payouts + maker-checker: `/v1/payouts` + `payout_batches` public surface (03-lld §2.4), payout batch lane (02-lld §10) — **adds a caller, not an interface** (SignPayout frozen); funding model = GD-54. *B+C+D.*
- [ ] **P8.T2** — POS mode of checkout (03-lld §5.11; locales/offline queueing GD-25; embedding GD-51). *C.*
- [ ] **P8.T3** — Shopify app (03-lld §9; DESIGN II.6.2; eligibility GD-42) — **partner application submitted during Q3** per DESIGN III.1-8 (operator track), build phase-2. *C.*
- [ ] **P8.T4** — Merchant-xpub watch-only tier — the true non-custodial option (02-lld §5.5; `confirmed → settled` short-circuit, I-1 exemption; TRON xpub = GD-09). *B.*
- [ ] **P8.T5** — Address-screening vendor at `confirmator` (DESIGN III.2 Q4). *B+E.*
- [ ] **P8.T6** — `payment-gateway-mcp` (03 §49): PRODUCTION_READ class, tools 1:1 with admin screens, derived-balance semantics; needs its own GD row + A.0-2 gate. *E.*
- [ ] **P8.T7** — Contracts shelf (dormant): graphs 15/16, OpenZeppelin/Foundry/Slither/ToB, `.claude/rules/smart-contracts.md` — reactivated **only** via a new ADR referencing GD-12, with mandatory external human audit before any mainnet deployment (04-catalog §3; 02 §32). *B+E; G4 gate.*
- [ ] **P8.T8** — Residuals register: admin risk queues (P-13d deferral), read replica/partitioning on demand (GD-36), `treasury_withdrawal` signer kind (GD-17), destination lock + emergency cooldown override (GD-14/GD-15), additional chains by config, multi-region DR (GD-53), SDKs beyond TS (GD-40), endpoint auto-disable (GD-38), nonce-cache hardening (GD-39).

---

## 11. Parallel operator track (runs alongside all phases)

The twelve operator items, verbatim from senior-review §6 (the graph-OS wave added zero and retired none), with the phase that **blocks** without each. These live in `docs/DECISION_LOG.md` post-bootstrap; surface O7 in **every** phase report until closed (02 §12).

| # | Item | Owner | Deadline | Blocks |
|---|---|---|---|---|
| O1 | **GD-05** RPC vendor pair per chain (verify Alchemy BSC coverage; BSC pair from demonstrated-coverage vendors) | Operator/procurement + B + A | Q1 | **P2 exit** (Q1 exit) — P1.T9 |
| O2 | **GD-10** canonical USDT/USDC contracts + decimals incl. testnets | Operator confirms; B + D seed | Q1 | **P2.T7 testnet E2E** — P1.T8 |
| O3 | "Claude Security" identity (built-in default) | Operator | Q1 wk 1–2 | P0.T2 only; default stands on silence |
| O4 | crypto-payments skill identity (default: not installed; C5 subordinate-or-reject) | Operator / E research | Q1 wk 2 | P0.T2 only |
| O5 | **GD-04** brand/domain/email provider, single DMARC from day one | Operator | Q1 start (P-13a) | **P4.T5** docs publication; **P6.T6** plugin slug (GD-41) |
| O6 | **GD-01** jurisdiction/licensing; counsel engaged from Q1 | Operator + counsel | Partial OK by Q2-exit; full by GA | **P6.T8 alpha** (partial, P-13c); **P7.T2 GA** (full, DoD 18) |
| O7 | **GD-56** seed-DR & KMS regional-outage posture | Leadership + B (operator convenes) | Before first mainnet alpha — **in practice before P6.T7** (ceremony-design input) | **P6.T7 production ceremony** + **P6.T8 alpha** — hard block |
| O8 | **GD-59** price-feed vendor | Operator/procurement + C | Q2 (first live quotes) | **P3.T1.S2 live quotes** (sandbox stubs until then) |
| O9 | **GD-03** IDV/KYB vendor | Operator/procurement + E | Procure Q2 → Q3 go-live (P-13a) | **P5.T5 KYB** / live-key path (DoD 10 build) |
| O10 | Pricing/plan catalog values (names, prices, N/day, ceiling, bps) | Operator/product | Q3 billing build | **P5.T6** number freeze (engine proceeds on placeholders) |
| O11 | **GD-55** MLRO / SAR-filing owner named | Operator (+counsel) | Q2 | Non-blocking for code; blocks the P6 risk-process runbook content |
| O12 | Product knobs GD-21/23/25/28 (resolution windows; quote TTL/payment window; locales; billing-invoice chains) | Operator/product + C/D | Q2–Q3 | Nothing hard — pinned defaults apply until overridden (P3/P4/P5) |

Also calendar-anchored in this track (P-13a/III.1-9): on-call pager live by Q2-exit (consumed P6.T2); pen test **booked** during Q2 (executed P7.T1); Shopify partner application submitted during Q3 (P8.T3 note).

---

## 12. Appendix A — Milestone ↔ phase mapping (M0–M18, 03 §10 namespace)

Reconciles the graph-OS roadmap labels to these phases. Deviation rows mark where this plan deliberately departs from the paste's milestone reading — each deviation is the design's own ruling, not this file's (03 §10 corrections; 02 §42 P7).

| OS-M (03 §10) | Phase(s) here | Note / deliberate deviation |
|---|---|---|
| M0 Foundation | **P1** | Incl. schema + **ledger core + posting library** — see M9 |
| M1 Identity | P1 (HMAC/key auth substrate) + **P5.T1** (merchant login/TOTP) | Split per 03 §10 (merchant login rides M2/Q2) |
| M2 Merchant system | **P5** (T1–T5) | KYB in Q3; RBAC plumbing pulled to Q2 (P-13d) |
| M3 API keys | P1.T7 (mechanics) + **P5.T4** (UI/lifecycle) | "Not a separate milestone" (03 §10) — split P1/P5 here |
| M4 Assets/networks | **P1.T8** | GD-10 blocks testnet E2E |
| M5 Payment creation | **P3.T1** (+ P4.T3 checkout) | API lane parallel with P2 (III.1 note 2) |
| M6 Blockchain ingestion | **P2.T3–T5** | TRON first-class, last in spine |
| M7 Confirmation engine | **P2.T6** | Gate example per 03 §11 |
| M8 Webhooks | **P4.T1–T2** | Outbox rows written from P2 (III.1-4) — delivery retroactive |
| M9 Ledger | **P1.T5–T6** | **Deviation (design-ruled): ledger lives in Foundations**, not mid-roadmap (DESIGN III.1-1; 03 §10 correction) |
| M10 Reconciliation | **P6.T1** (matures from P5-era rollups) | 14-day zero-drift gates GA (DoD 8) |
| M11 Refunds | **P3.T6** (+ P4.T3 refund-address capture) | **Deviation (design-ruled): no refund state machine** — overpaid-resolution + single-send payout; principal refunds manual/out-of-band (02 §1/§4) |
| M12 Settlement | **P3.T2–T5** | **Deviation (design-ruled): settlement = per-payment direct sweep in Phase 3 core**, not a late batch milestone — no windows, no merchant balance, no fee deduction (charter §2.1/§2.12; CR-11/P-01; 03 §10 correction) |
| M13 Admin | **P5.T7** | Trimmed to support + treasury (P-13d); risk queues → P8 |
| M14 Observability | Continuous from P1 (`packages/observability`); completed **P6.T2** | Not a late phase; pager by Q2-exit (P-13a) |
| M15 Security hardening | P5.T3 (plumbing) + **P6.T5** + P7.T1 | Pen test booked Q2, run pre-GA |
| M16 Staging | **P4.T4** (+ P6.T4 load stage) | **Deviation (design-ruled): the permanent testnet sandbox IS staging** (NFR-12) — an MVP feature, not a pre-launch phase |
| M17 Production ready | **P7.T3** | DoD 1–25, every item checked or signed off |
| HUMAN APPROVAL | **P6.T8 + P7.T2.S2/T3** | Not one box — the dated sequence GD-56 → counsel partial OK → soak evidence → DoD-25 → GD-01 full (03 §53 G6) |
| M18 Mainnet launch | **P7.T4–T5** | Alpha precedes it at Q2-exit with small amounts; GA plan month 9 (estimate late 6–9) |

---

## 13. Open items — adjudicated by P2 (Principal Architect) review, 2026-10-07

Each item keeps P1's original question; the binding ruling is appended and has been applied in the body above.

1. **Phase 2/3 seam (payment creation).** The Q1 exit ("created → confirmed … with events + outbox rows") needs a create path, but the pinned decomposition places the payments API in Phase 3. Resolved per DESIGN III.1 note 2: P3.T1.S1's minimal slice runs on the parallel E2 lane *during* Phase 2 and is an entry criterion of P2.T7. Confirm (alternative: a "minimal create" subtask inside Phase 2, duplicating ownership of 03-lld §2.1). **Ruling: Engineer-2-lane minimal slice CONFIRMED, duplicate task REJECTED** — but the slice gates **P2.T7.S1 only**, never Phase-2 entry (as originally written it contradicted III.1 note 2, which starts `A1` only after `S` lands). P2 entry criteria, P2.T7.S1 and P3.T1.S1 now all state the same thing.
2. **Overlapping swim-lanes.** Confirm this matches III.1/III.5 and that "Depends on" is sufficient ordering authority. **Ruling: CONFIRMED** — matches III.1 note 2/III.5 exactly; §0 Parallelism now states that "Depends on" gates named tasks + exits, not parallel-lane starts.
3. **Seed-ceremony split.** **Ruling: split CONFIRMED** — 02-lld §9.3 is written "Generate (ceremony, **per environment**)" and 02 §12 pins separate prod/sandbox master seeds, so sandbox-at-P2 / production-at-P6.T7 is design-supported. **Added ordering:** GD-56 (O7) must close **before** the production ceremony executes (the DR posture shapes the ceremony); T7 completes before T8, so the production ceremony finishes before alpha — GD-56 timing holds.
4. **Destination lifecycle ordering.** **Ruling: entry-criterion enforcement CONFIRMED, no renumbering** — P5.T2 sits early in the E2 lane which runs parallel to P3/P4; renumbering would break the M-mapping for zero ordering gain. III.1-3 is enforced three ways: P3 entry (mainnet sweeps gated), P6 entry, P6.T8 precondition.
5. **Billing-enforcement flag.** **Ruling: flag-OFF CONFIRMED as the P5-exit shipped state** — III.1-6 verbatim requires two clean recon weeks before `hard_limit`/dunning suspension is enabled *for anyone*; the flip lives in P6.T8.S2, which now also names the DoD-9 re-run under alpha load (making P1's "again under alpha" claim true in the task body).
6. **Shopify partner application.** **Ruling: operator-track placement CONFIRMED** — a calendar submission with no build dependency belongs in §11's calendar-anchored list (where it is), not as a P6/P7 engineering task.
7. **Pen-test placement.** **Ruling: split CONFIRMED (booking Q2 operator track / internal graph-17 P6.T5 / external execution + remediation P7.T1)**, with one de-risking addition: execution may overlap the P6 soak once P6.T5 has run and the surface is frozen, so GA serializes behind *remediation* only (DoD 19 intact; III.2 pins only "booked Q2, run pre-GA"). Applied in P7 entry criteria.
8. **Durations + agent-acceleration flag.** **Ruling: CONFIRMED** — the critical-path sum (P1 4–6 + P2 6–10 overlapping P1 tail + P3 6–8 + P6 7–10 + P7 3–5 ≈ 25–35 wks) sits inside III.2's envelope (GA late month 6–9, month 9 commitment); the acceleration note correctly refuses to compress calendar-bound items and promises no calendar gain. Seed `IMPLEMENTATION_PLAN.md` with these ranges unchanged.
9. **Phase-7 graph citation.** **Ruling: merged-graph citation CONFIRMED CORRECT** — 04-catalog §1 rows 24/25 are "MERGED (24+25)" into §2.23, and row 23 (release-gate) is merged into the 01-stack Part B pipeline; citing a separate graph 25 would be the error.
10. **Phase-0 granularity.** **Ruling: compact granularity CONFIRMED** — every T1–T18 names its artifact, content authority and source section (the executor re-reads sources for *content*, by the summarize-and-point design, never for *what to do*); the one defect was T7.S1's "30 rows" claim (step 7 authors the 21-doc P4-order set; the other 9 rows belong to their owning steps) — fixed in place. No file-level subtasks for the docs tree: they would fork the §19 table.

---

## 14. Review log — P2 (Principal Architect), 2026-10-07

**Verdict: APPROVED-WITH-EDITS.** The decomposition, phase ordering, gate placement and citation discipline are sound; 17 defects were found and fixed in place (28 surgical edits), one design-side defect is recorded for the orchestrator, and all ten §13 open items are adjudicated with rulings applied in the body. The file is now the plan of record.

### 14.1 Findings table

| # | Location | Finding | Severity | Action |
|---|---|---|---|---|
| F1 | P2 entry criteria | Minimal-create slice stated as a **Phase-2 entry criterion** — contradicts III.1 note 2 (`A1` starts only after `S` lands) and makes Phase-2 start depend on a Phase-3 task | High | Re-scoped: gates **P2.T7.S1 only**; P2 entry, P2.T7.S1 and P3.T1.S1 aligned |
| F2 | P6.T8.S2 / acceptance | **DoD-1 mainnet half** (settled E2E on all 7 mainnets incl. mainnet burn-fallback) placed in no phase — only the testnet half (P3.T7) existed | High | Added to P6.T8.S2, P6 acceptance, overview row 6 |
| F3 | P6.T7.S1 / P6 entry / §11 O7 | Production seed ceremony not ordered after the **GD-56 decision** — the DR posture (KMS-only vs replication vs sharded backup) is a ceremony-design input; deciding after executing risks a re-ceremony | High | `blocked(O7)` on T7; O7 "bites first at T7"; O7 deadline annotated; ceremony-before-T8 made explicit |
| F4 | Phase 4 exit/tasks | **DoD-17** (docs live) never cited; exit allowed parking docs on O5 without naming the GA-blocking item it defers | Medium | DoD 17 named in P4.T5.S1 and the exit gate, with explicit carry-forward to the P7.T3 S10 walk |
| F5 | P5.T6.S2 | Wrong citation for Rule 4: **04-lld §4.6 is timezone policy; Rule 4 is §4.7** | Medium | Citation fixed |
| F6 | P1.T7.S2 / P1 acceptance | III.4 L1 **OpenAPI contract tests** (golden request/response both ways) and the **DoD-5 API half** (replayed create ⇒ stored response) built/evidenced nowhere | Medium | Both added |
| F7 | P2.T7.S1 / P4 acceptance | III.4 **L2 lane incomplete**: nightly + pre-release cadence unstated; the signature-verifying, `Webhook-Id`-deduping harness consumer (S6/§72) never tasked | Medium | Cadence pinned at P2.T7; consumer added at P4 acceptance |
| F8 | P2 objective / P3.T5.S1 | III.1-5 "TRON last within the spine" vs TRON detection in P2 — interpretation implicit; the operative dependency (energy manager after EVM sweeps) not expressed as a task dependency | Medium | Interpretation documented in P2 objective; P3.T5 now depends on P3.T2–T3 |
| F9 | §0 M-namespace note | Claimed the bootstrap draft's M0–M15 is reconciled in Appendix A — it is reconciled by 02 §42 P7; Appendix A reconciles 03 §10's M0–M18 | Low | Wording fixed |
| F10 | P0.T7.S1 | "Author the full §19 tree (30 rows)" over-claims step 7 (it authors the 21-doc P4-order set; 9 rows belong to steps 1/2/8–12/14/17/18) | Low | Scoped; 30-row completeness restated as a phase-end condition |
| F11 | P3.T1.S2 | Quote block + "record, never a calculator" cited to DESIGN II.2.6; they live in **II.2.3** (II.2.6 owns checkout lock/refresh UX) | Low | Citation fixed |
| F12 | P3.T4.S1, P4.T2.S1 | Executability: no §72 package/path named | Low | `services/sweeper` + `packages/observability`; `apps/api` added |
| F13 | P5.T1.S2 | "The exact list" followed by a **partial** enumeration of the 05-lld §3.5 step-up list (missed 2FA/password/email, org security policy) | Low | Full enumeration restored |
| F14 | P5.T7.S2 | 03 §53 **G8** gate is implemented here but never named | Low | Named (live with `admin` v1) |
| F15 | P6.T3.S2 | §11 says O11/GD-55 blocks the risk-process runbook content, but Phase 6 never referenced O11 | Low | Cross-reference added |
| F16 | P7 entry | Pen-test execution fully serialized behind soak completion — avoidable GA-schedule risk | Low | Execution may overlap the soak post-P6.T5; remediation stays the P7 critical path (DoD 19 intact) |
| F17 | P7 rollback | "Canary rollback per charter §2.14" — §2.14 is the AWS baseline and does not define canary; the S11 lane does | Low | Re-pointed to 01-stack B.3 S11 (+ §2.14 baseline) |
| F18 | *(design-side — NOT edited here)* `docs/design/bootstrap/03-graph-os-core.md` §43, INV16 row | Same miscitation as F5 at the source: INV16 cites "Rule 4; 04-lld §4.6" — correct is **§4.7** | Low | **For the orchestrator**: fix in the design package (PHASES.md may not edit the design package; correction of record carried in `docs/INITIAL_AUDIT.md` §7) |

### 14.2 The ten rulings (one line each; full text in §13)

1. **Seam:** E2-lane minimal slice CONFIRMED, duplicate Phase-2 task REJECTED; slice gates P2.T7.S1 only, starts after P2.T1 (III.1 note 2).
2. **Swim-lanes:** CONFIRMED; "Depends on" now explicitly gates tasks/exits, not parallel-lane starts.
3. **Ceremony split:** CONFIRMED (02-lld §9.3 is per-environment; 02 §12 separate seeds); GD-56 must close **before** the production ceremony; T7→T8 order satisfies GD-56's before-alpha timing.
4. **Destination lifecycle:** entry-criterion enforcement CONFIRMED; no renumbering.
5. **Billing 402s:** flag-OFF at P5 exit CONFIRMED (III.1-6 verbatim); DoD-9 re-run at the P6 flip added.
6. **Shopify application:** operator-track calendar item CONFIRMED; not a P6/P7 task.
7. **Pen test:** booking/internal/external split CONFIRMED; execution may overlap the P6 soak so GA serializes behind remediation only.
8. **Durations:** CONFIRMED inside the III.2 envelope (critical path ≈25–35 wks; GA late month 6–9, month-9 commitment); acceleration note correctly promises no calendar compression.
9. **Merged graph:** 04-catalog §2.23 (24+25 merged; row 23 merged into the Part B pipeline) CONFIRMED CORRECT.
10. **Phase-0 granularity:** compact form CONFIRMED; only the T7 row-count claim was wrong (fixed); no file-level docs subtasks (they would fork the §19 table).

### 14.3 Coverage results

- **DoD III.3 (counted: 25 items).** After edits, every item 1–25 appears in some phase's tasks/acceptance/exit: 1 → P3.T7 (testnet) + P6.T8.S2 (mainnet); 2 → P6.T8.S2; 3 → P6.T3.S1; 4 → P3 acceptance + P6.T5; 5 → P1 acceptance (API half) + P2.T1.S3/P3 acceptance (signer half); 6/7 → P4; 8 → P1.T6.S2 + P6.T1 + P6.T8.S2; 9 → P5.T6.S2 + P6.T8.S2; 10 → P5.T5; 11 → P5.T2; 12 → P5.T1.S2/T3; 13 → P5.T3; 14 → P6.T2/T3; 15 → P6.T3; 16 → P1.T4; 17 → P4.T4/T5 + exit; 18 → P7.T2; 19 → P7.T1; 20 → P6.T3.S2; 21 → P6.T4; 22/23 → P6.T7; 24 → P6.T6; 25 → P7.T2.S1. P1's report was right that 1 and 17 were the gaps — **DoD-1 = the 7×7 settled-E2E proof (its mainnet half was unplaced), DoD-17 = docs-live (content existed, number never cited)** — both now closed.
- **III.4 test lanes (4).** L1 unit/integration: P1.T4/T6.S2/T7.S2 (+ new OpenAPI rig) + P2.T1.S2/T6.S2; L2 testnet e2e: P2.T7 harness (nightly + pre-release) + P3.T7 + P4 webhook consumer + P6.T6 Woo CI; L3 chaos/ops drills: P6.T3; L4 load/perf: P6.T4. **All four lanes are built by named tasks.**
- **03 §74 bootstrap checklist.** P0 acceptance quotes the adapted completion rule verbatim; the genuinely-new rows map to P0.T2/T3/T5–T6/T9–T16/T18 and the pre-satisfied document rows to T7's transcription with evidence pointers. **Phase 0 satisfies §74 as written.**
- **III.1 ordering constraints 1–9.** All nine verified post-edit: 1 (ledger in Foundations), 2 (spec-first substrate P1.T7), 3 (destination lifecycle gates mainnet sweeps + alpha), 4 (outbox from P1/P2, delivery retroactive P4), 5 (documented interpretation + P3.T5 dependency), 6 (402 flag discipline), 7 (counsel from Q1), 8 (Shopify Q3 submission), 9 (procurement-ahead O-track). **No violations.**
- **Gates.** Alpha gate S9 = GD-56 + GD-01-partial + dwell-vs-NFR-5 at P6.T8 (correct boundary, Q2-exit per III.2); GA gate S10 = DoD-25 walk + GD-01 full (+ GD-56 on file) at P7 (correct); G1/G2/G5 recorded at P0.T11, G3 = O7 at P6, G4 dormant at P8.T7, G6 sequence = P6.T8 + P7.T2/T3 (Appendix A row), G7 named at P5 exit, G8 now named at P5.T7.S2. Operator items O1–O12 match senior-review §6 owners/deadlines/blocks exactly, and every blocking O-item appears in its victim phase's entry/exit/tasks (O7 now also at P6.T7; O11 now referenced at P6.T3.S2).
- **Scope creep / re-opened decisions: none found.** No task contradicts a charter pin; every P8 item carries its GD/ADR gate; nothing phase-2 is scheduled before GA; "no refund state machine", "no pooled balance", "no per-sweep human gate", "sole `settled` writer" and the frozen interfaces are all stated on the correct side of the line.

### 14.4 Citation spot-check results

~30 citations verified against sources. **Wrong/loose and fixed (4):** Rule-4 §4.6→§4.7 (F5); quote block II.2.6→II.2.3 (F11); Appendix-A namespace claim (F9); canary-per-§2.14 → S11 lane (F17). **Design-side defect recorded (1):** 03-core §43 INV16 carries the same §4.6 miscite (F18). **Verified correct (sample):** 03-lld §1.4 worked example, §2.1 `resolve` `accept_partial|write_off`, §5.3 F6, §6.5/§6.7, §8.5; 02-lld §2.3/§2.5/§2.6, §4.1/§4.4/§4.6, §5.3/§5.4, §6.1–§6.7a, §7.3 `gas_cost`, §8.1 (120 s burn-fallback), §9.1/§9.3 (per-env ceremony)/§9.5–§9.10, §11.1/§11.4; 04-lld §0 (53-table registry), §2.2–§2.8/§2.11, §3.2–§3.5, §4.1–§4.5/§4.7, §7.4; 05-lld §2.4 (six gates, numbered as tasked), §3.1–§3.5, §5.3, §6.1/§6.3/§6.4, §7.2/§7.3, §8, §9; 04-catalog §1 rows 00/23/24+25, all §2.n graph citations (P1–P7 graph lists), §5.3 independence; 03 §10/§11/§53/§55/§72/§73/§74/§75; 02 §12 (surface-O7 rule)/§19 (30 rows)/§20–§22/§40/§42/§43; 01-stack A.0-2/A.1 research rows/A.3 R1–R8/B.3 S6–S11/B.5 steps 17–18; FIX-PLAN P-01…P-14 (incl. P-02 20-slug catalog, P-06 refusal enum, P-11 five scenarios); DESIGN II.2.3 (codes 8–9 reserved), II.2.4, II.2.7, II.3.4, II.6.3, NFR-5, IV.1 register (59+6), III.2 exit criteria verbatim.

### 14.5 Sign-off

Plan of record for the build — execution may begin at Phase 0 upon operator approval: **YES.**
