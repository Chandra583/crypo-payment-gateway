# CLAUDE_CODE_STACK.md — Living tool registry + Phase 0 audit record

**Sources:** `docs/design/bootstrap/01-stack-and-workflow.md` (Part A — the stack authority; registry A.1, ground rules A.0, safety rules A.3), `docs/design/bootstrap/02-project-bootstrap.md` §§16–18 (format + install rules), `docs/design/bootstrap/03-graph-os-core.md` §6/§47/§48/§73 steps 2–3, `docs/design/bootstrap/senior-review.md` §6 (O3/O4). This file **summarizes and points**; it never re-adjudicates an A.1 verdict. Executed as PHASES.md P0.T2.S1 + P0.T3.S1 by W3, 2026-10-07.

**Lifecycle (A.0-5).** This is the live registry seeded from 01-stack A.1. Every status change gets a dated note. `research-at-bootstrap` rows are resolved below (audit of 2026-10-07); **unresolved or operator-silent rows default to NOT INSTALLED** — resolution here records *existence and reputation*, never performs an install. Repo-status vocabulary (02 §17): `installed | skipped(reason) | deferred(reason) | rejected(reason)`. Only registry-listed tools run in this repo (A.3-R6); every future tool passes the A.0-2 9-point gate and gets a row here.

**Environment of record:** Claude Code **2.1.286** (`claude --version`, build machine, 2026-10-07), darwin.

---

## 1. Registry (01-stack A.1 transcribed; live status column added)

Status legend — *A.1 verdict* is the design-time adjudication (unchanged); *Repo status 2026-10-07* is this audit's live state. Milestones = DESIGN III.2 quarters.

| Tool | Purpose | Scope | Trust | A.1 verdict | Repo status 2026-10-07 | Notes (full rationale: A.1 row) |
|---|---|---|---|---|---|---|
| ECC (Everything Claude Code) | Engineering workflow bundle | dev-only, project-local | third-party | research-at-bootstrap | **skipped(A.0-5 default — exists; gate not run; operator silent)** | §2.2-1. Overlap audit vs built-ins mandatory before any adoption (Q1 wk 2, security-ops eng + adopting engineer — 01-stack open item 3). |
| Graph Engineering (native `.claude/workflows/` + `.claude/graph-state/`) | Graph-OS orchestration substrate | dev-only, project-local | built-in-version-dependent | research-at-bootstrap | **resolved — §3 verdict: fallback adopted** | Workflows dir exists natively; graph-state does not. See §3 (the P0.T3 verdict). |
| Security Guidance | Secure-coding advisory while writing code | dev-only | official (verify publisher at install) | adopt-now | **deferred(Q1 start; human-executed install per A.0-2/02 §18)** | Advisory lane only; never substitutes the `/security-review` gate (A.1). Existence corroborated: Anthropic ships an official security-guidance plugin on the official marketplace (§2.2-8 note). Phase 0 installs nothing. |
| Claude Security | Security review | dev-only | ambiguous identity | already-covered-built-in | **resolved: built-in `/security-review` stands; nothing installed (O3 default)** | §2.2-8. No distinct marketplace listing by this name found. |
| Official Code Review | Diff/PR review | dev-only | built-in | already-covered-built-in | **installed (built-in; verified 2026-10-07)** | `/code-review` present in this environment (§2.1). |
| Playwright (plugin + runtime devDependency) | Browser E2E | dev + CI | official | adopt-at-milestone-Q2 | deferred(Q2 — when `checkout`/`dashboard` exist) | Scope pinned: checkout payer flow + dashboard crown jewels; payment arrival via simulate, never a driven wallet (A.1/A.2-C7; 01-stack ruling 7). Runtime half also in §4. |
| gstack | Stacked-PR git workflow | dev-only | third-party | research-at-bootstrap | **skipped(identity ambiguous — no canonical artifact; default ship lane stands)** | §2.2-3. Plain branch flow + GitHub Actions is the pinned default (01-stack open item 9). |
| Alchemy (MCP) | Dev chain investigation (tx inspection, simulation, tracing) | dev-only MCP, read-only keys | official-vendor | adopt-now | deferred(Q1 start; human-executed; read-only keys only) | Investigation only, never shipped code (A.0-4; C3). Vendor-procurement role tracked separately under GD-05/O1 (⚠ BSC coverage). |
| BNB Chain Skills / MCP | BSC exploration support | dev-only | official-vendor (verify org) | adopt-at-milestone-Q1 | deferred(Q1 — at BSC watcher work) | Testnet/read config; mainnet broadcast impossible per A.3-R3. |
| OpenZeppelin Skills | Solidity patterns | dev-only | official-vendor | defer-phase-2 | skipped(dormant — no contracts in MVP, GD-12) | Contracts shelf (04-catalog §3). Re-open only via ADR referencing GD-12. |
| Trail of Bits — contract tooling | Contract security | dev-only | official-vendor | defer-phase-2 | skipped(dormant — GD-12) | Same shelf. |
| Trail of Bits — general (non-contract) security skills | AppSec review practices | dev-only | official-vendor | research-at-bootstrap | **skipped(exists, official, reputable — pending full A.0-2 gate + overlap audit, Q1 wk 2)** | §2.2-4. Strongest adopt candidate of the research rows. |
| Slither MCP | Solidity static analysis | dev + CI | official-vendor (ToB) | defer-phase-2 | skipped(dormant — GD-12) | Contracts shelf. |
| crypto-payments skill | Payments-domain heuristics | dev-only | third-party | research-at-bootstrap | **skipped(no canonical artifact found; O4 default = not installed)** | §2.2-5. C5 precedence pin applies regardless: the design package is the payments authority; conflict ⇒ reject. |
| UI/UX Pro Max | UI/design-system work | dev-only | third-party | research-at-bootstrap | **skipped(exists; A.0-2 gate not run; operator silent)** | §2.2-6. Overlap audit vs official frontend-design before any Q2 adoption. Draft §37 financial-UI rules land in RULES.md regardless (product rules, not a plugin feature). |
| frontend-design (official) | Frontend design guidance | dev-only | official | adopt-at-milestone-Q2 | deferred(Q2 — when checkout/dashboard UI starts) | Low risk; official. |
| Skill Finder | Marketplace discovery | dev-only | third-party | already-covered-built-in | **installed (built-in; native plugin/skill search verified 2026-10-07)** | §2.1. No installer-of-installers (A.2-C4). |
| MCP Builder (Anthropic) | Author our own MCPs | dev-only | official | defer-phase-2 | skipped(phase-2 idea: `payment-gateway-mcp`, needs own GD row + gate) | 03 §49: PRODUCTION_READ class, tools 1:1 with admin screens. |
| Claude-mem | Persistent agent memory | dev-only | third-party | already-covered-built-in | **installed (built-in auto-memory verified 2026-10-07)** | Second store risks precedence conflicts (A.2-C4/A.3-R7). |
| Superpowers | Workflow mega-bundle | — | third-party | reject | rejected(overlaps ECC and the built-ins — kept) | Draft §16 rejection kept (A.1). |
| **TRON lane (A.2-C2)** ||||||
| TronWeb v6 | TRON SDK (runtime) | **runtime dependency, not a Claude tool** | official-vendor | adopt-now (Q1 spine) | → §4 (Phase-1+ package dependency) | Pinned by charter §2.4. |
| TronGrid / TronStack API keys | TRON RPC vendors | runtime infra, dev keys (Nile) | official-vendor | adopt-now (Q1, GD-05 TRON pair) | → §4 (procurement under O1) | ⚠ verify `gettransactioninfobyblocknum` compat (A.1). |
| TRON MCP | TRON chain investigation | dev-only | **official-vendor (updated finding — was "unknown")** | research-at-bootstrap | **skipped(exists — official TronScan MCP server found; full A.0-2 gate pending, Q1 wk 2; operator silent)** | §2.2-7. Until/unless gated in: the lane is TronWeb scripts + Tronscan as cross-check (C2); READ_ONLY_PUBLIC class if ever adopted (03 §48). |
| **Additions the pasted tree misses (A.2-C7)** ||||||
| node-pg-migrate | SQL migrations | runtime devDependency + CI | OSS-established | adopt-now (Q1 Foundations) | → §4 | Pinned by 04-lld §7.4 / DESIGN II.4.9. |
| OpenAPI toolchain (Spectral + oasdiff-class gate + codegen + Postman) | Spec-first API pipeline | CI-blocking + dev | OSS/official | adopt-now (Q1) | → §4 | DESIGN II.2.1/II.6.3; DoD 16. ⚠ exact breaking-change tool is an IV.2 verify item. |
| k6 | Load/perf (NFR-1/NFR-2) | CI + stage env | OSS (Grafana) | adopt-at-milestone-Q3 (pre-GA) | → §4 | DoD 21; Artillery = named fallback (01-stack open item 5). |
| Secret/bundle-scan CI gates (gitleaks/trufflehog-class, semgrep, pnpm audit + Socket-class, Renovate, **custom bundle scanner**) | Blocking CI security gates | CI-blocking | OSS/vendor mix | adopt-now (Q1 wk 1) | → §4 | 05-lld §2.4 gates 1–5; the bundle scanner is **a deliverable we write**, not an install (A.1). |
| Terraform + IaC scan | IaC for the AWS baseline | dev + CI-blocking | official-vendor | adopt-now (Q1) | → §4 | 05-lld §2.4 gate 6; signer-subnet rules policy-as-code + CODEOWNERS (A.3-R2). |
| Foundry / Anvil | Contract toolchain / local EVM | dev | official-vendor | defer-phase-2 | skipped(dormant — GD-12; never a test lane of record) | III.4 pins ring-buffer fixtures + real testnets (A.1). |
| **Diagram generators (A.2-C7 addition, 2026-10-08)** ||||||
| **Archify** (`tt-a1i/archify` v3.0.1) | Agent skill: renders a description or codebase into an interactive single-file HTML diagram | dev-only; project-local or global skill | third-party, MIT (dual © tt-a1i / Cocoon AI; disclosed derivative of `Cocoon-AI/architecture-diagram-generator`) | research-at-bootstrap | **skipped(2026-10-08 — reviewed and technically clean; NOT adopted because the scope resolved without it. A.0-2 points 3–8 are human-run and were not run)** | §2.4. **Agent-side source read only — this is NOT the A.0-2 gate**, which is human-paired (points 3–8 un-run; see §2 Method and 01-stack open item 3). Nothing below closes a gate; it is evidence prepared for whoever eventually runs one. **Findings, all clean:** zero runtime dependencies; **no install/postinstall/prepare lifecycle script at all**; zero `eval`/`new Function`/`shell: true` across ~500 KB; `child_process` only via argv arrays; no credential access (`GITHUB_TOKEN`, `AWS_*`, `.ssh`, `.npmrc` all untouched). **Generated HTML has zero third-party origins** — verified across 8 shipped artifacts (no remote `script src`/`link href`, no CDN, no Google Fonts, no analytics, no runtime `fetch`/`WebSocket`/`sendBeacon`), font inlined as base64, self-containment enforced upstream by a parse5-based release gate that also blocks `preconnect`/`dns-prefetch`. This is the RULES §4.16 / teardown E13-C10 bar, and it clears it. `ARCHIFY_UPDATE_CHECK_DISABLED=1` is the exact name (strict `=== '1'`), triple-gated before any socket or cache write; the checker sends no identifiers and is structurally incapable of self-updating. **Three cautions if ever revisited:** (1) **`archify` on npm is an unrelated abandoned ISC package** by `justin-calleja` — Archify is `private: true` and not on npm, so `npm i archify` must be treated as forbidden; (2) `main` has **drifted from `v3.0.1`**, so the documented `npx skills add tt-a1i/archify -g` yields neither v3.0.1 nor a project-local install; (3) the `npx skills` installer (`vercel-labs/skills`) carries telemetry, reads `GITHUB_TOKEN`/`GH_TOKEN`, and defaults to symlink — use `--copy` with `DISABLE_TELEMETRY=1 DO_NOT_TRACK=1`, or skip it entirely. **Clean adoption path:** the hash-verified release zip `sha256 b0b23bd28db314f04ca8ab9620fe20f8c1ac6474a3546bd8fe4679508aa1b7f5` (four-way agreement: release asset, update manifest, download, in-repo copy), unzipped project-local — no `npx`, no npm, no telemetry. **Forbid these env vars:** `ARCHIFY_BRAND_ALLOW_PRIVATE` (loosens its SSRF defences) and `ARCHIFY_CHROME_NO_SANDBOX` (disables the Chrome sandbox). Node: Archify needs `>=18`, the installer `>=22.20.0` — this repo's 22.23.3 satisfies both. **Scoping note:** an agent skill is governed by the A.0-2 gate, **not** by DEPENDENCY_POLICY §6's "registry resolution only" rule (§6 governs npm dependencies — see §4.1's precedent); Archify as a *dependency* would violate §6, as a *skill* it does not engage it. |

---

## 2. Phase 0 tool audit — executed 2026-10-07 (P0.T2)

Method: (a) built-ins verified against this live environment's own tool/skill listing; (b) each `research-at-bootstrap` row got a timeboxed existence/reputation check — org plugin-catalog search (all queries returned **no listings**) + ≤2 web searches per tool — covering A.0-2 gate points 1–2 (source exists, repository reputation). **Gate points 3–8 (permissions, network, filesystem, shell, sensitive data, file-write) were deliberately NOT run**: they require human-paired inspection at install time (01-stack open item 3 ruling: security-ops eng + adopting engineer). Point 9 (record the decision) is this file. **Nothing was installed.**

### 2.1 Built-ins — verified available (2026-10-07, Claude Code 2.1.286)

Each item below was observed as a live skill/tool in this session (re-verifying 01-stack A.0-1's 2026-10-05 observation on the actual build machine, as A.0-1 requires):

| Built-in | Observed | Covers (A.1) |
|---|---|---|
| `/code-review` | ✓ session skill | Official Code Review row |
| `/security-review` | ✓ session skill | Claude Security row (O3 default) |
| `/simplify` | ✓ session skill | — |
| `/init` | ✓ session skill | — |
| `dataviz` | ✓ session skill | — |
| `run` | ✓ session skill | — |
| Plugin/skill search | ✓ (SearchPlugins/SearchSkills/ListSkills/ListPlugins tools) | Skill Finder row |
| Session auto-memory | ✓ (auto-memory active, MEMORY.md) | Claude-mem row |
| Subagent orchestration (Agent tool, role agents) | ✓ | 03 §6 fallback executor |
| Workflow tool + `/workflow-authoring` bundled skill | ✓ | §3 verdict input |

### 2.2 Research-at-bootstrap rows — findings + verdicts (each ≤2 searches; A.0-5 applied)

1. **ECC (Everything Claude Code)** — **EXISTS.** `github.com/affaan-m/everything-claude-code` (author Affaan Mustafa; originated from a Sept-2025 Anthropic hackathon win; reported ≈100k stars / 13k forks; v1.9.0 2026-03: 28 agents, 119 skills, 60 commands, selective-install wizard, multi-tool support). Org plugin catalog: no listing. Reputation: large, active, third-party. **Verdict: research-resolved — NOT INSTALLED** (operator silent, A.0-5). If the operator approves by Q1 wk 2: full 9-point gate + the A.1-mandated overlap audit vs built-ins (adopt only a non-overlapping subset, namespaced).
2. **Graph Engineering (native structure)** — resolved in **§3** (the P0.T3 verdict): `.claude/workflows/` supported, `.claude/graph-state/` not; **03 §6 fallback adopted**.
3. **gstack** — **IDENTITY AMBIGUOUS; no canonical artifact.** Searches surface several distinct same-named/similar tools: `Bendzae/gstack` (small WIP CLI via Homebrew tap), GitHub's own `gh-stack` CLI extension, `ezyang/ghstack`, `magus/git-stack-cli`. A 9-point gate cannot run against an unidentified artifact. **Verdict: research-resolved-ambiguous — NOT INSTALLED.** The pinned default ship lane (plain branch flow + GitHub Actions, charter §2.14) stands; the Part B pipeline works identically (01-stack open item 9). Re-openable only if the operator names the exact artifact.
4. **Trail of Bits — general (non-contract) skills** — **EXISTS, OFFICIAL.** `github.com/trailofbits/skills`: Trail of Bits' own Claude Code plugin marketplace for security research (CodeQL/Semgrep-driven static analysis, variant analysis, fix verification, differential review; reported ≈5k stars). Provenance: official vendor org. **Verdict: research-resolved — exists and reputable; NOT INSTALLED** pending the full A.0-2 gate + overlap audit vs built-in `/security-review` + Security Guidance (Q1 wk 2; A.2-C1 keeps non-contract skills evaluated on merit). Strongest adopt candidate among the research rows.
5. **crypto-payments skill** — **NO canonical artifact under that name.** Searches find only adjacent third-party items: generic "payment-gateway-integration" skills (e.g. secondsky/claude-skills, aj-geddes), a vendor-specific CoinVoyage PayKit plugin (integrates a *competitor* gateway — categorically unsuitable as domain guidance for building ours), and exchange-specific payment assistants. **Verdict: research-resolved — identity unresolved; NOT INSTALLED (O4 default).** C5 pin recorded regardless: charter §2.7/§2.9/§2.11 + DESIGN II.2–II.4 + RULES.md are the payments authority; any skill is subordinate-or-reject.
6. **UI/UX Pro Max** — **EXISTS.** Widely-mirrored community skill (repo `ui-ux-pro-max` et al.; reported ≈100k stars; v2.5.x: 50+ UI styles, 161 palettes, 57 font sets, multi-stack incl. Next.js). Third-party. Org catalog: no listing. **Verdict: research-resolved — NOT INSTALLED** (operator silent). Any Q2 adoption takes the full gate + overlap audit vs official frontend-design (adopt-at-Q2 row). The draft-§37 financial-UI rules go into RULES.md either way (A.1 note).
7. **TRON MCP** — **EXISTS, OFFICIAL-VENDOR — an update to the design's assumption** (01-stack C2 assumed none exists). Found: the **TronScan MCP Server**, officially launched by TronScan (announcement at support.tronscan.org; user guide mcpdoc.tronscan.org; ≈119 read-oriented tools over blocks/accounts/contracts/transactions/tokens), plus an official "MCP Servers on TRON" page at developers.tron.network. **Verdict: research-resolved — exists with official provenance; NOT INSTALLED** (operator silent; full A.0-2 gate at Q1 wk 2 before any adoption; class READ_ONLY_PUBLIC per 03 §48 if adopted). Until then the pinned lane stands: TronWeb scripts + Tronscan as explorer cross-check, never truth (A.0-4; 02 §31).
8. **"Claude Security" identity (O3)** — **RESOLVED TO DEFAULT.** Built-in `/security-review` verified in this environment (§2.1); no distinct marketplace listing literally named "Claude Security" was found (what exists instead: Anthropic's official *security-guidance* plugin — already its own A.1 row — and the official marketplace trust-tier docs at code.claude.com/docs/en/plugins/security). **Verdict: the built-in stands; nothing installed** (senior-review O3 default on silence). Row closed unless the operator later names a specific listing.

### 2.3 Per-tool detail records (02 §17 fields, for the audited rows)

Common fields for ALL rows above, recorded once: **install method** = none (nothing installed in Phase 0; future installs are human-executed per 02 §18 after the 9-point gate); **version** = n/a (not installed) except built-ins = bundled with Claude Code 2.1.286; **permissions / MCP access / hooks / filesystem / network** = not granted (nothing installed); built-ins run inside Claude Code's own permission system; **risk assessment** = per-row A.1 Notes + A.3 R1–R8 (testnet-only keys, signer/KMS unreachable, no mainnet broadcast, no gate-weakening); **update strategy** = re-audit at each adoption decision; registry row updated with a dated note (A.0-5). Row-specific repositories: ECC = github.com/affaan-m/everything-claude-code; ToB-general = github.com/trailofbits/skills; TronScan MCP = mcpdoc.tronscan.org (guide) / support.tronscan.org (announcement); UI/UX Pro Max = community repo "ui-ux-pro-max" (mirrors on skill directories); gstack = unresolved (multiple candidates); crypto-payments = unresolved (no canonical artifact).

---

## 3. Graph-tooling verification — the step-3 verdict (P0.T3; 03 §6 / §73 step 3)

**Verdict (2026-10-07, Claude Code 2.1.286): the §6 native pair is NOT supported as specified → the 03 §6 fallback is ADOPTED.** Detail, so nothing is overstated in either direction:

- **`.claude/workflows/` — natively supported.** Official docs (code.claude.com/docs/en/workflows) document **dynamic workflows**: JavaScript orchestration scripts (an exported `meta` block + a body calling `agent()` / `pipeline()` / `parallel()` / `phase()`), saved under `.claude/workflows/` (project) or `~/.claude/workflows/` (personal), run as `/<name>`, managed via `/workflows`. The feature requires ≥ v2.1.154; installed version is 2.1.286; the Workflow tool and the `/workflow-authoring` bundled skill are present in this session (§2.1).
- **`.claude/graph-state/` — not supported / no evidence.** No documentation, directory convention, or observed feature provides a native persistent graph-state store. Documented run state is **session-scoped**: a run's script + per-agent saved results live under `~/.claude/projects/<session>/` and are resumable **within the same session** (or a resumed copy of it); "intermediate results stay in script variables"; a run accepts **no mid-run user input** ("for sign-off between stages, run each stage as its own workflow"). There is therefore no durable, repo-visible, cross-session substrate for the master goal graph, AWAITING_HUMAN pauses, or long-horizon state.
- Per A.0-3 (never fabricate) nothing beyond the above is assumed.

**Adopted execution/storage model (03 §6 fallback, verbatim-in-spirit):**

| Concern | Where it lives |
|---|---|
| Execution | This environment's **orchestrator + role agents** (01-stack Part C org chart) + **the Workflow tool where useful** — it is available, and fits single-session fan-out/verification runs under the §56 patterns and §57 cost rule |
| Workflow SPECS (source of record) | **`docs/workflows/*.md`** — the Q1 shortlist (P0.T13), node-contract format per 03 §8 |
| Long-horizon state | **`docs/IMPLEMENTATION_PLAN.md` + PHASES.md checkboxes + `docs/DECISION_LOG.md`** |
| Human gates | `docs/HUMAN_GATES.md` (03 §53) — a gated sequence splits into separate runs/sessions at each AWAITING_HUMAN, since native runs cannot pause for sign-off |
| Parallel runners | **None — prohibited.** No third-party or bespoke graph runner is built or installed (03 §6 rule kept verbatim; A.0-2 would gate any proposal and the prohibition stands regardless) |

**Riders (03 open item 8 / §77):** session-scoped native run state is **rebuildable context** — it may accelerate orchestration, never change a decision (DESIGN II.4.8 analogy). `.claude/workflows/` MAY later hold saved executable scripts *derived from* the `docs/workflows/*.md` specs as a same-session convenience; the markdown spec remains authoritative and divergence is documentation drift (graph 29). If a later Claude Code version adds durable graph-state semantics, this verdict is re-run against the real feature and restated here with a dated note.

---

## 4. Runtime SDK / package / infra dependencies — NOT Claude tools (recorded per P0.T2(c))

These are **Phase-1+ package or procurement dependencies** of the product itself, registered here only so the audit trail is complete (A.2-C7). They are adopted via lockfile + the dependency policy (`docs/DEPENDENCY_POLICY.md`, W1 surface) and the 05-lld §2.4 CI gates — never via plugin install, and no MCP ever substitutes for them in shipped code (A.0-4):

| Dependency | Kind | Enters at | Pin/citation |
|---|---|---|---|
| viem | runtime SDK | P1/P2 (chain-adapter) | charter §2.4 |
| TronWeb v6 | runtime SDK | P2 (watcher-tron) / P3 (energy) | charter §2.4; A.2-C2 |
| TronGrid / TronStack API keys | RPC vendor keys (Nile dev keys first) | P1.T9 procurement (O1/GD-05) | charter §2.4 two-vendor rule |
| node-pg-migrate + pg | runtime dependencies of `@gateway/migrations` + CI job `migrations` | **P1.T5 — landed 2026-10-14** | 04-lld §7.4 names node-pg-migrate ("chosen"); DESIGN II.4.9. **node-pg-migrate 9.0.0** and **pg 8.23.1**, exact pins (+ `@types/pg` 8.23.1, dev). Programmatic runner only (`backend/migrations/src/runner.ts`); the package's own CLI is not used. The DB gate runs the compose `postgres:16.15` image by digest. A.0-2 record: §4.4 |
| OpenAPI toolchain (Spectral, oasdiff, codegen; Postman later) | CI-blocking images + one devDependency | **P1.T7.S1 — landed 2026-10-13** | DESIGN II.2.1/II.6.3; DoD 16. **Spectral 6.17.0** and **oasdiff v1.33.0** run as `stoplight/spectral` and `tufin/oasdiff` images pinned by tag + digest (`infrastructure/ci/api-contract/gate.sh`); **openapi-typescript 7.13.0** (exact pin) generates the committed types; **ajv 8.20.0 + ajv-formats 3.0.1 + yaml 2.9.1** (exact pins, test-only) drive the golden-pair contract tests. Choice record: §4.2 last row. Postman collection: deferred to the docs-site task |
| CI security-gate set (gitleaks, semgrep, pnpm audit, Renovate) + **two custom scanners (we write them)** | CI-blocking | **P1.T4 — landed 2026-10-08** | 05-lld §2.4; DoD 16. Specific choices + verification status in §4.2 |
| Terraform + IaC scan | infra + CI-blocking | **P1.T3.S1 — landed 2026-10-13** | charter §2.14; 05-lld §2.4 gate 6. Terraform **1.16.5** and the AWS provider **6.68.0**, both exact pins, with checksums in each `envs/*/.terraform.lock.hcl`. Trivy **0.75.0**. Terraform and Trivy run as `hashicorp/terraform` and `aquasec/trivy` images pinned by tag + digest (`infrastructure/ci/iac-policy/gate6.sh`). Choice and A.0-2 record: §4.2–§4.3 |
| Local Postgres 16 + Redis 7 | dev-only (compose) | **P1.T3.S1 — landed 2026-10-13** | charter §2.4 pins the engines. Official `postgres:16.15` and `redis:7.4.11` images, tag + digest, in `infrastructure/docker/compose.yaml`; never deployed |
| Playwright (runtime devDependency) | test dependency | P4/P5 (checkout/dashboard E2E) | A.1 scope pin; DESIGN III.4 |
| k6 | load-test dependency | P6.T4 (pre-GA) | DoD 21; 01-stack open item 5 |
| **pnpm + Turborepo + TypeScript + NestJS + Next.js + React** | runtime/build, **charter-pinned** | **P1.T1 (landed 2026-10-08)** | charter §2.4 — pinned, not chosen here. Versions: pnpm 11.13.0 (Corepack), turbo 2.11.7, TypeScript 5.9.3, NestJS 12.1.2, Next.js **15**.x (charter pins the major), React 19.3.0 |
| **Vitest** | test runner, devDependency + CI `tests` lane | **P1.T1 (landed 2026-10-08)** | **Not pinned by the design** — see the §4.1 decision below. v5.0.3 |
| **ESLint + typescript-eslint + @eslint/js** | lint, devDependency + CI `lint-typecheck` lane | **P1.T1 (landed 2026-10-08)** | **Not pinned by the design** — §4.1. eslint 10.12.0, typescript-eslint 8.71.1, @eslint/js 10.0.1 |
| **Prettier** | format check, devDependency + CI | **P1.T1 (landed 2026-10-08)** | **Not pinned by the design** — §4.1. v3.9.9 |

### 4.2 P1.T4 gate tooling — the specific choices (RULES.md §10.6 / A.3 R6)

05-lld §2.4 names tool *classes*; these are the artifacts chosen, recorded because "only registry-listed tools run in this repo" and every one needs "a registry row with the decision recorded".

| Gate | Tool chosen | Alternative considered | Why, and what is verified |
|---|---|---|---|
| 1 secret scan | **gitleaks** via `gitleaks/gitleaks-action@v2`, config `.gitleaks.toml` | trufflehog (§2.4.1 says "gitleaks/trufflehog-class") | gitleaks takes a declarative TOML config, which lets the allowlist be scoped to **three exact published golden-vector strings** rather than to a path — so `docs/design/` stays protected against a genuinely leaked credential added later. Adds 4 gateway credential shapes (`sk_*`, `whsec_`, BIP39 mnemonic, 32-byte hex) on top of the default ruleset. `pk_live_` is deliberately **not** a rule: the public key id is designed to be published (03-lld §1.5), and flagging it would train reviewers to ignore the gate. ⚠ Org-owned repos need `GITLEAKS_LICENSE`; if unavailable, swap to a pinned binary + checksum rather than dropping the gate. |
| 2 dependency audit | **`pnpm audit --audit-level high`** + a lockfile registry-source check + **Renovate** (`renovate.json`) | — | §2 pins the threshold. The lockfile check enforces DEPENDENCY_POLICY §6 ("registry resolution only"). Renovate is configured as "cadence, never a bypass" (§5): weekly patch batch, majors ungrouped, `automerge: false` everywhere, and the §3 high-risk classes plus `backend/signer/package.json` routed to CODEOWNERS. **The Socket-class supply-chain scanner §2.4.2 also names is NOT procured** — it needs an account/token, so it is an operator item; CI emits a warning rather than silently omitting it. |
| 3 SAST | **semgrep** (`semgrep/semgrep` container), config `.semgrep.yml`, 9 rules | — | §2.4.3 names semgrep explicitly. All four named families implemented, plus one **recorded addition**: no float arithmetic on money-shaped identifiers under `packages/ledger` and the money services (RULES §2.1), landed at T4 so it is in force *before* P1.T6 writes the posting library. **Verification is partial — see the file's own status note:** YAML valid and all 9 rules structurally complete, but `semgrep --validate` could not be run (not installed; Docker daemon down), so rule *semantics* are asserted, not demonstrated. A malformed pattern fails the gate closed rather than passing silently. |
| 4 bundle scan | **ours** — `infrastructure/ci/bundle-scan/`, zero dependencies | none; §2.4.4 and 01-stack A.1 both say we write it | Implements all three §2.4.4 conditions. Scoped to `.next/static/**` on a **measured** basis (at P1.T1 `static/` had 0 `process.env` reads, `server/` had 14, all Next framework internals that never reach a browser). **Proven blocking:** 28 unit tests, plus a planted `REACT_APP_SECRET_KEY` + live-format secret in a real bundle → exit 1 with all three rules firing; removed → exit 0. Findings print truncated candidates, never the full string. Allowlist starts **empty** — that is the correct state, since the measured baseline is clean. |
| 5 headers/CSP | **ours** — `infrastructure/ci/headers-check/`, zero dependencies | — | §2.4.5 asks for an integration test "on every response", so it asserts live responses over 3 paths × 3 apps rather than reading config. **Partial by necessity:** §4.15 pins a *nonce-based* CSP, but a Next App Router page emits 6 inline `<script>` tags (RSC flight payload) — so `script-src 'self'` breaks hydration and `'unsafe-inline'` is forbidden. Until nonce middleware lands (P4/P5) the enforcing CSP omits `script-src` and the full strict policy rides Report-Only; the checker asserts `unsafe-inline` is absent from **both**. 23 tests incl. bad-input proofs. |
| 6 IaC scan | **Trivy 0.75.0** (`aquasec/trivy` image, `config --skip-check-update` so the checks embedded in the pinned image are used, never a run-time download) **+ ours**, `infrastructure/ci/iac-policy/` (zero dependencies). Plans come from **Terraform 1.16.5** (`hashicorp/terraform` image) | Checkov; Terrascan; OPA/Conftest for the signer rules; tfsec (now folded into Trivy) | Operator choice 2026-10-13. Trivy is the maintained successor of tfsec, is the scanner 02-bootstrap §35 names, and can scan container images later. The signer rules are project-specific, so they live in our own checker (S1–S6), which also re-checks the two regressions 05-lld §2.4.6 names on the **plan** itself: open ingress (G1) and public S3 (G2). The checker allows only approved resource types (T1; adding one is a reviewed gate change), scans the Terraform source for what a plan cannot show (override files, provisioners, `removed`/`action` blocks), traces resource links through the plan's `configuration` references and **fails on any link it cannot trace**. It is a safety net against mistakes; deliberately evasive Terraform is the CODEOWNERS reviewer's job (operator decision 2026-10-14). Plans are credential-free: a run-time local-backend + skip-credentials override and dummy AWS variables, no cloud key anywhere (RULES §12.1). Trivy exceptions are inline and per-resource, with a reason; public-S3 and open-ingress findings are never excepted. Verification: see the P1.T3.S1 row in `docs/IMPLEMENTATION_PLAN.md` |
| — Spectral / breaking-change / changelog (DESIGN II.6.3) | **Spectral 6.17.0** (`stoplight/spectral` image, digest-pinned) with our `.spectral.yaml` + **oasdiff v1.33.0** (`tufin/oasdiff` image, digest-pinned, `breaking --fail-on ERR`) + **ours** for changelog enforcement (`infrastructure/ci/api-contract/check.mjs`, zero dependencies) + `openapi-typescript` drift check | Redocly CLI for lint; `openapi-diff` (Java) / `@pb33f/openapi-changes` for breaking changes; running Spectral from npm | Landed **P1.T7.S1 (2026-10-13)**. 03-lld §1.1 names Spectral and an "oasdiff-class" tool; both are the maintained references for their job and oasdiff is the design's own name for the class (the IV.2 "tool choice" item closes with this row). **Spectral is deliberately an image, not an npm devDependency:** `@stoplight/spectral-cli@6.17.0` pulls `@scarf/scarf` (install-time telemetry; blocked by the empty `onlyBuiltDependencies` allowlist) and a `braces` release with an open **high** advisory, which gate 2 rejects — verified by adding it (`pnpm audit`: 1 high) and removing it (0). The image keeps the lockfile clean and the pin exact. **Proven blocking:** 6 checker tests (spec-only commit rejected; unknown base fails closed); oasdiff run locally on a head with `/v1/rates` removed and a newly required field → exit 1, on a head with one new optional property → exit 0; the negative golden pair `createPayment.invalid.json` is rejected by the schema validator. Verification record: the P1.T7 row in `docs/IMPLEMENTATION_PLAN.md`. |

**Pinning caveat, applies to every third-party action above:** they are pinned by **tag, not commit SHA**, and tags are mutable by their owner. Pin each to a full 40-character SHA before these gates are trusted for a release — the SHAs must be looked up from upstream, not guessed (A.0-3). Tracked for P6 hardening; noted in `ci.yml`'s header.

**None of the custom checkers adds a dependency** (bundle-scan, headers-check and, since P1.T3.S1, iac-policy). Each is plain Node 22 with no imports beyond `node:` builtins, so there is nothing to audit transitively and no lockfile surface — which is also why they sit outside the pnpm workspace and are run directly by `node`.

### 4.3 Gate 6 tooling — A.0-2 record (P1.T3.S1, 2026-10-13)

CI tools are normally governed by `docs/DEPENDENCY_POLICY.md` rather than the A.0-2 gate (§4.1). The operator asked for the gate anyway, because these tools touch a gate. Points 1, 2 and 9 are agent-run. **Points 3–8 are human-paired (01-stack open item 3), so the evidence below is prepared for the operator's sign-off, not a closed gate.**

| Point | Trivy 0.75.0 (`aquasec/trivy`) | Terraform 1.16.5 (`hashicorp/terraform`) + AWS provider 6.68.0 | `postgres:16.15`, `redis:7.4.11` |
|---|---|---|---|
| 1 Source | Open source, Aqua Security; release v0.75.0 published 2026-10-01 | HashiCorp; release v1.16.5 published 2026-10-02; provider v6.68.0 published 2026-10-07. Terraform ≥ 1.6 is BUSL-1.1: managing our own infrastructure is the permitted use, and OpenTofu (MPL-2.0) is the drop-in if that ever changes | Docker Official Images |
| 2 Reputation | Widely used; the maintained home of the tfsec checks | Charter-pinned (§2.14 "Terraform IaC"); official vendor | Docker Official Images |
| 3 Permissions | Runs as the invoking user, no token, no secret passed | Runs as the invoking user; dummy AWS variables only | Local only; ports bound to 127.0.0.1 |
| 4 Network | None at scan time: the container runs with `--network none`, `--skip-check-update`, `--disable-telemetry`, `--skip-version-check` (all but `--skip-check-update` were missing until the 2026-10-13 post-merge review found Trivy contacting Aqua on every run) | `init` downloads the AWS provider from the Terraform registry, verified against the committed lockfile checksums; `plan` makes no AWS call (skip flags); `CHECKPOINT_DISABLE=1` stops the HashiCorp update check | Image pull only |
| 5 Filesystem | A **read-only** mount of a scratch copy of `infrastructure/terraform`, plus its own cache dir | A scratch copy; the checkout is never written. A local `terraform.tfvars` is deleted from the copy so real values never reach a plan | A named volume (`pgdata`) |
| 6 Shell | Image entrypoint only | Image entrypoint only | Image entrypoints only |
| 7 Sensitive data | None: placeholders only (`terraform.tfvars.example`) | None: placeholders and dummy credentials; plan JSON stays in the runner's temp dir | Your local `.env` password, never committed |
| 8 File writes | Its cache dir only | The scratch copy and the plan JSON output dir | Its volume |
| 9 Record | This table, plus §4 and §4.2 | This table, plus §4 | §4 |

### 4.4 Migration tooling — A.0-2 record (P1.T5, 2026-10-14)

Product dependencies are governed by `docs/DEPENDENCY_POLICY.md` (§4.1), but these two apply schema changes to the system of record, so the gate is recorded as for gate 6. Points 1, 2 and 9 are agent-run (graph 20). **Points 3–8 are human-paired (01-stack open item 3): the evidence below is prepared for the operator's sign-off, not a closed gate.**

| Point | node-pg-migrate 9.0.0 | pg 8.23.1 (+ `@types/pg` 8.23.1) |
|---|---|---|
| 1 Source | MIT, `salsita/node-pg-migrate`; 9.0.0 published 2026-07-17 with npm provenance attestations | MIT, `brianc/node-postgres`; 8.23.1 published 2026-09-30 |
| 2 Reputation | Named by the design (04-lld §7.4 "chosen"); ESM-only, Node ≥ 20.11 | The canonical Node driver and node-pg-migrate's peer (`pg <9`); `pg-native` is an optional peer and is not installed |
| 3 Permissions | Runs as the invoking user with whatever the database URL grants. Agents never hold a shared-environment URL (RULES.md §12.6) | Same connection |
| 4 Network | Only the Postgres URL it is given; no telemetry, no HTTP (the bundle has no `fetch`/`http` use) | Only the Postgres URL |
| 5 Filesystem | Reads `backend/migrations/sql/` (the `dir` pinned in `runner.ts`) | None |
| 6 Shell | None: no `child_process` in the package; its CLI (`yargs`) is not used | None |
| 7 Sensitive data | The database URL, read from `MIGRATIONS_DATABASE_URL` and never printed. The DB gate uses a fresh random password per run in a throwaway container | Same |
| 8 File writes | None on disk. In the database: the schema and the `pgmigrations` bookkeeping table | None |
| 9 Record | This table, §4, `backend/migrations/README.md` | Same |

P1.T6 (2026-10-14) adds `pg` and `@types/pg` 8.23.1 as **devDependencies of `packages/ledger`**, for its DB test suite only; the library itself has no driver dependency. Same versions as above, so the lockfile only links them; no new package.

P2.T4.S1 (2026-10-16) adds `pg` 8.23.1 as a **runtime dependency of `backend/watcher-evm`** (its store writes the outbox and cursor) and `@types/pg` 8.23.1 as a devDependency. Same pins, so the lockfile only links them; no new package. The A.0-2 sign-off for `pg` (points 3–8) is still pending and now covers this use too.

Install surface: the lockfile gains 34 packages: the three direct ones (node-pg-migrate, pg, `@types/pg`) and 31 transitive (glob, jiti and the yargs set for node-pg-migrate; `pg-*`, `postgres-*`, `pgpass`, `split2`, `xtend` for pg). None has an install, preinstall or postinstall script (two have `prepare`, which does not run on registry installs). `pnpm audit --audit-level high`: no known vulnerabilities (2026-10-14). The other lockfile changes re-key existing eslint/vite/vitest entries because `jiti` is now resolvable as their optional peer; no version changes.

### 4.5 OpenAPI toolchain — A.0-2 record (P1.T7, prepared 2026-10-15)

These tools gate the public contract (DESIGN II.6.3), so the gate is recorded as for gate 6 and the migration tools. Points 1, 2 and 9 are agent-run. **Points 3–8 are human-paired (01-stack open item 3): the evidence below is prepared for the operator's sign-off (`docs/A02_SIGNOFF.md`), not a closed gate.**

| Point | Spectral 6.17.0 (`stoplight/spectral` image) | oasdiff v1.33.0 (`tufin/oasdiff` image) | openapi-typescript 7.13.0 (devDependency) | ajv 8.20.0 + ajv-formats 3.0.1 (devDependencies) |
|---|---|---|---|---|
| 1 Source | Apache-2.0, Stoplight; image pinned by tag + digest in `infrastructure/ci/api-contract/gate.sh` | Apache-2.0, Tufin; image pinned by tag + digest in `gate.sh` | MIT, `openapi-ts/openapi-typescript`; 7.13.0 published 2026-02-11 with npm provenance attestations | MIT, `ajv-validator`; ajv 8.20.0 published 2026-04-24, ajv-formats 3.0.1 2024-03-30 |
| 2 Reputation | The de-facto OpenAPI linter; run as an image because the npm CLI pulls install-time telemetry (`@scarf/scarf`) and a `braces` high advisory gate 2 rejects (P1.T7 decision) | Widely used OpenAPI diff / breaking-change detector | The standard OpenAPI → TypeScript generator | The standard JSON Schema validator |
| 3 Permissions | Runs as the invoking user; no token, no secret | Same | Runs inside `pnpm`, no token | Test-time only, no token |
| 4 Network | **None**: `--network none` since 2026-10-15 (lints a local file with a local ruleset; verified offline) | **None**: `--network none` since 2026-10-15 (compares two local files; verified offline: no change passes, a removed path fails) | None at generate time (reads the local spec); no install script | None; no install script |
| 5 Filesystem | A **read-only** mount of `packages/api-contract` | A **read-only** mount of a temp dir holding the two specs and `oasdiff-severity.txt` | Reads `openapi.yaml`, writes `src/generated/schema.ts` (drift-checked) | Reads the spec and golden pairs in tests |
| 6 Shell | Image entrypoint only | Image entrypoint only | None (`scripts/generate.mjs` calls its API) | None |
| 7 Sensitive data | None: the spec is public-by-design contract text | None | None | None |
| 8 File writes | None (read-only mount) | None (read-only mount) | `src/generated/schema.ts` only | None |
| 9 Record | This table, §4, `infrastructure/ci/api-contract/README.md` | Same | Same | Same |

Install surface: openapi-typescript, ajv and ajv-formats have no install, preinstall, postinstall or prepare scripts (npm metadata, 2026-10-15); `pnpm audit --audit-level high` clean. Postman (03-lld) is not adopted yet.

### 4.1 P1.T1 toolchain decisions (the rows above that the design does NOT pin)

Recorded here because CLAUDE.md's never-do list and RULES.md §10.6 require a registry row with the decision for any tool adopted in this repo. These are **devDependencies inside the pinned stack**, not Claude plugins/skills/MCPs, so the A.0-2 9-point gate (which governs agent tooling) does not apply; `docs/DEPENDENCY_POLICY.md` §1/§2/§6 does, and each is registry-published by its canonical maintainer, lockfile-pinned, and covered by the blocking audit gate.

| Choice | Alternative considered | Why this one |
|---|---|---|
| **Vitest 5** | Jest (NestJS's scaffold default) | One runner across all 20 workspaces incl. the Next apps; native TS/ESM so no extra transform config; it is what the Phase-1 property tests (`fast-check` at P1.T2/T6) ride on. Jest would need per-workspace transform setup and a second config system for the Next side. **The design names no runner** (`grep -rin 'vitest\|jest' docs/design/ RULES.md` → zero hits), so this is a free choice and this row is its record. |
| **ESLint 10** | ESLint 9 | 9.x is **deprecated on npm** ("This version is no longer supported") and sits on the `maintenance` dist-tag. Adopting a deprecated major into a brand-new foundation is the worse option. |
| **typescript-eslint 8.71.1, type-checked preset** | plain `recommended` | semgrep (gate 3) cannot do type-aware promise analysis, and a dropped `await` on a ledger insert is precisely the defect that makes a double-entry write silently not happen. Verified non-vacuous: `no-floating-promises` fires on a probe. |
| **TypeScript 5.9.3** | TypeScript 7.0.2 (current `latest`) | **Blocked by the toolchain, not by caution:** `typescript-eslint@8.71.1` peers `typescript >=4.8.4 <6.1.0`. TS 7 would mean no type-aware linting. Revisit when typescript-eslint supports it. |
| **Prettier 3.9.9** | none seriously | Format check is a CI lane (02-bootstrap §35). Markdown is excluded from its scope deliberately — reformatting hand-written governance prose would be speculative cleanup (RULES.md §1.9). |
| **`@types/node` 22.x** | `latest` (26.x) | Must track the **Node 22** runtime (charter §2.4). "Newest" would be wrong here. |

---

## 5. Open operator inputs touching this registry

- **O3** ("Claude Security" identity) — default applied §2.2-8; closed unless the operator names a listing.
- **O4** (crypto-payments skill identity) — default applied §2.2-5; re-openable with an exact artifact name.
- **Archify** (added 2026-10-08) — assessed and **not adopted**; the flow-diagram scope resolved without it (`docs/flow/` points at the existing 40-diagram atlas and authors only the two missing diagrams in Mermaid). Re-openable: the technical review is clean and recorded in the §1 row, so a future adoption needs only A.0-2 points 3–8 (human-paired) plus the hash-verified install path named there.
- Remaining research rows (ECC, ToB-general, UI/UX Pro Max, TRON MCP, gstack) — **resolved to not-installed**; each carries a standing Q1-wk-2 re-decision point *if the operator opts in*, run as: full A.0-2 9-point gate (human-paired) + overlap audit + dated row update here.
