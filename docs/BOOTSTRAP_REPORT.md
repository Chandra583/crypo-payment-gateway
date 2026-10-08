# BOOTSTRAP_REPORT.md — Phase 0 (unified step 18)

**Issued:** 2026-10-07 · **Format:** 03 §75 (23 sections) / 02 §43 · **Status: `APPROVED` by the operator 2026-10-08** — this closed Phase 0's one human gate (PHASES.md §2 exit gate) and satisfied Phase 1's entry criterion; execution moved to Phase 1 Foundations at P1.T1. **No product code was written in Phase 0.**
> **Approval record (2026-10-08).** The operator approved this report verbatim ("bootstrap approved"); no report section was re-opened or amended by the approval. The `AWAITING_HUMAN` verdicts recorded in §19 and §23 are the **historical state at issue time** and are deliberately left as written — they are the execution record of Phase 0, not a live status. Live status is this header. Blockers unchanged by the approval and still carried forward: **GD-56/O7** (blocks mainnet alpha, human gate G3 — surfaced in every phase report until closed, 02 §12), **GD-01/O6** (blocks GA), **GD-05/O1 + GD-10/O2** (block Q1 exit). Record: `docs/IMPLEMENTATION_PLAN.md` §3; `docs/DECISION_LOG.md` Live updates; `docs/HUMAN_GATES.md` §2.
**Sources:** PHASES.md §2; `docs/INITIAL_AUDIT.md`; `docs/CLAUDE_CODE_STACK.md`; W1/W2/W3 execution records (git log `8155764..HEAD`); the vendored design package `docs/design/`.

## 1. Executive summary
The engineering operating system is stood up: governance (CLAUDE.md, RULES.md, 10 scoped rule files), security baseline (hardened .gitignore, placeholder-only .env.example, six-gate fail-closed CI), the full 30-row docs tree (21 content docs + OS docs + registers), 14 ADRs, 7 Q1 workflow specs, the tool audit (nothing installed), and the completed master-goal-graph plan. All 18 unified bootstrap steps executed; validation and security passes clean. The repo is ready for Phase 1 Foundations the moment the operator approves.

## 2. Repository audit
Greenfield + vendored design package — full intake in `docs/INITIAL_AUDIT.md`. T1.S2 retired-literal grep: **clean** (hits only in instruction-text/historical-record classes). **Finding R-1 (hygiene):** `gateway-design/` (18 files) is git-tracked at the repo root AND vendored at `docs/design/` — a duplicate source of truth (02 §19). *Recommendation: `git rm -r gateway-design/` after approval (content identical; recoverable from history); docs/design/ is the copy of record.*
> **R-1 EXECUTED 2026-10-07** (operator-authorized curation: "arrange the folder structure … delete what we don't need — we push important only to GitHub"): `gateway-design/` removed in commit `c9c2a3b` after a full recursive diff verified all 18 files byte-identical to `docs/design/`. Same authorization, commit `abcfe0b`: `cryptrum/verification-report.md` **preserved** at `docs/design/teardown/verification-report.md` (provenance for the verified teardown final already vendored there), then `cryptrum/` (9 intermediate-research files: 00-brief, 01–06 per-agent files, superseded `synthesis.md`) and `docs/design/bootstrap/inputs/` (4 verbatim operator drafts, superseded by the adapted bootstrap files whose deviations appendices record every change) removed. Everything removed is recoverable from git history (pre-curation tip `6bdf1b7`). Full record: `docs/INITIAL_AUDIT.md` §8.

## 3. Current architecture
Fully designed before code: `docs/design/DESIGN.md` (master HLD/LLD, 12 diagrams) + charter + five LLDs; summarized in `docs/ARCHITECTURE.md`. One idea: disclosed short-dwell custody — per-payer HD addresses, one-hop direct sweep to the merchant's payout binding, isolated KMS signer, double-entry ledger, fees never deducted from the payment flow.

## 4. Current Claude Code environment
Claude Code **v2.1.286**. Built-ins verified present 2026-10-07: `/code-review`, `/security-review`, `/simplify`, `/init`, dataviz, run, Workflow tool + workflow-authoring, native plugin/skill search, session auto-memory, subagent orchestration. Detail: `docs/CLAUDE_CODE_STACK.md` §1.

## 5. Installed plugins
**None added.** Org plugin catalog returned no listings for any audited query.

## 6. Installed skills
**None added** beyond environment built-ins (§4).

## 7. Installed MCPs
**None added.** Notable discovery: an **official TronScan MCP server exists** (vendor-published, ~119 read tools) — this **updates** the design's "no established TRON MCP" assumption (01-stack C2). Recorded in the living registry as official-vendor / READ_ONLY_PUBLIC class / **not installed** (operator silent, A.0-5).

## 8. Skipped tools and why
Per A.0-5 (operator silence ⇒ not installed; gate points 3–8 reserved for human-paired install time): **ECC** (exists; overlap-audit-before-adoption mandated) · **gstack** (identity ambiguous — 4 candidate repos; pinned plain-git-flow default stands) · **Trail of Bits skills** (exists, official; strongest adopt candidate, Q1 wk 2 gate) · **crypto-payments skill** (no canonical artifact; C5 subordinate-or-reject recorded) · **UI/UX Pro Max** (exists; gate + overlap vs frontend-design before Q2) · **TronScan MCP** (§7) · **"Claude Security"** (resolved: = built-in `/security-review`; O3 closed to default) · **Superpowers / Claude-mem / MCP Builder** (rejected/deferred per registry). Full table: `docs/CLAUDE_CODE_STACK.md` §2.

## 9. Graph engineering architecture
Step-3 verdict (`CLAUDE_CODE_STACK.md` §3): `.claude/workflows/` is a real feature (dynamic workflows; Workflow tool verified live); `.claude/graph-state/` **does not exist** → **03 §6 fallback adopted:** orchestrator + role agents + Workflow tool for single-session fan-outs; workflow specs of record in `docs/workflows/`; long-horizon state in `docs/IMPLEMENTATION_PLAN.md` + PHASES.md + `docs/DECISION_LOG.md`. No invented runner. Governance: `docs/GRAPH_ENGINEERING.md`.

## 10. Master goal graph
`docs/IMPLEMENTATION_PLAN.md` — M0–M18 mapped to phases with the four design-ruled corrections (ledger in Foundations; settlement = per-payment sweep; refunds narrowed; sandbox-is-staging); completed and bound to the tracker at P0.T17.

## 11. Workflow graph catalog
30 graphs adjudicated in `docs/design/bootstrap/04-graph-catalog-roles.md`; the Q1 shortlist instantiated as specs: 02 architecture-decision, 03 generic-payment-feature, 05 blockchain-ingestion, 06 confirmation-finality, 08 ledger, 19 database-migration, 27 code-review (`docs/workflows/`).

## 12. Agent registry
`docs/AGENT_ROLES.md` — 32 roles (incl. TRON Specialist, Treasury Operator; contract roles dormant) → 7 hats; worker/verifier separation per `docs/VERIFICATION_POLICY.md`.

## 13. Financial invariants
INV1–18 seeded into RULES.md §§2–3 and verified present at T16 (incl. no-key-export 4.1, confirmed-never-reverts 3.2–3.3, suspension-never-blocks-sweeps, sole-settled-writer, no pooled fee balance, dwell SLO). Canonical list: 03 §43 (+known F18 miscite note, §19 below).

## 14. Blockchain invariants
03 §44 list (+6 TRON rows) summarized in `docs/BLOCKCHAIN_SPEC.md`; enforced via the 02-lld signer guards and confirmator policy (Phase 2 deliverables).

## 15. Security model
RULES.md §4 + `docs/SECURITY.md` + zones (`docs/design` II.5.2). CI: six gates **fail-closed from day one** (`.github/workflows/ci.yml`, YAML-validated; gates 5–6 join at P1 per header note). Branch protection on `ci-gates-complete` must be set on the hosting side once a remote exists (operator/GitHub setting).

## 16. Human gates
`docs/HUMAN_GATES.md`: G1/G2/G5 **satisfied 2026-10-05 with evidence**; G3 = GD-56 **open, blocks mainnet alpha**; G4 dormant (no contracts); G6 = dated sequence (GD-56 → counsel-partial alpha OK → DoD-25 + GD-01 full → GA); G7/G8 = dual-control ops.

## 17. Architecture decisions
`docs/adr/`: 0001 convention; 0002–0008 recorded-decided (custody, chains, ledger, database, events, signer, webhooks); 0009–0014 proposed-stubs bound to GD-05/56/03/52/01/59.
> **ADR count corrected 2026-10-07 (C2 senior review):** `0010-seed-dr-kms-outage.md` existed on disk but had never been committed — the `.gitignore` blanket guard `*seed*` silently excluded it, so the committed set was 13 of the 14 reported in §1 (finding: `docs/INITIAL_AUDIT.md` §8). Remediated per the `.gitignore` NOTE's own procedure: the file was read in full and content-verified secret-free (pure GD-56 governance stub — no key material), and an explicit reviewed exact-path re-include rule was added below the guard. All 14 ADRs (0001–0014) are now git-tracked; the `*seed*`/`*mnemonic*` blanket guards remain in force for everything else. Record: `docs/INITIAL_AUDIT.md` §8–§9.

## 18. Risks
(1) GD-56 + GD-01 timing — the only alpha/GA blockers; counsel lead time is the long pole. (2) GD-05/GD-10 procurement gates the first testnet E2E (Q1 exit). (3) TRON energy economics constants ⚠ (recalibration job planned). (4) Q3 workload concentration (mitigated by P-13d pull-ins). (5) Duplicate design tree (R-1, §2 — resolved: executed 2026-10-07). (6) Known F18 miscite in the vendored package (accepted, recorded). (7) Star counts in the tool audit are search-reported, not repo-verified.

## 19. Unknowns / decisions requiring product input
The operator track (PHASES.md §11; `docs/DECISION_LOG.md`): **O1/GD-05** RPC vendor pair (Q1 exit) · **O2/GD-10** token-contract registry (Q1 exit) · **O6/GD-01** counsel (partial = alpha; full = GA) · **O7/GD-56** seed-DR posture (blocks alpha; ADR-0010 — now git-tracked, §17 note) · O3/O4 resolved to defaults this phase ("Claude Security" = built-in; crypto-payments = none) · GD-04 brand · GD-03 IDV · GD-59 price feed · GD-55 MLRO · plan pricing values · ECC/ToB/UI-UX adoption decisions (Q1 wk 2 gates). R-1 (§2) is resolved — operator approved and the removal was executed 2026-10-07.

## 20. V1 scope
Charter §1 / `docs/PRD.md`: payment acceptance (7 chains), direct sweep settlement, webhooks, checkout, dashboard + KYB + billing, WooCommerce, sandbox — mass payouts/POS/Shopify/xpub = designed Phase-2; swap/card/wallet = out of scope.

## 21. Implementation roadmap
PHASES.md (plan of record, P2-reviewed) + `docs/IMPLEMENTATION_PLAN.md`. Critical path P0→P1→P2→P3→P6→P7 ≈ 26–35 wks; GA plan month 9 (estimate band late 6–9).

## 22. Recommended first graph
**Phase 1 Foundations, task P1.T1** (monorepo per §72 tree + CI gates go green-able) under workflow spec `03-generic-payment-feature` discipline, with **O1 (GD-05) and O2 (GD-10) chased in parallel immediately** — they gate the Q1 exit, not the first commit.

## 23. Verification results
T1.S2 grep **clean** (transcript in INITIAL_AUDIT) · T15 spine validation **PASS** (zero contradictions; 4 annotated deviations are design-ruled) · T16: secret scan of the committed tree **clean** (only documented `sk_live_` format mentions); `.env.example` placeholders-only verified; CI fail-closed verified; R1–R8 restated and present (RULES §10); invariant substances verified; `/security-review` note — the built-in is diff-based and a docs-only bootstrap has no code diff, so a manual equivalent was run and recorded; the tool gates every PR from Phase 1 · §74 acceptance checklist: all rows satisfied or carrying pre-satisfied evidence pointers (design-package items) · 03 §71 output standard: **Final status `AWAITING_HUMAN`.**
