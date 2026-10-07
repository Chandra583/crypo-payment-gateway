# Senior Review — Bootstrap Prep Wave (B3, 2026-10-05)

Reviewer: B3 (Senior Reviewer, final gate). Scope: `bootstrap/01-stack-and-workflow.md` (B1), `bootstrap/02-project-bootstrap.md` (B2), their three verbatim inputs, and the four named adjudications — checked against `00-design-charter.md`, `FIX-PLAN.md`, `DESIGN.md` (Parts 0/I/III/IV + Appendices A/B + cited II sections), `02/03/04/05-lld` cited sections.

## Verdict: **APPROVED-WITH-EDITS**

Both documents are faithful to the pinned design, complete against their inputs, and executable by a fresh session — after the 20 surgical edits logged below (4 files). One real design bug was confirmed and fixed at source (the `expiry_reason` literal). No charter pin, CR-01…21 resolution, P-01…14 patch, or V-wave fix is re-opened or contradicted by either file.

---

## 1. Findings table

| # | File | Finding | Severity | Action taken |
|---|---|---|---|---|
| F1 | `04-lld-data-billing.md` §2.2 | **Real design bug (B2 FLAG #1 confirmed):** `payments.expiry_reason` CHECK read `('timeout','canceled')` while citing 03-lld §2.1, which pins `window_elapsed \| canceled`. Introduced by the V-wave transcription of the payer-facing column set. A DB CHECK rejecting the API contract's own literal would fail on the first non-canceled expiry. | **High** | Fixed per charter §5.4 (C owns the public API contract): CHECK + comment now `('window_elapsed','canceled')`; amendment-log line added to 04-lld; DESIGN Appendix B V-wave bullet annotated; B2 §4 ⚠ replaced with the resolution. Verified: no other file carries the retired literal (DESIGN.md never spelled it; 04-lld line 755's `'timeout'` is the unrelated webhook-delivery outcome enum). |
| F2 | `DESIGN.md` IV.1 | **Unregistered open decision (B2 FLAG #2 confirmed):** the price-feed vendor — procurement weight equal to GD-03/GD-05 — existed only as a ⚠ in I.5 note 7 / IV.2 "Product", violating the design's own "no unowned decisions" mechanism (§40 / P-12 precedent). | Medium | **GD-59 minted** in IV.1 (owner C + operator/procurement; needed by Q2 first live quotes; non-blocking); register-size line bumped 58→59 open, 64→65 total; B2 §11/§19/§40 and ADR-0014 stub updated to cite GD-59. |
| F3 | B1 B.1 ↔ B2 §19 | **Cross-coupling conflict:** B1's B.1 pinned pointers-only bootstrap docs ("CLAUDE.md/RULES.md + thin pointers"), directly contradicting B2 §19's full docs tree — a fresh session reading both would deadlock at §42 P4. | Medium | Adjudicated (ruling 4a below): B2's middle path stands. B1 B.1 paragraph rewritten to record the ruling; B1 open item 8 closed. |
| F4 | `DESIGN.md` II.1.7 | **Misleading label (B2 FLAG #3 context):** the SignPayout caller note "(phase-2 wiring)" + dashed PO node contradict I.6's solid `payout → signer` edge and note 7 ("payout at MVP serves single sends"). Taken literally it says no payout signing exists at MVP, which would orphan the MVP overpayment-refund lane. | Low | Ruling 4d: B2's reading confirmed correct; one clarifying parenthetical added to II.1.7 note 7 (amendment-logged). B2 §1(a) gains the confirming cross-reference. 02-lld §9.1/§10 carry the same framing but are outside my edit rights — the II.1.7 note now disambiguates for both. |
| F5 | B1 Part B | Pasted workflow stage **"QA / Investigate"** was only implicitly mapped (QA hat in B.4 + drills in S8) — the single near-miss in the stage mapping. | Low | Explicit mapping added to B.3 S8's stage name. |
| F6 | B2 §19 | **Executability gap:** the vendoring rule named exact source paths (`gateway-design/`, `cryptrum/synthesis-final.md`) but not where the fresh session finds them. | Low | Source-location sentence added: operator supplies both directories adjacent to/inside the fresh checkout; stop-and-ask if absent. Verified `cryptrum/synthesis-final.md` exists in the workspace. |
| F7 | B2 §42 P1 | Intake instructions told the session to "pick one, fix the other" on a literal this review has already fixed — the session would chase a ghost. | Low | Updated: records the fix as precedent, instructs a retired-literal grep for others of the class. |
| F8 | B1 A.1 | Registry holds **28** tool rows, not the 27 the wave hand-off claimed (19 pasted-tree/§16 rows + 3 TRON lane + 6 additions; the two bold lane headers are not tool rows). Coverage itself is complete; only the count metadata was off, and B1's file never states a count. | Info | No edit; corrected number recorded here and in the coverage audit. |
| F9 | B1 B.1 (pre-edit) | Citing "charter §5.1 verbatim-vocabulary rule" as the anti-regeneration basis was a stretch (§5.1 governs vocabulary, not document count). Real citation, arguable use. | Info | Superseded by the F3/ruling-4a rewrite; no residue. |
| F10 | B2 §4 | "(approval = maker-checker, Phase-2 active)" differs in phrasing from charter §2.7 "(optional per merchant)". Checked: consistent — DESIGN II.1.7 guard (c) and 03-lld §2.4 pin the approval flow as phase-2-active with per-merchant optionality once live. Not a re-open. | Info | None needed. |

---

## 2. The four adjudication rulings

**4a — Docs tree: B2's middle path STANDS (default ruling confirmed; no stronger counter-reason found).**
Rationale: (i) the draft's §19 tree is part of the operator's pasted contract and B2 satisfies its letter; (ii) B1's legitimate anti-drift concern is fully answered by B2's binding regime — vendored package at `docs/design/`, every doc authored from the 26-row source-mapping table, summarize-and-point (never fork), package authoritative until a doc's header declares explicit supersession of a named section, hierarchy per B2 §41; (iii) pointers-only would make B2 §42 P4 and the §43 report unexecutable as written, i.e. B1's stance broke the wave's own executor contract; (iv) repo-local docs serve a real audience (onboarding, per-doc "Sources" headers) that raw pointers do not. Applied: B1 B.1 rewritten, B1 open item 8 closed with the ruling.

**4b — `expiry_reason` literal: `window_elapsed` wins; 04-lld fixed.**
Rationale: charter §5.4 assigns the public API contract to C; 03-lld §2.1 (status table + cancel paragraph) and §8.5's Woo mapping consistently use `window_elapsed`/`canceled`; 04-lld's `'timeout'` arrived in the V-wave transcription *while citing 03-lld §2.1* — a transcription error, not a competing design. Verified DESIGN.md carries no occurrence (its II.2.3 `expired` row says only "Window elapsed or canceled"). Applied: 04-lld CHECK + comment fixed and amendment-logged; DESIGN Appendix B V-wave bullet appended ("senior-review fix: expiry_reason literal aligned to 03-lld (`window_elapsed`)"); B2 §4 ⚠ converted to the resolution; B2 §42 P1 updated.

**4c — GD-59 minted.**
Rationale: every other unpinned vendor with procurement lead time (IDV GD-03, RPC GD-05, observability GD-52, docs-site via GD-04) has a register row with owner/deadline; the price feed — an external dependency on the money-quoting path with a pinned staleness ceiling — had none, so B2's ADR-0014 stub dangled from a ⚠ instead of a GD item, breaking the "Proposed — awaiting GD-nn" pattern of the other five stubs. Applied: GD-59 row (owner C (pricing) + operator/procurement; needed by Q2 first live quotes; non-blocking; dual-source posture per principle 9 evaluated in the same decision); register size 59 open + 6 closed = 65; B2 §11, §19 (two rows), §40, ADR-0014 all now cite GD-59.

**4d — Payout-at-MVP: B2's presentation CONFIRMED correct.**
Verified against DESIGN I.6 (payout node solid in the app zone, labeled "single sends MVP (refunds); batch Phase-2"; solid `mTLS: sign-payout` edge; note 7), 01-hld note 7 (same wording), and II.1.7 (SignPayout in the frozen op set; guard (c) "phase-2 active, API frozen now"). Reading: the `payout` *service* and its single-send lane (overpayment refunds, ad-hoc returns) are MVP; the *batch + maker-checker lane and the public `/v1/payouts` surface* (03-lld §2.4: 403 `feature_not_available` until enabled) are Phase-2; the signer interface is frozen now so phase-2 adds a caller/lane, never an interface. II.1.7's bare "(phase-2 wiring)" label does genuinely mislead against I.6's solid edge, so the one-line clarifying parenthetical was added to II.1.7 note 7 (amendment-logged). B2 carried no in-file uncertainty flag to remove (the flag lived in its wave report); its §1(a) now carries the confirming cross-reference instead.

---

## 3. Citation spot-check results

**36 citations verified against their cited sections; 0 wrong, 0 dead.** Representative sample (B1 ×16, B2 ×20):

| Cited as | In | Checked against | Result |
|---|---|---|---|
| 05-lld §2.4 gates 1–6 (secret/dep/SAST/bundle/CSP/IaC, all blocking) | B1 A.1, A.3-R4; B2 §35 | 05-lld lines 177–186 | ✓ exact, incl. CODEOWNERS on signer-subnet IaC |
| 04-lld §7.4 (node-pg-migrate, raw SQL, forward-only shared envs, expand/contract, `NOT VALID → VALIDATE`) | B1 A.1; B2 §26 | 04-lld §7.4 | ✓ exact |
| DESIGN II.2.1 (spec-first CI gates: Spectral, breaking-change, golden tests, runtime validation) | B1 A.1/C7; B2 §25 | II.2.1 | ✓ |
| DESIGN II.6.3 (docs-from-spec, changelog CI-enforced, docs-site vendor ⚠) | B1 A.1, B.5-18 | II.6.3 | ✓ |
| DESIGN II.5.4 ("crown-jewel control", 10-min step-up window, destination flow) | B1 A.1/S7; B2 §13 | II.5.4 | ✓ incl. the 10-min window and the exact step-up list |
| DoD items 2/3/8/11/14/15/16/21 | B1 B.2/B.3; B2 §23/§27 | DESIGN III.3 | ✓ all eight match |
| Charter §2.2/§2.3/§2.7 (TRON lane: Nile, coin-195 plane, `energy_provisioning`) | B1 C2 | charter §2 | ✓ |
| Charter §2.6 (signer: four ops, mTLS allowlist, no egress, destination policy) | B1 R2; B2 §12 | charter §2.6; DESIGN II.1.7 | ✓ |
| III.4 three layers + release-cut rule (L1 + L2 all chains + latest L3 drill) | B1 B.2 RELCUT, B.3 | DESIGN III.4 | ✓ verbatim rule |
| III.2 Q2-exit alpha gates (counsel written OK P-13c; GD-56 blocks alpha) | B1 S9; B2 §42 P5 | III.2 + IV.1 GD-56 | ✓ |
| IV.2 TRON `gettransactioninfobyblocknum` vendor check | B1 A.1 TronGrid row | DESIGN IV.2 Chain/RPC | ✓ |
| Invariants I-1…I-12 | B1 R4/S2; B2 §21/§33 | DESIGN II.1.8 / 02-lld §11 | ✓ |
| P-11 simulate (five scenarios, response shape, test-only) | B1 open item 7; B2 §27 | DESIGN II.2.7; 03-lld §7 (line 741) | ✓ |
| III.1 constraint 1 (ledger core in Foundations) | B1 A.1 node-pg-migrate; B2 §42 P7 M0/M7 | DESIGN III.1 | ✓ |
| 03-lld §2.1 status enum, codes 8–9 reserved, cancel semantics | B2 §4 | 03-lld lines 177–204; DESIGN II.2.3 | ✓ (and exposed F1) |
| CR-11/P-01 writer map (api/confirmator/sweeper; `settled` sole-writer via `sweeps.finality`) | B2 §4/§6/§21-2 | Appendix A CR-11; FIX-PLAN P-01 | ✓ verbatim |
| II.1.3 reorg reverts exactly `detected → pending`, `confirming → detected\|pending` | B2 §6 | DESIGN line 484; 02-lld line 333 | ✓ exact |
| 53-table registry (40 + 10 + 3, P-07/P-08/P-14) | B2 §26 | 04-lld §0 line 25 | ✓ exact breakdown |
| `payments_app_idem_uq`; idempotency required on money-mutating creates; 20-slug catalog (P-02) | B2 §8/§25 | 04-lld §2.2; DESIGN II.2.4 | ✓ |
| Queue topology ten names + DLQ/requeue-sweep | B2 §30 | DESIGN II.4.7 | ✓ all ten verbatim |
| II.4.8 Redis rule ("faster/approximate, never a different money decision") | B2 §21-12 | DESIGN II.4.8 | ✓ semantics exact |
| Rule 4 (suspension never blocks sweeps; no billing reads in money path) | B2 §3-5/§21-7 | 04-lld §4.6 (line 1259) | ✓ verbatim |
| Payer projection whitelist; link→payment 5/hour/IP/link; Lighthouse a11y ≥95 | B2 §37 | 03-lld §5.7/§5.10/§5 a11y; DESIGN II.2.6 | ✓ all three |
| Dedupe keys (token/native/balance triples) | B2 §5 | DESIGN II.1.2 line 435 | ✓ frozen keys exact |
| I.5 note 7 / I.6 note 7 (price feed; payout single sends) | B2 §11/§1 | DESIGN I.5/I.6 notes | ✓ |
| CR-21 asset set incl. TRX; CR-16 asymmetric tolerances; CR-02/13/14/15 webhook pins | B2 §7/§23; B1 — | Appendix A; 03-lld §2/§6 | ✓ |

**MUST-rules sanity (checklist 7):** all 12 example rules in B2 §21 match pinned semantics exactly — in particular rule 1 ("sweep destination MUST equal live payout binding at sign time; refuse + page") = 02-lld §9.5(a)(3)/I-2 verbatim-in-substance, and rule 2 ("`settled` MUST only be written by `confirmator`, single settlement transaction, triggered by `sweeps.finality`") = CR-11 + P-01 verbatim-in-substance. Rules 3–12 each checked against their citations (charter §2.11, II.3.2, II.3.5/II.5.3, I-3, 04-lld §4.6, NFR-11/charter §2.6, 04-lld §3/R9, charter §2.10/II.2.4, II.5.5/CR-10, II.4.8). No drift.

---

## 4. Coverage-audit result

**Original 44 sections (B2):** all numbered sections **§0–§44 present** in B2's skeleton (verified by heading grep), each dispositioned in-place (KEPT / DECIDED-with-citation / ADAPTED / DORMANT §32 / deferred-to-companion §§16–18+§36), and every material override recorded in the deviations appendix — **16 rows, as claimed**. Nothing silently dropped; the §42 P4 ordering produces every file in the §19 tree (26 rows), and P1/P2/P5/P7/P8 produce the remaining five.

**Tool registry (B1):** **28 tool rows** (not 27 as the wave hand-off claimed — see F8): all 13 distinct tools of the pasted tree and all 17 names of draft §16 are dispositioned (ECC's seven sub-workflows ride the ECC row; the payment-domain tree boxes ride the crypto-payments row); plus the 3-row TRON lane the paste lacked and 6 additions our design requires. Status values all from the declared 6-value set; every `research-at-bootstrap` row has the A.0-5 default (unresolved ⇒ not installed) and a Q1-wk-2 deadline.

**Workflow stages (B1 Part B):** all 20 pasted stages mapped — top half (PRODUCT DECISION → PRD → ARCH REVIEW → ARCHITECTURE.md → SECURITY/THREAT MODEL ‖ DESIGN) to completed design artifacts (B.1 table); bottom half (IMPLEMENTATION/ECC, TDD, Type Review, DB Review, CODE, Blockchain Tests, API Tests, Security Review, Slither, Code Review, Playwright, gstack, QA/Investigate, Reconciliation, Production Gate, DEPLOY) to B.2 nodes / B.3 stages S1–S11, with Slither and gstack correctly conditional (dashed). "QA / Investigate" made explicit in S8 by this review (F5). The two lanes the paste lacked (TRON testnet lane; alpha gate) are additive, not substitutive.

**Cross-coupling (checklist 3):** B2 §§15–18/§36 defer to `bootstrap/01-stack-and-workflow.md` by exact path (4 references + preamble, all correct); B2's inline tooling statements (contracts-deferred §32, built-ins-first/reuse §16/§18, Alchemy dual role §31, MCP-never-production §31, signer/KMS never agent-reachable §15) are each consistent with B1's registry verdicts (C1, C3, C4, A.3 R1–R3). The one genuine conflict (docs tree) was F3, now resolved.

---

## 5. Edits log (every edit, by file)

**`04-lld-data-billing.md`** — 2 edits (design file; micro-fix 4b only):
1. Senior-review amendment-log line added under the existing 2026-10-05 log.
2. §2.2 `payments` DDL: `expiry_reason` CHECK `('timeout','canceled')` → `('window_elapsed','canceled')`; comment now cites 03-lld §2.1 ownership and the retirement of `'timeout'`.

**`DESIGN.md`** — 4 edits (design file; 4b note + 4c + 4d only):
3. Amendment-log paragraph: one senior-review block listing the three in-file changes.
4. IV.1: GD-59 row appended after GD-58; register-size line → **59 open + 6 closed = 65**.
5. II.1.7 diagram note 7: clarifying parenthetical (phase-2 = batch lane + public surface; MVP single-send lane already calls SignPayout under guard (c)).
6. Appendix B, V-wave bullet: appended "senior-review fix: expiry_reason literal aligned to 03-lld (`window_elapsed`) …".

**`bootstrap/01-stack-and-workflow.md`** — 4 edits:
7. Amendment-log blockquote added at top.
8. B.1 final paragraph rewritten to record the docs-tree ruling (4a), superseding pointers-only.
9. B.3 S8 stage name: explicit "QA / Investigate" + "Reconciliation" mapping.
10. "Open items" section re-titled "Open items — adjudicated (senior review 2026-10-05)" and resolved item-by-item: items 3, 5, 6, 7, 8, 9, 10 **closed with rulings** (ECC deadline Q1 wk 2 + gate owner = security-ops eng with the adopting engineer; k6 ratified; docs-site vendor does not block Q1 toolchain; Playwright-on-TRON via simulate confirmed, S6 keeps real-chain truth; docs-tree per 4a; gstack inversion accepted; R8 in RULES.md §10 *and* the threat model). Items 1, 2, 4 left **open** (external facts) with owner + deadline tightened.

**`bootstrap/02-project-bootstrap.md`** — 10 edits:
11. Amendment-log blockquote added at top.
12. §1(a): SignPayout-frozen cross-reference added (4d confirmation).
13. §4: ⚠ literal flag → RESOLVED statement (`window_elapsed`; 04-lld fixed; package consistent).
14. §11: price-feed ⚠ → tracked as GD-59 with owner/deadline/stub pointer.
15. §19: vendoring rule gains the source-location + stop-and-ask sentence (F6).
16. §19 table: `EXCHANGE_RATES.md` row cites GD-59.
17. §19 table: `DECISION_LOG.md` row count → 59 open + 6 closed, incl. GD-59.
18. §40: register description → 59 open + 6 closed, GD-01…GD-59.
19. §42 P1: expiry_reason example updated to fixed-precedent + grep instruction (F7).
20. §42 P5: ADR-0014 stub now "(GD-59)".

Not touched, per edit rules: charter, `01-hld.md`, `02-lld-chain.md`, `03-lld-api-integrations.md`, `05-lld-security-dashboard-ops.md`, `cryptrum/`, `FIX-PLAN.md`, the three `bootstrap/inputs/` pastes.

---

## 6. Remaining open items for the OPERATOR (consolidated B1 + B2, deduped)

Engineering-owned research rows (ECC, gstack, UI/UX Pro Max, ToB-general, TRON MCP — all Q1 wk 2, security-ops eng + adopting engineer) are bootstrap-session duties and are **not** listed here. Operator items, in bite order:

| # | Item | Owner | When it bites |
|---|---|---|---|
| O1 | **GD-05** RPC vendor pair per chain — incl. verifying Alchemy's current BSC coverage (B1 item 1); BSC pair must come from vendors that demonstrably cover BSC | Operator/procurement with B + A | **Q1 exit blocks** without it (first two watchers need real vendors) |
| O2 | **GD-10** canonical USDT/USDC contracts + decimals per chain incl. testnet equivalents | Operator confirms asset list; B + D seed catalog | Q1 — blocks testnet E2E |
| O3 | Identity of **"Claude Security"** in the pasted tree: built-in `/security-review` (default) or a specific marketplace listing? | Operator | Q1 wk 1–2 tool audit; on silence the built-in stands, nothing installed |
| O4 | **crypto-payments skill**: name the exact artifact if one was meant | Operator (else security-ops eng research) | Q1 wk 2; default = not installed (A.0-5), precedence pin C5 regardless |
| O5 | **GD-04** brand/domain/email provider (single DMARC from day one) | Operator | Q1 start per P-13a; gates docs-site vendor, plugin slug (GD-41), first external mail (Q2) |
| O6 | **GD-01** operating jurisdiction + licensing posture; counsel engagement starts Q1 | Operator + counsel | Written partial OK **blocks Q2-exit mainnet alpha** (P-13c); full sign-off **blocks GA** (DoD 18) |
| O7 | **GD-56** seed-DR & KMS regional-outage posture | Leadership + B (operator convenes) | **Blocks first mainnet alpha**; surface in every phase report until closed |
| O8 | **GD-59** price-feed vendor (new this review) | Operator/procurement + C | Q2 — first live quotes at checkout; sandbox stubs until then |
| O9 | **GD-03** IDV/KYB vendor selection | Operator/procurement + E | Procure in Q2 (P-13a) for Q3 KYB go-live; blocks live-key issuance path |
| O10 | **Pricing/plan catalog values** (plan names, prices, included N/day, value ceiling, bp fees) — engine designed (04-lld §4), numbers not pinned | Operator/product | Q3 billing build; also feeds PRD "Requires operator decision" list (B2 §23) |
| O11 | **GD-55** name the MLRO / SAR-filing owner | Operator (+counsel) | Q2; non-blocking for code, blocking for the risk-process runbook |
| O12 | Product knobs **GD-21 / GD-23 / GD-25 / GD-28** (resolution windows; quote TTL + payment window; checkout locales; billing-invoice chains) | Operator/product with C/D | Q2–Q3 per register; pinned defaults apply until overridden |

---

## 7. Ready to bootstrap the repo: **YES**

The package is internally consistent after this review's fixes; both bootstrap documents are executable end-to-end by a fresh session with no contradiction between them, and every instruction resolves to an existing artifact or a named phase that creates it.

**What the first session should run:**
1. Preconditions: fresh empty repo; `gateway-design/` and `cryptrum/` supplied adjacent to/inside the checkout (B2 §19); stop and ask the operator if either is missing.
2. Execute `bootstrap/02-project-bootstrap.md` §42 **Phases 1–8 in order** — P1 design-package intake (vendor to `docs/design/`, write `docs/INITIAL_AUDIT.md`, re-run the retired-literal grep), P2 tool audit **per `bootstrap/01-stack-and-workflow.md`** (resolve the `research-at-bootstrap` rows by Q1 wk 2; A.0-5 default on anything unresolved), P3 governance (CLAUDE.md, RULES.md seeded from B2 §21, `.claude/rules/*`), P4 the §19 tree (summarize-and-point; sources headers), P5 ADRs 0001–0008 decided + 0009–0014 stubs, P6 security baseline, P7 implementation plan, P8 `docs/BOOTSTRAP_REPORT.md` per §43.
3. First implementation node after P8: **DESIGN III.1 Foundations** (monorepo, Terraform envs, CI/CD with the 05-lld §2.4 gates blocking from day one, schema + ledger core + posting library) — nothing ahead of the spine.
4. Carry §6's operator table into the bootstrap report's "Decisions requiring product input"; chase O1/O2 immediately (they block Q1 exit) and O6/O7 early (longest lead, hardest gates).

---
---

# Part 2 — Graph Engineering OS review (2026-10-05)

Reviewer: G3 (Senior Reviewer, final gate of the graph wave). Scope: `bootstrap/03-graph-os-core.md` (G1), `bootstrap/04-graph-catalog-roles.md` (G2), their input `bootstrap/inputs/graph-os-original.md` (the 78-section paste), the 18 open items both files raised, and the three ratified cross-file extensions into the already-approved `bootstrap/01-stack-and-workflow.md` / `bootstrap/02-project-bootstrap.md` — checked against `00-design-charter.md`, `FIX-PLAN.md`, `DESIGN.md` (Parts I/III/IV + Appendices A/B + cited II sections), `02-lld-chain.md` §§2/4/6/9/11, `04-lld-data-billing.md` §§3–4, `05-lld-security-dashboard-ops.md` §§1/2.4/3/6/8/9, and Part 1 above. Part 1 is untouched.

## Verdict: **APPROVED-WITH-EDITS**

Both graph-OS files are faithful to the pinned design and to the approved 01/02, complete against the 78-section paste, and executable by the future repo-bootstrap session — after the 27 surgical edits logged below (4 files). The headline corrections are all **right**: settlement recast as the per-payment direct sweep on the core path (not a late milestone), refunds narrowed to the overpaid-resolution MVP (no refund state machine), the contract lane dormant, TRON first-class throughout (lanes, invariant rows, a named specialist the paste lacked), states = charter §2.7 verbatim with the paste's extra states explicitly rejected, and custody recorded as DECIDED (disclosed short-dwell, Option-B, ADR-0002 records-not-reopens). No charter pin, CR/P/V-wave resolution, or Part-1 ruling is contradicted. One real cross-file citation drift (G2's find) was confirmed and fixed; one ownership seam (failed sweeps) was adjudicated to a single owner.

## 1. Findings table

| # | File(s) | Finding | Severity | Action taken |
|---|---|---|---|---|
| G-F1 | 01-stack, 02-bootstrap, 03 | **Citation drift (G2 open item 4 confirmed):** the reconciliation queries live at **04-lld §3.5** ("Reconciliation queries (run by `billing.rollup` daily…)"); nine references said "§3.7" (pre-patch numbering): 01-stack Part C PMAP ×1; 02-bootstrap §10 ×3 + §19 `RECONCILIATION.md` row ×1; 03 coverage map ×2, INV8 ×1, deviation 24 ×1. G2's own citations were already correct. | Medium | All nine fixed to §3.5 (bootstrap files only; 04-lld's heading is right and design files are untouched). Vendoring-time grep kept as belt-and-braces. |
| G-F2 | 04 §2.6/§2.11 | **`sweeps.finality: "failed"` ownership blur (G2 open item 8):** graph 06's flow drew `confirmator` as the actor that "routes" failed sweeps into retry/operator handling — mirroring P-01's loose "confirmator routes to the §6 path" — while graph 11's job machine (CAS attempts, bump/rebuild, `sw_failed_operator`, RB-03) is where every mechanic actually lives (02-lld §6). Two apparent handlers for one event. | Medium | Adjudicated to **one owner: graph 11**. 04 §2.6 intro + Mermaid node amended (graph 06 takes no action on `failed`: no payment transition, nothing posts, payment stays pre-settled); §2.11 gains the sole-ownership sentence. P-01's "routes to" is recorded as *defers to*, never *executes* — design files untouched. |
| G-F3 | 03 coverage map | G1's map dispositioned §§50–52 as "already decided (pointers)" without routing to G2 — but G2 §5 wrote the pointer sections (correctly, incl. §50's retained per-state checklist and §52's three-axis independence mechanism). G1 open item 6 assumed the opposite. | Low | Coverage map row now routes 50–52 to `04-graph-catalog-roles.md` §5; open item 6 resolved accordingly. |
| G-F4 | 03 §58 + step 9 | Dead section pointer: "`04-graph-catalog-roles.md` §46" — G2's file has no §46; its registry is file-section **§4** (adapting paste §46). A fresh session grepping for "§46" in 04 would find nothing. | Low | Both citations corrected to "§4 (paste §46)". |
| G-F5 | 03 §73 step 14 | Executability wrinkle: on the §6 fallback (no native graph-state), step 14's master-graph roadmap had no home until step 17 creates `IMPLEMENTATION_PLAN.md`. | Low | Step 14 now notes the roadmap table is deposited into `docs/IMPLEMENTATION_PLAN.md` (skeleton created there if needed; step 17 completes it). Not circular — just previously unstated. |
| G-F6 | 03 §10 | Three colliding M-namespaces: the paste's M0–M18 (§10), the bootstrap draft's M0–M15 (02-bootstrap §42 P7 — *different* assignments: P7's M3 = payment creation, §10's M3 = API keys), and DESIGN III.2's M1–M9 which are **months**. G1 flagged the months; the draft-vs-paste collision was unflagged. | Low | Label-hygiene sentence added to §10: namespaces never conflated; execution authority is always DESIGN Part III; cross-references name their namespace. |
| G-F7 | 02 §19, 03 §72 | "This bootstrap pair" went stale the moment the G-wave landed: a fresh session vendoring by the parenthetical could omit 03/04/senior-review. | Low | Both updated to the full `bootstrap/` set (01–04 + `senior-review.md` + `inputs/`). Classed as a stale-reference fix (the directory copy was always whole; only the enumeration lied). |
| G-F8 | 03 §73 ↔ Part 1 §7 | The unified 18-step order resequences P6 (security baseline) ahead of P3–P5 — a declared supersession ("supersedes both as the execution order"), matching the paste's own step-4 placement and breaking no dependency. But Part 1 §7 step 2 says "execute §42 Phases 1–8 in order", which would now mislead. | Info | Ratified. 02's Part-2 amendment log records the supersession-of-order (content authority unchanged); **Part 1 §7's phase sequence is superseded by the unified steps 1–18** — see §7 below, which restates the first actions. |
| G-F9 | 02 §24 | Checked the adjacent diagram citation "reconciliation → 04-lld §3.6/§4.5" for the same drift class: both headings exist post-patch and hold the relevant diagrams (§3.6 settle/posting sequence incl. the recount interplay; §4.5 enforcement read path with the Postgres-recount fallback). Not §3.7-class drift. | Info | None — left as written. |
| G-F10 | 03/04 (sweep) | Consistency sweep clean: zero hits in 03/04 for `billing.gas`, `wh_evt_`, `merchant_payout_addresses`, `pay:{payment_id}:sweep`, 18-slug counts, eth-as-ChainKey; `REFUND_*` appears only as explicitly-not-adopted (correct); Mermaid fences balanced (03: 2 blocks, 04: 5 blocks); §72 tree verified against charter §2.5 (4 apps + 9 services + `signer`'s isolation note + postgres/redis; `apps/api`'s "dashboard BFF + staff surface" comment matches DESIGN I.6 note 1 exactly). | Info | None needed. |

## 2. Adjudication rulings — all 18 open items, one line each

**G1 (03-graph-os-core.md), items 1–8:**
1. **`services/` RATIFIED** — charter §2.5 names every worker a service and §2.14 deploys one ECS service each; `workers/` would fork canonical vocabulary; the §72 tree is final.
2. **`integrations/woocommerce/` RATIFIED** — in-monorepo for CI now, mirror out at WP.org submission (DoD 24); GD-41 gates the slug either way.
3. **Three cross-file extensions APPLIED by this review** — (a) 01-stack A.1 "Graph Engineering (native structure)" row = research-at-bootstrap, resolved at unified step 3, §6 fallback, never a parallel runner; (b) 02-bootstrap §19 + four G-wave doc rows per §58's mappings; (c) 02-bootstrap §22 + `graph.md`/`production.md` — each amendment-logged in its file.
4. **Master-graph table CONFIRMED** — P7 keeps phase-execution authority, both-files-edit rule stands; the M-namespace disambiguation line (G-F6) closes the residual label hazard.
5. **Step-16 merge CONFIRMED at 18 steps** — one pass, two checklists; the 19-step renumbering rejected (count symmetry keeps the §73↔§74 audit clean).
6. **§§50–52 RESOLVED** — G2 *did* write them as pointer sections (04 §5), correctly and without re-deciding anything; G1's coverage map now routes there (G-F3).
7. **Cross-references VERIFIED** — G2's registry is §4 (paste §46); the two "§46" citations fixed (G-F4); all other 03↔04 references resolve.
8. **Graph-state-as-rebuildable-context CONFIRMED as written** — policy-if-feature-exists (II.4.8 analogy), no invented semantics; step 3 restates it against the real feature if support is found.

**G2 (04-graph-catalog-roles.md), items 1–10:**
1. **Gate numbering RESOLVED** — G1 §53 keeps the paste's G1–G8 names/numbers verbatim; G2's labels already match (G7/G8 uses spot-audited against G1's rows); no substitution needed.
2. **Result states CONFIRMED** — the six-state vocabulary is identical in both files (G1 §9 verbatim adoption).
3. **Docs-tree rows RATIFIED & APPLIED** — the four §19 rows added by this review; neither G1 nor G2 patches §19 further.
4. **Citation drift CONFIRMED & FIXED** — real heading 04-lld §3.5; nine stale refs fixed (G-F1); design files untouched.
5. **24+25 merge STANDS** — no gate reason to split; S11's stage table supports a later deploy/observation split if cadence demands it.
6. **Compact-graph verifier economics CONFIRMED** — §57's smallest-sufficient-graph rule holds because the evidence there is deterministic + built-in-reviewed, none of it worker-authored; boundary condition recorded: any money-path side effect re-acquires a spawned Independent Verifier.
7. **Graph 22 wrong-recipient RESOLVED** — unreachable-by-construction confirmed; one QR-decode Playwright tripwire added (decoded QR == shown address == API address); no dedicated tamper graph.
8. **`sweeps.finality: failed` RESOLVED — single owner = graph 11** (G-F2): graph 06 owns only the `settled` transition on `"final"`; on `"failed"` it does nothing (payment pre-settled); retry/`sw_failed_operator`/RB-03 mechanics are graph 11's alone per 02-lld §6 — no double-handling is possible (one CAS'd job per sweep).
9. **TRON staffing NOTED** — engineering-capacity flag for the Q2 retro; the lever is scope, not headcount (III.5); not an operator item.
10. **Dormant roles KEEP** — dormant contract-role rows stay in `AGENT_ROLES.md` (shelf symmetry; costless; turnkey §3 activation).

## 3. Citation spot-check + drift-fix results

**27 citations verified against their cited design sections; 0 wrong** (the two pointer-class defects — §3.7 drift and the §46 dead ref — are logged as G-F1/G-F4 and fixed). Representative sample (G1 ×12, G2 ×15):

| Cited as | In | Checked against | Result |
|---|---|---|---|
| Chain-event schema fields (`kind/chain/family/dedupe_key/finality_at_emit/block/tx{hash,log_index,detector}/asset/to/amount_base_units/watch`) | 03 §8 INPUTS | 02-lld §2.6 (lines 186–198) | ✓ exact |
| TRON finality basis = block ≤ solidified AND depth ≥19; divergence below solidified freezes | 03 §8/§44; 04 §2.5 | 02-lld §4.5/§4.4; charter §2.8 | ✓ |
| Payout/sign idempotency: replayed sign returns byte-identical bytes, never a second nonce | 03 INV11 | 02-lld §9.7 (48 h response cache) | ✓ exact |
| Dwell: `sweep_dwell_seconds` per chain, NFR-5 table, 24 h hard cap (`sw_deferred` max age; SLO outranks gas thrift) | 03 INV14; 04 §2.11 DF node | DESIGN I.3 NFR-5 + CR-01; 02-lld §6.2 note 5 | ✓ |
| FINANCIAL_SIGNING agent-unreachable: only signer task role holds seed-CMK decrypt; Terraform + CODEOWNERS enforced | 03 §48 | NFR-11; 05-lld §2.4 gate 6; 01-stack A.3 R2 | ✓ |
| Catastrophic freeze resume = two-human ack | 03 §53 G8; 04 §2.5 FZ | 02-lld §4.4 (line 337) | ✓ verbatim |
| M7-equivalent acceptance = Q1 exit "`created → confirmed` on two EVM chains, events + outbox rows written" | 03 §11 | DESIGN III.2 Q1 exit | ✓ verbatim |
| Value-tier ≥$50k ⇒ `finalized` on L2s, `finalized`+32 on ethereum, via `chain_policy` (P-07) | 04 §2.6 VT | DESIGN II.1.3 (line 482) | ✓ exact |
| CR-16 tolerances: under 50 bps / over max(100 bps, dust); accumulation to `expires_at`+15 min, each tx independently final | 04 §2.6 AMT | DESIGN II.1.3 (line 484) | ✓ exact |
| Webhook ladder + jitter + daily tail <72 h ⇒ DLQ ~3 d, 9 attempts; 90 d retention; alert at 24 h streaks, no auto-disable (GD-38) | 04 §2.7 | DESIGN II.3.3 (line 920); CR-15 | ✓ exact |
| Ledger: `DEFERRABLE INITIALLY DEFERRED` balanced-group trigger; partial unique `(event_type, source_id, account_id, direction)`; derived balances only | 04 §2.8 | DESIGN II.4.4–II.4.5 (line 1141); 04-lld §3 | ✓ |
| Reconciliation queries (a)–(d) + non-zero-drift alert + 14-day zero-drift gates GA | 04 §2.9 | **04-lld §3.5** + DoD 8 | ✓ (the drift find) |
| Float math `sweeps/day × avg_gas × 2.0 × 3 d`; warn <1.5 d, page <0.5 d | 04 §2.14 | DESIGN II.1.6 (line 599); 02-lld §7.2 | ✓ exact |
| `dual_control_requests` `{action, params_hash, ttl 24 h}`, initiator ≠ approver CHECK, both `sta_` audited | 03 §45; 04 §2.14 | 05-lld §6.4 (line 444) | ✓ exact |
| DoD 10: `pk_live_` impossible pre-approval by server-side test incl. staff paths | 04 §2.12 | DESIGN III.3 item 10 | ✓ verbatim |
| Onboarding gate order (email → ToS versioned → TOTP+QR local → sandbox immediately → KYB → live keys) | 04 §2.12 | 05-lld §3.1 (line 194); DESIGN II.5.3 | ✓ verbatim |
| Key lifecycle: 24 h dual-validity rotation; 60 s revocation ceiling + `key.revoked` pub/sub; scopes structurally short of destinations/team/KYB/exports/org | 04 §2.13 | DESIGN II.2.2 (line 772), II.4.8 (line 1175), II.5.5 | ✓ |
| DoD 4 red-team: sign-sweep to unregistered destination fails and pages | 04 §2.11 Accept | DESIGN III.3 item 4 (line 1446) | ✓ |
| Backfill mode trigger `head − last_scanned > 3× range_default`, true block refs | 04 §2.5 Accept | 02-lld §2 (line 173) | ✓ exact |
| P-04: no per-tx EVM finality events; TRON emits `transfer_finality_update` at solidification | 03 §8; 04 §2.5/dev-8 | FIX-PLAN P-04; 02-lld line 256 | ✓ |
| Guard (d): DeriveAddress DB-first against pre-recorded `status='fresh'` pool row (CR-19) | 04 §2.4 AB | 02-lld §9.5(d) (line 701) | ✓ |
| `expires_in` 600–86400; `resolve` = `accept_partial`\|`write_off`, 24 h auto-resolve default `accept_partial` | 04 §2.4/§2.10 | DESIGN II.2 (line 791); 03-lld §2.1 | ✓ |
| RB-10: status page ≤15 min from SEV1; postmortem ≤5 business days | 04 §2.16 | 05-lld §9 (line 612) | ✓ exact |
| TRON rows: delegation wait 1 solidified conf, 120 s timeout → burn fallback, ~0.35 TRX/tx ⚠ weekly recalibration | 03 §44 | 02-lld §8 (lines 555–556); DESIGN IV.2 | ✓ incl. the ⚠ |
| CR-17 / GD-17: no gas-withdrawal op at MVP; phase-2 `treasury_withdrawal` kind registered | 03 §43 note; 04 §2.14 | DESIGN line 598; IV.1 GD-17 | ✓ |
| Redis rule "faster/approximate, never a different money decision" applied to graph-state | 03 §77 | DESIGN II.4.8 (line 1175) | ✓ semantics exact |
| `apps/api` = public `/v1` + dashboard BFF + staff surface over mTLS | 03 §72 tree | DESIGN I.6 note 1; 01-hld note 1 | ✓ |

**Drift fixes applied:** 9 stale "04-lld §3.7" → **§3.5** (01-stack ×1, 02-bootstrap ×4, 03 ×4); 2 dead "`04-…roles.md` §46" → "§4 (paste §46)" (03 ×2). Design files not edited — 04-lld's heading is correct as it stands.

## 4. Coverage result — 78 sections / 30 graphs / 30 roles

- **78/78 paste sections dispositioned.** G1 handles §§1–11, 43–45, 47–49, 53–78 in-place with original numbering (43 sections, incl. the §§73+74 merge and the §68 supersession-by-B.2/§78); G2 handles §§12–42 (the 30-graph catalog, each row dispositioned in its index), §46 (registry, G2 §4) and §§50–52 (pointer sections, G2 §5) — 35 sections. Nothing silently dropped; every material override sits in a deviations table (G1: 24 rows; G2: 16 rows), each with a citation.
- **30/30 graphs dispositioned:** 20 adapted (two recast — 11→SWEEP, 14→TREASURY-OPS), 5 compact entries covering 6 paste graphs (20, 21, 24+25 merged, 28, 29), 2 dormant with a binding activation paragraph (15, 16), 2 merged away with the duplicate-truth rationale (00→unified bootstrap, 23→pipeline S3–S10). Counts stated in G2 §1 re-verified.
- **30/30 roles dispositioned** (G2 §4): 25 mapped onto the hats-over-2-engineers model, BNB Chain Specialist folded into the EVM lane with rationale, 2 dormant (contract roles), Independent Verifier + Adversarial Refuter kept first-class — **plus 2 additions the paste lacked: TRON Specialist and Treasury Operator (human, never an AI agent)**, both flagged as paste gaps with citations.
- **Headline corrections verified right** (checklist 2): per-payment sweep ✓ (G1 §10 M12 + G2 §2.11, against charter §2.1/§2.12 + CR-11/P-01); refunds = overpaid-resolution MVP ✓ (G1 M11 + G2 §2.10, per Part 1 ruling 4d); contracts dormant ✓ (G1 §§47/72/76 + G2 §3, GD-12); TRON first-class ✓ (G1 §44 rows + G2 §2.5 lanes + the added specialist); states = charter §2.7 verbatim with `REFUND_*`/`CANCELLED`/`REORG_DETECTED` explicitly not adopted ✓ (G2 §5.1); custody DECIDED ✓ (G2 §5.2, ADR-0002 records-not-reopens).

## 5. Edits log (every edit, by file) — 27 content edits + this appendix

**`bootstrap/04-graph-catalog-roles.md`** — 6 edits: (1) Part-2 amendment log added; (2) §2.6 intro gains the failed-seam ownership ruling; (3) §2.6 Mermaid `RT` node rewritten (no action in graph 06 on `failed`); (4) §2.11 gains the sole-ownership sentence; (5) §2.18 gains the QR-decode Playwright tripwire; (6) §7 re-titled "Open items — adjudicated" with all 10 items resolved in place.

**`bootstrap/03-graph-os-core.md`** — 10 edits: (1) Part-2 amendment log added; (2) coverage-map 50–52 row routed to 04 §5 + two §3.5 fixes; (3) INV8 §3.5 fix; (4) deviation 24 §3.5 fix + 04 §5 routing; (5) §58 `AGENT_ROLES.md` source → "§4 (paste §46)"; (6) §73 step 9 same fix; (7) §73 step 14 fallback-storage note; (8) §10 M-namespace disambiguation line; (9) §72 comments — docs tree now "30 rows", vendoring comment names the full bootstrap set; (10) open-items section re-titled with all 8 items resolved in place.

**`bootstrap/01-stack-and-workflow.md`** — 3 edits (named extension + stale citation only): (1) Part-2 amendment-log blockquote; (2) A.1 gains the **"Graph Engineering (native structure)"** `research-at-bootstrap` row (after ECC; verification-not-install framing, step-3 resolution, §6 fallback, no-parallel-runner, rebuildable-state rule); (3) Part C PMAP "reconciliation 04 3.7" → "04 3.5". No verdicts changed.

**`bootstrap/02-project-bootstrap.md`** — 8 edits (named extensions + stale citations only): (1) Part-2 amendment-log blockquote (incl. the unified-order supersession note); (2–4) §10 heading + body + create-line §3.7→§3.5; (5) §19 `RECONCILIATION.md` row §3.7→§3.5; (6) §19 vendoring parenthetical → full bootstrap set; (7) §19 table + the four G-wave rows (`GRAPH_ENGINEERING.md`, `AGENT_ROLES.md`, `VERIFICATION_POLICY.md`, `HUMAN_GATES.md` with sources + authoring steps); (8) §22 + `graph.md`/`production.md` sentence.

Not touched, per edit rules: `00-design-charter.md`, `DESIGN.md`, `01-hld.md`, `02/03/04/05-lld`, `FIX-PLAN.md`, `cryptrum/`, all four `bootstrap/inputs/` pastes, and Part 1 of this file.

## 6. Remaining operator items — consolidated (Part 1 ∪ Part 2, deduped)

**The Graph Engineering OS wave adds ZERO new operator items and retires none**: every graph-OS question resolved into an engineering ruling, a bootstrap-session duty (the research-at-bootstrap rows, now incl. the Graph Engineering native-structure check at unified step 3), or an existing GD item. The consolidated list is therefore **Part 1 §6's O1–O12, all twelve unchanged** — owners, deadlines, and bite order exactly as stated there: O1 GD-05 RPC vendor pair (blocks Q1 exit) · O2 GD-10 token contracts/decimals (blocks testnet E2E) · O3 "Claude Security" identity (default: built-in) · O4 crypto-payments skill identity (default: not installed) · O5 GD-04 brand/domain/DMARC · O6 GD-01 jurisdiction/licensing (partial OK blocks alpha; full blocks GA) · O7 GD-56 seed-DR/KMS posture (blocks alpha) · O8 GD-59 price-feed vendor · O9 GD-03 IDV/KYB vendor · O10 pricing/plan catalog values · O11 GD-55 MLRO/SAR owner · O12 product knobs GD-21/23/25/28. Two gate-adjacent notes from this wave, for the same people: the §53 gate table records **G1/G2/G5 as satisfied 2026-10-05 with evidence** (architecture, custody, ledger/settlement — the design package + reviews), so the only live human gates on the road to mainnet remain O7 (G3 = GD-56) and O6 (G6 sequence); and the TRON-staffing flag (G2 item 9) is an engineering Q2-retro item, deliberately **not** on this list.

## 7. Ready verdict

The graph OS closes the second prep wave: orchestration (03 + 04) now sits coherently on top of governance (02), tooling/workflow (01), and the pinned design — one bootstrap order, one roadmap authority, one settlement-seam owner, six result states, G1–G8 mapped to real gates, and every §73 step resolving to an artifact that exists or is created by a named earlier step.

**Engineering OS complete — ready to create the repository: YES.** Exact first actions: **(1) Folder** — create the empty `gateway/` repo; place `gateway-design/` (incl. this `bootstrap/` set) and `cryptrum/` adjacent to or inside the checkout; stop and ask the operator if either is missing (02-bootstrap §19). **(2) Vendoring** — unified step 1: copy the package to `docs/design/` (charter, DESIGN.md, 01–05 LLDs, FIX-PLAN, the full bootstrap set 01–04 + senior-review + inputs, teardown), write `docs/INITIAL_AUDIT.md`, run the retired-literal grep (incl. the now-fixed `§3.7` class). **(3) Unified bootstrap steps 1–18** per `bootstrap/03-graph-os-core.md` §73 — which supersedes the bare P1→P8 order of Part 1 §7 while 02-bootstrap stays authoritative for each phase's content: tool audit per 01-stack A.1 (step 2), **graph-tooling verification** (step 3 — the new A.1 row; §6 fallback if unsupported, never a parallel runner), security baseline (4), CLAUDE.md + RULES.md + `.claude/rules/*` incl. `graph.md`/`production.md` (5–6), the 30-row docs tree (7), ADRs 0001–0014 (8), the four graph-OS docs (9–12), Q1-shortlist workflows (13), master goal graph (14), dependency validation against the III.1 spine (15), the merged security + graph-architecture review (16), implementation plan (17), bootstrap report → **STOP** (18) — no product code during bootstrap. **(4) First milestone** — after operator approval of the report: **DESIGN III.1 Foundations** (monorepo, Terraform envs, CI/CD with the six 05-lld §2.4 gates blocking from day one, schema + ledger core + posting library), nothing ahead of the spine; chase O1/O2 immediately and O6/O7 early, exactly as Part 1 closed.
