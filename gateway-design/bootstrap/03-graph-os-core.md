# 03 — GRAPH ENGINEERING OS, CORE (adapted from the operator's "Graph Engineering Operating System" paste of 2026-10-05)

Author: G1 (Graph Systems Architect), graph wave, 2026-10-05. **Status: binding once senior-reviewed.** Original preserved verbatim at `bootstrap/inputs/graph-os-original.md` (78 sections). This file adapts the **core OS** sections; the reusable graph catalog and the specialist agent registry are adapted in parallel by G2 in `bootstrap/04-graph-catalog-roles.md` — referenced, never duplicated here.

Inputs read: `bootstrap/inputs/graph-os-original.md`; `00-design-charter.md` (binding); `DESIGN.md` Parts 0/I/III/IV + Appendices A/B (+ II.1, II.2.1, II.5 cited subsections); `02-lld-chain.md` §§2, 4, 9, 11; `05-lld-security-dashboard-ops.md` §§2.4, 6; `bootstrap/01-stack-and-workflow.md` ("01-stack" — **authoritative for tooling and the Part C org chart**); `bootstrap/02-project-bootstrap.md` ("02-bootstrap" — **authoritative for root docs, docs tree, rules files, ADRs, phases**); `bootstrap/senior-review.md`; `FIX-PLAN.md`.

> **Amendment log (senior review 2026-10-05, G3 — Part 2).** (1) Open items 1–8 re-titled and resolved item-by-item (end of file): `services/` and `integrations/woocommerce/` ratified; the three cross-file extensions (01-stack A.1 row, 02-bootstrap §19 four rows, §22 `graph.md`+`production.md`) **applied by this review** to the approved files; step-16 merge confirmed at 18 steps; §§50–52 routed to `04-graph-catalog-roles.md` §5 (which wrote the pointer sections — coverage map updated); graph-state-as-rebuildable-context confirmed as written. (2) Stale "04-lld §3.7" citations fixed to the real heading **§3.5** (coverage map ×2, INV8, deviation 24 — G2 open item 4). (3) "`04-graph-catalog-roles.md` §46" citations corrected to "§4 (the paste-§46 registry)" in §58 and step 9 — the file has no §46. (4) §10 gains the M-namespace disambiguation line; step 14 gains the fallback-storage note; §72's vendoring comment updated from "bootstrap pair" to the four-file bootstrap set. No ruling, principle, invariant, or deviation row changed in substance.

**Governing principle.** The graph OS is the **orchestration layer added on top of a finished, reviewed design + governance + stack**. Every "decide / evaluate / do not choose silently" in the paste that our package already decided becomes **DECIDED — with a citation**. Where the paste's defaults conflict with pinned decisions, the design wins and the deviation is recorded (end of file). The paste's own good rules — evidence > confidence, worker/verifier separation, human gates, graph cost discipline — are **kept**. Authority order unchanged (01-stack preamble): charter → FIX-PLAN → DESIGN.md → LLDs → RULES.md (to-be) → registries/this file → any installed skill's advice.

**Coverage map (every original section → where it is handled):**

| Original §§ | Handled in |
|---|---|
| 1–11, 43–45, 47–49, 53–78 | **This file** (original numbering kept below) |
| 12–42 (reusable graph catalog), 46 (agent registry) | `04-graph-catalog-roles.md` (G2) |
| 50 payment state machine, 51 ledger/custody model, 52 reconciliation-as-system | **Already decided by the design package** — adapted as pointer sections in `04-graph-catalog-roles.md` §5 (G2; incl. §50's retained per-state checklist and §52's three-axis independence mechanism), citing 02-bootstrap §4 (charter §2.7 verbatim), §9 (ADR-0002/0004; charter §2.1), §10 (04-lld §3.5). The paste's "analyze/decide first" instruction is satisfied: the analysis happened in the design run; the graph OS consumes, never re-opens. One §52 note kept live: reconciliation must not depend solely on the pipeline that created the state — satisfied by design (recon queries read ledger + chain tables directly; `GET /v1/events` backstop; watcher cursor backfill; 04-lld §3.5) |

---

## 1. GRAPH ENGINEERING MENTAL MODEL — five layers, our concrete contents

The paste's five layers map onto artifacts that exist, most of them finished:

1. **PRODUCT/BUSINESS** — *done, vendored:* `00-design-charter.md` §1 scope pins; DESIGN.md Part I (goals/non-goals, FR table, NFR-1…12 incl. the resolved dwell-SLO table); acceptance criteria = DESIGN III.3 DoD items 1–25; decisions = the GD register (DESIGN IV.1, 59 open + 6 closed) → `docs/DECISION_LOG.md`.
2. **ENGINEERING CONTEXT** — *authored at bootstrap from the package:* `CLAUDE.md`, `RULES.md` (02-bootstrap §§20–21), the 26-row docs tree (02-bootstrap §19, summarize-and-point regime) + the four graph-OS docs added in §58 below, and the **vendored design package at `docs/design/`** — the context layer's anchor.
3. **GRAPH ORCHESTRATION** — *this file + G2's catalog:* master goal graph (§10), milestone gates (§11), node contract (§8), invariant graphs (§§43–45), human gates (§53), governance (§§56–60), plus the reusable workflow shapes (04-graph-catalog-roles.md).
4. **ENGINEERING TOOLING** — *adjudicated, not the paste's list verbatim:* the 01-stack A.1 registry (28 rows) is the sole authority. ECC/gstack/UI-UX Pro Max/crypto-payments/ToB-general are **gated** (research-at-bootstrap, Q1 wk 2); OpenZeppelin/Slither/Foundry/ToB-contract are **dormant** (no contracts in MVP, GD-12); built-ins (`/code-review`, `/security-review`, plugin search, auto-memory) cover four pasted rows outright.
5. **SOFTWARE/INFRASTRUCTURE** — *designed, to be built:* the 13 canonical services + `postgres`/`redis` shared infra (charter §2.5), Postgres 16 + double-entry ledger, BullMQ queues, the §72 repository tree, GitHub Actions + Terraform (charter §2.14). The paste's "Contracts" item in this layer is **absent by design** (GD-12).

Kept verbatim-in-spirit: the graph is the orchestration layer; documentation is context; skills/plugins/MCPs are capability; source code is implementation. Our addition: **the design package is a sixth artifact class — frozen context** — it outranks everything the graph produces (§77).

## 2. NON-NEGOTIABLE PRINCIPLES — 1–24 kept, amended with our specifics

Principles 1–24 are **adopted verbatim-in-spirit** (they already match the design: e.g., #15–17 = server-side ranged detection, never payer hashes, T §6b; #18–19 = append-only ledger + R9 reversals, 04-lld §3; #20 = dedupe keys + idempotency store, DESIGN II.1.8/II.2.4; #22–24 = the S9–S11 gates). Gateway amendments, appended as principles **25–31** (same rank; each already MUST-level elsewhere — this list makes them graph-visible):

25. **No key-export path, ever** — no graph node, agent, tool, or future "recovery feature" may introduce an operation whose response contains key material, derived or master (charter §2.1/§2.6; 02-lld §9.6; T §13 Avoid E5).
26. **Suspension never blocks sweeps** — no graph may wire billing reads into `sweeper`/`confirmator` paths or gate confirmation/sweep/payout-of-received-funds on billing state (Rule 4; 04-lld §4.6; P-02's `billing_suspended` scope).
27. **`settled` is written only by `confirmator`**, in one Postgres transaction triggered by `sweeps.finality` — no graph node, migration, or "fix" writes it from anywhere else (CR-11; P-01).
28. **Metering unit = one settled inbound payment** — nothing else ever counts; any graph touching billing validates against this published definition (charter §2.12; DESIGN II.4.6).
29. **Agents are testnet-only on the key/broadcast plane** — 01-stack A.3 R1–R8 apply to every graph node: testnet keys only (R1), signer/KMS never agent-reachable (R2), no mainnet broadcast ever (R3), no gate-weakening (R4), secrets hygiene (R5), registry-listed tools only (R6), precedence (R7), prompt-injection posture (R8).
30. **Confirmed never reverts** — `confirmed` is entered only at the final per-chain basis; finalized divergence freezes the chain, it never auto-heals (I-3; 02-lld §4.4).
31. **Derived balances only** — no graph may introduce or trust a stored `balance` column; balances are queries over `ledger_entries` (04-lld §3; DESIGN II.4.4).

## 3. SOURCE-OF-TRUTH HIERARCHY — agrees with 02-bootstrap §41

The paste's chain is adopted **with the vendored design package inserted between RULES.md and the domain docs**, exactly as 02-bootstrap §41 pinned:

`CLAUDE.md → RULES.md → docs/design/ (charter supreme, then DESIGN.md, then the LLDs + FIX-PLAN) → docs/PRD.md → docs/ARCHITECTURE.md → domain docs → ADRs → graph workflows → implementation → test/evidence.`

**Statement of agreement:** this file and 02-bootstrap §41 pin the identical hierarchy; the only graph-OS addition is the explicit rank of *graph workflows* — below ADRs, above implementation — which 02-bootstrap's chain implies ("…ADRs → implementation") and this file makes explicit. A workflow definition can therefore never override a domain doc, and an agent's in-graph output can never override a workflow definition. Conflict rules kept verbatim (security > convenience; financial safety > generic convention; decided architecture > assumption; record, never silently resolve — the GD register is the recording mechanism, 02-bootstrap §40).

## 4–6. ROOT DOCUMENTS, DOCS TREE, CLAUDE CODE STRUCTURE — 02-bootstrap is authoritative

**§4 (root docs)** → 02-bootstrap §§20–21 + §42 P3, as written (CLAUDE.md concise, RULES.md 12 sections seeded from the design, `.env.example`/`.gitignore` per P6). Nothing re-created here.

**§5 (docs tree)** → 02-bootstrap §19's 26-row source-mapping table under its binding anti-drift regime (vendored package, summarize-and-point, explicit-supersession headers; senior ruling 4a). The paste's four graph-OS docs that §19 does not yet carry are **added as extension rows** (not forks) — see §58 for their source mappings: `GRAPH_ENGINEERING.md`, `AGENT_ROLES.md`, `VERIFICATION_POLICY.md`, `HUMAN_GATES.md`.

**§6 (Claude Code structure)** — the paste's own conditionality ("when supported by the installed version") is honored *against* its later assertion ("the uploaded specification already requires native workflow storage"). Our rulings:

- **`.claude/workflows/` and `.claude/graph-state/` are RESEARCH-AT-BOOTSTRAP.** The bootstrap session verifies what the installed Claude Code version actually supports (unified sequence step 3, §73) and records the verdict in `docs/CLAUDE_CODE_STACK.md`. If supported: workflow definitions and persistent graph state live there, per the paste. If not: **do not invent a graph runner and do not build a parallel orchestration framework** (paste rule kept verbatim). The fallback execution model is stated explicitly: **this environment's orchestrator + role agents (01-stack Part C org chart) + the Workflow tool where available**, with workflow *specifications* stored as sections of `docs/GRAPH_ENGINEERING.md` and graph *state* stored as the tracked tables/checklists in `docs/IMPLEMENTATION_PLAN.md` + `docs/DECISION_LOG.md`. Execution semantics are identical either way; only the storage substrate differs.
- **`.claude/rules/` list** = 02-bootstrap §22's set (`security.md`, `payments.md`, `blockchain.md`, `database.md`, `api.md`, `testing.md`, `frontend.md`, `git.md`; `smart-contracts.md` omitted — dormant §32) **plus two graph-OS additions: `graph.md`** (graph usage policy: cost rules §57, result states §9, node contract §8, output standard §71, scoped-rule pointers into RULES.md numbers) **and `production.md`** (production restrictions: principles 22–24 + 29, 01-stack A.3 R1–R8 pointers, human-gate list §53). Same one-source-of-truth rule: scoped files reference RULES.md rule numbers, never duplicate prose.

## 7. GRAPH ENGINEERING COMPONENTS — kept

Every graph: Goal, Inputs, Context, Nodes (specialists + verifier), Dependencies, Typed hand-offs, Evidence, Gates, Failure paths, Final artifact — kept verbatim. Our typed hand-offs are **already frozen interfaces**: the chain-event schema (02-lld §2.6), the signer API + refusal enum (02-lld §9.1/P-06), the webhook envelope (DESIGN II.3.4), the `sweeps.finality` payload (P-01), the `gas_cost` DTO (CR-09), the error catalog (P-02). Graph nodes exchange these shapes; they never invent ad-hoc payloads for pinned surfaces (charter §5.1 verbatim-vocabulary rule).

## 8. GRAPH NODE CONTRACT — kept; example rewritten for OUR stack

Contract fields kept verbatim: NODE NAME, ROLE, OBJECTIVE, INPUTS, ALLOWED CONTEXT, TOOLS, OUTPUT, EVIDENCE, ACCEPTANCE CRITERIA, FAILURE STATES, RETRY POLICY, NEXT NODE. "The node must never output simply 'Looks valid.'" — kept, and backed by §71's 11-field output standard.

**Example — rewritten (replaces the paste's Alchemy/BNB-flavored example):**

- **NODE:** `blockchain-verifier`
- **ROLE:** Independent chain verification specialist (verifier side of the worker/verifier split — never the agent that wrote the detection/confirmation code under test).
- **OBJECTIVE:** Verify that a candidate credit actually satisfies the payment's requirements, independently of `watcher-*`/`confirmator` output.
- **INPUTS (frozen shapes):** the payment row (`pay_…`: quoted asset + amount `Q` in base units, `expires_at`, bound `addr_…`, quoted ChainKey); the candidate chain-event(s) per the **02-lld §2.6 schema** (`kind`, `chain`, `family`, `dedupe_key`, `finality_at_emit`, `block{number,hash}`, `tx{hash,log_index,detector}`, `asset{kind,contract,code,decimals}`, `to`, `amount_base_units`, `watch{address_id,payment_id}`); current cursor state (`cursor_advanced` safe/finalized heights — EVM finality is derived from cursors, not per-tx events, P-04); the `chain_policy` row (dust floor, tolerances, high-value tier — P-07).
- **ALLOWED CONTEXT:** `docs/BLOCKCHAIN_SPEC.md`, `docs/PAYMENT_STATE_MACHINE.md`, DESIGN II.1 — nothing merchant-PII-bearing.
- **TOOLS:** read-only calls through the **`chain-adapter`** against the **GD-05 managed RPC vendor pair** (re-fetch receipt/logs on the pinned vendor, cross-check block hash + finality tag on vendor B — the two-vendor rule is the verification mechanic, 02-lld §1.3); testnet faucet/simulator artifacts where applicable. **Alchemy MCP: dev-only investigation cross-check, never the shipped or recorded verification path** (01-stack A.1/C3); block explorers are cross-checks, not truth (02-bootstrap §31).
- **TRON variant:** retrieval via per-block `gettransactioninfobyblocknum` + `Transfer` log decode (topic0 identical to ERC-20, 20-byte TVM ↔ base58 conversion); finality basis = block ≤ solidified **and** depth ≥ 19; no receipt-status concept divergence — reverted TRC-20 transfers must be excluded via the tx result; Tronscan as explorer cross-check only; no TRON MCP is assumed to exist (01-stack C2).
- **OUTPUT:** structured verdict `{result: PASS|FAIL|REFUTED|UNVERIFIABLE|BLOCKED, checks: [...], evidence_refs: [...]}` per §9.
- **EVIDENCE:** receipt status; block number + hash; log index; token contract matched against the `assets` catalog row (**decimals from the `assets` table, never chain-read** — 02-lld §1.2); recipient == watched `addr_`; `amount_base_units` vs `Q` under the CR-16 tolerance math; ChainKey == quoted chain; finality basis reached per the 02-lld §4.1 policy table; vendor identities; dedupe key.
- **ACCEPTANCE CRITERIA:** every §44 checklist item answered; amount classification (paid-in-full / underpaid / overpaid) reproduced independently and equal to `confirmator`'s.
- **FAILURE STATES:** FAIL (permanent: wrong recipient/token/chain, reverted/dropped tx, below dust); UNVERIFIABLE (vendor disagreement on a finalized hash → this is the 02-lld §4.4 **catastrophic freeze** input, never a shrug); BLOCKED (RPC outage both vendors — park, retry per §54); unknown-but-money-shaped observations route to the **manual-match queue** (02-lld §4.6), never guessed.
- **RETRY POLICY:** TRANSIENT per §54; deterministic failures do not retry (DESIGN II.4.7 short-circuit rule).
- **NEXT NODE:** verdict consumer (milestone gate §11 or release lane S6).

## 9. GRAPH RESULT STATES — kept verbatim

`PASS, FAIL, REFUTED, UNVERIFIABLE, BLOCKED, AWAITING_HUMAN` — adopted unchanged, used consistently in every node output, milestone gate, and bootstrap report. Kept rules: never convert UNVERIFIABLE into PASS; never convert UNKNOWN into FAIL without evidence. Our bindings: UNVERIFIABLE on money paths maps to *hold state + alert + explicit resolution* (DESIGN I.4 principle 8); UNKNOWN financial outcomes route to reconciliation/manual-match (02-bootstrap §39); AWAITING_HUMAN maps to the §53 gates and the 05-lld dual-control rows.

## 10 + 69. MASTER GOAL GRAPH — M0–M18 RECONCILED with DESIGN Part III (authoritative)

One persistent long-horizon goal graph: **"Build and productionize Gateway V1"** — kept. The graph decomposes approved objectives only; it never invents product scope (kept; scope authority = charter §1/DESIGN I.1, new scope = GD register + operator). The paste's M0–M18 chain is retained **as audit labels**; the authoritative plan is **DESIGN Part III** (spine III.1, quarters III.2, DoD III.3). 02-bootstrap §42 P7 already maps the bootstrap draft's M0–M15; the table below **extends that mapping to this paste's M18 shape** — P7 remains the phase-execution table; this is the graph-OS roadmap view of the same facts, and the two must not drift (any change edits both). **Label hygiene (senior review 2026-10-05):** three M-namespaces exist and must never be conflated — the paste's M0–M18 (this table), the bootstrap draft's M0–M15 (P7's table, *different* assignments: its M3 is payment creation, this table's M3 is API keys), and DESIGN III.2's M1–M9, which are **months**. Execution authority is always DESIGN Part III; any cross-reference to an "M" number names its namespace.

| Paste milestone | Lands in (DESIGN Part III, authoritative) | Corrections / notes |
|---|---|---|
| M0 FOUNDATION | Q1 Foundations: monorepo, Terraform, CI/CD gates blocking day one, **schema + ledger core + posting library** | **Ledger is IN Foundations** (III.1 constraint 1) — see M9 |
| M1 IDENTITY | Q1 `api` skeleton: key-pair + HMAC auth, idempotency store, OpenAPI pipeline; merchant login/TOTP rides M2 (Q2) | |
| M2 MERCHANT SYSTEM | Q2 `dashboard` core (onboarding, apps/keys, destination mgmt); Q3 KYB/IDV; RBAC plumbing pulled to Q2 (P-13d) | |
| M3 API KEYS | Inside the Q1 `api` skeleton (scopes per CR-10; one-time-shown secrets, CR-03) — not a separate milestone | |
| M4 ASSETS/NETWORKS | Q1 `chains`/`assets` catalog seed; **GD-10 (canonical contracts + decimals) blocks testnet E2E** | |
| M5 PAYMENT CREATION | Q1 `api` + `pricing`; Q2 `checkout` (links, invoices, SSE, local QR) | |
| M6 BLOCKCHAIN INGESTION | Q1 `chain-adapter` + first two `watcher-evm`; Q2 remaining four EVM + `watcher-tron` + energy manager | TRON is first-class, last within the spine (III.1 note 5) |
| M7 CONFIRMATION ENGINE | Q1 `confirmator` (policy table, provisional/final, reorg handling) | Gate example below |
| M8 WEBHOOKS | Q2 `webhook-dispatcher` + ladder + DLQ; outbox rows written from Q1 (III.1 constraint 4) | |
| M9 LEDGER | **Already in M0** — every later component writes through it; R3a/R3b atomic from the first sweep | **Correction:** the paste's mid-graph `(M9 ∥ M10)` placement is wrong for us (III.1 constraint 1) |
| M10 RECONCILIATION | Q2–Q3: rollups + daily reconciliations (a)–(d); 14-day zero-drift gates GA (DoD 8) | Parallel-with-ledger reading survives only as "recon matures after ledger exists" |
| M11 REFUNDS | **Overpaid-resolution sub-flow + single-send `payout` lane** (Q2 checkout capture + payout single sends); `resolve` endpoint for underpaid; principal refunds manual/out-of-band | **Correction:** no refund state machine exists (02-bootstrap §1/§4; DESIGN I.6 note 7; senior ruling 4d) |
| M12 SETTLEMENT | **Not a late milestone.** Per-payment **direct sweep IS the core payment path**: `sweeper` lands in Q2 immediately after `confirmator` in the spine (III.1 `CFM → SW`); `settled` is a per-payment transition written by `confirmator` on `sweeps.finality` | **Correction:** the paste's late-milestone "Settlement" is custodial-batch thinking (settlement windows, batches, merchant balances). Charter §2.1 pins Option-B one-hop sweep; there is no settlement batch, no pooled balance, no settlement window at MVP (G2's §24 adaptation carries the same ruling for Graph 11) |
| M13 ADMIN | Q3 `admin` v1 **trimmed to support + treasury screens** (P-13d; risk queues phase-2) | |
| M14 OBSERVABILITY | Continuous from Q1; status page + pager by Q2-exit (P-13a) — not a late phase | |
| M15 SECURITY HARDENING | Q2 RBAC/`can()` + audit plumbing; Q3 step-up/view-as hardening + external pen test (booked Q2) | |
| M16 STAGING | **The permanent testnet sandbox IS the staging surface** (NFR-12, Q1–Q2, public in Q2) + a production-shaped load/perf stage for DoD 21 | **Correction:** staging is not a pre-launch phase to build late; sandbox parity is an MVP feature |
| M17 PRODUCTION READY | DESIGN III.3 **DoD items 1–25**, every item checked or consciously signed off | |
| HUMAN APPROVAL | The concrete gate sequence of §53: **GD-56 (blocks alpha) → counsel written OK (GD-01 partial) gating the Q2-exit small-amount alpha → 30-day dwell-SLO + 14-day zero-drift evidence → DoD-25 → GD-01 full sign-off** | Not one approval box — a dated sequence with named owners |
| M18 MAINNET LAUNCH | GA per III.2 Q3 — planning commitment month 9, estimate range late month 6 to 9 (III.2 uses "M1–M9" as **months**, not these milestones); mainnet *alpha* precedes it at Q2-exit with small amounts | |

Milestone-to-milestone dependencies follow the III.1 spine (`F → S → W → CFM → SW → TR` with `A1` parallel on Engineer 2); any graph edge that contradicts the spine is invalid (validated at unified step 15, §73).

## 11. MILESTONE GATE STRUCTURE — kept; example rewritten for OUR M7-equivalent

Every milestone keeps the full gate set: Objective, Dependencies, Deliverables, Security Requirements, Tests, Acceptance Criteria, Evidence, Verification, Rollback Plan, Human Gate.

**Example — M7-equivalent: `confirmator` (per 02-lld §4):**
- **Objective:** the confirmation policy engine owning `detected → confirming → confirmed`, amount classification, reorg compensation, and (per CR-11/P-01) the terminal `settled` transaction.
- **Dependencies:** M6-equivalent (watchers + chain-adapter emitting the §2.6 schema) + the Q1 `api` skeleton (payments must exist to transition — the A1 parallel lane) + M0 ledger core (the settle transaction posts through the posting library).
- **Deliverables:** config-driven per-chain policy table (02-lld §4.1 incl. tag fallbacks ⚠ and value-tier escalation via `chain_policy`, P-07); provisional-vs-final first-class (`confirming (n/N)`); CR-16 amount policy + multi-tx accumulation; reorg rollback + tombstone/re-credit + catastrophic freeze (§4.4); manual-match flow (§4.6); `sweeps.finality` consumption as **sole `settled` writer**.
- **Security requirements:** no premature `confirmed` (final basis only); no state ≥ `confirmed` ever reverts (I-3); `settled` only in the single settlement transaction (events + outbox + postings + metering); no billing reads (principle 26).
- **Tests:** state-machine property tests (every charter §2.7 transition legal/illegal); CAS idempotency under double delivery; chain-sim ring-buffer fork fixtures driving the §4.4 paths; policy-table tests per chain incl. tag-unavailable fallbacks (III.4 layer 1).
- **Acceptance criteria:** Q1 exit — a testnet payment runs `created → confirmed` end-to-end on two EVM chains with events + outbox rows written (III.2 Q1 exit, verbatim).
- **Evidence:** CI outputs, fixture results, testnet run artifacts (payment rows, `events`/`webhook_outbox` rows, cursor history) — not agent assertions.
- **Verification:** independent `blockchain-verifier` (§8) recomputes the transitions from raw `chain_txs` + cursors on the second RPC vendor — never from `confirmator`'s own output.
- **Rollback plan:** policies are config (revert by config change); code rolls back by normal deploy; **no data rewrite ever** — mis-states are corrected by compensating entries and the manual-match/ops path.
- **Human gate:** none for testnet development (kept from the paste); **mainnet policy activation rides the S9 alpha gate** (GD-56 + counsel written OK), not a per-milestone approval.

## 43. FINANCIAL INVARIANT GRAPH — INV1–12 kept, merged with ours as INV13–18

The reusable invariant-checking layer is adopted. Any graph affecting money validates all of the following; the left column is the paste verbatim, the mechanism column is what a checker actually inspects in OUR system:

| Invariant | Our enforcing mechanism (citation) |
|---|---|
| INV1 no floating-point accounting | `NUMERIC(78,0)`/BigInt; JSON strings in transit (charter §2.11; 02-bootstrap §3) |
| INV2 base units everywhere | + decimals **only** from the `assets` table, never chain-read/hardcoded (02-lld §1.2) |
| INV3 no client-controlled success | server-side ranged scanning; no payer-submitted hashes (DESIGN II.1.2; T §6b) |
| INV4 submitted ≠ confirmed | tx hash means identified; `confirmed` only at final basis (02-lld §4.1) |
| INV5 no duplicate effect from retries | dedupe keys + job-id scheme (P-03) + idempotency store + CAS transitions (DESIGN II.1.8) |
| INV6 no historical ledger mutation | append-only `ledger_entries` (REVOKE + trigger); R9 reversals only (04-lld §3) |
| INV7 every effect traces to an event | state change + `events` + `webhook_outbox` in ONE transaction (DESIGN II.3.2) |
| INV8 all changes reconcilable | daily reconciliations (a)–(d) + `GET /v1/events` backstop (04-lld §3.5) |
| INV9 unknown states not guessed | manual-match queue; hold + alert (02-lld §4.6; DESIGN I.4 #8) |
| INV10 settlement cannot occur twice | sole-writer `settled` + CAS + partial-unique ledger postings + sweep-job identity (CR-11; P-01) |
| INV11 refund cannot occur twice | single-send payout per-item `client_reference` + signer idempotency (byte-identical replay, no second nonce) (02-lld §9.7) |
| INV12 webhook retries ≠ duplicate money | outbox `UNIQUE (event_id, endpoint_id)` + consumer dedupe on `Webhook-Id`; delivery has no financial side effects by design (DESIGN II.3) |

**Gateway additions (same rank):**

- **INV13 — No pooled custodial fee balance, ever.** Fees are billed, never deducted; the sweep moves the payer's full amount (charter §2.12; T §13.1).
- **INV14 — Dwell SLO measured.** `sweep_dwell_seconds` instrumented per chain; any graph touching sweep timing checks the NFR-5 table and the 24 h hard cap (DESIGN I §1.3; CR-01).
- **INV15 — No key export.** No operation, migration, tool, or log path emits key material (charter §2.1/§2.6; 02-lld §9.6).
- **INV16 — Suspension never blocks sweeps**, confirmations, or payout of already-received funds; money-path services have zero billing reads (Rule 4; 04-lld §4.6).
- **INV17 — Sweep destination = live registered payout binding at sign time**; signer refuses and pages on mismatch, even for an authenticated caller (02-lld §9.5(a)3; I-2).
- **INV18 — `confirmed` never reverts**; reorg reverts are exactly `detected → pending` and `confirming → detected|pending`; finalized divergence freezes (I-3; 02-lld §4.4).

Called by (our vocabulary): payment-creation, checkout, detection/confirmation, sweep/settlement, overpaid-resolution + single-send payout (the paste's "refund"), ledger, webhook, reconciliation. The paste's "withdrawal" caller: **no gas-wallet withdrawal op exists at MVP** (CR-17); the phase-2 `treasury_withdrawal` kind (GD-17) re-activates that caller.

## 44. BLOCKCHAIN INVARIANT GRAPH — kept + TRON rows

Every blockchain-sensitive workflow inspects the paste's full list — chain ID (our ChainKey, one spelling everywhere, CR-02a), network, native/token, token contract, decimals (assets table), recipient, amount, tx hash, receipt, block, confirmations, finality, reorg, reverted tx, dropped tx, replacement tx, RPC failure, provider disagreement, duplicate observation — kept verbatim, with "do not rely on a tx hash by itself" and "inspect receipts and transfer logs for EVM token payments" both already structural (02-lld §2).

**TRON rows added (the paste is EVM-leaning; TRON is half our chain-family surface, 01-stack C2):**

| TRON dimension | What the invariant checker inspects |
|---|---|
| Energy/bandwidth | No free energy quota: stake/delegate or burn; delegation wait = 1 solidified conf; **120 s delegation timeout → burn-fallback path exercised**; bandwidth burn ~0.35 TRX/tx ⚠ drifting constants, weekly recalibration (02-lld §3.1/§8; DESIGN IV.2) |
| Solidified finality | Final basis = block ≤ solidified **and** depth ≥ 19; reorg handling applies only above solidified; divergence below solidified = catastrophic freeze (02-lld §4.5) |
| Resource provisioning state | `energy_provisioning` is a first-class payment state between `confirmed` and `sweeping` — dwell measurement includes it (charter §2.7; NFR-5 T3) |
| Vendor disagreement | Two-vendor rule applies to TRON too (GD-05 TRON pair); ⚠ verify both vendors expose `gettransactioninfobyblocknum` compatibly; TronGrid event sugar is vendor-specific, never the abstraction (02-lld §3) |
| Tx sequencing | No nonces: `ref_block` + `expiration` (≤10 min); replacement impossible — rebuild + rebroadcast; signer decodes the protobuf and signs only its own understanding of the bytes (02-lld §9.8) |
| Address form | base58 `T…` / 21-byte 0x41 ↔ EVM 0x conversion correctness (02-lld §3.1) |

## 45. SECURITY INVARIANT GRAPH — kept + our items

The paste's list (authn, authz, RBAC, merchant isolation, IDOR, SSRF, injection, XSS, CSRF, rate limiting, replay, secret exposure, privilege escalation, dependency risk, CI/CD, admin controls, wallet controls, webhook controls, logging/data leakage, AI tool permissions) is adopted; each item already has a STRIDE row + mitigation citation in 05-lld §1 / `docs/THREAT_MODEL.md` (02-bootstrap §14 keeps the AI-plane rows). Gateway additions every security-sensitive graph must additionally evaluate:

- **Payout-destination lifecycle:** step-up TOTP, **24 h activation cooldown**, first-binding exception, all-admin notice, **7-day undo** (session revoke + risk hold + dual-control release), first-use notice, signer enforcement, zero public-API surface (CR-06; DESIGN II.5.4 — the crown-jewel control).
- **Staff dual control:** initiator ≠ approver server-enforced (CHECK), `sta_` identities, `dual_control_requests` rows with `params_hash`, 24 h TTL (05-lld §6.4).
- **View-as consent:** granted or ticket-bound-link consent, banner-disclosed both sides, read-only, secrets/KYB masked, fully audited `admin.view_as.*` — never silent (05-lld §6.3; contrast T E28).
- **Bundle scan:** post-build walk of `checkout`/`dashboard` artifacts — non-allowlisted env vars, secret formats, entropy anomalies fail the build (05-lld §2.4 gate 4; the Cryptrum E13 lesson).
- **Step-up coverage:** the exact elevated-action list (destination changes, secret reveals, key creation, role changes, exports) enforced in middleware (DESIGN II.5.4; DoD 12).

## 47. TOOL RESPONSIBILITY MATRIX — defers to 01-stack Part A (no re-adjudication)

One line per pasted row; **verdicts are 01-stack A.1's, verbatim — this table only restates them in matrix form**:

| Pasted tool | Responsibility (if active) | 01-stack verdict |
|---|---|---|
| ECC | Engineering workflow bundle — only the non-overlapping subset, namespaced | research-at-bootstrap (Q1 wk 2; loop runs on built-ins without it) |
| Graph Engineering (native structure) | Orchestration/DAG/gates — iff the installed version supports it | **research-at-bootstrap** (new registry row proposed to B1's A.1 — see open items; fallback model per §6) |
| Security Guidance | Continuous advisory while coding; never substitutes the gate | adopt-now |
| Claude Security | Security review | already-covered-built-in (`/security-review`; operator open item O3) |
| Official Code Review | PR/diff review | already-covered-built-in (`/code-review`) |
| gstack | Stacked-PR QA/ship lane | research-at-bootstrap (plain branch flow is the pinned default) |
| Playwright | Browser evidence: checkout payer flow + dashboard crown jewels | adopt-at-milestone-Q2 (scope pinned; simulate drives payment arrival) |
| Alchemy MCP | Dev-only chain investigation (read-only keys); vendor role tracked separately (GD-05) | adopt-now (MCP) / procurement (vendor; ⚠ BSC coverage) |
| BNB Chain Skills/MCP | BSC exploration support, testnet/read config | adopt-at-milestone-Q1 |
| OpenZeppelin | Solidity patterns | defer-phase-2 (**dormant** — no contracts, GD-12) |
| Trail of Bits (contract) / Slither | Contract security / static analysis | defer-phase-2 (**dormant**) |
| Trail of Bits (general AppSec) | Non-contract security review practices | research-at-bootstrap |
| Crypto Payments Skill | Gap-filling heuristics only — the design package is the payments-domain authority | research-at-bootstrap, **subordinate-or-reject** (C5) |
| UI/UX Pro Max | Checkout/dashboard design support | research-at-bootstrap (9-point gate first) |
| Skill Finder | Discovery | already-covered-built-in |
| MCP Builder | Author project MCPs | defer-phase-2 (→ §49) |
| Claude-mem | Memory | already-covered-built-in (kept: not mandatory) |
| Superpowers | Second master workflow | reject (kept) |

Kept paste rules: do not make Claude-mem mandatory; do not install Superpowers as a second master workflow. Our additions (01-stack C7) — node-pg-migrate, the OpenAPI toolchain, k6, the CI security-gate set, Terraform+IaC scan, the TRON lane (TronWeb 6 + TronGrid/TronStack) — are capability-layer rows the paste misses; the graph OS treats them as first-class tools of the TDD/CI/testnet lanes.

## 48. MCP SECURITY MODEL — adopted; applied to our rows

The classification set is **adopted verbatim**: `READ_ONLY_PUBLIC, READ_ONLY_STAGING, WRITE_DEVELOPMENT, WRITE_STAGING, PRODUCTION_READ, PRODUCTION_WRITE, FINANCIAL_SIGNING`. Default kept: AI tools remain READ_ONLY unless there is a strong recorded engineering reason. Applied:

| Row | Class | Notes |
|---|---|---|
| Alchemy MCP | READ_ONLY_PUBLIC | Read-only keys; mainnet **read** allowed for investigation (A.3-R3); simulation/tracing dev-only |
| BNB Chain MCP | READ_ONLY_PUBLIC | Testnet/read config |
| TRON MCP (if any passes the gate) | READ_ONLY_PUBLIC | Else the lane is TronWeb scripts + explorer cross-check (C2) |
| Test-harness scripts / simulator (P-11) | WRITE_DEVELOPMENT | Sandbox (`pk_test_`, 7 testnets) is our staging surface — NFR-12; writes confined to test-mode data |
| PRODUCTION_READ | *empty at MVP* | First candidate occupant: §49's phase-2 payment-gateway-mcp |
| PRODUCTION_WRITE | **empty by policy** | No agent-facing production write path exists or may be created (A.3-R3/R4) |
| FINANCIAL_SIGNING | **exists as a class; permanently agent-unreachable** | Only `signer` occupies it, and `signer` is never reachable from agent tooling: mTLS caller allowlist, no MCP/skill/hook/script is ever an allowlisted caller or holds KMS grants; enforced in Terraform policy-as-code + CODEOWNERS, not convention (01-stack A.3 R2; 05-lld §2.4 gate 6; NFR-11) |

Rule strengthened vs the paste: "production signing must never be *casually* exposed" becomes **never exposed to agent context at all** — the class is real (the signer), the agent-facing instance count is permanently zero.

## 49. PROJECT-SPECIFIC MCP — phase-2 idea, read-only, aligned with the admin/ops screens

`payment-gateway-mcp` stays a **phase-2 registered idea** (01-stack A.1 MCP Builder row: "a Gateway-API MCP for merchant-support tooling — a new design item, not assumed"). When proposed it gets its own GD entry + A.0-2 gate, class **PRODUCTION_READ**, and its tool list aligns 1:1 with the `admin`/ops surfaces (05-lld §6) so it exposes nothing staff screens don't already expose:

| Pasted tool | Our alignment (05-lld §6.2 screen) |
|---|---|
| get_payment / get_payment_timeline | Merchant search/detail payment view + audit tail |
| get_blockchain_transaction / get_confirmations | `chain_txs` + confirmator policy state (per-chain status screen) |
| get_webhook_status | Webhook ops screen (delivery health, DLQ) |
| get_merchant_balance | **Renamed semantics: a derived-balance query over `ledger_entries`** — no balance column exists to read (04-lld §3; principle 31) |
| get_settlement | **get_sweep** (`swp_…` rows + `sweeps.finality` outcome) — our vocabulary has sweeps, not settlement batches |
| get_reconciliation_status | Reconciliations (a)–(d) results + drift alerts |
| get_ledger_entries | Ledger read (staff-tier scoped) |
| get_incident_context | Status page publisher + runbook index (RB-01…10) |

Kept verbatim: prefer read-only operational investigation; **no `broadcast_transaction` tool in general AI context, ever** (with us: in any context — broadcasts live only inside `sweeper`/`payout` via `signer`).

## 53. HUMAN GATE SYSTEM — G1–G8 mapped to our reality

`docs/HUMAN_GATES.md` is authored from this section. The paste's can/cannot split is kept verbatim: the graph prepares/summarizes evidence, identifies risk, recommends; it cannot approve, deploy, broadcast, withdraw, or rewrite ledger history.

| Gate | Our mapping | Status 2026-10-05 |
|---|---|---|
| G1 Architecture Approval | The design package itself | **Satisfied 2026-10-05.** Evidence: DESIGN.md + three build-readiness reviews (R1/R2/R3) + FIX-PLAN P-01…14 applied + bootstrap senior review APPROVED-WITH-EDITS |
| G2 Custody/Security Model Approval | Disclosed short-dwell custody, Option-B direct sweep; ADR-0002 records the decision | **Satisfied** (charter §2.1; T §13.1; evidence as G1) |
| G3 Wallet Strategy Approval | **= GD-56** (seed-DR & KMS regional-outage posture), the one live wallet-strategy decision; signer architecture itself is decided (ADR-0007) | **OPEN — blocks first mainnet alpha**; leadership + B; surfaced in every phase report (02-bootstrap §12) |
| G4 Smart Contract Mainnet Approval | — | **Dormant** (no contracts, GD-12/§32); reactivation itself requires an ADR + this gate |
| G5 Ledger/Settlement Approval | Double-entry append-only ledger (ADR-0004) + per-payment sweep settlement (charter §2.1; CR-11/P-01 seam) | **Satisfied** (evidence as G1) |
| G6 Mainnet Launch Approval | **DoD-25 + GD-01**, as the dated sequence: GD-56 closed → counsel written OK (GD-01 partial) gates Q2-exit alpha → 30-day dwell + 14-day zero-drift evidence accumulates → all DoD III.3 items 1–25 → GD-01 full sign-off → GA | OPEN by definition until GA |
| G7 High-Risk Production Change Approval | 05-lld dual-control flows (`dual_control_requests`, initiator ≠ approver, `sta_` ids) + CODEOWNERS human review on signer-policy/migration/ledger/authz diffs (A.3-R4; 02-bootstrap §34) | Mechanism designed; live from first mainnet alpha |
| G8 Emergency Financial Operation Approval | Staff maker-checker on treasury ops + runbook-gated actions: catastrophic-freeze resume is a **two-human ack** (02-lld §4.4), payout-release under RB-03/RB-04, destination-lock removal, risk-hold release; superadmin break-glass is itself dual-controlled | Mechanism designed; live with `admin` v1 |

## 54. FAILURE MODEL — kept; already pinned

TRANSIENT / PERMANENT / UNKNOWN kept verbatim — and already institutionalized: deterministic (PERMANENT) errors short-circuit to the DLQ on attempt 1 (DESIGN II.4.7); TRANSIENT retries per queue policy; **UNKNOWN routes to retry / investigation / reconciliation / human review and is never guessed** — e.g. `sw_failed_operator` parks funds safely for a runbook instead of auto-terminating (DESIGN II.1.5 note 3), ambiguity holds state + alerts (DESIGN I.4 #8), provider disagreement on finalized hashes freezes the chain (02-lld §4.4). This file adds nothing; it confirms agreement with 02-bootstrap §39.

## 55. EVIDENCE MODEL — kept; mapped to our existing evidence artifacts

"Agent statements are not evidence by themselves" — kept, load-bearing. Our deterministic evidence catalog (what §71 reports must reference):

| Evidence class | Our artifact |
|---|---|
| Test/lint/typecheck output | CI L1 runs (III.4 layer 1) incl. property tests, posting-rule tests vs the balanced-group trigger, signer policy-guard tables |
| Golden vectors | HMAC canonicalization + webhook signature computed examples (DESIGN II.2.2/II.3.4) as CI fixtures; OpenAPI golden request/response pairs |
| Security scans | The six blocking gates' outputs: secret, dependency, SAST, **bundle scan**, CSP/header test, IaC scan (05-lld §2.4) |
| Migration result | node-pg-migrate CI run (expand/contract; II.4.9) |
| Blockchain receipt/logs | chain-adapter `getTxStatus` + receipt/log re-fetch on the vendor pair; `chain_txs` rows; cursor history |
| Confirmation state | `confirming (n/N)` history + policy-table basis reached |
| Webhook delivery record | `webhook_deliveries` attempts + DLQ state; redelivery byte-identity check |
| Ledger entry | `ledger_entries` pairs per `txn_group_id` (Σdebits = Σcredits trigger) |
| Reconciliation comparison | **Queries (a)–(d)** daily results + zero-drift day count (DoD 8) |
| Dwell | **`sweep_dwell_seconds` histograms per chain** vs the NFR-5 table (DoD 2) |
| Signing decisions | Append-only hash-chained `signing_audit` rows incl. refusals (P-06) |
| Browser test result | Playwright runs on the crown-jewel flows (S7) |
| Deployment health | Canary/health checks + post-deploy smoke (S11); drill reports (S8) |
| Load/perf | k6 run vs NFR-1/NFR-2 (DoD 21) |

## 56. GRAPH PATTERN SELECTION — kept, with our examples

Patterns and the "smallest graph that provides sufficient confidence" rule kept verbatim. Our worked examples: **Validation Chain** = the B.5 19-step loop (implement → verify → repair → reverify on every feature). **Fan-Out/Merge** = threat-model refresh across the A1–A12 asset rows; release-gate evidence collection across DoD items. **Adversarial Verification** = any diff touching signer policy guards, posting rules R1–R9, or the destination lifecycle (the III.5 "shared, explicitly paired" list — the second engineer is the standing adversarial refuter; DoD 4's red-team sign attempt is the canonical instance). **Map-Reduce** = authoring the 26-doc tree from the §19 mapping; transcribing the 53-table DDL; sweeping the 20-slug error catalog and the 24×5 RBAC matrix for coverage. **Gated Sequence** = S9 alpha gate → S10 production gate → S11 deploy. **Grounded Audit** = docs-drift checks against the vendored package (the §19 summarize-and-point regime makes the package the ground truth). **Consensus/Disagreement** = *reserved*: architecture is decided; use only for genuinely open GD items with options (e.g., GD-53 multi-region posture, GD-13 HSM/MPC upgrade) — never to re-litigate a pinned decision.

## 57. GRAPH COST POLICY — kept

Verbatim-in-spirit: no multi-agent graph for renames, typos, formatting, imports, simple type errors — those take the simple lane (§76). Graph orchestration is for: signer/policy changes, payment state-machine changes, posting-rule/ledger changes, sweep/settlement logic, reconciliation investigations, security audits, release gates, GD-register architecture decisions, incidents, risky migrations. The goal is maximum verification value, not maximum agent count — kept word-for-word as the `graph.md` rule-file header.

## 58. GRAPH GOVERNANCE — docs added as §19 extension rows

`docs/GRAPH_ENGINEERING.md` is created at bootstrap (unified step 12) defining: naming, ownership, versioning, lifecycle, inputs/outputs, failure policy, verification, security, cost, archival, state management — each graph with a clear owner, purpose, and explicit exit condition (kept). **Docs-tree delta (extension to 02-bootstrap §19's table, same regime — summarize-and-point, Sources headers):**

| docs/ file (new row) | Authored from |
|---|---|
| `GRAPH_ENGINEERING.md` | This file §§1–11, 56–60, 71, 76–78 + `04-graph-catalog-roles.md` (workflow shapes) |
| `AGENT_ROLES.md` | `04-graph-catalog-roles.md` §4 (the paste-§46 registry) + 01-stack Part C org chart + B.4 role table |
| `VERIFICATION_POLICY.md` | This file §§7–9, 54–55 + DESIGN III.4 + 02-bootstrap §27 |
| `HUMAN_GATES.md` | This file §53 + 05-lld §6.4 + DESIGN III.2 gate criteria |

## 59. GRAPH CHANGE MANAGEMENT — kept, bound to R4

Graph change → impact analysis → security review → verification → version → test: kept. Higher-scrutiny set for us: changes to the release gates (S9–S11 criteria), the invariant graphs (§§43–45), human gates (§53), anything encoding signer policy, posting rules, or the destination lifecycle. These are exactly the surfaces A.3-R4 already protects: **agents may not disable, skip, or threshold-loosen them; changes are human-reviewed PRs** (CODEOWNERS). A production release gate is never modified casually — kept verbatim.

## 60. DOCUMENTATION DRIFT POLICY — kept; pointed at our mechanisms

The paste's change→doc table is adopted with our filenames: payment-state change → `PAYMENT_STATE_MACHINE.md`; ledger change → `LEDGER.md`; webhook change → `WEBHOOK_SECURITY.md`; chain-support change → `BLOCKCHAIN_SPEC.md`; sweep/settlement change → `RECONCILIATION.md` + the sweep chapter of `BLOCKCHAIN_SPEC.md`; architecture change → `ARCHITECTURE.md` + ADR + GD register. Mechanisms (ours, already binding): the **02-bootstrap §19 source-mapping table** says which doc owns what; the **dated amendment-log convention** (every patched file opens with one — FIX-PLAN practice) records each change; **explicit-supersession headers** are the only way a repo doc overrides the vendored package; spec-diff ⇒ changelog-diff is CI-enforced (DESIGN II.6.3). Drift *detection* graphs (28/29 of the catalog) are G2's — `04-graph-catalog-roles.md`.

## 61. PRODUCTION SECURITY MODEL — kept; cites 01-stack A.3 R1–R8

Kept verbatim: AI agents never access production private keys, seed phrases, HSM credentials, signing keys, wallet mnemonics, or admin master passwords; AI-assisted workflows use local/development/testnet/staging; production high-risk actions require explicit controlled mechanisms. Our binding form is **01-stack A.3 R1–R8** (testnet-only keys; signer/KMS unreachable — Terraform-enforced; no mainnet broadcast; no gate-weakening; secrets hygiene; tool provenance; precedence; prompt-injection posture) seeded into RULES.md §10 — this section adds no new rule, it confirms the mapping.

## 62–66. GRAPH + TOOL RELATIONSHIPS — must and do agree with 01-stack

- **§62 Graph + ECC:** relationship kept **iff ECC passes its gate** (A.1: research-at-bootstrap, Q1 wk 2, overlap audit vs built-ins). Either way the capability layer under the graph is the B.5 19-step loop; graph and loop never compete — the graph sequences loop executions, the loop does the engineering.
- **§63 Graph + gstack:** downstream QA/ship support only, **iff adopted** (A.1; namespaced). The pinned default ship lane is plain branch flow + GitHub Actions (01-stack open item 9 ruling). Never a second orchestrator — kept.
- **§64 Graph + Playwright:** executable browser evidence, kept — with our pinned scope: checkout payer flow + dashboard crown-jewel flows (destination change with step-up/cooldown/undo, apps/keys, webhook redelivery); **payment arrival via the `simulate` endpoint, never a driven wallet** (01-stack ruling 7); the backend truth check is the payment resource/DB state, never the UI (draft §37 rules land in RULES.md). Real-chain truth stays in the S6 testnet harness.
- **§65 Graph + blockchain tools:** Graph → chain specialist → **chain-adapter + GD-05 vendor pair** for anything recorded; Alchemy/BNB MCPs are development/investigation cross-checks only (C3); the TRON lane is TronWeb scripts + explorer cross-check (no TRON MCP assumed, C2). Production broadcasting is never exposed to the graph — kept, hardened by R3.
- **§66 Graph + security tools:** layered as adjudicated — continuous guidance = Security Guidance (adopt-now, advisory); focused review = built-in `/security-review`; PR review = built-in `/code-review`; contract chain (OpenZeppelin + Slither + ToB) **dormant**; ToB-general gated; graph-level adversarial verification = the paired second engineer + an independent-verifier agent per §8. "Security should not depend on one model or one tool" — kept; our six blocking CI gates are the deterministic floor beneath all of it.

## 67. GRAPH + RECONCILIATION — kept; our loop

The most important financial loop, in our vocabulary: Payment → chain (watchers) → internal state (`confirmator`) → ledger (posting library) → sweep (`sweeper` → `signer` → broadcast) → chain again (`getTxStatus` → `sweeps.finality`) → `settled` + metering → **reconciliations (a)–(d)** → evidence. The five questions map to standing artifacts: *what did the customer pay* = `chain_txs` + chain-events; *what did the blockchain record* = receipt/log re-verification on the vendor pair; *what did we record* = payment rows + `events`; *what did we credit* = `ledger_entries`; *what did we settle* = sweep rows + collect txids; *do all records agree* = daily (a)–(d) + meter-drift alarm + `GET /v1/events` merchant backstop. §52's independence rule holds: reconciliation reads the tables and the chain directly, not the event pipeline's conclusions.

## 68. MASTER SYSTEM GRAPH — superseded by the pipeline flowchart

The paste's one-line mega-pipe is **not redrawn**: its content is exactly 01-stack B.2 (the delivery pipeline flowchart) plus this file's §78 redraw with canonical names. Single source: B.2 for delivery mechanics, §78 for the graph-OS view. (Noted as a deviation: two pictures of the same pipeline is drift-bait.)

## 70. FEATURE-LEVEL SUBGRAPH MODEL — kept

Each milestone spawns per-feature graphs; the master graph never becomes a giant implementation graph — kept. Our instantiation: a milestone row of §10 spawns **B.5 19-step loop executions** per feature, each loop reading its owning design section via the 02-bootstrap §19 map (e.g., M5-equivalent spawns payment-intent/link/invoice/checkout loops over DESIGN II.2; M6-equivalent spawns per-chain watcher loops over 02-lld §2–§3). Reusable shapes for the heavier cases (detection, confirmation, webhook, recon investigation…): `04-graph-catalog-roles.md`.

## 71. GRAPH OUTPUT STANDARD — kept

Every major graph produces the 11-field report verbatim (summary; work performed; files changed; decisions made — new GD rows cited; tests executed; security checks; evidence — §55 classes with refs; failed checks; remaining uncertainty — ⚠/GD items; required human approval — §53 gate named; final status from §9). Never "Done." This is also the shape of B.5 step 19's pre-commit self-check and the §43 bootstrap report's per-phase sections.

## 72. REPOSITORY TARGET STRUCTURE — the definitive tree

Reconciliation rules applied to the paste's §72 layout: canonical service names verbatim (charter §2.5); the paste's `workers/` split is **renamed `services/`** and its invented names are replaced (`blockchain-indexer` → `watcher-evm`/`watcher-tron`, `confirmation-worker` → `confirmator`, `settlement-worker` → `sweeper`, `webhook-worker` → `webhook-dispatcher`, + `payout`, `billing`, `pricing` and the paste's missing `signer`); the paste's `packages/` domain grab-bag (payments/blockchain/reconciliation/webhooks/pricing/database) is consolidated — domain logic lives in its owning service, shared code is a package only when ≥2 services import it; `contracts/` is **omitted** (dormant — zero `.sol` files in MVP, GD-12/§32; added back only via ADR if contracts ever enter scope); `tests/` carries the III.4 lanes that don't live next to code. **This tree is the blueprint the folder-structure build step creates:**

```text
gateway/                                  # monorepo root (pnpm + Turborepo, Node 22 — charter §2.4)
├── CLAUDE.md                             # AI operating doc (02-bootstrap §20)
├── RULES.md                              # engineering policy, 12 sections (02-bootstrap §21)
├── README.md                             # orientation + commands
├── .env.example                          # placeholders only, grouped per service (02-bootstrap §42 P6)
├── .gitignore                            # env/keys/seeds/certs hardened (P6)
├── pnpm-workspace.yaml / turbo.json / package.json
├── .claude/
│   ├── rules/                            # security, payments, blockchain, database, api, testing,
│   │                                     #   frontend, git (02-bootstrap §22) + graph.md, production.md (§6)
│   ├── workflows/                        # IFF supported by installed version (§6; else specs in docs/GRAPH_ENGINEERING.md)
│   ├── graph-state/                      # IFF supported (§6; else state rides IMPLEMENTATION_PLAN/DECISION_LOG)
│   └── settings.json                     # project-local permissions/config
├── apps/                                 # deployable web/API surfaces (public + staff origins)
│   ├── api/                              # public REST /v1 + dashboard BFF + staff surface (NestJS)
│   ├── checkout/                         # payer web, pay.<domain> (Next.js 15)
│   ├── dashboard/                        # merchant web, app.<domain> (Next.js 15)
│   └── admin/                            # staff console, separate origin + SSO (internal-only)
├── services/                             # long-running workers (one ECS service each; canonical names)
│   ├── watcher-evm/                      # one codebase → 6 per-chain deployments by config (NFR-10)
│   ├── watcher-tron/                     # TRON detection: head + solidified loops
│   ├── confirmator/                      # confirmation policy engine; SOLE writer of `settled`
│   ├── sweeper/                          # gas top-up + direct-sweep orchestration; emits sweeps.finality
│   ├── payout/                           # single sends MVP (overpaid refunds); batch lane phase-2
│   ├── webhook-dispatcher/               # outbox relay + signed delivery + retry ladder + DLQ
│   ├── billing/                          # plans, metering, fee ledger, Stripe + stablecoin invoices
│   ├── pricing/                          # fiat quotes, feed cache, staleness ceiling
│   └── signer/                           # ISOLATED: sole key custodian — own deploy pipeline to the
│                                         #   no-egress subnet; imports only vetted packages; CODEOWNERS
│                                         #   on every path; no agent tooling touches it (charter §2.6; R2)
├── packages/                             # shared libraries (imported, never deployed)
│   ├── chain-adapter/                    # frozen ChainAdapter interface; viem + TronWeb 6 impls; RPC pool
│   ├── ledger/                           # posting library R1–R9 + gas_cost DTO (CR-09); balanced-group rules
│   ├── shared/                           # canonical types/ids/states: ULID prefixes (IV.3), state enums
│   │                                     #   (charter §2.7), ChainKeys, event names — ONE source for vocabulary
│   ├── api-contract/                     # openapi.yaml (THE source of truth, DESIGN II.2.1) + generated types
│   ├── auth/                             # HMAC canonicalization, key verify, session/step-up helpers
│   ├── observability/                    # OTel wiring, logger + CI-tested redaction deny-list, metrics names
│   └── config/                           # typed env/config schemas per service; chain catalog loaders
├── migrations/                           # node-pg-migrate, raw SQL, forward-only shared envs (II.4.9)
├── tests/                                # cross-service lanes (unit/integration live NEXT TO code in each package)
│   ├── testnet-e2e/                      # III.4 layer 2: 7-chain lifecycle harness, signature-verifying consumer,
│   │                                     #   simulator scenarios, TRON energy + burn-fallback
│   ├── drills/                           # III.4 layer 3 chaos/ops drill scripts (RB-aligned)
│   └── load/                             # k6 NFR-1/NFR-2 lane (DoD 21)
├── integrations/
│   └── woocommerce/                      # reference plugin (PHP — outside the TS workspace; own CI lane;
│                                         #   published to WP.org + GitHub per 03-lld §8, DoD 24)
├── infrastructure/
│   ├── terraform/                        # IaC incl. signer-subnet policy-as-code (05-lld §2.4 gate 6)
│   ├── docker/                           # service images
│   └── ci/                               # GitHub Actions workflows: the six blocking gates + lanes S3–S11
└── docs/                                 # the 02-bootstrap §19 tree (30 rows — incl. §58's four graph-OS
    │                                     #   extension rows, ratified 2026-10-05)
    ├── design/                           # VENDORED design package: charter, DESIGN.md, 01–05 LLDs,
    │                                     #   FIX-PLAN, the bootstrap/ set (01–04 + senior-review + inputs)
    │                                     #   + teardown/ (authoritative until explicit supersession — §19 rule)
    └── adr/                              # 0001–0008 decided + 0009–0014 open stubs (02-bootstrap §42 P5)
```

Kept paste rule: no directories created merely to match an example — every directory above traces to a design artifact; nothing else is scaffolded at bootstrap.

## 73 + 74. BOOTSTRAP EXECUTION — ONE unified sequence (supersedes both lists)

**Ruling: there is exactly one bootstrap.** The paste's §73 (18 steps) and 02-bootstrap §42 (phases P1–P8) are merged below; **this unified list supersedes both as the execution order**, while 02-bootstrap remains authoritative for the *content* of each P-step (on any divergence of substance, 02-bootstrap wins; this list only interleaves the graph-OS steps). Kept from both: do NOT start implementing the gateway during bootstrap.

| # | Step (origin) | Does |
|---|---|---|
| 1 | Design-package intake (P1; supersedes paste "Repository Audit") | Vendor package → `docs/design/`; `docs/INITIAL_AUDIT.md` intake report; retired-literal grep (senior F7) |
| 2 | Tool audit (P2 = paste 2) | Per 01-stack A.1; resolve research-at-bootstrap rows (Q1 wk 2 deadline; A.0-5 default = not installed) → `docs/CLAUDE_CODE_STACK.md` |
| 3 | **Graph-tooling verification** (paste 3; new vs 02-bootstrap) | Verify `.claude/workflows/` + `.claude/graph-state/` support in the installed version; record verdict in CLAUDE_CODE_STACK.md; on "unsupported" adopt the §6 fallback — never invent a runner |
| 4 | Security baseline (P6; paste 4) | `.env.example`, `.gitignore`, dependency policy, secret handling, CI gate skeleton wired to fail from day one |
| 5 | CLAUDE.md (P3; paste 5) | Per 02-bootstrap §20 (+ graph usage policy pointer) |
| 6 | RULES.md + `.claude/rules/*` (P3; paste 6) | Per 02-bootstrap §§21–22 **+ `graph.md` + `production.md`** (§6) |
| 7 | Docs tree (P4; paste 7) | The §19 26-row tree in P4's order, summarize-and-point |
| 8 | ADRs (P5) | 0001–0008 decided-recording + 0009–0014 stubs (GD-bound) |
| 9 | Agent registry (paste 8) | `docs/AGENT_ROLES.md` ← `04-graph-catalog-roles.md` §4 (paste §46) + 01-stack Part C |
| 10 | Verification policy (paste 9) | `docs/VERIFICATION_POLICY.md` ← §§7–9/54–55 + DESIGN III.4 |
| 11 | Human gates (paste 10) | `docs/HUMAN_GATES.md` ← §53 (G1/G2/G5 recorded **satisfied with evidence**, G3=GD-56, G4 dormant) |
| 12 | Graph governance (paste 11) | `docs/GRAPH_ENGINEERING.md` ← §§56–60 + catalog |
| 13 | Reusable graph workflows (paste 12) | Only the shortlist Q1 actually needs (§57 cost rule), shapes per `04-graph-catalog-roles.md`; stored per step-3 verdict |
| 14 | Persistent master goal graph (paste 13) | The §10 M0–M18 table instantiated as the tracked roadmap (extends the P7 table); graph-state iff supported — on the §6 fallback, the roadmap table is deposited into `docs/IMPLEMENTATION_PLAN.md` (created here as a skeleton if needed; step 17 completes it) |
| 15 | Validate graph dependencies (paste 14) | Every master-graph edge checked against the DESIGN III.1 spine; contradictions are defects in the graph, never in the spine |
| 16 | Security review + graph architecture review (paste 15+16, merged) | One review pass, two checklists: `/security-review` over governance files + CI config; §§43–45 invariant lists cross-checked complete; R1–R8 restated in RULES.md §10 verified |
| 17 | Implementation plan (P7) | `docs/IMPLEMENTATION_PLAN.md` = DESIGN Part III by reference + the P7/§10 milestone mappings |
| 18 | Bootstrap report → **STOP** (P8/§43 ∪ paste 17–18) | `docs/BOOTSTRAP_REPORT.md` per §75; no product code; first implementation node after approval = **DESIGN III.1 Foundations** |

**§74 acceptance checklist — adapted.** The paste's checklist is adopted with these annotations: the twenty "X exists" document items (PRD, architecture, payment state machine, blockchain spec, ledger model, reconciliation, webhook security, idempotency, exchange rates, wallet security, admin security, API spec, database, test strategy, threat model, observability, deployment, runbook…) are **pre-satisfied in substance — evidence: the design package** (per the 02-bootstrap §19 source-mapping table); step 7 *transcribes* them, it does not create knowledge. "Repository audited / architecture understood" → satisfied by the P1 intake report (greenfield; the package is the auditable asset). Genuinely new at bootstrap: tools audited (2), graph tooling verified (3), CLAUDE.md/RULES.md/scoped rules (5–6), graph policy + agent roles + verification policy + human gates (9–12), reusable graphs (13), master goal graph (14), dependencies validated (15), financial/blockchain/security invariants validated (16 — the §§43–45 lists cross-checked against their citations), production restrictions validated (16 — R1–R8), bootstrap report (18). Complete only when every row is checked or carries its pre-satisfied evidence pointer.

## 75. BOOTSTRAP REPORT FORMAT — kept

`docs/BOOTSTRAP_REPORT.md` keeps the paste's 23-section format verbatim, with two mappings: section 2 "Repository Audit" = the P1 intake report content; sections 18–22 fold in 02-bootstrap §43's required content (decisions requiring product input = the senior-review O1–O12 operator table; recommended V1 scope = charter §1 restated; implementation roadmap = Part III; recommended first graph = Foundations). One report satisfies both contracts.

## 76. FINAL OPERATING BEHAVIOR — rewritten with our lanes

- **Simple task** (rename, typo, format, isolated fix): built-ins only — edit → test → `/code-review`. No graph (§57).
- **Normal feature:** B.5 19-step loop through stages S1–S5 (intake vs the III.1 spine → tests-first → smallest safe change → type/DB review → CI L1 + six gates → `/security-review` + `/code-review` → ship).
- **Financial / high-risk feature** (money paths, signer, ledger, destinations, webhooks): the loop **plus** step 17's payment-risk review (invariants I-1…12, posting rules R1–R9, §21 MUST list), the §§43–45 invariant graphs run as checklists, independent verification by a non-author agent (§8), four-eyes pairing on the III.5 shared surfaces, and the S6 testnet lanes (EVM and/or TRON) before merge is considered verified.
- **Smart contract lane: dormant.** No contracts exist (GD-12); if ever reactivated: full §32 regime — OpenZeppelin + Foundry + Slither + ToB + fuzz/invariant tests + **external human security review before any mainnet deployment** + G4.
- **Production:** S8 drills green → S9 alpha gate (GD-56 + counsel written OK + dwell measured) → S10 production gate (**DoD items 1–25** + GD-01 + GD-56) → S11 deploy (OIDC → ECS, canary, rollback) → post-deploy verification + reconciliation watch.

## 77. MOST IMPORTANT RULE — kept

The graph is never the source of truth; it is the execution mechanism. Our truth chain, explicitly: **charter → FIX-PLAN → DESIGN.md → LLDs → RULES.md → financial/blockchain/security invariants (§§43–45) → evidence (§55)**. The graph coordinates those things; graph state that disagrees with the package is a bug in the graph. (This is also why `.claude/graph-state/`, if it exists, is rebuildable context — like Redis, it may make orchestration faster; it must never make a decision different. Cf. DESIGN II.4.8.)

## 78. FINAL MODEL — redrawn, canonical names, dashed = gated/dormant/phase-2

```mermaid
flowchart TD
    PKG["Design package (charter + FIX-PLAN + DESIGN + 5 LLDs) - G1/G2/G5 approved 2026-10-05"] --> BOOT["Unified bootstrap steps 1-18 (section 73) - STOP at report"]
    BOOT --> MG["Master goal graph M0-M18 mapped onto DESIGN III.1 spine + III.2 quarters"]
    MG --> INTAKE["Feature intake (B.5 steps 1-7, spine-ordered)"]
    INTAKE --> SPEC["Specialist analysis: chain hat (02-lld) / API hat (03-lld) / data-billing hat (04-lld) / security-ops hat (05-lld)"]
    SPEC --> TDD["TDD: tests first (III.4 L1 - property tests, posting rules, golden vectors)"]
    TDD --> IMPL["Implement smallest safe change (type review + DB review)"]
    IMPL --> CI["CI lane: unit + integration + 6 blocking gates (secret, bundle, SAST, CSP, OpenAPI-diff, IaC)"]
    CI --> SECR["/security-review + /code-review + payment-risk review (invariant graphs 43-45)"]
    SECR -.-> SLITH["Slither / contract chain (DORMANT - only if contracts enter scope, GD-12)"]
    SECR --> IV["Independent verification (non-author verifier node, section 8)"]
    IV --> SHIP["Ship: branch + PR + GitHub Actions"]
    SHIP -.-> GSTK["gstack stacked-PR mode (gated - A.0-2 verdict)"]
    SHIP --> TNET["Testnet lanes: EVM x6 + TRON Nile (energy_provisioning, burn-fallback)"]
    TNET --> PW["Playwright: checkout + dashboard crown jewels (payment arrival via simulate)"]
    PW --> DRILL["Reconciliation (a)-(d) + chaos drills (III.4 L3)"]
    DRILL --> RELCUT["Release cut: L1 green + L2 green on 7 chains + latest L3 drill passed"]
    RELCUT --> ALPHA["AWAITING_HUMAN - alpha gate: GD-56 closed + counsel written OK (GD-01 partial) + dwell measured"]
    ALPHA --> PRODG["AWAITING_HUMAN - production gate: DoD 1-25 + GD-01 sign-off + GD-56"]
    PRODG --> DEP["Deploy: OIDC to ECS Fargate, canary + rollback"]
    DEP --> POST["Post-deploy verify: smoke, SLO monitors, reconciliation watch, dwell histograms"]
    POST --> MG
    PRODG -.-> P2["Phase-2 lanes: batch payouts + maker-checker, POS, Shopify, xpub watch-only tier, more chains"]

    style SLITH stroke-dasharray: 5 5
    style GSTK stroke-dasharray: 5 5
    style P2 stroke-dasharray: 5 5
```

Governing philosophy kept verbatim-in-spirit, with owners named: Product defines WHAT (charter §1 / DESIGN I). Architecture defines HOW (DESIGN II + LLDs). RULES define what MUST NOT happen (RULES.md ← §21 seeds). Skills provide knowledge — **subordinate to the package** (C5/R7). MCPs provide tools/data — read-only, dev-only (§48). The engineering loop provides capability (B.5). Graph engineering orchestrates specialists (this file + G2). Security tooling challenges assumptions (six gates + reviews). Tests provide deterministic evidence (III.4). Reconciliation compares internal state with chain truth ((a)–(d)). Humans approve irreversible high-risk actions (§53). Prefer-list kept verbatim: evidence > confidence; verification > assertion; explicit state > boolean shortcuts; immutable history > mutable financial history; independent verification > self-review; small safe changes > giant rewrites; human approval > autonomous irreversible financial action. First the engineering OS (bootstrap steps 1–18), then the gateway inside it — starting at Foundations, nothing ahead of the spine.

---

## Deviations from the pasted Graph OS

| # | Paste said | This file does | Why (citation) |
|---|---|---|---|
| 1 | §1 tooling layer lists ECC/Playwright/OpenZeppelin/Slither/gstack as given | Layer contents = the adjudicated A.1 registry; contract tooling dormant, third-party rows gated | 01-stack A.1/C1/C6 is the stack authority (02-bootstrap §16) |
| 2 | §3 hierarchy without a design package | Vendored `docs/design/` inserted between RULES.md and domain docs; charter supreme | 02-bootstrap §41; senior ruling 4a — the two files agree |
| 3 | §6 asserts native `.claude/workflows//graph-state` is already required | Research-at-bootstrap (unified step 3); explicit fallback = orchestrator + role agents + Workflow tool; never a parallel runner | Paste's own §6 conditionality; 01-stack A.0-3 (never fabricate) |
| 4 | §6/§22 rules list incl. `smart-contracts.md` | 02-bootstrap §22 list + `graph.md` + `production.md`; `smart-contracts.md` stays omitted | GD-12; 02-bootstrap deviation 13 |
| 5 | §8 example tools: "blockchain RPC, Alchemy, BNB Chain tooling" | chain-adapter + GD-05 vendor pair as the recorded path; Alchemy MCP dev-only cross-check; TRON variant added | 01-stack C3; 02-bootstrap §31; charter §2.4 |
| 6 | §10/§69 M9 Ledger mid-roadmap, parallel with M10 | Ledger core in Foundations (M0) | DESIGN III.1 constraint 1; 02-bootstrap §42 P7 M7 row |
| 7 | §10/§69 M12 Settlement as a late milestone | Per-payment direct sweep is the core payment path (Q2, right after confirmator); no settlement windows/batches/pooled balances exist | charter §2.1/§2.12; CR-11/P-01; the late-milestone reading is custodial-batch thinking |
| 8 | §10/§69 M11 Refunds milestone | Overpaid-resolution + single-send payout; no refund state machine; principal refunds manual/out-of-band | 02-bootstrap §1/§4; DESIGN I.6 note 7; senior ruling 4d |
| 9 | §10 M16 Staging as a late phase | Sandbox-on-testnets is the permanent staging surface from Q1–Q2 (+ load/perf stage) | NFR-12; 02-bootstrap §42 P7 M14 row |
| 10 | §10 M18 gated by one "HUMAN APPROVAL" box | Concrete dated sequence: GD-56 → alpha (counsel partial OK) → DoD-25 + GD-01 → GA | DESIGN III.2/III.3; IV.1 GD-01/GD-56 |
| 11 | §43 INV1–12 | + INV13–18 (no pooled fee balance; dwell measured; no key export; suspension never blocks sweeps; destination = live binding at sign time; confirmed never reverts); "withdrawal" caller dormant (CR-17/GD-17) | charter §2.1/§2.12; Rule 4; I-2/I-3; NFR-5 |
| 12 | §44 EVM-leaning checklist | Six TRON rows added (energy/bandwidth, solidified finality, provisioning state, vendor compat, ref_block/expiration, base58) | charter §2.2/§2.7; 02-lld §3/§4.5/§9.8 |
| 13 | §45 generic security list | + destination cooldown/undo, staff dual control, view-as consent, bundle scan, step-up list | CR-06; 05-lld §2.4/§6.3/§6.4; DESIGN II.5.4 |
| 14 | §47 matrix assigns responsibilities as if all tools are installed | Every row defers to the A.1 verdict; built-ins cover four rows; no re-adjudication | 01-stack A.1/C4 |
| 15 | §48 "production signing must never be casually exposed" | FINANCIAL_SIGNING is permanently agent-unreachable (zero agent-facing instances), Terraform-enforced | 01-stack A.3 R2/R3; NFR-11; 05-lld §2.4 gate 6 |
| 16 | §49 `get_merchant_balance` / `get_settlement` | Derived-balance query semantics (no balance column); `get_sweep` vocabulary; phase-2 + gate + GD entry | 04-lld §3; principle 31; CR-04/CR-05 |
| 17 | §53 gates G1–G5 as future approvals | G1/G2/G5 recorded satisfied 2026-10-05 with evidence; G3 = GD-56; G4 dormant | DESIGN + reviews; ADR-0002/0004/0007; GD-12/GD-56 |
| 18 | §72 `workers/` + invented worker names; `packages/` domain grab-bag; `contracts/`; `merchant-dashboard` | `services/` with canonical names verbatim; consolidated packages (chain-adapter, ledger, shared, api-contract, auth, observability, config); `contracts/` omitted; `dashboard`; `integrations/woocommerce/` added; tests/ = III.4 lanes | charter §2.4/§2.5; DESIGN II.2.1; GD-12; 03-lld §8 |
| 19 | §73 its own 18-step bootstrap | ONE unified sequence merging §73 with 02-bootstrap §42 P1–P8; supersedes both; 02-bootstrap wins on content divergence | 02-bootstrap §42; senior review §7 |
| 20 | §74 checklist of documents "to exist" | Pre-satisfied annotations with evidence pointers; transcription ≠ creation | 02-bootstrap §19 mapping table |
| 21 | §76 lanes incl. an active smart-contract lane | Lanes = simple / normal / financial / production; contract lane dormant | GD-12; 02-bootstrap §32 |
| 22 | §68 separate master system graph | Not redrawn; superseded by 01-stack B.2 + §78 (single source) | anti-drift (02-bootstrap §19 rule, applied to diagrams) |
| 23 | §5 requires GRAPH_ENGINEERING/AGENT_ROLES/VERIFICATION_POLICY/HUMAN_GATES docs that 02-bootstrap §19 lacks | Added as four extension rows to the §19 table with source mappings (§58) — extension, not fork | paste §5 ∩ 02-bootstrap §19 regime |
| 24 | §§50–52 "analyze/decide before implementation" | Already decided; pointer sections live in `04-graph-catalog-roles.md` §5 (coverage map routes there) | charter §2.7/§2.1; 04-lld §3/§3.5; ADR-0002/0004 |

## Open items — adjudicated (senior review 2026-10-05)

All eight items are closed by ruling below. Original numbering kept.

1. **RATIFIED — `services/`.** Charter §2.5 names every worker a *service* ("Service decomposition (canonical names — use verbatim)") and the deployment baseline runs one ECS service each (charter §2.14; DESIGN I.7); the paste's `workers/` + invented names would fork canonical vocabulary. The §72 tree is final as drawn.
2. **RATIFIED — `integrations/woocommerce/`.** In-monorepo under `integrations/` for CI now (own PHP lane, 03-lld §8); mirror out to a public repo at WP.org submission (DoD 24). GD-41 branding gates the slug either way — nothing is lost by deferring the split.
3. **APPLIED — the three cross-file extensions.** Executed by this review against the approved files, each with an amendment-log entry: (a) 01-stack A.1 gains the "Graph Engineering (native structure)" research-at-bootstrap row (resolved at unified step 3; §6 fallback on unsupported; never a parallel runner); (b) 02-bootstrap §19 gains the four graph-OS doc rows per §58's source mappings; (c) 02-bootstrap §22 gains `graph.md` + `production.md`. All three extend, none contradicts; B1/B2's verdicts unchanged.
4. **CONFIRMED — master-graph table status.** P7 keeps phase-execution authority; §10 is the graph-OS view; the both-files-edit rule stands. The residual hazard was label collision across the three M-namespaces — closed by the disambiguation line added to §10 (execution authority is always DESIGN Part III).
5. **CONFIRMED — step-16 merge.** One pass, two checklists, total stays 18 — symmetric with the paste's own count, which keeps the §73↔§74 audit trail clean. The 19-step renumbering alternative is rejected.
6. **RESOLVED — §§50–52 disposition.** G2 *did* write them, correctly, as pointer sections (`04-graph-catalog-roles.md` §5 — incl. the retained §50 per-state checklist and the §52 three-axis independence mechanism); nothing is re-decided there. The coverage map above now routes 50–52 to 04 §5; no further author needed.
7. **VERIFIED — cross-references resolve.** G2 landed; its registry is file-section **§4** (adapting paste §46) — the "§46" citations in §58 and step 9 were corrected accordingly. `VERIFICATION_POLICY.md`'s sources (this file §§7–9/54–55 + DESIGN III.4 + 02-bootstrap §27) and `GRAPH_ENGINEERING.md`'s (this file + 04's workflow shapes) all resolve.
8. **CONFIRMED — graph-state as rebuildable context.** §77 states it correctly as policy-if-the-feature-exists (the II.4.8 analogy), inventing no feature semantics. Kept as written, including the rider: if step 3 finds the installed version gives graph-state stronger semantics, the step-3 verdict restates this rule against the real feature — state may accelerate orchestration, never change a decision.
