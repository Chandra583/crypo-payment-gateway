# INITIAL_AUDIT.md — Design-package intake report (Phase 0, P0.T1.S2)

**Sources:** `docs/design/00-design-charter.md`; `docs/design/DESIGN.md` (Parts 0, IV.1, IV.3, Appendices A/B); `docs/design/FIX-PLAN.md`; `docs/design/bootstrap/02-project-bootstrap.md` §0, §19, §42 P1; `docs/design/bootstrap/03-graph-os-core.md` §72–§73; `docs/design/bootstrap/senior-review.md` (F1, G-F1, G-F10); `PHASES.md` §2.

Date: 2026-10-07. Author: BA1 (Governance & Security-Baseline Author); finalized 2026-10-07 by W2 (Docs Tree author, P0.T1.S2 close-out — formal grep record added in §6, F18 acceptance in §7; no substantive drift from the draft). This is the intake report mandated by 02-bootstrap §42 P1: the repository is greenfield, so the audit is an inventory of the vendored design package, its binding order, its frozen interfaces, its blockers, and the design→repo plan — plus the retired-literal grep transcript.

## 1. Asset inventory (`docs/design/`)

| File | One-line description |
|---|---|
| `00-design-charter.md` | Binding charter: pinned decisions §2.1–§2.15, role assignments, consistency rules (supreme within the package) |
| `01-hld.md` | HLD (Agent A): context/container/deployment views, trust zones, NFRs, tech rationale, risks R-1…R-10 |
| `02-lld-chain.md` | LLD-B: watchers, confirmator, sweeper, signer, derivation, reorg, nonce contract, invariants I-1…I-12 (§11) |
| `03-lld-api-integrations.md` | LLD-C: public API, idempotency, error catalog, checkout, webhook delivery, sandbox, WooCommerce plugin |
| `04-lld-data-billing.md` | LLD-D: 53-table registry + DDL, double-entry ledger + posting rules R1–R9, metering/billing, queues, caching, retention |
| `05-lld-security-dashboard-ops.md` | LLD-E: threat model, key zones, CI gates (§2.4), auth/RBAC/step-up, dashboard/admin IA, observability, runbooks RB-01…RB-10 |
| `DESIGN.md` | Master synthesis (Agent F): Parts 0–IV, GD register IV.1 (59 open + 6 closed), ID registry IV.3, Appendix A conflict records, Appendix B patch log |
| `DIAGRAMS.md` | Consolidated diagram set (index in DESIGN IV.4: 21 diagrams) |
| `FIX-PLAN.md` | Binding 2026-10-05 patch wave: pinned artifacts P-01…P-14 + per-file change lists FX1–FX4 |
| `bootstrap/01-stack-and-workflow.md` | Claude Code stack authority: tool audit procedure (A.0–A.2), AI-safety rules A.3 R1–R8, delivery workflow, org chart |
| `bootstrap/02-project-bootstrap.md` | Bootstrap manual (44 sections, binding): governance files, §19 docs tree, §42 phases P1–P8, deviations appendix |
| `bootstrap/03-graph-os-core.md` | Graph Engineering OS core: principles, node contract, result states, human gates §53, §72 target tree, §73 unified 18-step order |
| `bootstrap/04-graph-catalog-roles.md` | Graph catalog (workflow shapes) + agent-role registry §4 |
| `bootstrap/senior-review.md` | Senior-review record 2026-10-05: findings F1/G-F1…G-F10, drift fixes, APPROVED-WITH-EDITS verdict |
| `bootstrap/inputs/bootstrap-original.md` | Operator's original bootstrap draft, preserved verbatim for audit (historical; pruned 2026-10-07 — §8) |
| `bootstrap/inputs/graph-os-original.md` | Operator's original Graph OS paste, preserved verbatim (historical; pruned 2026-10-07 — §8) |
| `bootstrap/inputs/stack-tree.txt` | Operator's proposed tool-stack tree, verbatim input (historical; pruned 2026-10-07 — §8) |
| `bootstrap/inputs/workflow.txt` | Operator's proposed workflow paste, verbatim input (historical; pruned 2026-10-07 — §8) |
| `teardown/synthesis-final.md` | Cryptrum competitor teardown ("T §n" citations resolve here): build-equivalent spec §12, Adopt/Adapt/Avoid §13 |

## 2. Binding / authority order

Per 02-bootstrap §41 and 03-graph-os-core §3 (identical chains; confirmed by 01-stack A.3 R7):

`CLAUDE.md → RULES.md → docs/design/ (charter supreme → FIX-PLAN → DESIGN.md → 01–05 LLDs) → docs/PRD.md → docs/ARCHITECTURE.md → domain docs → ADRs → graph workflows → implementation → test/evidence.`

Repo docs **summarize and point**; they never fork the design package. The package stays authoritative until a repo doc's header explicitly declares supersession of a named section (02-bootstrap §19 rule). Conflict rules: security > convenience; financial safety > generic preference; decided architecture > assumption; record disagreement via GD register/ADR, never silent divergence (charter §0).

## 3. Frozen-interface list and owners (DESIGN.md Part 0 §0.4)

Interface ownership per charter §5.4; the frozen surfaces as DESIGN 0.4 maps them:

| Owner | Frozen interfaces | Deep-detail location |
|---|---|---|
| Orchestrator (charter) | All §2 pins: services, states, webhook contract, API conventions, ID prefixes, billing model, security + deployment baselines | `00-design-charter.md` §2 |
| B (chain) | `signer` API + policy guards + refusal enum (P-06), chain-event schema, `ChainAdapter` TS interface, nonce contract, `sweeps.finality` payload (P-01), `gas_cost` DTO (CR-09) | `02-lld-chain.md` §1.2, §2.6, §6.7a, §7.3, §9 (end-of-file freeze note) |
| C (API) | Public API `/v1` + HMAC canonical string, webhook contract & payloads, checkout session, closed 20-slug error catalog (P-02), plugin contract | `03-lld-api-integrations.md` §2–§6; DESIGN II.2–II.3 |
| D (data) | Table registry (53 tables), DDL, ledger accounts + posting rules R1–R9, queue names, counter keys | `04-lld-data-billing.md` §0–§5 |
| E (security/ops) | Session/auth contract, step-up + destination lifecycle, RBAC matrix, audit taxonomy, SLO/alert definitions | `05-lld-security-dashboard-ops.md` §2–§8 |

Changes to any frozen interface go through the DESIGN 0.4 owner mapping and update DESIGN Appendix A (02-bootstrap §41 addition).

## 4. Current blockers

| Item | What it is | Blocks |
|---|---|---|
| **GD-56** | Seed-DR & KMS regional-outage posture (KMS-durability-only vs multi-region replication vs sharded offline backup); leadership + B sign-off; = human gate G3 | **First mainnet alpha** (DESIGN IV.1; 03-graph-os-core §53; ADR-0010 stub) |
| **GD-01** | Operating jurisdiction + licensing posture for disclosed short-dwell custody (counsel; teardown §10.6 question set) | **Mainnet GA**; counsel's written OK (GD-01 partial) additionally gates the Q2-exit alpha (P-13c) |
| **GD-05** | RPC vendor pair per chain (pricing, SLA, archive); procurement shortlist, owner B + A | **Q1 exit** (testnet chain spine needs real vendors); ADR-0009 stub |
| **GD-10** | Canonical USDT/USDC contract addresses + decimals per chain incl. testnet equivalents; owner B + D | **Testnet E2E / Q1 exit** (asset catalog seed) |

All four are surfaced in every phase report until closed (02-bootstrap §12; PHASES.md Phase 1 entry criteria chase GD-05/GD-10 as O1/O2).

## 5. Design→repo plan

The repository is built by transcription, not invention: the target tree is 03-graph-os-core §72 (4 `apps/` + 9 `services/` incl. the isolated `signer`, shared `packages/` incl. `chain-adapter`/`ledger`/`api-contract`, `migrations/`, `tests/` lanes, `infrastructure/`, `integrations/woocommerce/`, and `docs/` carrying the 30-row 02-bootstrap §19 tree with the vendored `docs/design/` package). Execution order is `PHASES.md`: Phase 0 (this bootstrap — governance, docs tree, ADRs, graph OS; **no product code**; ends in a hard STOP for operator approval) then Phases 1–7 following the DESIGN III.1 dependency spine (`F→S→W→CFM→SW→TR`), with the six 05-lld §2.4 CI gates blocking from day one and Phase 1 (Foundations) delivering monorepo + schema + ledger core + posting library before any payment feature.

## 6. Retired-literal grep transcript

Run 2026-10-07 over the whole of `docs/design/` (recursive, incl. `bootstrap/`, `bootstrap/inputs/`, `teardown/`). Precedent: senior-review F1 (the `'timeout'` expiry literal) and G-F1 (the `§3.7` citation drift), both fixed 2026-10-05 before vendoring. Classification legend — **expected-historical**: FIX-PLAN quotes-by-design, `inputs/` verbatim pastes, DESIGN Appendix A conflict records, senior-review/amendment-log records; **unexpected**: a live use of a retired literal (would be a finding).

| Pattern | Hits | Classification |
|---|---|---|
| `wh_evt_` | FIX-PLAN.md:47 (FX3 retire instruction); senior-review.md:182 (G-F10 zero-hit sweep record) | All expected-historical |
| `billing.gas` | FIX-PLAN.md:43 (CR-09 removal instruction); senior-review.md:182 (sweep record) | All expected-historical |
| `merchant_payout_addresses` | FIX-PLAN.md:43 (CR-07); senior-review.md:182; DESIGN.md:1030 + 1730 (Appendix A / addendum rename records: "`payout_destinations` is canonical") | All expected-historical |
| `watch_addresses` | FIX-PLAN.md:43 (CR-18/19); DESIGN.md:1030 + 1776–1778 (CR-19 conflict record: folded into `deposit_addresses`) | All expected-historical |
| `secret_hash` | FIX-PLAN.md:47 (CR-03); DESIGN.md:1714 (Appendix A record: `secret_enc`+`dek_id` win) | All expected-historical |
| `pay:{payment_id}:sweep` | FIX-PLAN.md:15 (P-03 removal instruction); senior-review.md:182 (sweep record) | All expected-historical |
| `'timeout'` expiry literal | 04-lld §2.2 amendment log (line 9) + DDL comment (line 210, notes the retirement — live CHECK is `('window_elapsed','canceled')`); 02-bootstrap §4 resolution note; senior-review F1 records (lines 15/34/97); DESIGN.md:1825 (Appendix B V-wave bullet). Note: 04-lld line 755 `'timeout'` is the **unrelated** webhook-delivery `outcome` enum, explicitly cleared by senior-review F1 | All expected-historical; no live `expiry_reason` use of `'timeout'` |
| stale `§3.7` reconciliation citations | senior-review.md (G-F1/G-F9 fix records ×5); amendment logs in 02-bootstrap:11, 03-graph-os-core:7, 04-catalog:6 + :461 (all record the fix to §3.5); teardown:66 ("Agent 2 §3.7" — a teardown-internal citation, different document, not the drift class) | All expected-historical; zero live stale citations |

**Unexpected hits: none.** No design file was modified by this audit.

**Verdict: CLEAN.**

**Formal record (P0.T1.S2):** T1.S2 retired-literal grep run 2026-10-07 by orchestrator — clean (hits only in instruction-text/historical-record classes); known F18 miscitation (03-graph-os-core §43 INV16 cites 04-lld §4.6, actual §4.7) accepted as recorded.

## 7. Residual notes

- The one real design bug of this class (`expiry_reason` `'timeout'`) was found and fixed by the 2026-10-05 senior review before vendoring; the vendored package is consistent (`window_elapsed | canceled` everywhere live).
- **Known miscitation F18, accepted (not a literal-class finding):** `03-graph-os-core.md` §43 INV16 ("suspension never blocks sweeps") cites `04-lld §4.6`; the dunning/suspension rule actually lives at **04-lld §4.7** (§4.6 is the timezone policy). The invariant's substance is correct and matches DESIGN II.4.6 (Rule 4); the design package is not modified by this audit — carried here as the correction of record.
- Register size: 59 open + 6 closed = 65 GD entries (GD-01…GD-59; DESIGN IV.1). The live copy lands in `docs/DECISION_LOG.md` (P0.T7.S2, authored by a sibling agent).
- Procurement list carried forward per 02-bootstrap §11: GD-03 (IDV), GD-05 (RPC pair), GD-59 (price-feed vendor).

## 8. Post-bootstrap curation (2026-10-07)

Executed after the Phase-0 report was issued, on explicit operator authorization ("arrange the folder structure in correct order and delete what we don't need — we push important only to GitHub"). No design file was edited; `docs/design/` remains the frozen copy of record. **Everything removed is recoverable from git history** (pre-curation tip `6bdf1b7`; last-present revision for every removed path is the parent of its removal commit).

**Removed:**

- `gateway-design/` (18 files) — finding R-1 executed in commit `c9c2a3b`. Verified first by full recursive diff: all 18 files byte-identical to `docs/design/`; the only delta was `docs/design/teardown/`, which exists only in the copy of record.
- `cryptrum/` (9 of 10 files) — commit `abcfe0b`. Intermediate teardown research: `00-brief.md`, per-agent working files `01`–`06`, and the superseded draft `synthesis.md`. The verified final (`synthesis-final.md`) was already vendored byte-identical at `docs/design/teardown/synthesis-final.md` (P0.T1.S1), so every live "T §n" citation still resolves.
- `docs/design/bootstrap/inputs/` (4 files) — commit `abcfe0b`. The operator's verbatim pasted drafts (`bootstrap-original.md`, `graph-os-original.md`, `stack-tree.txt`, `workflow.txt`), superseded by the adapted bootstrap files `01`–`04` whose deviations appendices record every change made to them.

**Preserved (moved):** `cryptrum/verification-report.md` → `docs/design/teardown/verification-report.md` (commit `abcfe0b`) — the verification record backing the teardown final; `docs/design/teardown/` now holds the verified final plus its verification report.

**Recorded deviation (no design edit):** 03-graph-os-core §72's vendoring comment describes `docs/design/` as including the `inputs/` set, and §1 above inventoried it at intake. This pruning is an operator-directed deviation from that comment, recorded here rather than by editing the frozen package; frozen-file references to `bootstrap/inputs/…` and `gateway-design/…` (provenance lines, senior-review/amendment records, §72 comment) are retained untouched as historical provenance and no longer resolve to checked-out paths — resolve them against git history at `6bdf1b7`.

**Reference sweep:** living docs (`README.md`, `PHASES.md`, `docs/BOOTSTRAP_REPORT.md`, this file) updated to point at surviving paths in the commit that introduces this section; `CLAUDE.md`, `RULES.md`, `.claude/rules/*`, `.github/`, `docs/adr/`, `docs/workflows/` and the remaining `docs/*.md` had no references to removed paths. The §6 grep-transcript wording ("incl. `bootstrap/inputs/`") and the checked P0.T1.S1 task text in PHASES.md describe completed runs/operations and are deliberately left verbatim as execution records.

**Push-readiness finding (pre-existing, outside curation scope — requires human review):** `docs/adr/0010-seed-dr-kms-outage.md` exists on disk, is referenced by DISASTER_RECOVERY.md, WALLET_SECURITY.md, DECISION_LOG.md, BOOTSTRAP_REPORT.md §17/§19 and ADR-0007, but has **never been committed**: the `.gitignore` blanket guard `*seed*` (line 26) silently excludes it, so it is absent from history and would be absent from any push (the committed ADR set is 13 files, not the reported 14). The file is a secret-free governance stub — exactly the class the `.gitignore` NOTE anticipates. Per that NOTE, the fix is an explicit, human-reviewed re-include rule (`!docs/adr/0010-seed-dr-kms-outage.md`) followed by `git add`; not applied here because `.gitignore` is the P0.T4 security baseline and its own policy requires human review for any `!` rule.

> **REMEDIATED 2026-10-07 — C2 (Principal Architect, senior review of the curation), §9.** The review the NOTE requires was performed: the file was read in full and content-verified secret-free — pure GD-56 governance prose (status, DR-posture context, the three decision options, consequences, doc citations); no key material, no mnemonics, no secrets, no encoded blobs. The exact-path re-include rule was added directly below the `*seed*` guard with a review comment, and the file was staged and committed. Post-change verification: `git check-ignore` confirms `.env`, `foo.pem`, `mnemonic.txt`, `node_modules/x`, `terraform.tfstate`, `secrets/k`, `mykey.key` and a hypothetical `docs/adr/seed-notes.md` all remain ignored — only the exact ADR-0010 path is re-included. The committed ADR set is now 14 of 14; BOOTSTRAP_REPORT §17 (count note) and §19 (O7 row) annotated.

## 9. C2 senior review (2026-10-07)

Audit of the operator-authorized curation executed by C1 (commits `c9c2a3b`, `abcfe0b`, `82fda78`; 31 deletions, 1 preserving move, 4-file reference fix), performed by C2 (Principal Architect). Every claim below was re-verified against the repository and git history, not taken from C1's records.

**Verdict: APPROVED-WITH-FIXES** — C1's three curation commits contain **zero defects**; the one fix applied by this review is the ADR-0010 re-include (adjudication Q1 below), the single authorized security-baseline edit.

### Findings

| # | Severity | Finding | Disposition |
|---|---|---|---|
| C2-1 | High (push-blocking) | `docs/adr/0010-seed-dr-kms-outage.md` on disk but never committed — `.gitignore` `*seed*` blanket guard silently excluded it; committed ADR set was 13/14 while DISASTER_RECOVERY.md, WALLET_SECURITY.md, DECISION_LOG.md, BOOTSTRAP_REPORT §17/§19 and ADR-0007 all reference it (C1's finding, §8; verified: `git check-ignore -v` → `.gitignore:26:*seed*`; `git log --all -- <path>` empty) | **Fixed this review** — content-verified re-include per the `.gitignore` NOTE's own procedure (record in §8 above) |
| C2-2 | None (verification) | Deletion set exact: `gateway-design/` 18 files (`c9c2a3b`), `cryptrum/` 9 files + 1 move (`abcfe0b`), `docs/design/bootstrap/inputs/` 4 files (`abcfe0b`); byte-identity independently re-verified: `git diff 6bdf1b7:gateway-design 6bdf1b7:docs/design` → sole delta is `teardown/synthesis-final.md`, which exists only in the copy of record; spot retrievals (`cryptrum/00-brief.md`, `gateway-design/DESIGN.md` at `6bdf1b7`) succeed | No action |
| C2-3 | None (verification) | Nothing important lost: `docs/design/` = 16 files incl. DIAGRAMS.md + bootstrap/senior-review.md; 30 `docs/*.md` (21 content docs + OS docs/registers), 7 `docs/workflows/` specs, 10 `.claude/rules/` files, CI workflow — all intact; "Sources:" header count outside `design/` identical pre/post curation (9 hits in 9 files at both `6bdf1b7` and HEAD) | No action |
| C2-4 | None (verification) | Reference sweep re-run over all `*.md` outside `docs/design/`: every hit for `gateway-design/`, `cryptrum/`, `bootstrap/inputs` is a declared historical-record exception (PHASES.md P0.T1.S1 task record; §6 grep-transcript wording), an annotated intake/entry-criteria record (§1 rows, PHASES.md Phase-0 entry criteria), or a curation-note self-reference (README curation note, BOOTSTRAP_REPORT §2 R-1 record, §8 here). Zero unexplained references; frozen `docs/design/**` provenance references untouched by design | No action |
| C2-5 | Nit (non-blocking) | §72-tree rows not yet on disk: `.claude/settings.json` and `package.json` — both belong to the P1.T1 monorepo build step (Phase 0 scaffolds nothing beyond governance + docs; "no directories created merely to match an example"); `infrastructure/ci/` will join `.github/workflows/ci.yml` (functional GitHub-required location) at Phase 1 | Deferred to Phase 1; pre-dates curation, not a curation defect |

### Adjudication of C1's open questions

- **Q1 (ADR-0010):** finding VALID and remediated by C2 — see §8 REMEDIATED note; this is the one security-baseline edit the review was authorized to make (the operator's "push important only" directive requires all 14 ADRs, and the file is content-verified secret-free).
- **Q2 (§8 recording vs editing frozen files):** CONFIRMED correct — the §72-inputs deviation is recorded here, frozen design files are never edited, and 03-graph-os-core §72's vendoring comment stays as written (historical).
- **Q3 (historical-record references):** CONFIRMED — the PHASES.md P0.T1.S1 checked-task record and the §6 grep-transcript wording stay verbatim as execution records; both describe completed operations, not live paths.
- **Q4 (F18):** stays OPEN by explicit operator decision (the operator previously reverted exactly this edit) — not fixed; verified recorded at PHASES.md F18 row, §6 formal record and §7 above, correctly pointed at the surviving `docs/design/bootstrap/03-graph-os-core.md`.
- **Q5 (process deviations):** ACCEPTED — the full recursive diff is strictly stronger verification than the planned samples; the pre-publication commit amend leaves no orphan reference (repo-wide grep for the stale hash `c4cb57e`: zero hits; every hash cited in docs — `8155764`, `6bdf1b7`, `c9c2a3b`, `abcfe0b` — resolves in history).

### ADR-0010 remediation record

Content review: file read in full by C2 — a 19-line governance stub for GD-56 (status/context/options/consequences/sources); the context *describes* the DR posture ("the seed exists only as a KMS-wrapped ciphertext — no mnemonic was ever displayed") and contains zero key material, zero secrets, zero encoded blobs. Remedy: comment + exact-path negation `!docs/adr/0010-seed-dr-kms-outage.md` inserted directly below the `*seed*` guard (the explicit human-reviewed `!` rule the NOTE requires); file staged and committed with this section. Post-change `git check-ignore` spot-checks: all junk classes still ignored (env files, PEM/key material, mnemonic/seed-named files incl. a hypothetical `docs/adr/seed-notes.md`, `node_modules/`, Terraform state, `secrets/`); only the exact ADR-0010 path is re-included.

### Push-readiness

Tree matches the §72 Phase-0 subset (root governance files, `.claude/rules/`, `.github/workflows/ci.yml`, the 30-row docs tree with vendored `docs/design/` + `teardown/`, 14 ADRs, 7 workflow specs; build directories correctly absent until P1.T1). Working tree clean after the review commit; no remote configured, by design — Phase 0 ends AWAITING_HUMAN and the operator owns the push.

**READY TO PUSH: YES — 86 tracked files, ~1.5 MiB content (~0.9 MiB estimated full-history push pack); operator pushes (no remote configured).**

## 10. Phase-1 curation (2026-10-12)

Executed on the operator's curation brief ("Curate this repository. Find files that are genuinely unnecessary … Nothing is deleted on a guess. Each removal needs evidence that nothing references or requires it, plus my approval"), approved as **"approve Q1, skip C2"** (2026-10-12). Branch `chore/repo-curation`, cut from `main` at `884e722` (the ADR-0015 layout tip). Inventory run 2026-10-08 and re-confirmed unchanged at the same tip on 2026-10-12. `docs/design/` and `docs/adr/` untouched.

**Result: zero removals.** All 277 tracked files were inventoried against the brief's seven categories; every one is protected, loaded by a tool by convention, or proven in use. Nothing to recover — the pre-curation tip `884e722` is also the post-curation tree apart from this section and its status-log row.

**Removed:** none. **Merged:** none. **Moved:** none.

**Preserved — with the evidence that kept each class:**

- *Generated artifacts (cat. 1):* none tracked. A pattern scan over `git ls-files` for build output, logs, `*.tsbuildinfo`, `dist/`, `.next/`, `coverage/`, OS/editor junk returned 0 hits; 0 binary files tracked. All local build output (`dist/`, `.next/`, `.turbo/`, `node_modules/`, `tsconfig.tsbuildinfo`, `.DS_Store`, `.obsidian/`) is already ignored and was reported only.
- *Byte-identical files (cat. 2):* 8 groups (e.g. `tsconfig.build.json` ×17, `app.module.ts` ×10, `next.config.mjs` ×3, `route.ts` ×3, `next-env.d.ts` ×3). Each tool loads its own copy from the workspace folder (tsc, Nest, Next), so the duplication is per-workspace by convention. Kept.
- *Placeholders (cat. 3):* no `.gitkeep`, no stub READMEs superseded by the ADR-0015 READMEs. The six one-test `packages/*/src/index.spec.ts` files are required: with no test file, `vitest run` prints "No test files found, exiting with code 1", and no workspace sets `passWithNoTests`, so removing them would fail `pnpm run test`.
- *Orphans (cat. 4):* 178 tracked files (170 outside `docs/design/` and `docs/adr/`) have no inbound reference by full path from another tracked file, but each is reached by convention (Vitest spec glob, tsconfig discovery, Next App Router files, Nest relative imports, ADRs cited by number, workflow specs by name) or is protected. The relative-link check over living markdown found 122 links, 0 broken.
- *Dead config (cat. 5):* `.npmrc` is live, proven in a scratch project with pnpm 11.13.0 on Node 22: `pnpm config get registry` follows its `registry=` line, and with `engine-strict=true` an unsatisfiable `engines` makes `npm install` exit 1 (EBADENGINE). `turbo.json` and CODEOWNERS also reference it. `.claude/settings.json` is live: Claude Code enforced its `Read(./.env.*)` deny rule, refusing the curator's reads of `.env.example` during this work.
- *Framework boilerplate (cat. 6):* none — no Next.js sample assets or components, no NestJS sample controller/service; workspaces hold only the health endpoint. `next-env.d.ts` is kept as a framework convention file (operator rule in the brief); the CI lint-typecheck lane runs before any build and is green on `main`.
- *Duplicate docs (cat. 7):* none. Metric: for each pair of living markdown files, distinct lines longer than 40 characters shared, divided by the smaller file's count. The highest pair is 47% (8 of 17: the two watcher READMEs, sharing a template and rule bullets by design); the highest `docs/*.md` pair is 6%. All 30 rows of the 02-bootstrap §19 docs tree are present; `docs/DEPENDENCY_POLICY.md` (outside §19) is referenced by CI, CODEOWNERS and RULES.md.

**Recorded deviations:** none against `docs/design/**` — no path was removed or moved, so no frozen reference was orphaned. Process notes: the C2 adversarial review was skipped by operator direction (with zero executed rows there was nothing to refute); commands ran on Node 22.23.3 from nvm because the shell default is Node 24 (engineStrict unchanged).

**Reference sweep:** not needed — nothing was removed, merged or moved. `README.md` and the CLAUDE.md "Repository structure" are unchanged because the repo map is unchanged.

**Baseline at `884e722` (before this record):** install, build, test, lint, typecheck, format:check all exit 0 (build/test/lint/typecheck: turbo 20/20 tasks each, 0 cached); infrastructure/ci node tests 28 + 23 + 37 pass, 0 fail; the ADR-0015 layout check, gate 4 and gate 5 live runs PASS; 20 workspaces; 277 tracked files. CI on `main` (run 37769232172): seven jobs green; Gate 6, Spectral/OpenAPI and ci-gates-complete red by design.

**C2 verdict:** not run (operator: "skip C2"). QA verification of this record is run separately and reported with the change.
