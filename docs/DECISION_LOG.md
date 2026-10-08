# DECISION_LOG — Gateway (live GD register + ⚠ verify list)

**Sources (authoritative):** `docs/design/DESIGN.md` IV.1 (consolidated open-decisions register) and IV.2 (consolidated ⚠ verify-at-implementation list); mechanism per `docs/design/bootstrap/02-project-bootstrap.md` §40.

**This file is the LIVING log.** `DESIGN.md` IV.1 is the **frozen snapshot of record at design time (2026-10-05)** and is never edited; this copy is where status changes, closures, and new rows happen from now on. Operating rule (02-bootstrap §40): when you hit an un-pinned question, search this file first — it is almost certainly already here with an owner, default, and needed-by date; follow a pinned default, else stop and escalate to the owner. New ambiguities get the next free GD number here (and an ADR if architectural). **Never diverge silently.** Initialized 2026-10-07 — zero deltas from DESIGN IV.1 at initialization; all 59 open rows remain open.

**Register size:** 60 open + 6 closed = 66 consolidated entries (GD-01…GD-60; 62 raw at synthesis, overlaps merged; GD-55/56/57 appended 2026-10-05 per P-12, GD-58 in the same wave's verification pass, GD-59 by the bootstrap senior review, GD-60 by the 2026-10-08 flow-diagram work).

## Closed at synthesis (6) — resolution of record in DESIGN Appendix A

| Source IDs | Decision | Resolution (authority: Appendix A) |
|---|---|---|
| A-OD5, E-OD9 (numbers), B-OD4 (SLO side) | Sweep-dwell SLO values + L1 carve-out | **Set** — Part I NFR-5 table (CR-01); only window tuning + spike threshold remain (GD-18) |
| C-OD13 | Prefix for `request_id` | **Bare ULID, no prefix** — correlation values are not resources (IV.3) |
| E-OD1 | `aud_` prefix registration | **Registered** in IV.4 |
| D-OD3 | R3a/R3b posting ownership | **Shared posting library, in-transaction**; B's §7.3 schema is the library `gas_cost` DTO (CR-09; settlement-leg call site = `confirmator`'s settle tx per P-01, 2026-10-05) |
| C-OD6 | Event / DLQ retention | **13 months events, 90 d deliveries+outbox** per D §7.1 (CR-15) |
| A-OD6 | Address-pool shape/depth | **Global ~200 unassigned per plane** per B §5.2 (CR-18); depth tuning folded into GD-11-class config recalibration |

## Open register (60) — ID (sources) | decision | options/default | owner | needed by | blocking?

All rows **status: OPEN** as of 2026-10-07 unless a "Live updates" entry below says otherwise.

| ID (sources) | Decision | Options / default | Owner | Needed by | Blocking? |
|---|---|---|---|---|---|
| **Legal & compliance** ||||||
| GD-01 (A-OD1) | Operating jurisdiction + licensing posture for disclosed short-dwell custody | Counsel engagement; teardown §10.6 question set is the template | Operator + counsel | Before mainnet GA | **YES — blocks GA** (partial written OK additionally gates the Q2-exit alpha, P-13c) |
| GD-02 (D-OD9, E §10.2) | Statutory retention minima + erasure-vs-retention conflicts per jurisdiction | 7 y assumption vs counsel numbers | Operator + counsel + D | GA (config) | Partially (data-lifecycle config) |
| GD-03 (E-OD7) | IDV vendor selection + whether ongoing watchlist re-screening rides the IDV contract at MVP | Sumsub/Onfido/Veriff class | E + procurement | Q3 KYB build (procure in Q2, P-13a) | Yes for KYB go-live |
| GD-04 (A-OD13) | Brand/domain + email provider (single DMARC enforced from day one) | — | Operator | Q2 (first external mail/docs) | Yes for docs/plugin naming (GD-41) |
| **Chain & RPC** ||||||
| GD-05 (A-OD2) | RPC vendor pair per chain (pricing, SLA, archive) | Procurement shortlist | B + A | Q1 | Yes for Q1 exit |
| GD-06 (B-OD2) | Per-vendor `eth_getLogs`/topic caps → chunking constants | Measure at implementation | B | Q1–Q2 | No (defaults pinned) |
| GD-07 (B-OD3) | BSC fast-finality + Polygon milestone tags on both vendors | Tags vs pinned depth fallbacks | B | Q2 | No (fallbacks pinned) |
| GD-08 (B-OD1) | Trace-based internal-transfer detection | Traces where both vendors support vs balance backstop only; decision input: GD-57's Q2 testnet measurement (added 2026-10-05) | B | Phase-2 | No |
| GD-09 (B-OD8) | TRON xpub support in the watch-only tier | EVM-only launch vs wait | B + product | Phase-2 | No |
| GD-10 (A-OD12) | Canonical USDT/USDC contracts + decimals per chain incl. testnet equivalents | Resolve at catalog seed | B + D | Q1 | Yes for testnet E2E |
| GD-11 (B-OD10) | Per-token gas-limit table + TRON energy constants w/ weekly recalibration | Config + job | B | Q2 | No |
| GD-12 (B-OD6) | CREATE2 forwarder aggregation for ETH L1 | Rejected MVP; revisit with fee data | B | Phase-2+ | No |
| **Custody & keys** ||||||
| GD-13 (A-OD4, B-OD7, E A1) | Seed-custody hardening: KMS-only vs CloudHSM/MPC; Shamir offline backup vs KMS-durability DR | KMS envelope pinned MVP; the seed-DR / KMS-regional-outage slice is split out as GD-56 (2026-10-05 — blocks alpha) | B + E + leadership | Post-GA / annual review | No |
| GD-14 (E-OD2) | Destination lock (opt-in freeze; dual-control unlock) | Recommend yes | E | Q3 | No |
| GD-15 (E-OD3) | Emergency cooldown override (dual control + superadmin) | Recommend yes + incident note | E | Q3 | No |
| GD-16 (E-OD14) | Undo-link risk-hold comms wording + release SLA | — | E + support | Q3 | No |
| GD-17 (new; CR-17) | Phase-2 `treasury_withdrawal` SignGasTopup kind (gas-float recovery) + treasury allowlist | Additive op + dual control vs never | B + E | Phase-2 | No |
| **Sweep economics** ||||||
| GD-18 (B-OD4 residual, E-OD9 residual) | ETH batching window params (count, basefee percentile) + published gas-spike exception threshold | 4/day + p35 defaults pinned | B + product | Q2 first mainnet sweeps | No |
| GD-19 (B-OD5) | Amortized energy-delegation pricing in re-billing (delegation legs bill 0 at MVP) | Keep 0 vs amortize | B + D | Post-GA | No |
| GD-20 (A-OD3) | TRON stake size vs JIT rental vs burn ceiling ratio | Small stake + burn fallback at launch | B + treasury | Q2 | No |
| **Product & payments** ||||||
| GD-21 (A-OD7, C-OD3) | Under/overpay resolution defaults: windows, auto-refund vs merchant choice, refund gas economics; per-app knobs beyond bps | Merchant-choice, 72 h window; tolerances per CR-16 | C + product | Q2 | No |
| GD-22 (C-OD1) | Crypto-denominated pricing (no fiat peg) | Deferred; interacts with metering value cap | C + D | Post-MVP | No |
| GD-23 (C-OD2) | Quote TTL / payment window final numbers | 15 / 60 min vs volatility data; feed staleness ceiling (A §9.4, ~60 s) | C (pricing) | Q2 | No |
| GD-24 (C-OD4) | TRON payment-URI deep link | Copy-address-only at MVP | C | Q2 | No |
| GD-25 (C-OD10) | Checkout launch locales; POS offline queueing (phase-2) | — | C + product | Q3 / Phase-2 | No |
| GD-26 (C-OD11) | CAPTCHA-free stance under link-abuse pressure | Revisit with traffic | C | Post-GA | No |
| GD-27 (C-OD8) | `payer_email` on payments vs PII minimization | Invoice-only now | C + E | Q3 | No |
| GD-28 (A-OD10) | Stablecoin billing-invoice chains per region | TRON + Base USDT/USDC default | D + product | Q3 | No |
| **Billing & data** ||||||
| GD-29 (D-OD1) | Gas re-bill USD quote persistence (quote-id contract with `pricing`) | At-spend pricing pinned; persistence detail open | D + C | Q2 | No |
| GD-30 (D-OD2) | Email worker home | `webhook-dispatcher` doubles as mailer (lean) vs `notifier` service | D + A | Q2 | No |
| GD-31 (D-OD4) | Stablecoin fee-invoice over/under tolerance | Carry >$1 to next invoice (lean) | D | Q3 | No |
| GD-32 (D-OD6) | Rollup granularity (hourly table?) | Daily + `:usd` key (lean) | D | Post-GA | No |
| GD-33 (D-OD7) | Prepaid credits sellable at MVP | Dormant schema (lean) | D + product | Q3 | No |
| GD-34 (D-OD8) | Blind-index strategy for encrypted PII lookups | HMAC columns, email first (lean) | D | Q3 | No |
| GD-35 (D-OD10) | Multi-currency plan pricing | USD-only MVP | D | Post-GA | No |
| GD-36 (A-OD9) | Read replica at GA vs on demand | Defer until dashboard p95 regresses | D + A | Post-GA | No |
| **Webhooks & API** ||||||
| GD-37 (C-OD5) | Publish static webhook egress IPs for merchant firewalls | NAT IPs vs none | C + E + A | Q2 | No |
| GD-38 (C-OD7) | Endpoint auto-disable after sustained DLQ | Alert-only at MVP | C | Post-GA | No |
| GD-39 (C-OD9) | Redis nonce cache hardening HMAC replay | Cheap, deferred | C | Post-GA | No |
| GD-40 (C-OD14) | SDK languages beyond generated TS | PHP first (plugin), Python | C | Post-MVP | No |
| GD-41 (C-OD12a) | Plugin slug/namespace (blocked on brand) | — | C + operator | Q3 WP.org submission | Yes for plugin release |
| GD-42 (C-OD12b) | Shopify payments-app eligibility + timeline | Apply during Q3 | C | Phase-2 | No |
| **Security & ops** ||||||
| GD-43 (E-OD4) | Staff IdP (Okta-class vs Google WS; hardware keys non-negotiable) | Procurement | E | Q3 | No |
| GD-44 (E-OD5) | Audit hash-chain + WORM anchoring at MVP | Recommended; floor = append-only + WORM backups | E | GA decision | No |
| GD-45 (E-OD6) | HIBP k-anonymity breached-password check | Privacy tradeoff | E | Q3 | No |
| GD-46 (E-OD8) | Session lifetime ratification (60 m/12 h; 15 m/8 h staff) | Adopt as designed unless ops objects | E | Q3 | No |
| GD-47 (E-OD10) | Rolling-cap breach behavior | Flag-only vs pause intent creation at N× cap | E + C + billing | Q3 | No |
| GD-48 (E-OD11) | `admin` network exposure | VPN-only vs IdP-proxy + IP allowlist | E | Q3 | No |
| GD-49 (E-OD12) | Auth anti-automation | Progressive delays vs Turnstile-class challenge | E | Post-GA | No |
| GD-50 (E-OD13) | On-call tooling (PagerDuty-class) | Procurement | E | Q3 | No |
| GD-51 (E-OD15) | Checkout `frame-ancestors` / embedding + POS | `'none'` MVP; per-merchant allowlist Phase-2 | E + C | Phase-2 | No |
| GD-52 (A-OD8) | Observability stack: managed Grafana vs CloudWatch-native | Managed Grafana default | E + A + cost | Q1 | No |
| **Infra & phase-2 architecture** ||||||
| GD-53 (A-OD11, D-OD5) | Multi-region DR posture post-MVP | Best-effort region recovery vs cross-region replica (~+30% DB cost) | Operator + D | Post-GA | No |
| GD-54 (B-OD9) | Phase-2 payout funding model | Merchant payout float vs settle-and-send; chain side ready either way | A + D + B | Phase-2 | No |
| **Appended 2026-10-05 (P-12, post-review patch wave)** ||||||
| GD-55 (R3) | Name the MLRO / SAR-filing owner | Operator names the accountable owner; counsel supports the filing process | Operator | Q2 | No (non-blocking for code) |
| GD-56 (R3) | Seed-DR & KMS regional-outage posture | KMS-durability-only vs multi-region key replication vs sharded offline backup; needs leadership + B sign-off | Leadership + B | **Before first mainnet alpha** | **YES — blocks alpha** (human gate G3; ADR-0010 stub) |
| GD-57 (R1) | Measure AA/contract-mediated native-send share on testnets | Q2 measurement; feeds the GD-08 trace decision | B | Q2 | No |
| GD-58 (FX1) | Signer absolute fee-cap semantics | Where the signer guard's `maxFeePerGas ≤ cap(chain)` cap lives: an absolute per-chain value in `chain_policy` vs derived from `fee_cap_ratio_bps` (a fee-to-amount ratio) — the two are not the same quantity | B + D | Q1 (sweeper/signer implementation; resolve or default before P2.T1 — PHASES.md P1 exit) | No |
| GD-59 (senior review 2026-10-05; was only a ⚠ in I.5 note 7 / IV.2 "Product") | Price-feed vendor selection (the fiat-quote source `pricing` consumes; staleness ceiling ~60 s and TTL knobs already pinned via GD-23) | Procurement shortlist; dual-source/fallback posture per principle 9 ("two of everything external") evaluated in the same decision | C (pricing) + operator/procurement | Q2 (first live quotes at checkout; sandbox can run on a stub) | No (ADR-0014 stub binds to this item) |
| **Appended 2026-10-08 (flow-diagram work, `docs/flow/`)** ||||||
| GD-60 (surfaced 2026-10-08 while drawing `docs/flow/payment-lifecycle.md`; **scope corrected the same day after independent verification** — see Live updates) | **Four unresolved points in the charter §2.7 machine's topology/vocabulary**, all of which the P1.T2 illegal-transition set must encode one way or the other: **(i) `sweeping → failed`** — the package contradicts itself. **(ii) `overpaid`'s source state** — normative prose forces `confirming` (§4.2 gates `confirming → confirmed` on the amount policy returning `paid-in-full`; §4.3 defines overpaid as `R > Q + over_tolerance`, i.e. *not* paid-in-full, so `confirmed` is unreachable for an overpaid payment), while `03-lld` D3 and atlas #23 draw `g4 -.-> go` = `confirmed → overpaid`. Drawn from `confirming` pending a ruling. **(iii) TRON branch re-entry** — charter §2.7 pins the `energy_provisioning` insert strictly "between `confirmed` and `sweeping`", so it is silent on whether `underpaid`/`overpaid` → `sweeping` re-entries route via `energy_provisioning` on TRON. Not drawn, because drawing it would extend a charter pin. **(iv) reserved status codes 8–9** — intent unstated package-wide. `02-lld` §6.2 note 3 (B, chain LLD) says a stalled sweep parks in `sw_failed_operator` as an ops queue and "the payment stays `sweeping`" — i.e. no such edge. `03-lld` D3 (C, integration LLD) and `DIAGRAMS.md` atlas #23 both draw `g6 -.-> gf`. Charter §5.4 interface ownership does not settle a *payment-state* edge, so reading further cannot resolve it | No defaults assumed. (i) Either B governs (edge absent; `03-lld` D3 + atlas #23 need an amendment) or C does (edge present; `02-lld` §6.2 note 3 needs one). (ii) Either the prose governs (`confirming`; the two diagrams need an amendment) or the diagrams do (`confirmed`; then §4.2's `paid-in-full` precondition needs rewording, since it currently makes `confirmed` unreachable for an overpaid payment). (iii) Confirm whether the TRON insert generalises to branch re-entry, or pin that it does not. (iv) State the intent or record that the headroom is deliberate | C (public API / integration LLD) + D (state vocabulary), with B consulted on the sweep-job side | Before `packages/shared` freezes the illegal-transition set (P1.T2). The table **can** be written without these — each has a defensible default — but the property test should not silently encode a contested edge, and (iii) would make a TRON path either wrongly legal or wrongly illegal depending only on how the test is phrased | No — the Phase-1 transition table is writable from charter §2.7 + DESIGN II.2.3 + 02-lld §4.2/§4.4 + **03-lld §2.1** + atlas #23 |

## ⚠ Verify-at-implementation list (live copy of DESIGN IV.2, grouped)

**Chain / RPC (B):** vendor CU pricing + per-method cost tables; per-vendor `eth_getLogs` topic-array/range/response caps (chunking constants); non-archive log-retention windows vs backfill depth; trace support/cost per vendor; BSC fast-finality + Polygon milestone tag availability; TRON vendors exposing `gettransactioninfobyblocknum` compatibly; TRON max accepted tx `expiration`; TRON bandwidth burn (~0.35 TRX/tx) and energy constants (65k/32k per transfer, e/TRX/day yield) — all drift, recalibrate weekly; live fee percentiles for float sizing (the formula, not the number, is the design); ETH basefee-percentile source for batch release; per-token `gas_limit` (USDT non-standard implementations); canonical USDT/USDC contract addresses + 6-vs-18-decimal variants per chain and testnet equivalents (charter §2.2).

**Signer / custody (B, E):** BIP-32 library support for external-buffer (sodium) keys — else vendor a thin HMAC-SHA512 derivation; exact VPC-endpoint set for Fargate task boot without NAT; leader-lease mechanism for watchers (Postgres advisory lock vs Redis lease); signer audit-log write path (own DB role vs sidecar-shipped append-only log); seed-ceremony design detail; annual revisit of the no-scheduled-rotation stance.

**API / integrations (C):** final RateLimit header names (defaults pinned per P-09: `RateLimit-Limit`/`-Remaining`/`-Reset`, IETF draft); CloudFront/WAF connecting-IP header plumbing for IP allowlists (spoofing risk); oasdiff-class breaking-change tool choice; in-flight idempotency watchdog value; EIP-681 URI forms + per-wallet support matrix (ship behind an allowlist); metadata filter-key indexing (4 indexed keys per app pinned per P-09); invoice `number` format (pinned per P-09); `Deprecation`/`Sunset` header RFC status; docs-site vendor; faucet links (churn); LISTEN/NOTIFY vs poll for the outbox fast-path; SSRF resolver-pinning mechanics in the chosen HTTP client; WP/Woo version floors + WP.org review guidelines/timeline; `wp_options` secret encryption via salt-derived key; Shopify partner gating, regional crypto eligibility, refund-workflow doc for review; display-count normalization for tag-based confirmation policies.

**Data / billing (D):** statutory retention minima per jurisdiction (counsel); Stripe gross-vs-fee reporting mapping into `cash.stripe`; cross-region DR acceptance (24 h snapshot RPO) or WAL shipping; per-merchant billing timezone only if enterprise demand (forces rollup re-keying); posting-library module boundary (confirmed shared-lib per CR-09 — finalize packaging).

**Security / ops (E):** argon2id parameter tuning; IDV vendor contract permitting the PII-stays-at-vendor split + webhook signature/IP pinning per vendor docs; registrar support for CAA/DNSSEC; known-contract-address warning heuristic on destination add; audit-read sampled-logging rate; money-path trace sampling volume; breach-notification clocks (counsel); DSR erasure-vs-retention reconciliation (counsel); vulnerability-disclosure safe-harbor wording (counsel); insolvency language on the custody-disclosure page (counsel); standby third RPC endpoint kept configured-but-unused (RB-01); KMS-regional-outage DR posture for the signer (define with B — now tracked as GD-56, 2026-10-05; blocks alpha).

**Product:** quote TTL / payment window vs volatility data; price-feed staleness ceiling (~60 s working value); checkout locales; per-chain minimum payment amounts vs sweep economics.

## Live updates (append-only; newest first)

- **2026-10-08** — **GD-60 minted; `docs/flow/` created as a pointer index with two authored diagrams.** Flow-diagram work, operator-directed. Scope was narrowed on evidence: 02-bootstrap §24 and `docs/ARCHITECTURE.md` both rule *"do not redraw what exists"*, RULES §1.8 forbids forking design content, and `docs/design/DIAGRAMS.md` already holds **40** Mermaid diagrams — so three of the five requested flows are **pointed at**, and only the two lacking a standalone, full-fidelity rendering were authored (payment lifecycle; truth model). **GD-60** records the genuinely open items the drawing exposed (four after re-verification): the `sweeping → failed` contradiction (`02-lld` §6.2 note 3 vs `03-lld` D3 / atlas #23); **`overpaid`'s source state** (prose forces `confirming`, the two diagrams draw `confirmed`); **TRON branch re-entry** (charter §2.7 scopes the `energy_provisioning` insert to one edge only); and the unstated intent of reserved codes 8–9. A second correction was needed here too: an intermediate revision drew `confirmed → overpaid` on atlas #23's authority and justified it with a sentence §4.3 refutes — a compressed diagram was briefly treated as outranking normative text. Restored to `confirming → overpaid` and registered as contested. **Scope correction, same day:** GD-60 was first registered far wider — claiming the exits from `underpaid`/`overpaid`, `overpaid`'s state-vs-flag status and the whole entry set for `failed` were unspecified, and that this blocked P1.T2's acceptance. Independent verification refuted that: `02-lld` §4.2 defers the resolution sub-flow to "LLD-C/E's surface", **LLD-C is `03-lld-api-integrations.md`** (charter §4), and its §2.1 specifies `accept_partial → sweep`, `write_off → failed`, the `underpaid → confirming` top-up re-entry, `overpaid`'s continuation to `settled`, and cancel's source states. The first row cited that deferral as evidence of ambiguity instead of following the pointer. The diagram was completed from §2.1 (five edges added, `confirming → overpaid` corrected to `confirmed → overpaid` per atlas #23) and the **P1.T2 blocker claim was withdrawn**. Also recorded, not fixed: **F-4**, a drift defect inside the frozen package — `DESIGN.md` II.2.5 still draws `sweeper` writing `settled`, which RULES §2.5 forbids (corrected pair lives in 03-lld D1; DESIGN patches it in prose only). Same class as F18, so recorded for an operator ruling rather than edited. A diagram-generator skill (Archify) was assessed through the A.0-2 gate and **not adopted** — scope resolved without it; decision recorded in `docs/CLAUDE_CODE_STACK.md` §1. `docs/design/**` untouched. Record: `docs/flow/README.md`; `docs/IMPLEMENTATION_PLAN.md` §3.
- **2026-10-08** — **Phase 0 approved by the operator; Phase 1 (Foundations) opened at P1.T1.** No GD row changed status: the approval closed a *human gate*, not a decision. All 59 rows remain OPEN. Blockers restated for the Phase-1 record: **GD-56 blocks first mainnet alpha** (G3, O7 — surfaced in every phase report until closed, 02 §12); **GD-01 blocks GA** (partial written OK gates the Q2-exit alpha); **GD-05 + GD-10 block Q1 exit** (O1/O2, and directly `blocked()` P1.T9/P1.T8); **GD-58 must be resolved or explicitly defaulted before Phase 1 exits** (signer absolute fee-cap semantics, needed before P2.T1 implements the guard). Record: `PHASES.md` §2 exit gate; `docs/IMPLEMENTATION_PLAN.md` §3.
- **2026-10-07** — Log initialized from DESIGN IV.1/IV.2 (frozen snapshot of 2026-10-05). No status changes. Phase-0 blockers in force: **GD-56 blocks first mainnet alpha (G3)**; **GD-01 blocks GA** (partial OK gates Q2-exit alpha); **GD-05 + GD-10 block Q1 exit** (chased as operator items O1/O2, PHASES.md Phase 1). ADR stubs bound: 0009→GD-05, 0010→GD-56, 0011→GD-03, 0012→GD-52, 0013→GD-01, 0014→GD-59.
