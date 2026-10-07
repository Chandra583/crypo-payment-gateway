# AGENT_ROLES.md — Role/agent registry (hats over 2 engineers + operator)

**Sources:** `docs/design/bootstrap/04-graph-catalog-roles.md` §4 (the paste-§46 registry, adapted — authoritative for the role rows), `docs/design/bootstrap/01-stack-and-workflow.md` Part C (org chart) + B.4 (stage-owner table), DESIGN III.5 (team allocation). Summarize-and-point; the package stays authoritative. Authored at P0.T9, 2026-10-07.

**Model (04-catalog §4).** The paste's 30 narrow roles presume a large org. Ours is **roles-as-hats over 2 engineers + an operator**: a *hat* = a design-doc ownership domain, worn by whichever engineer (or Claude role agent) executes the node. The orchestrator spawns role agents per graph node; a role's row says which documents it owns, when it is active, and which graphs use it. One primary responsibility each. **No agent ever outranks a pinned decision** (A.3-R7), and the signer/production plane is never agent-reachable (A.3 R1–R3).

## 1. The seven hats

| Hat | Domain (owning doc) | Worn by (DESIGN III.5) |
|---|---|---|
| A — Architect | 01-hld / DESIGN structure, ADRs | Either engineer; architecture coherence |
| B — Chain | 02-lld (adapter, watchers, confirmator, sweeper, signer, TRON) | Engineer 1 (chain-spine owner) |
| C — API | 03-lld (public API, checkout, webhooks, integrations) | Engineer 2 (surface owner) |
| D — Data-billing | 04-lld (schema, ledger, reconciliation, billing) | Engineer 2; ledger core shared with E1, deliberately |
| E — Security-ops | 05-lld (CI gates, auth/RBAC, admin, observability, runbooks) | Engineer 2 lead; four-eyes with E1 on shared surfaces |
| QA | test strategy III.4; pre-PR checklist; drills evidence | Rotating |
| Operator | product/legal/procurement authority; scope + gates | Human — never an AI agent |

Shared, explicitly paired (III.5): signer policy guards, posting rules, destination lifecycle, anything touching charter pins — the second engineer is the standing adversarial refuter.

## 2. Role registry (04-catalog §4, transcribed — 32 rows)

| Role | Hat | When active | Primary responsibility / graphs that use it |
|---|---|---|---|
| Product Analyst | operator (+A support) | Graph 01; S1 intake | Scope authority; charter §1 owner. Operator decides, agents prepare evidence. |
| Requirements Analyst | A | Graph 01 | FR/NFR phrasing per DESIGN I.2–I.3; GD-row drafting. |
| Principal Architect | A | Graphs 02, 28; S1 | Architecture coherence vs the vendored package; ADR author. |
| Backend Architect | A (+C/D for surfaces) | Graph 02 options analysis | Folded into A — no separate backend domain outside the LLDs. |
| API Designer | C | Graphs 04, 07, 13, 22; S2 API lane | Spec-first OpenAPI (II.2.1); 20-slug error catalog (P-02); webhook contract. |
| Database Architect | D | Graphs 08, 19 | 53-table registry, DDL, partitioning; table names are D's (charter §5.4). |
| Blockchain Architect | B | Graphs 05, 06, 11, 14; S2 chain lane | Chain-adapter, chain-event schema, signer API, nonce contract (frozen interfaces). |
| EVM Specialist | B — EVM lane | Graphs 05/06/11 on EVM; S6 EVM lane | viem + GD-05 vendor pair; Alchemy MCP = dev investigation only. |
| BNB Chain Specialist | **folded into EVM lane** | — | BSC is a ChainKey, not a discipline (same adapter/watcher; II.1.3 policy row). |
| **TRON Specialist** (added — paste gap) | B — TRON lane | Graphs 05/06/11 TRON paths; S6 TRON lane | TronWeb 6, solidified cursors, TVM↔base58, `energy_provisioning`, delegation/burn-fallback, rebuild-not-bump. |
| Smart Contract Engineer | **dormant** | Only on 04-catalog §3 activation | No `.sol` files exist (GD-12). |
| Payment Domain Specialist | all five hats jointly | Graphs 03, 04, 06, 10 | **The design package is the domain authority**, not a person or plugin (PMAP, 01-stack Part C); crypto-payments skill subordinate-or-reject (C5). |
| Ledger Specialist | D | Graph 08; S2 DB lane | R1–R9 + balanced-group trigger + derived-balances-only. |
| Reconciliation Specialist | D (+B chain reads) | Graphs 09, 26 | Queries (a)–(d); three-axis independence (04-catalog §5.3). |
| Webhook Specialist | C | Graph 07 | Outbox + ladder + golden signature vectors; `Webhook-Id` = `evt_` (CR-02). |
| Security Engineer | E | Graphs 13, 17; S3/S4 gates | CI gate set 05-lld §2.4; threat-model upkeep. |
| Threat Modeler | E | Graph 17; per-feature extension | STRIDE per assets A1–A12 + AI-plane rows — extended, never re-created. |
| Smart Contract Security Reviewer | **dormant** | Only on §3 activation | — |
| TypeScript Reviewer | engineering loop (any hat) | S2 type-review stage | tsc + generated OpenAPI types in sync; `/code-review` carries it. |
| Database Reviewer | D + CODEOWNERS human | Graphs 19, 27 | Migrations/ledger paths get a named human reviewer (02 §34). |
| Test Engineer | QA | S2–S3; graph 03 step 8 | III.4 L1 classes: property tests, posting rules, golden vectors, guard tables. |
| Integration Test Engineer | QA | S3 | Webhook/ledger/reconciliation integration classes (02 §27 ∪ III.4). |
| E2E Engineer | QA + C | Graph 22; S6/S7 | Two-lane split: testnet harness (chain truth) + Playwright-via-simulate (UI truth). |
| Performance Engineer | QA + A | Graph 21; pre-GA | k6 lane vs NFR-1/NFR-2 (DoD 21). |
| DevOps Engineer | E | S11; graph 24+25 | Terraform + OIDC pipeline; signer-subnet rules are policy-as-code (A.3-R2). |
| Observability Engineer | E | Continuous from Q1 (P-13a) | Metric names, SLOs, alert ladder, redaction deny-list (II.5.8). |
| QA Engineer | QA | S5, S8 | Pre-PR checklist; drill evidence collection (DoD 2/3/8/14/15). |
| Incident Investigator | E + on-call | Graph 18 | RB-01…RB-10 execution; evidence preservation. |
| Release Engineer | QA + operator | S9–S11; graphs 23(merged)/24+25 | DoD-25 checklist tracking; GD-01/GD-56 gate custody. |
| **Treasury Operator** (added) | operator/staff `treasury` tier | Graph 14; RB-05/RB-06 | **Human role, never an AI agent** (A.3-R2/R3): dual-control initiator/approver for gas floats, TRON stake/unstake, energy pool (CR-17 recast). |
| Independent Verifier | first-class | Every graph's verification node | Never shares context with the worker node (04-catalog §0.3); prefers deterministic evidence over re-reasoning. |
| Adversarial Refuter | first-class | Graphs 02, 17, 27 highs; any high-risk claim | Attacks claims; REFUTED is a recorded result state, never a deleted finding. |

Dormant rows stay listed (04-catalog §4 / open item 10) so a §3 contracts-shelf activation has a turnkey registry.

## 3. Org chart mapping (01-stack Part C — the operator's engineering graph, honored)

Mermaid of the org chart: `docs/design/bootstrap/01-stack-and-workflow.md` Part C (not redrawn — anti-drift). The branch-ownership table, reproduced:

| Branch (paste) | Role / hat (design-doc owner) | Executed by | Governing docs | Delta vs the paste (ruling) |
|---|---|---|---|---|
| ENGINEERING | Feature engineer — any hat picks up the loop | Orchestrator + role agents running the B.5 19-step loop; `/code-review` built-in | 01-stack B.4; 02 §33 | ECC gated, not assumed; the loop runs on built-ins alone |
| BLOCKCHAIN | Chain engineer (02-lld hat) | viem + TronWeb SDKs; Alchemy MCP dev investigation; S6 testnet lanes | 02-lld; DESIGN II.1 | **TRON lane added** (absent from the paste); contract tooling dormant (charter §2.1, GD-12) |
| SECURITY | Security-ops engineer (05-lld hat) | `/security-review` built-in; 05-lld §2.4 CI gates; threat model | 05-lld; RULES.md §4/§10 | "Claude Security" = the built-in (O3 default); ToB-general gated |
| PAYMENT DOMAIN | All five design hats jointly | **The design package itself** — every paste keyword has a pinned owner section (PMAP node) | charter §§2.7–2.13; DESIGN II; 02/03/04-lld | Not a plugin domain (C5); "Refunds" = overpaid-resolution + single-send payout, no refund state machine |
| QA / RELEASE | QA + operator | CI + the DoD-25 production gate (+ GD-01/GD-56); Playwright via simulate | DESIGN III.3/III.4; B.3 S7–S10 | gstack opt-in only; plain git flow pinned; "Production Gate" made concrete |
| FRONTEND | API/dashboard engineers (03 + 05 hats) | Next.js 15 apps; Playwright | DESIGN II.2.6, II.5.4 | UI/UX Pro Max gated, not assumed |

Precedence unchanged: charter → FIX-PLAN → DESIGN → LLDs → RULES.md → any installed skill's advice. This registry assigns ownership; it never overrides a pinned decision.
