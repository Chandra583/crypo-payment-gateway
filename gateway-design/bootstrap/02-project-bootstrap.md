# GATEWAY — PROJECT BOOTSTRAP MANUAL (adapted from the operator's draft of 2026-10-05)

**Status: binding.** This is the operator's "CLAUDE CODE PROJECT BOOTSTRAP" draft (44 sections, preserved verbatim at `bootstrap/inputs/bootstrap-original.md`), adapted to our actual situation: a **greenfield repository** plus a **complete, reviewed, patched design package**. Every "evaluate / decide / do not choose silently" instruction below has therefore become **DECIDED — with a citation**, and every document the draft mandates is **authored from the design package by mapping, not invented**. Where the draft's defaults conflicted with pinned decisions, the charter/DESIGN wins and the deviation is recorded in the Appendix.

**Inputs this manual assumes (the design package):** `00-design-charter.md` (binding pins), `DESIGN.md` (master design: Parts 0–IV + Appendices A/B, patched 2026-10-05 per `FIX-PLAN.md`), `01-hld.md`, `02-lld-chain.md`, `03-lld-api-integrations.md`, `04-lld-data-billing.md`, `05-lld-security-dashboard-ops.md`, `FIX-PLAN.md`, and the Cryptrum teardown (`../cryptrum/synthesis-final.md`, cited as "T §n"). The companion `bootstrap/01-stack-and-workflow.md` is the authority for Claude Code tooling (§§15–18, §36). Citation style here: `(charter §2.7)`, `(DESIGN II.3)`, `(02-lld §9.5)`, `(GD-29)`, `(CR-11)`, `(T §13.1)`.

**Executor contract:** a fresh Claude Code session with the new repo, the vendored design package (§19), and this file executes §42's phases in order, then reports per §43. Do not re-open pinned decisions (charter §0); disagreement goes into a "Design note — alternative considered" box plus a GD-register entry, never into silently different code or docs.

> **Amendment log (senior review 2026-10-05).** (1) §4's `expiry_reason` flag resolved: the literal is **`window_elapsed`** (03-lld §2.1, C owns the API contract per charter §5.4); the 04-lld DDL was fixed in this review — the bootstrap session inherits a consistent package. (2) §11/§19's price-feed-vendor flag now tracked as **GD-59** (minted in DESIGN IV.1 by this review); register counts in §19/§40 updated to 59 open + 6 closed = 65. (3) §42 P5: ADR-0014 stub now cites GD-59. (4) §1 refund stance confirmed against DESIGN I.6 note 7 + II.1.7 guard (c) and cross-referenced (single-send MVP is correct; the signer op is frozen, phase-2 adds only the batch lane). (5) §19 vendoring rule gains the source-location sentence. Docs-tree ruling: §19 stands as written (see `bootstrap/01-stack-and-workflow.md` amended B.1 + open item 8).

> **Amendment log — Part 2, Graph Engineering OS review (senior review 2026-10-05).** (1) §19 table gains **four rows** — `GRAPH_ENGINEERING.md`, `AGENT_ROLES.md`, `VERIFICATION_POLICY.md`, `HUMAN_GATES.md` — sourced from `bootstrap/03-graph-os-core.md` + `bootstrap/04-graph-catalog-roles.md` (G1 extension 3b, ratified); same summarize-and-point regime; authored at graph-OS bootstrap steps 9–12 (03 §73). (2) §22 scoped-rules list gains **`graph.md` + `production.md`** (G1 extension 3a, ratified; sources in 03 §6). (3) Stale citations fixed: the reconciliation queries live at **04-lld §3.5** (post-patch heading) — §10 (×3) and the §19 `RECONCILIATION.md` row corrected from "§3.7"; §19's vendoring parenthetical now names the four-file bootstrap set (the G-wave made "pair" stale). (4) Execution-order note: the graph-OS wave merges this file's §42 P1–P8 with the paste's 18 steps into **one unified bootstrap order** (03-graph-os-core §73), which supersedes the bare P1→P8 sequence as *order* while this file stays authoritative for each phase's *content*. Nothing else changed.

You are the Principal Software Architect, Principal Backend Engineer, Blockchain Engineer, Application Security Engineer, QA Architect, and DevSecOps lead for this repository. We are building production-grade financial infrastructure, not a normal CRUD/Web3 application: correctness, security, auditability, idempotency, reconciliation, blockchain verification, failure recovery, observability, and operational safety are first-class requirements.

---

# 0. YOUR FIRST OBJECTIVE

Your first objective is NOT to start building payment features. It is to establish the project's engineering operating system — **by transcribing a finished design into repo governance**, not by re-deriving it.

The draft's step 1 ("inspect the repository completely") assumed a legacy codebase. **There is none.** The existing assets are the design package (`gateway-design/`: charter, DESIGN.md, the five LLDs, FIX-PLAN) and the competitor teardown (`cryptrum/`). So Phase 1 is a **design-package intake**, not a repository audit (§42 P1), and `docs/INITIAL_AUDIT.md` becomes the **intake report**: an inventory of the design assets, their binding order, the frozen interfaces, the open-decisions register, and the mapping from design sections to the repo plan.

Before implementing significant business functionality: (1) complete the design-package intake; (2) run the tool audit per `bootstrap/01-stack-and-workflow.md`; (3) create the governance files (§§20–22); (4) author the docs tree from the §19 source-mapping table; (5) record the ADRs (§42 P5 — most are already decided; the ADR records, it does not re-decide); (6) establish the security baseline (§42 P6); (7) write the implementation plan as DESIGN Part III mapped onto milestones (§42 P7); (8) produce `docs/BOOTSTRAP_REPORT.md`. Only then begin feature implementation, starting at DESIGN III.1's dependency spine. Do not scaffold the application before the governance layer exists.

---

# 1. PRIMARY PRODUCT

We are building **Gateway** (working name): the operator's own crypto payment gateway (DESIGN 0.1). The draft's capability list is kept, but scoped per charter §1 / DESIGN I.1 — do not treat it as a flat V1 backlog:

**MVP (design in full detail — build these):** merchant accounts + KYB; apps and merchant API keys (`pk_`/`sk_`, HMAC-signed requests); payment creation (intents), hosted checkout, payment links, invoices; per-payment crypto deposit addresses; payment status tracking (SSE ≤5 s); blockchain detection via our own watchers; confirmation tracking (per-chain policy engine); webhooks with signing + replay protection; idempotency; underpayment/overpayment handling as first-class branch states; expiration; **direct-sweep settlement** to the merchant's payout address with gas re-billed at cost; double-entry transaction ledger; reconciliation; fiat-pegged exchange-rate quoting with expiry; subscription + metered billing (fee calculation); wallet/key management via the isolated `signer`; supported network/token management as data (`chains`/`assets` catalog); risk controls (hybrid value cap, velocity flags); admin operations (separate-origin console); audit logs; monitoring + status page; API documentation (OpenAPI 3.1, public docs); WooCommerce plugin as the reference SDK-grade integration.

**Phase-2 (designed at architecture level only — do not build at MVP):** mass payouts/batching with maker-checker, POS mode of checkout, Shopify app, merchant-xpub watch-only non-custodial tier, additional chains as config (charter §1; DESIGN I.1).

**Out of scope (interface stubs only):** swap module, card program, standalone wallet product — separate licensed businesses per T §6d/§6e/§12 (charter §1; DESIGN I.1 non-goals).

**Refunds — note the delta from the draft.** The draft lists a "Refund workflow" with its own states. We deliberately have **no refund state machine**. At MVP, "refund" means: (a) the **overpayment-resolution sub-flow** — `overpaid` payments settle in full, surplus is recorded, the payer may leave a refund address at checkout (03-lld §2.1, §5.4), and the surplus is returned via a **single-send payout** (`payout` service, MVP single-send lane; DESIGN I.6 note 7 — confirmed by senior review: the signer's `SignPayout` op is already frozen (DESIGN II.1.7 guard (c)), so Phase-2 adds only the batch + maker-checker lane and the public `/v1/payouts` surface, never a new interface); (b) `POST /v1/payments/{id}/resolve` with `accept_partial | write_off` for underpayments (03-lld §2.1); (c) principal refunds are **manual and out-of-band** — documented explicitly, e.g. the Woo plugin's `process_refund()` returns an explanatory error (03-lld §8.5; DESIGN II.6.1). Crypto has no pull-refund rail and the gateway holds no payer funds post-sweep (charter §2.1).

The PRD exists in substance already (§23). Do not re-invent scope; transcribe it.

---

# 2. TECHNICAL DIRECTION — DECIDED (charter §2.4; rationale DESIGN I.9 / 01-hld §10)

The draft said "evaluate the following as default candidates." Evaluation is complete. The stack is pinned:

- **Backend:** TypeScript monorepo (pnpm + Turborepo), Node 22 LTS; **NestJS** for HTTP services — *deviation from the draft's "Fastify or an established structured Node framework": bare Fastify was explicitly rejected; NestJS's structure and first-class OpenAPI tooling win at this team size* (DESIGN I.9); REST `/v1`, **OpenAPI 3.1 spec-first** (`packages/api-contract/openapi.yaml` is the source of truth, DESIGN II.2.1); PostgreSQL 16 (single source of truth, double-entry ledger); Redis 7 + **BullMQ** for queues/counters; structured JSON logging; OpenTelemetry → managed Grafana (GD-52) + Sentry.
- **Blockchain:** **viem (EVM) + TronWeb 6 (TRON) behind the thin `chain-adapter`** (02-lld §1) — the draft's "viem or ethers after evaluating" is resolved. Chains at launch: **Ethereum, BNB Smart Chain, Polygon PoS, Arbitrum One, OP Mainnet, Base + TRON**, sandbox on **Sepolia, BSC Testnet, Polygon Amoy, Arbitrum Sepolia, OP Sepolia, Base Sepolia, TRON Nile** (charter §2.2). This supersedes the draft's "Ethereum and BNB Smart Chain first". **TRON is first-class, not an afterthought:** its own watcher, derivation plane `m/44'/195'`, energy manager, and the `energy_provisioning` payment state (charter §2.2/§2.7; 02-lld §3/§8). Two managed RPC vendors per chain with health-scored failover (vendor pair = GD-05). OpenZeppelin/Foundry: **not installed — there are no smart contracts in MVP** (§32).
- **Frontend:** Next.js 15 (React, TypeScript) for `dashboard` and `checkout`; server sessions, HttpOnly/SameSite cookies, no bearer tokens in JS (DESIGN I.9). Playwright for E2E (kept from draft).
- **Testing:** the draft's classes stand, merged into DESIGN III.4's three layers + pre-GA load test (§27).
- **Infrastructure:** Docker images on ECS Fargate, Terraform IaC, GitHub Actions with OIDC (no long-lived cloud keys), RDS multi-AZ, ElastiCache, CloudFront + WAF, Secrets Manager, environment separation incl. the isolated no-egress signer subnet (charter §2.14; DESIGN I.7).
- **Services (canonical names, verbatim — charter §2.5):** `api`, `checkout`, `dashboard`, `admin`, `watcher-evm` (×6), `watcher-tron`, `confirmator`, `sweeper`, `payout`, `signer`, `webhook-dispatcher`, `billing`, `pricing`, plus `postgres`, `redis`.

Do not "force or not force" these technologies — they are decided. A change request touches the charter and is out of bootstrap scope.

---

# 3. CRITICAL FINANCIAL SAFETY RULES

These rules are mandatory. They are kept essentially verbatim from the draft (they match the design), with Gateway-specific bindings added.

Never use floating-point numbers for monetary or blockchain token accounting. Represent blockchain amounts as integer base units — **at rest: `NUMERIC(78,0)` + `asset_id`; in transit: JSON strings** (they exceed IEEE-754 safe integers); fiat as integer minor units (charter §2.11; 04-lld; DESIGN II.2.3). **Token decimals come only from the `assets` reference table — never read from chain at runtime, never hardcoded** (02-lld §1.2; DESIGN II.4.2 note 1 — this closes the 6-vs-18-decimal USDT class, T §7). Human-readable decimals exist only at presentation edges (banker's rounding, display only).

Never calculate financial values with JS floats. Never trust client-supplied financial calculations or exchange rates — **rates are records, never calculators** (DESIGN II.4.4); the quote is locked server-side (§11). Never trust a browser redirect as proof of payment. Never mark a payment settled because a transaction was submitted: a tx hash means identified, not succeeded; a payment is settleable only after the configured verification rules pass (§5–§6). BTC/satoshis in the draft's examples: BTC is not in the launch set; the base-unit rule applies to any future chain (charter §2.2).

Every payment has the explicit state machine of §4. Every balance-affecting event is auditable (NFR-9). Finalized ledger records are never mutated: **append-only `ledger_entries`, corrections as R9 compensating reversals** (04-lld §3; DESIGN II.4.5). All payment mutations and all webhook processing are idempotent (§8). Settlement is reproducible; reconciliation is deterministic (§10).

**Gateway-specific additions (same rank as the above):**
1. **Metering unit = one settled inbound payment** — published definition; nothing else ever counts (charter §2.12; DESIGN II.4.6).
2. **No pooled custodial fee balance, ever.** Fees are **billed, not deducted**; the sweep moves the payer's full amount; collection is Stripe or per-invoice stablecoin addresses (charter §2.12; T §13.1).
3. **Published dwell SLO** — custody time `confirmed → settled` is a public, per-chain, monthly-published NFR with a 24 h hard cap (NFR-5 table, DESIGN I §1.3; CR-01).
4. **No private-key export endpoint, ever.** No raw-key read, no generic sign-blob op (charter §2.1/§2.6; 02-lld §9.1; T §13 Avoid E5).
5. **Rule 4: suspension never blocks sweeps, confirmations, or payout of already-received funds.** `sweeper`/`confirmator` have no billing reads at all (04-lld §4.6; DESIGN II.4.6).

---

# 4. PAYMENT STATE MACHINE — DECIDED (charter §2.7, verbatim)

The draft said "evaluate states similar to CREATED → … → CANCELLED; do not blindly use these." The analysis is done; the canonical machine is pinned and used **verbatim** everywhere:

`created → pending → detected → confirming → confirmed → sweeping → settled`, branch states `underpaid`, `overpaid` (resolution sub-flow), `expired`, `failed`; TRON inserts **`energy_provisioning`** between `confirmed` and `sweeping`. Numeric codes + human labels per DESIGN II.2.3 (codes 8–9 reserved; terminal = `settled`, `expired`, `failed`). Payout machine: `created → approved → queued → signed → broadcast → confirming → confirmed | failed` (approval = maker-checker, Phase-2 active).

**The draft's `REFUND_REQUESTED / REFUND_PROCESSING / REFUNDED / CANCELLED` states are explicitly NOT adopted.** Mapping: refunds → the overpayment-resolution + single-send payout flow of §1 (no payment-side refund states); **cancel → `expired` with `expiry_reason: "canceled"`**, emitting `payment.expired` — cancel is allowed in `created|pending` only (03-lld §2.1). **RESOLVED (senior review 2026-10-05):** the non-canceled `expiry_reason` literal is **`window_elapsed`** — 03-lld §2.1 is the C-owned public API contract (charter §5.4), and 04-lld's `payments` DDL (which had `timeout` from the V-wave transcription) has been corrected to match. The package is now consistent; use `window_elapsed | canceled` everywhere.

Key invariants to carry into code and docs: `confirmed` is only entered at the FINAL per-chain basis and **no state ≥ `confirmed` ever reverts** (I-3); allowed reorg reverts are exactly `detected → pending` and `confirming → detected|pending` (DESIGN II.1.3); **`settled` is written only by `confirmator`**, in one transaction with the `payment.completed` event, ledger postings, and metering, triggered by `sweeps.finality` (CR-11/P-01); writer map per CR-11 (api: `created/pending/expired(canceled)`; confirmator: `detected/confirming/confirmed/branches/settled`; sweeper: job progress + `energy_provisioning`/`sweeping` marks).

Create `docs/PAYMENT_STATE_MACHINE.md` — **authored from** charter §2.7 + DESIGN II.1.5 (sweep sub-machine + `sweeps.finality`) + DESIGN II.2.3 (status↔event table, verbatim) + 02-lld §4 (confirmator transitions, reorg reverts) + 02-lld §6 (sweep job states `sw_*`). For every state document the draft's checklist (meaning, in/out transitions, triggers, allowed/forbidden ops, timeout, retry, webhook behavior, DB invariants, reconciliation behavior) — the material exists in those sections; transcribe, do not invent. No core payment code before this file exists.

---

# 5. BLOCKCHAIN VERIFICATION RULES — DECIDED (02-lld §1–§3; DESIGN II.1)

Chain-adapter architecture is pinned, not "to be created": one thin abstraction, two implementations (viem / TronWeb 6); everything above it is chain-family-agnostic (02-lld §1.2 — the frozen `ChainAdapter` TS interface; consumers import, never re-declare). Canonical ChainKeys: `ethereum | bsc | polygon | arbitrum | optimism | base | tron` + 7 testnet keys (CR-02a — one spelling across API, queues, DB).

Detection is **server-side ranged scanning — never payer-submitted hashes** (T §6b). ERC-20 via `eth_getLogs` Transfer-topic scans with local membership re-checks; native via full-tx scan while a native quote is active + balance-check backstop routed to **manual match — heuristics never move money** (DESIGN II.1.2). TRON: head loop + solidified loop + per-block TRC-20 log fetch. Every draft verification item (chain id, receipt/status, block, confirmations, recipient, token contract, decimals, amount, expected address/merchant, expiry, duplicates) is covered by the chain-event schema + confirmator policy + dedupe keys (frozen: token `(chain, tx_hash, log_index)`; native `(chain, tx_hash, 'native', to)`; balance `(chain, address, 'balance', epoch)`) and BullMQ job-id scheme (P-03). RPC failure, timeouts, duplicates, delays, reorgs, replacement, drops, reverts, wrong recipient/token/chain, partial and multi-tx payments: designed in 02-lld §1.3/§2/§4 (RPC pool + vendor-divergence guard; stray assets never auto-credited). **Amount policy is frozen (CR-16, per-app overridable):** under-tolerance 50 bps; over-tolerance `max(100 bps, dust_floor(chain, asset))`; multi-tx accumulation until `expires_at + 15 min` grace, every counted tx independently final (DESIGN II.1.3; values in `chain_policy`, P-07).

Create `docs/BLOCKCHAIN_SPEC.md` ← DESIGN II.1.1–II.1.4 + 02-lld §1–§5, including the watch-set protocol (CR-19) and address derivation (charter §2.3).

---

# 6. REORGANIZATION / FINALITY — DECIDED (DESIGN II.1.3; 02-lld §4)

Finality assumptions are explicit and pinned per chain (confirmation-policy table, DESIGN II.1.3): Ethereum `finalized` tag (fallback 12), BSC 15 blocks/fast-finality tag ⚠, Polygon milestone-finalized ⚠, L2s `safe` + L1 inclusion, TRON ≥19 solidified; value-tier escalation ≥$50k via `chain_policy` (P-07). Provisional vs final credit is first-class (`confirming (n/N)`); **"N confirmations" is never the whole story — the operational meaning is documented** per chain, exactly as the draft demanded. Reorg handling: ring-buffer parent-hash checks, `reorg_detected` events, tombstone + re-credit under new keys, ledger compensation only; catastrophic path (fork below finalized / finalized-hash vendor divergence) freezes the chain with a P1 (02-lld §4.4; RB-02/RB-08). Settlement finality rides the **`sweeps.finality` seam**: `sweeper` tracks its own collect tx via `getTxStatus` polling and emits `{status: final|failed}`; `confirmator` consumes it as sole `settled` writer (P-01). Required tests: reorg drill is GA DoD item 3; chain-sim fixture forks in CI (DESIGN III.4).

Document in `docs/BLOCKCHAIN_SPEC.md` (same file as §5; finality + reorg get their own chapter).

---

# 7. WEBHOOK SECURITY — PINNED CONTRACT (charter §2.9; DESIGN II.3)

The draft's requirement list is satisfied by the pinned contract — transcribe it, do not redesign: closed event list `payment.created|detected|confirmed|completed|underpaid|overpaid|expired|failed`, `payout.created|sent|confirmed|failed`, `batch.completed`; HMAC-SHA256 over the **raw body** with a per-endpoint secret (`whsec_`); headers `Webhook-Id` (= the event's `evt_` ULID, stable across retries — CR-02), `Webhook-Timestamp`, `Webhook-Signature: v1=<hex>` (space-separated dual values during rotation — CR-13); ±5 min replay tolerance; retry ladder 1m, 5m, 30m, 2h, 6h, 24h → DLQ ≈3 days (90 d retention — CR-15); dashboard redelivery (byte-identical envelope); consumer dedupe on `Webhook-Id`. Reliability hinge: the **transactional outbox** — state change + `events` row + `webhook_outbox` rows in ONE Postgres transaction (DESIGN II.3.2). Egress: HTTPS only, no redirects (3xx = failure), SSRF guard with DNS resolution + private/metadata-range rejection + resolved-IP pinning ⚠ (DESIGN II.3.3). **No ordering guarantee is promised to consumers** — the draft's "deterministic event ordering where required" resolves to CR-14: ordering is never contractual. Never trust merchant endpoint input, response bodies, client-supplied status, or unvalidated timestamps (kept verbatim).

Create `docs/WEBHOOK_SECURITY.md` ← charter §2.9 + DESIGN II.3 (incl. the computed signature example) + 03-lld §6 + 05-lld threat rows (A6).

---

# 8. IDEMPOTENCY — DECIDED (charter §2.10; 03-lld §3)

Designed centrally, as the draft demands: `Idempotency-Key` honored on **all** POSTs, **required on money-mutating creates**; store `idempotency_keys` keyed `(api_key_id, method, path, idempotency_key)`, 24 h window, body fingerprint + response snapshot; replay returns the stored response with `Idempotency-Replayed: true`; same key + different body ⇒ 409 `idempotency_conflict`; in-flight ⇒ 409 `idempotency_in_flight` + `Retry-After` (DESIGN II.2.4). The draft's full coverage list maps: create payment (API idempotency + `payments_app_idem_uq`), detection/ingestion (dedupe keys + job ids, §5), webhook processing (outbox `UNIQUE (event_id, endpoint_id)` + consumer `Webhook-Id` dedupe), refund/payout execution (per-item `client_reference`; signer idempotency), settlement (CAS + sole-writer + partial-unique ledger postings), ledger writes (partial unique index per `(event_type, source_id, account_id, direction)`), rate locking (quote persisted with the payment), **signing** (`X-Idempotency-Key` = `sweep_id:leg:attempt`; a replayed sign returns byte-identical bytes and never burns a second nonce — 02-lld §9). Delivery semantics pinned: at-least-once transport, exactly-once effect at the dedupe points (DESIGN II.1.8).

Create `docs/IDEMPOTENCY.md` ← DESIGN II.2.4 + 03-lld §3 + the dedupe/job-id material of DESIGN II.1.2/II.4.7.

---

# 9. LEDGER — DECIDED (04-lld §3; DESIGN II.4.4–II.4.5)

Not a "transaction table": a real double-entry ledger. `ledger_accounts` + append-only `ledger_entries` (REVOKE + trigger), debit/credit with per-group per-unit Σdebits = Σcredits enforced by a deferred COMMIT-time trigger; **posting rules R1–R9 are the only ways money appears**; **derived balances only — no `balance` column exists anywhere** (vs Cryptrum's scalar, T §7); chart of accounts per DESIGN II.4.4 (`ar.fees:{mer}`, `rev.gas_recovery`, `gas_wallet:{chain}`, …); pending vs available is a query over entry states, not a stored number.

**Custody stance — the draft says "document whether custodial; do not choose silently; record in an ADR." It is already chosen, loudly:** **disclosed short-dwell custody** with Option-B direct sweep, published dwell SLO, no key export, Phase-2 xpub tier as the true non-custodial option (charter §2.1; T §13.1 — "honesty as architecture", DESIGN 0.2). **ADR-0002 records this decision as pre-made; it does not re-open it** (§42 P5). Never use the word "non-custodial" for the custodial rail (DESIGN II.5.10).

Create `docs/LEDGER.md` ← 04-lld §3 + DESIGN II.4.4/II.4.5 (money rules, accounts, R1–R9, invariants).

---

# 10. RECONCILIATION — DECIDED (04-lld §3.5; DESIGN II.4.5)

Core system, pinned: daily reconciliations (a) AR balances vs dashboard figures, (b) `gas_wallet:{chain}` ledger vs on-chain balance ± in-flight, (c) exactly one R2 overage entry per over-N settled payment, (d) `usage_rollups` vs `payments` recount — alert on any non-zero drift; hourly `billing.rollup` recomputes whole days idempotently; Redis counters are rebuildable projections, Postgres always wins (DESIGN II.4.6–II.4.8). Chain-side: `GET /v1/events` is the merchant-facing reconciliation backstop; watcher cursors + backfill close detection gaps; manual-match queue handles orphaned transfers; `UNKNOWN` failures route to reconciliation, never guesses (§39). The draft's failure cases (missing/duplicate/orphaned txs, wrong amount/recipient/token/chain, partial failures, webhook failure, worker crash, DB failure) are each handled in 02-lld §11 / 04-lld §3.5 / DESIGN I.8's degradation table — map them explicitly in the doc. Drills: Redis-loss requeue sweep ≤10 min, RDS failover (RB-09), 14 consecutive zero-drift days gate GA (DoD 8).

Create `docs/RECONCILIATION.md` ← 04-lld §3.5 + DESIGN II.4.5(d-list)/II.4.7 (requeue sweep) + 02-lld §11.

---

# 11. EXCHANGE RATES — DECIDED MECHANICS, OPEN VENDOR (DESIGN II.2.6; GD-29)

The `pricing` service owns fiat quotes: cached feed reads with a staleness ceiling (~60 s working value ⚠), quote TTL default 15 min (final numbers = GD-23); the quote `{fiat_amount, crypto_amount, asset_decimals, rate, quote_expires_at}` is **locked at `select` and persisted with the payment — a record, never a calculator** (DESIGN II.2.3/II.2.6). Expired quote pre-deposit ⇒ blur + `refresh-quote` on the same address; a deposit within tolerance of an expired quote is honored if it confirms inside the payment window. Stale feed ⇒ last-good up to ceiling, then new-quote creation fails fast; in-flight quotes stay locked (DESIGN I.8). Gas re-billing is USD-priced **at execution** via the `gas_cost` DTO; quote-id persistence contract = GD-29. `GET /v1/rates` is a non-binding preview. Never let the client choose the conversion rate (kept verbatim). **Price-feed vendor is NOT pinned — tracked as GD-59** (minted 2026-10-05; DESIGN IV.1): owner C (pricing) + operator/procurement, needed by Q2 for first live quotes, non-blocking (sandbox runs on a stub); ADR-0014 is its stub (§42 P5). Carry it in the intake report's procurement list alongside GD-03/GD-05.

Create `docs/EXCHANGE_RATES.md` ← DESIGN II.2.6 (quote mechanics) + II.2.3 (quote block) + GD-23/GD-29 + the staleness/fallback rows of DESIGN I.8.

---

# 12. WALLET / PRIVATE KEY SAFETY — KEEP ALL DRAFT RULES + SIGNER ARCHITECTURE

All draft prohibitions stand verbatim: Claude Code must NEVER receive production private keys; never print/commit keys, never put them in source, CLAUDE.md, or docs; never expose production signing credentials through MCP; never ask an AI agent to broadcast production transactions; never use a production wallet for development.

Development uses **testnet wallets only** — the 7 sandbox testnets (charter §2.2); prod and sandbox are **separate master seeds** (02-lld §5.1). The production key strategy is **decided, not "to evaluate"**: `signer` is the sole key custodian — envelope-encrypted master seed under AWS KMS, decrypted only into an mlock'd buffer in-process, HD derivation in-service (planes `m/44'/60'` + `m/44'/195'`, deposit/operator subtrees never shared), four allow-listed signing ops with policy checks at the signature boundary (sweep destination must equal the live registered payout binding), mTLS CN allow-lists, append-only hash-chained signing audit, refusal codes (P-06), no outbound internet except the KMS VPC endpoint, **no RPC access, no admin route, no export op** (charter §2.6; 02-lld §9; DESIGN II.1.7). HSM/MPC is the tracked upgrade path (GD-13); **seed-DR / KMS-regional-outage posture is GD-56 and BLOCKS mainnet alpha** — surface it in every phase report until closed.

Create `docs/WALLET_SECURITY.md` ← charter §2.6 + 02-lld §9 (incl. ceremony §9.3, guards §9.5, nonce contract §9.9) + DESIGN II.5.2 (key zones, rotation table) + GD-13/GD-56.

---

# 13. ADMIN / WITHDRAWAL SECURITY — DECIDED (05-lld §6; DESIGN II.5.4–II.5.6)

Every high-risk operation has explicit authorization — the draft's "evaluate RBAC/MFA/dual control/…" is resolved: merchant RBAC `owner/admin/finance/developer/viewer` with the frozen 24-row matrix (DESIGN II.5.5); TOTP 2FA mandatory; **step-up** (10-min elevated window) on payout-destination changes, secret reveals, key creation, role changes, exports; payout destinations get **24 h activation cooldown + all-admin notice + 7-day undo + first-use notice + signer enforcement + zero public-API surface** (CR-06; DESIGN II.5.4). Staff side: `admin` on its own origin behind SSO + hardware keys; tiers `support/ops/treasury/superadmin` with first-class staff identity (`staff_users`/`staff_sessions`, `sta_`/`sts_` — P-08); **dual control (initiator ≠ approver, server-enforced)** on treasury ops, suspensions, KYB overrides, risk-hold release, destination-lock removal; consented, banner-disclosed, fully-audited **view-as** (never silent — contrast T E28); no gas-wallet withdrawal op exists at MVP (CR-17). Manual ledger adjustments = R8 maker-checker postings referencing audit rows.

Create `docs/ADMIN_SECURITY.md` ← 05-lld §6 + DESIGN II.5.4/II.5.5/II.5.6 + CR-06/CR-17.

---

# 14. THREAT MODEL — MERGE DRAFT LIST WITH 05-lld §1

`docs/THREAT_MODEL.md` is authored from **05-lld §1 (full STRIDE table) + DESIGN II.5.1** — ranked assets A1–A12 (master seeds → signer policy → gas wallets → payout bindings → API secrets → webhook secrets → sessions → KYB PII → staff access → audit integrity → ledger integrity → email domain) and the abuse cases (laundering-shaped flat-fee risk, KYB gate, velocity caps, SAR process — GD-55). **Cross-check the draft's threat list item-by-item and keep any item 05-lld lacks an explicit row for** — in particular the AI-plane threats: prompt injection through repository content, malicious MCP/tool behavior, agent permission abuse, malicious npm package, compromised CI/CD, malicious PR. Those get their own section, mitigations per §15 and 05-lld §2.4 (CI gates). Every threat row names its mitigation's design citation or a GD item; no mitigation is invented ad hoc.

---

# 15. AI / CLAUDE CODE SECURITY — KEEP, WITH GATEWAY ADDITIONS

Claude Code is part of the attack surface. Keep the draft's rules verbatim-in-spirit: no AI tooling may access production secrets or wallets, broadcast mainnet transactions, run unrestricted destructive commands, modify security policies without review, disable tests to go green, disable auth, bypass authorization, or weaken validation to satisfy tests. Before any third-party plugin/skill/MCP: inspect source, reputation, permissions, network/filesystem access, shell execution, sensitive-data handling, write capability — and record the decision (registry, §17).

**Gateway additions (binding):** (1) agent-reachable credentials are **testnet-only** — sandbox seed, `pk_test_` keys, testnet RPC; (2) **`signer` and KMS are never agent-reachable**: no MCP server, tool, or dev script may hold signer mTLS client material or KMS decrypt grants (NFR-11 — only the signer task role has seed-CMK decrypt); (3) agents never receive `sk_live_` secrets, webhook `whsec_` production values, or production DB credentials; (4) agent-authored migrations and signer-policy changes require human review (CODEOWNERS, 05-lld §2.4). Tool-by-tool policy: `bootstrap/01-stack-and-workflow.md`.

---

# 16. CLAUDE CODE STACK — SEE COMPANION FILE

The draft's preferred stack (ECC, Security Guidance, Code Review, Playwright, gstack; Alchemy/BNB/OpenZeppelin/Trail of Bits/Slither; crypto-payments; UI/UX Pro Max; Skill Finder; MCP Builder; defer Superpowers/Claude-mem) is **adjudicated in `bootstrap/01-stack-and-workflow.md`**, which is the stack authority for this project — it maps the proposed tree (`bootstrap/inputs/stack-tree.txt`, `workflow.txt`) onto our decided stack. Two bootstrap-level rulings stand regardless: **contracts tooling (OpenZeppelin skills, Trail of Bits, Slither) is deferred — there are no smart contracts in MVP** (§32); and the draft's reuse rules are kept: never reinstall what exists, inspect existing versions, and if a tool is obsolete/renamed, research the current official method and document the deviation — never fabricate install commands.

---

# 17. STACK REGISTRY — KEEP

Create `docs/CLAUDE_CODE_STACK.md` with the draft's table `| Tool | Purpose | Scope | Trust | Status | Notes |` and per-tool record (name, repository, install method, version, permissions, MCP access, hooks, filesystem/network access, reason, risk assessment, update strategy). Populate it from the Phase-2 tool audit executed per `bootstrap/01-stack-and-workflow.md`; every install/skip decision from §16/§18 lands here. Status values: `installed | skipped | deferred(reason) | rejected(reason)`.

---

# 18. PLUGIN INSTALLATION RULES — KEEP

All ten draft rules stand: check installed state first; check repo docs; prefer official marketplace installs; prefer official vendor skills for blockchain/security; project-local for project-specific capabilities; no duplicate functionality; no unnecessary MCP servers; **never enable mainnet transaction execution; never grant write permissions to production systems**; record everything in `docs/CLAUDE_CODE_STACK.md`. gstack namespacing guidance kept. Concrete tool choices: `bootstrap/01-stack-and-workflow.md` (§16). Rules 8–9 are restated as hard policy by §15's Gateway additions.

---

# 19. PROJECT DOCUMENTATION — TREE KEPT + SOURCE-MAPPING TABLE (new)

**Vendor the design package into the repo first:** copy `gateway-design/` → `docs/design/` (charter, DESIGN.md, 01–05 LLDs, FIX-PLAN, the full `bootstrap/` set — 01–04, `senior-review.md`, `inputs/`) and `cryptrum/synthesis-final.md` → `docs/design/teardown/synthesis-final.md` (the "T §n" citations must resolve). Source location: the operator supplies the two source directories — `gateway-design/` and `cryptrum/` (sibling folders in the operator's design workspace) — adjacent to or inside the fresh checkout before Phase 1; if they are absent, **stop and ask the operator** — do not reconstruct them from memory. **Binding rule: repo docs SUMMARIZE and POINT to the design package; they never fork it.** The design package remains authoritative until a repo doc explicitly declares (in its header) that it supersedes a named section — until then, on any divergence the design package wins. Each doc below opens with a "Sources" header naming its rows from this table.

| docs/ file | Authored from (authoritative sources) |
|---|---|
| `PRD.md` | DESIGN Part I (condensed) + charter §1 + T §13 positioning; open inputs per §23 |
| `ARCHITECTURE.md` | DESIGN Parts 0–II pointer + diagram index DESIGN IV.4 (§24) |
| `SECURITY.md` | 05-lld §2 (zones, secrets, rotation, CI gates) + DESIGN II.5.2 + charter §2.13 |
| `THREAT_MODEL.md` | 05-lld §1 + DESIGN II.5.1 + draft AI-threat rows (§14) |
| `PAYMENT_STATE_MACHINE.md` | charter §2.7 + DESIGN II.1.5/II.2.3 + 02-lld §4/§6 (§4) |
| `BLOCKCHAIN_SPEC.md` | 02-lld §1–§5 + DESIGN II.1 (incl. finality table, reorg, `sweeps.finality`) |
| `LEDGER.md` | 04-lld §3 + DESIGN II.4.4/II.4.5; custody per charter §2.1 (ADR-0002) |
| `IDEMPOTENCY.md` | charter §2.10 + 03-lld §3 + DESIGN II.2.4/II.1.8 |
| `WEBHOOK_SECURITY.md` | charter §2.9 + DESIGN II.3 + 03-lld §6 + 05-lld A6 rows |
| `RECONCILIATION.md` | 04-lld §3.5 + DESIGN II.4.5–II.4.7 + 02-lld §11 |
| `EXCHANGE_RATES.md` | DESIGN II.2.6 + GD-23/GD-29 + rate-vendor open per GD-59 (§11) |
| `WALLET_SECURITY.md` | charter §2.6 + 02-lld §9 + DESIGN II.5.2 + GD-13/GD-56 |
| `ADMIN_SECURITY.md` | 05-lld §6 + DESIGN II.5.4–II.5.6 + CR-06/CR-17 |
| `API_SPEC.md` | 03-lld (spec seed) + DESIGN II.2; points at `packages/api-contract/openapi.yaml` once authored (M1/§25) |
| `DATABASE.md` | 04-lld §0–§2 (53-table registry + DDL) + DESIGN II.4.1–II.4.3 + ID registry DESIGN IV.3 |
| `TEST_STRATEGY.md` | DESIGN III.4 + draft §27 classes (merged) + DoD items 1–25 |
| `OBSERVABILITY.md` | 05-lld §8 + DESIGN II.5.8 (metrics, SLOs, alerts, redaction, tracing) |
| `DEPLOYMENT.md` | charter §2.14 + DESIGN I.7 (AWS view) + 05-lld §2.4 (CI/CD gates) |
| `DISASTER_RECOVERY.md` | DESIGN II.4.9 (backups/PITR/drills) + NFR-8 + GD-53/GD-56 + RB-09 |
| `RUNBOOK.md` | 05-lld §9 skeletons RB-01…RB-10 + DESIGN II.5.9 (full text at implementation) |
| `GRAPH_ENGINEERING.md` *(G-wave row, 2026-10-05)* | `bootstrap/03-graph-os-core.md` §§1–11/56–60/71/76–78 + `bootstrap/04-graph-catalog-roles.md` (workflow shapes); authored at graph-OS bootstrap step 12 (03 §73) |
| `AGENT_ROLES.md` *(G-wave row)* | `bootstrap/04-graph-catalog-roles.md` §4 (paste-§46 registry) + `bootstrap/01-stack-and-workflow.md` Part C + B.4; authored at step 9 |
| `VERIFICATION_POLICY.md` *(G-wave row)* | `bootstrap/03-graph-os-core.md` §§7–9/54–55 + DESIGN III.4 + §27 of this manual; authored at step 10 |
| `HUMAN_GATES.md` *(G-wave row)* | `bootstrap/03-graph-os-core.md` §53 (G1/G2/G5 recorded satisfied with evidence; G3 = GD-56; G4 dormant) + 05-lld §6.4 + DESIGN III.2 gate criteria; authored at step 11 |
| `CLAUDE_CODE_STACK.md` | `bootstrap/01-stack-and-workflow.md` audit output (§17) |
| `DECISION_LOG.md` | DESIGN IV.1 (59 open + 6 closed GD register, incl. GD-59) + IV.2 ⚠ verify list — the live copy (§40) |
| `adr/` | §42 P5 seed list |
| `INITIAL_AUDIT.md` | §42 P1 intake report (design-package inventory → repo plan) |
| `IMPLEMENTATION_PLAN.md` | DESIGN Part III + the §42 P7 milestone mapping |
| `BOOTSTRAP_REPORT.md` | §42 P8 / §43 |

Also create `CLAUDE.md` (§20) and `RULES.md` (§21) at repo root.

---

# 20. CLAUDE.md — KEEP

CLAUDE.md is the primary AI operating document and stays **concise**. It must direct every session to read `RULES.md` and the relevant `docs/`, and contain: project purpose (one paragraph from DESIGN 0.1–0.2); architecture summary (service list, charter §2.5, + "Postgres is truth, chain is events"); development/testing commands (filled as the monorepo lands); repo structure; the §3 financial safety rules by reference + the five Gateway additions inline; blockchain rules (base units, decimals-from-assets, canonical ChainKeys); workflow rules (§33); **document hierarchy incl. the design package** (§41); what must never be done automatically (§15 list; migrations on prod; anything touching `signer` policy or destinations without review); and how to handle uncertainty (§40: GD register, never silent invention). Do not inline the PRD.

---

# 21. RULES.md — KEEP, SEEDED FROM THE DESIGN

RULES.md is the detailed engineering policy, in the draft's 12 sections (general, financial, blockchain, security, API, database, webhook, testing, observability, AI-agent, git, deployment), MUST/MUST NOT/SHOULD terminology, concrete and testable. Seed it from: charter §2 pins, §3 of this manual, 05-lld §2.4 (CI gates), DESIGN II.1.8 invariants I-1…I-12, and DESIGN II.4.8's caching rule. Example rules in the required format (include these; extend to full coverage):

1. The sweep destination MUST equal the payment's live registered payout binding at sign time; the signer MUST refuse and page on mismatch (02-lld §9.5(a)3; I-2).
2. Payment state `settled` MUST only be written by `confirmator`, in the single settlement transaction triggered by `sweeps.finality` (CR-11; P-01).
3. Monetary amounts MUST be integer base units (`NUMERIC(78,0)`/BigInt; JSON strings on the wire), decimals applied only at presentation and read only from the `assets` table — floats MUST NOT appear in any money path; decimals MUST NOT be chain-fetched or hardcoded (charter §2.11; 02-lld §1.2).
4. Every business state transition MUST commit its `events` + `webhook_outbox` rows in the same Postgres transaction as the state change (DESIGN II.3.2).
5. Webhook consumers and our own inbound webhook handlers (Stripe, IDV) MUST verify the HMAC signature over the raw body before any parsing or state mutation (DESIGN II.3.5; II.5.3).
6. `confirmed` MUST only be entered at the final per-chain basis; no state ≥ `confirmed` may ever revert (DESIGN II.1.3; I-3).
7. Billing suspension MUST NOT block sweeps, confirmations, or payout of already-received funds; money-path services MUST NOT read billing state (Rule 4, 04-lld §4.6).
8. No service other than `signer` MAY hold KMS decrypt grants on seed material; no key-export or sign-blob operation may ever be added (NFR-11; charter §2.6).
9. `ledger_entries` MUST NOT be updated or deleted; corrections MUST be posted as R9 reversals under a new `txn_group_id` (04-lld §3).
10. `Idempotency-Key` MUST be required on money-mutating POSTs; replays MUST return the stored response (charter §2.10; DESIGN II.2.4).
11. Payout destinations, team membership, KYB, exports, and org security MUST NOT be reachable by any API key scope — dashboard + step-up only (DESIGN II.5.5).
12. Redis MAY make a request faster or a limit approximate; it MUST NOT make a money decision different (DESIGN II.4.8).

---

# 22. SCOPED CLAUDE RULES — KEEP

Where the installed Claude Code version supports `.claude/rules/`, split RULES.md by domain: `security.md`, `payments.md`, `blockchain.md`, `database.md`, `api.md`, `testing.md`, `frontend.md`, `git.md`. **Graph-OS additions (ratified senior review 2026-10-05):** plus **`graph.md`** (graph usage policy — cost rules, result states, node contract, output standard; sourced from `bootstrap/03-graph-os-core.md` §6) and **`production.md`** (production restrictions — paste principles 22–24/29, 01-stack A.3 R1–R8 pointers, human-gate list; same source). **`smart-contracts.md` is omitted — no contracts in MVP (§32)**; add it only if contracts ever enter scope. One source of truth per rule: scoped files reference RULES.md rule numbers rather than duplicating prose. If the installed version does not support the structure, do not invent behavior — CLAUDE.md references RULES.md directly (kept verbatim).

---

# 23. PRD.md — LARGELY DONE

The PRD is a **condensation**, not an invention: product vision + "the one architectural idea" (DESIGN 0.1–0.2); target users (merchants, developers, payers, operator staff, finance); goals/non-goals (DESIGN I.1, verbatim scope split incl. the swap/card/wallet stubs); V1 = MVP per charter §1; future scope = Phase-2 list; supported assets `ETH, BNB, POL, TRX, USDT, USDC` (CR-21) and networks per charter §2.2 — with GD-10 (canonical token contracts + decimals per chain) flagged, not invented; payment/merchant/settlement lifecycles (DESIGN II.2.5, II.5.3, II.1.5); refund stance per §1; failure handling (DESIGN I.8); compliance considerations marked as counsel items, never asserted (GD-01/GD-02; DESIGN II.5.10); FRs = DESIGN I.2 table; NFRs 1–12 = DESIGN I.3 verbatim incl. the dwell-SLO table; acceptance criteria = DESIGN III.3 DoD items 1–25.

**Genuinely open product inputs — list these in the PRD under "Requires operator decision":** GD-01 operating jurisdiction + licensing posture (**blocks mainnet GA**); GD-04 brand/domain/email provider (blocks docs/plugin naming — GD-41); GD-10 confirmation of the asset list + canonical contract addresses; **pricing/plan catalog values** (plan names, prices, included N/day, value-ceiling and bp fees — the engine is designed in 04-lld §4, the numbers are not pinned); plus product knobs GD-21 (resolution windows), GD-23 (quote TTL/payment window), GD-25 (locales), GD-28 (billing-invoice chains).

---

# 24. ARCHITECTURE.md — DONE BY POINTER

`docs/ARCHITECTURE.md` = a short orientation layer over **DESIGN.md Parts 0–II** (vendored at `docs/design/DESIGN.md`) + the **diagram index (DESIGN IV.4: 21 diagrams, 12 inlined)**. Do not redraw what exists. The draft's nine minimum diagrams map: system context → DESIGN I.5; payment creation + container view → I.6/II.2.5; blockchain detection → 02-lld §2.8; confirmation → II.1.3; webhook delivery → II.3.3; refund flow → **overpaid-resolution + single-send payout** (03-lld §2.1/§5.4 — note the rename); settlement flow → II.1.5 sweep machine + `sweeps.finality`; reconciliation → 04-lld §3.6/§4.5; failure/recovery → I.8 + 02-lld §4.4. Add only: a repo-package ↔ service mapping table once the monorepo lands. Trust zones, failure domains, scaling: DESIGN I.6–I.8 (cite, don't copy).

---

# 25. API DESIGN — SPEC SEED EXISTS

`03-lld-api-integrations.md` is the API spec seed; the executable **OpenAPI 3.1 spec is authored at M1** as `packages/api-contract/openapi.yaml` and becomes the single source of truth (DESIGN II.2.1), with CI gates: Spectral lint, breaking-change detection (additive-only in `/v1`), golden contract tests, runtime schema validation. Conventions are pinned, not to be designed: auth = key pair + HMAC request signing with the frozen 4-line canonical string (DESIGN II.2.2, incl. worked examples that become CI fixtures); scopes `read / write:payments / write:payouts / admin` (CR-10); cursor pagination; RFC 9457 `application/problem+json` with the **closed 20-slug catalog** (P-02) + suspension three-way table; `X-Request-Id` bare ULID; per-key rate limits (§29); versioning `/v1` + dated `api_version`; idempotency per §8. Every mutation's checklist (authz, validation, idempotency, transaction boundary, side effects, failure behavior, audit event, webhook behavior) is satisfied by 03-lld §2–§4 — `docs/API_SPEC.md` points there and at the YAML.

---

# 26. DATABASE DESIGN — DONE

`docs/DATABASE.md` ← 04-lld: the frozen **53-table registry** (04-lld §0: 40 original + 10 addendum + `chain_policy`/`staff_users`/`staff_sessions` — P-07/P-08/P-14), full DDL sketches (04-lld §2), ERDs (04-lld §1; core ERD DESIGN II.4.2), and the ID-prefix registry (DESIGN IV.3). The draft's entity candidates all resolve to registry names — use them verbatim; do not normalize afresh. Constraints are design, not suggestion: typed-prefix CHECKs on every PK; `NUMERIC(78,0)` + asset FK; state CHECKs against charter vocabulary; FKs `ON DELETE RESTRICT`; partial unique indexes for idempotent postings; append-only enforcement (REVOKE + trigger) on `ledger_entries`/`audit_log`; deferred balanced-group trigger; monthly partitioning on `chain_txs`; advisory locking/`FOR UPDATE SKIP LOCKED` where 02/04 specify. Migrations: node-pg-migrate, raw SQL, forward-only in shared envs, expand/contract (DESIGN II.4.9).

---

# 27. TEST STRATEGY — DRAFT CLASSES MERGED WITH DESIGN III.4

`docs/TEST_STRATEGY.md` merges the draft's pyramid and mandatory classes with DESIGN III.4's three layers: **(1) unit/integration in CI** — state-machine property tests, posting rules vs the balanced-group trigger, HMAC golden vectors (DESIGN II.2.2/II.3.4's computed examples become fixtures), OpenAPI contract tests, chain-sim reorg fixtures, signer policy-guard tables incl. refusal codes, SSRF/redaction/bundle-scan assertions; **(2) testnet E2E nightly** — full lifecycle on all 7 testnets via real RPC vendors incl. TRON energy + forced burn-fallback, under/over/expiry via the simulator (P-11), Woo plugin suite; **(3) chaos/ops drills** — RDS failover (no-double-sweep), Redis flush recovery ≤10 min, vendor kill/failover, signer outage fail-closed, webhook blackhole → DLQ → redelivery, SEV1 game day; plus the **pre-GA load/perf run** for NFR-1/NFR-2 (DoD 21, P-13e). Enumerate the draft's payment/blockchain/webhook/ledger/security test lists against these layers in the doc so no class is lost. Release gate: layers 1–2 green + latest layer-3 drill passed. **Never disable tests to obtain a green build.**

---

# 28. OBSERVABILITY — DECIDED (05-lld §8; DESIGN II.5.8)

`docs/OBSERVABILITY.md` ← the pinned material: structured JSON logs with request/correlation ids, `pay_` ids, tx hashes, chain, worker/job ids — and a **CI-tested redaction deny-list** (no auth headers, cookies, secrets, TOTP, key material; signer logs metadata + hashes only). Metrics per service incl. `watcher_lag_blocks`, `sweep_dwell_seconds` (THE custody-SLO histogram), signer refusals by reason (pages), webhook delivery %, DLQ size, meter drift, gas-runway days. Tracing: W3C traceparent across HTTP **and queue hops**, one trace per payment life, 100% sampling on money paths. SLOs + SEV1/2/3 alert ladder and status-page components per DESIGN II.5.8. This covers the draft's lists; transcribe them against these names.

---

# 29. RATE LIMITING — DECIDED (03-lld §1.8; DESIGN II.2.2/II.2.6)

Pinned, not to be designed: per-API-key token bucket (default 10 rps sustained / 20 burst) with per-endpoint-class overrides; 429 + `Retry-After` + `RateLimit-Limit/-Remaining/-Reset` headers (P-09 ⚠ IETF-draft names); auth endpoints get per-IP and per-account throttles (05-lld §3; DESIGN II.5.3); checkout gets per-IP/session/link limits (link→payment creation 5/hour/IP/link) + WAF rate rules; admin/step-up elevation rate-limited (5/h); webhook dispatch self-limits 10 rps/endpoint. Dimensions: key, merchant, IP, session, endpoint class, risk tier (GD-47 rolling caps) — never IP-only (draft rule kept). Document inside `docs/API_SPEC.md`.

---

# 30. ASYNC PROCESSING — DECIDED (DESIGN II.4.7)

The queue topology is frozen: per-chain `chain.events.{chain_id}` (no head-of-line blocking across chains — CR-08), `confirmations`, `sweeps`, `sweeps.finality`, `gas.topups`, `tron.energy`, `webhooks.deliver`, `billing.rollup`, `billing.invoice`, `notifications.email` — with pinned concurrency, retry/backoff, and **deterministic job-id dedupe schemes** (P-03). Every worker is idempotent, retry-safe, observable, failure-tolerant (draft kept); duplicate jobs are the design assumption (at-least-once transport, exactly-once effect — DESIGN II.1.8). DLQs are real `{queue}.dlq` queues with admin replay; deterministic errors short-circuit to DLQ on attempt 1; Redis loss recovery = the ≤10 min requeue sweep (Postgres is truth). The draft's worker list (scanning, tx processing, confirmation, webhook delivery, retries, reconciliation, rate updates, cleanup) maps onto the canonical services/queues — document the mapping in `docs/ARCHITECTURE.md`, create no new workers.

---

# 31. MCP USAGE — KEEP

MCP is for development and investigation only — never a hidden production dependency. Shipped backend code talks to chains exclusively through the `chain-adapter` + the two managed RPC vendors (02-lld §1); no agent MCP workflow may be embedded in application code. Investigation MCPs (Alchemy-class, BNB-class — per `bootstrap/01-stack-and-workflow.md`) are read-only cross-checks: balances, tx inspection, simulation on **testnets**; block explorers are cross-checks, not truth (kept verbatim). §15's additions bind here: no MCP server may reach `signer`, KMS, production secrets, or mainnet broadcast paths.

---

# 32. SMART CONTRACT RULES — DORMANT (NO CONTRACTS IN MVP)

**Gateway's MVP deploys no smart contracts.** Checkout links to third-party wallets via standard URI schemes/QR only (DESIGN I.1); CREATE2 forwarder aggregation was evaluated and **rejected for MVP** (GD-12); the xpub tier (Phase-2) is watch-only. Therefore OpenZeppelin, Foundry, Slither, and Trail of Bits tooling are **not installed now** (§16). The draft's §32 rules are retained verbatim as **dormant policy**: if contracts ever enter scope (e.g., a future forwarder revisit under GD-12), reactivate them wholesale — Solidity + OpenZeppelin + Foundry, static analysis, fuzzing, invariant tests, access-control/reentrancy/proxy review, and **mandatory external human security review before any mainnet deployment; Claude review alone never qualifies a contract as production-safe.** Record reactivation as a new ADR referencing GD-12.

---

# 33. DEVELOPMENT WORKFLOW — KEEP (19 steps, retargeted)

For every substantial feature: 1 understand requirements; 2 read `docs/PRD.md`; 3 read RULES.md + relevant `.claude/rules/*`; 4 read `docs/ARCHITECTURE.md` **and the owning design sections** (the §19 mapping tells you which); 5 check existing implementation; 6 identify dependencies (DESIGN III.1 spine order); 7 update ADR + GD register if architecture changes (§40); 8 write/adjust tests first where practical; 9 implement the smallest safe change; 10 unit tests; 11 integration tests; 12 security checks (05-lld §2.4 local equivalents); 13 typecheck; 14 lint/format; 15 relevant E2E; 16 review the diff; 17 **payment-specific risk review** — check the change against invariants I-1…I-12, posting rules R1–R9, and the §21 MUST list; 18 update documentation (including superseding-notes if a repo doc now overrides a design section); 19 commit only after verification. No speculative cleanup, no unrelated rewrites, no new libraries without a recorded reason (kept verbatim).

---

# 34. GIT WORKFLOW — KEEP

Small, meaningful commits. Never commit: `.env`, production secrets, private keys or seeds (testnet seeds included — they are still keys), certificates, cloud credentials, wallet mnemonics, DB passwords, merchant secrets. `.env.example` with placeholders only (§42 P6). Branch conventions: `main` protected; `feat/…`, `fix/…`, `chore/…`; document in RULES.md §11. Before any PR: run tests, run the security review, inspect the diff, inspect changed dependencies (lockfile diff), inspect migrations, inspect authorization changes, inspect financial-logic changes — the last three get named reviewers via CODEOWNERS (signer, migrations, ledger paths at minimum; 05-lld §2.4).

---

# 35. CI/CD — KEEP + PINNED GATES

CI runs at minimum: install, lint, format check, typecheck, unit + integration tests, and the **05-lld §2.4 blocking security gates**: secret scanning (diffs + history), dependency/supply-chain audit, SAST (semgrep-class: no dynamic SQL, no client-tree `process.env`, crypto-misuse rules), **post-build bundle scan** (fails on non-allowlisted env vars, secret formats, entropy anomalies — the T C10 lesson), headers/CSP integration test, IaC scan with CODEOWNERS second review on signer-subnet rules, OpenAPI breaking-change check + changelog enforcement (DESIGN II.6.3), E2E on testnets (nightly + pre-release). Pipeline: GitHub Actions → OIDC → ECR → ECS rolling deploy; Terraform owns infra; dev/staging(sandbox)/prod separation per charter §2.14. Production deploys include health checks, expand/contract migration strategy, rollback strategy, monitoring/alerting (§28), and the runbooks (RB-01…RB-10). Smart-contract analysis step: n/a at MVP (§32).

---

# 36. SECURITY TOOLCHAIN — KEEP, VIA COMPANION FILE

The capability classes are fixed by 05-lld §2.4 (secret scan, dependency audit, SAST, bundle scan, container/IaC scan, header tests); the **specific tools** (Gitleaks/Semgrep/Trivy/CodeQL/pnpm audit, Claude security skills, Code Review) are selected and recorded in `bootstrap/01-stack-and-workflow.md` + `docs/CLAUDE_CODE_STACK.md`. Trail of Bits/Slither: deferred with §32. Keep the draft's discipline: tools are chosen for this architecture, not collected; every adoption/skip is recorded.

---

# 37. FRONTEND RULES — KEEP + CHECKOUT PINS

For `dashboard` and `checkout`: accessible interactions (WCAG 2.1 AA; Lighthouse a11y ≥95 in CI — DESIGN II.2.6); financial states rendered distinctly — pending vs `confirming (n/N)` vs confirmed vs failed map 1:1 to canonical states (03-lld §5.4); **never imply payment success before backend verification** — the payer sees "payment seen", then confirmation progress, then a single "Confirmed — finishing up" over `confirmed/energy_provisioning/sweeping` (DESIGN II.2.6); no animation obscures financial state; tx hashes and states easy to inspect; mobile-first. Checkout hard pins: payer projection whitelist (never `metadata`/`app_id`/ledger data), QR rendered **locally** (T Avoid: quickchart exfiltration), strict CSP + `frame-ancestors 'none'` (GD-51), no third-party origins, no analytics, zero bundle secrets (CI-enforced), SSE with polling fallback. Playwright covers the critical flows (§27). UI design tooling per `bootstrap/01-stack-and-workflow.md`.

---

# 38. ADMIN DASHBOARD — DECIDED (05-lld §6; DESIGN II.5.6)

The admin console exposes operational visibility (payments, merchants, txs, webhooks + redelivery, sweeps/settlement, overpayment resolutions, reconciliation, per-chain status, risk + KYB queues, treasury/gas floats) — scoped by staff tier, **MVP trimmed to support + treasury screens** (P-13d; risk queues Phase-2). Never exposes secrets or raw KYB docs beyond purpose-logged access. Sensitive operations require explicit authorization (tier + step-up), confirmation (dual control where listed), and audit (`admin.*` taxonomy). Build per 05-lld §6; do not design a new console.

---

# 39. ERROR HANDLING — KEEP, WITH DESIGN BINDINGS

Every external integration (RPC vendors, Stripe, IDV, email, price feed, merchant webhooks) defines timeout, retryability, retry limit, backoff, circuit behavior, fallback, alerting, user-visible status — the concrete values live in DESIGN I.8 (degradation table), II.4.7 (queue retry policies), and II.3.3 (webhook ladder). **Never retry financial operations blindly**: sweeps/payouts re-poll `getTxStatus` before any re-send; replayed signs return identical bytes (§8). Classify failures TRANSIENT / PERMANENT / UNKNOWN (kept): deterministic (PERMANENT) errors short-circuit to DLQ on attempt 1 (DESIGN II.4.7); **UNKNOWN requires reconciliation or investigation, never guessing** — e.g. `sw_failed_operator` parks funds safely for an ops runbook instead of auto-terminating (DESIGN II.1.5 note 3), and ambiguity holds state + alerts (principle 8, DESIGN I.4).

---

# 40. NO SILENT ASSUMPTIONS — THE GD REGISTER IS THE MECHANISM

The draft's procedure (identify ambiguity → propose options → record → implement only after explicit decision) is **already institutionalized**: the consolidated open-decisions register (DESIGN IV.1 — 59 open + 6 closed, GD-01…GD-59) plus the ⚠ verify-at-implementation list (DESIGN IV.2). Copy both into `docs/DECISION_LOG.md` as the live tracker. Operating rule: when you hit an un-pinned question, first search DECISION_LOG — it is almost certainly already there with an owner, default, and needed-by date; follow the default where one is pinned, else stop and escalate to the owner. New ambiguities get a new GD row (next free number) and, if architectural, an ADR. Every example the draft lists is already decided or registered: custody (charter §2.1), confirmation counts (DESIGN II.1.3), assets (charter §2.2 + GD-10), refund policy (§1 + GD-21), underpayment policy (CR-16 + GD-21), settlement timing (NFR-5 + GD-18), rate-lock period (GD-23), fee model (charter §2.12 + open plan values, §23), blockchain support (charter §2.2), address model (charter §2.3).

---

# 41. DOCUMENT HIERARCHY — KEPT, WITH THE DESIGN PACKAGE INSERTED

`CLAUDE.md → RULES.md → docs/design/ (charter supreme, then DESIGN.md, then the LLDs) → docs/PRD.md → docs/ARCHITECTURE.md → domain docs → ADRs → implementation.` **The design package sits between RULES.md and the domain docs until a repo doc explicitly supersedes a named section (§19 rule)** — and `00-design-charter.md` outranks everything below RULES.md. Conflict rules kept verbatim: security policy > convenience; financial safety > generic preference; explicit architecture decisions > assumptions; PRD defines product behavior; ADRs record architecture decisions; source code must reflect documentation; stale docs are updated as part of the change. One addition: changes to any frozen interface reproduced in DESIGN.md go through the owner mapping of DESIGN 0.4 and update Appendix A (DESIGN's own closing rule).

---

# 42. FIRST EXECUTION TASK — GREENFIELD PHASES

Do NOT build the gateway yet. Execute, in order:

**PHASE 1 — DESIGN-PACKAGE INTAKE (replaces "repository audit" — there is no repository to audit).** Vendor the package per §19. Read: charter → DESIGN.md (fully) → the five LLDs' tables of contents → FIX-PLAN. Produce `docs/INITIAL_AUDIT.md` (the intake report): asset inventory + binding order; frozen-interface list and owners (DESIGN 0.4); canonical vocabulary (DESIGN IV.3/IV.5); blockers (GD-56 blocks alpha; GD-01 blocks GA; GD-05/GD-10 block Q1 exit); the first-quarter ⚠ items; the design→repo plan (monorepo package layout per service); residual inconsistencies found (the §4 `expiry_reason` literal was found and already fixed by the 2026-10-05 senior review — record it as precedent and verify no others of its class survive, e.g. by grepping retired literals). The draft's strengths/weaknesses/risks sections become: what the design pins, what it leaves open, what blocks when.

**PHASE 2 — TOOL AUDIT.** Execute per `bootstrap/01-stack-and-workflow.md`: inspect installed plugins/skills/hooks/MCP servers; no duplicate installs; produce `docs/CLAUDE_CODE_STACK.md` (§17).

**PHASE 3 — GOVERNANCE.** Create `CLAUDE.md` (§20), `RULES.md` (§21), `.claude/rules/*` (§22).

**PHASE 4 — PRODUCT DOCUMENTATION.** Author the full §19 tree from the source-mapping table. Order: PRD, ARCHITECTURE, PAYMENT_STATE_MACHINE, BLOCKCHAIN_SPEC, DATABASE, LEDGER, IDEMPOTENCY, WEBHOOK_SECURITY, API_SPEC, EXCHANGE_RATES, RECONCILIATION, WALLET_SECURITY, ADMIN_SECURITY, THREAT_MODEL, TEST_STRATEGY, OBSERVABILITY, DEPLOYMENT, DISASTER_RECOVERY, RUNBOOK, SECURITY, DECISION_LOG.

**PHASE 5 — ADRs.** `docs/adr/` seed set — the decided ones record, they do not re-decide:
- `0001-record-architecture-decisions.md` (process ADR).
- `0002-custody-model.md` — **DECIDED: disclosed short-dwell custody, Option-B direct sweep** (charter §2.1; T §13.1).
- `0003-blockchain-strategy.md` — **DECIDED: 6 EVM + TRON + 7 testnets, chains-as-config, dual RPC vendors** (charter §2.2; DESIGN I.4 #4).
- `0004-ledger-model.md` — **DECIDED: double-entry, append-only, R1–R9, derived balances only** (04-lld §3).
- `0005-database-strategy.md` — **DECIDED: Postgres 16 single source of truth; ULID typed-prefix PKs; NUMERIC(78,0) base units** (charter §2.4/§2.11; 04-lld).
- `0006-event-processing-strategy.md` — **DECIDED: BullMQ on Redis 7 + transactional outbox; per-chain event queues** (charter §2.4; DESIGN II.3.2/II.4.7; CR-08).
- `0007-signer-architecture.md` — **DECIDED: isolated signer service, KMS envelope, allow-listed ops, policy at signature boundary, no export ever** (charter §2.6; 02-lld §9).
- `0008-webhook-contract.md` — **DECIDED: charter §2.9 contract verbatim** (+ CR-02/CR-13/CR-14 refinements).
- Open-ADR stubs (status "Proposed — awaiting GD-nn"): `0009-rpc-vendor-pair` (GD-05), `0010-seed-dr-kms-outage` (GD-56 — **blocks mainnet alpha**), `0011-idv-vendor` (GD-03), `0012-observability-stack` (GD-52), `0013-jurisdiction-licensing` (GD-01 — **blocks GA**), `0014-price-feed-vendor` (GD-59).

**PHASE 6 — SECURITY BASELINE.** `.env.example` (placeholders only; grouped per service; no real endpoints), hardened `.gitignore` (env files, keys, seeds, certs, coverage artifacts), dependency policy (lockfile-only installs, audit gate), secret-handling rules (Secrets Manager at runtime; nothing in images/bundles), and the CI gate skeleton per 05-lld §2.4 (§35) wired to fail from day one.

**PHASE 7 — IMPLEMENTATION PLAN.** `docs/IMPLEMENTATION_PLAN.md` = **DESIGN Part III verbatim-by-reference** (dependency spine III.1, quarter plan III.2 incl. P-13 amendments, DoD III.3, test strategy III.4, team split III.5), mapped onto the draft's milestone labels so the draft's coverage is auditable:

| Draft milestone | Maps to (DESIGN Part III) |
|---|---|
| M0 Foundation | Q1: monorepo, Terraform, CI/CD, **schema + ledger core + posting library** (constraint III.1-1 pulls the ledger into M0, not M7) |
| M1 Identity/Auth | Q1 api skeleton: key-pair + HMAC auth, idempotency store, OpenAPI pipeline; merchant login/TOTP lands with M2 |
| M2 Merchant system | Q2 dashboard core (onboarding, apps/keys, destination mgmt) + Q3 KYB/IDV + RBAC (plumbing Q2 per P-13d) |
| M3 Payment creation | Q1 api + pricing; Q2 checkout (links, invoices, SSE, QR) |
| M4 Blockchain ingestion | Q1 chain-adapter + first two watchers; Q2 remaining EVM + TRON |
| M5 Confirmation engine | Q1 confirmator (policies, provisional/final, reorg handling) |
| M6 Webhook system | Q2 dispatcher + ladder + DLQ (outbox rows written from Q1 — constraint III.1-4) |
| M7 Ledger | Already in M0 (see above); billing postings mature through Q2–Q3 |
| M8 Reconciliation | Q2–Q3: rollups + daily reconciliations (a)–(d); 14-day zero-drift gate (DoD 8) |
| M9 Refunds | Overpaid-resolution + refund-address capture (Q2 checkout) + single-send payout lane; batch = Phase-2 (§1) |
| M10 Settlement | Q2 sweeper + gas/energy + `sweeps.finality` + dwell instrumentation |
| M11 Admin | Q3 admin v1 trimmed to support + treasury (P-13d) |
| M12 Observability | Continuous from Q1; status page + pager by Q2-exit (P-13a) |
| M13 Security hardening | Q2 RBAC/audit plumbing (P-13d); Q3 step-up/view-as, pen test (booked Q2) |
| M14 Staging | Sandbox-on-testnets IS the permanent staging surface (Q1–Q2, NFR-12) + production-shaped load/perf stage (DoD 21) |
| M15 Production readiness | DoD III.3 items 1–25; gates: GD-56 (alpha), counsel OK (GD-01 partial, Q2-exit), GD-01 (GA) |

Do not implement milestones automatically; implementation starts at the spine's first node only after P8.

**PHASE 8 — VERIFICATION.** Produce `docs/BOOTSTRAP_REPORT.md` per §43.

---

# 43. FINAL OUTPUT REQUIRED FROM THIS BOOTSTRAP

When finished, do not just say "done". Report: **Design-package intake status** (assets vendored, binding order, residual inconsistencies found); Tool/Plugin status (installed/skipped per registry); Documentation created (the §19 tree, each with its sources header); Architecture summary (pointer discipline verified — no forked design content); Security risks identified (from THREAT_MODEL + anything new); **Decisions requiring product input** (the §23 list + any GD items now due); Recommended V1 scope (= charter §1 MVP, restated); Next implementation task (= DESIGN III.1 spine start: Foundations); Commands for the developer (monorepo bootstrap, test, lint). Show the final directory structure. Do not start implementing payment functionality until this bootstrap is complete and the report exists.

---

# 44. IMPORTANT BEHAVIOR — KEPT

Be skeptical. Challenge weak architecture, ambiguous payment rules, insecure requirements, unnecessary complexity, unnecessary dependencies — **but channel challenges correctly**: a pinned decision is challenged via a "Design note — alternative considered" box + a GD/ADR entry, never by silently diverging (charter §0). Do not optimize for producing lots of code; optimize for correctness, security, auditability, maintainability, testability, operational reliability, developer velocity. For every major recommendation explain why, the alternative, the tradeoff, the failure mode, the operational consequence — the design package models this format (DESIGN I.9, Appendix A). When a decision is uncertain, document it (GD register) rather than hiding it. This is a payment gateway: assume a subtle bug can cause financial loss, security compromise, or incorrect settlement. Act accordingly.

---

# Appendix — Deviations from the original draft

Every place this manual overrides `bootstrap/inputs/bootstrap-original.md`, with rationale + citation:

1. **§0/§42: repository audit → design-package intake.** Greenfield repo; the auditable asset is the finished design package, so `INITIAL_AUDIT.md` becomes the intake report mapping design → repo plan (charter §0; DESIGN 0.3).
2. **§2: "Fastify or an established framework" → NestJS.** Pinned; bare Fastify explicitly rejected — structure + first-class OpenAPI tooling win for a 2-engineer team (charter §2.4; DESIGN I.9).
3. **§2/§23: "Ethereum and BNB Smart Chain first" → 6 EVM + TRON + 7 testnets at launch, TRON first-class.** Charter §2.2 supersedes; TRON gets its own watcher, derivation plane, energy manager, and `energy_provisioning` state (charter §2.2/§2.7; 02-lld §3/§8).
4. **§2: "viem or ethers after evaluating" → viem + TronWeb 6 behind `chain-adapter`.** Evaluation closed by the charter (charter §2.4; DESIGN I.9).
5. **§4: draft state list → charter §2.7 canonical states verbatim; `REFUND_*`/`CANCELLED` not adopted.** Cancel maps to `expired` + `expiry_reason` (03-lld §2.1); `settled` emits `payment.completed` (DESIGN II.2.3).
6. **§1/§4/§24: refund workflow → overpayment-resolution + single-send payout; principal refunds manual/out-of-band.** Crypto has no pull-refund rail; the gateway holds nothing post-sweep (03-lld §2.1/§8.5; DESIGN I.6 note 7; charter §2.1).
7. **§2/§16/§32/§36: contracts tooling (OpenZeppelin, Foundry, Slither, Trail of Bits) deferred.** No smart contracts exist in MVP; CREATE2 forwarders rejected (GD-12; DESIGN I.1); §32 rules retained dormant.
8. **§3: BTC/satoshis example → future-chain note.** BTC is not in the launch or Phase-2 chain set (charter §2.2).
9. **§9: "document custody; do not choose silently" → already decided: disclosed short-dwell custody.** ADR-0002 records the decision rather than opening it (charter §2.1; T §13.1).
10. **§7: "deterministic event ordering where required" → no ordering guarantee, contractually.** Per-endpoint serialization stays an internal courtesy only (CR-14; DESIGN II.3.5).
11. **§16–§18/§36: concrete Claude Code tool stack → adjudicated in `bootstrap/01-stack-and-workflow.md`.** Single stack authority prevents this manual and the tool audit drifting apart (orchestration decision, this wave).
12. **§19: docs tree kept but extended** with the source-mapping table, vendored `docs/design/`, `IMPLEMENTATION_PLAN.md`/`INITIAL_AUDIT.md`/`BOOTSTRAP_REPORT.md` placement, and `DECISION_LOG.md` defined as the live GD-register copy (DESIGN IV.1/IV.2; §40).
13. **§22: `.claude/rules/smart-contracts.md` omitted.** Follows deviation 7; added back only if contracts enter scope.
14. **§42 P5: ADR seed list grown 6 → 8 decided + open stubs.** Decided ADRs record charter pins (0007 signer, 0008 webhooks added); open stubs bind ADRs to GD items with real deadlines (GD-56 blocks alpha; GD-01 blocks GA) (DESIGN IV.1).
15. **§42 P7: example milestones M0–M15 → retained as audit labels, remapped onto DESIGN Part III.** Material re-orderings: ledger pulled into M0 (constraint III.1-1); refunds milestone narrowed per deviation 6; staging = the permanent testnet sandbox (NFR-12); admin trimmed at MVP (P-13d); GA gated on DoD 1–25 (DESIGN III.2–III.3).
16. **§41: document hierarchy gains the vendored design package** between RULES.md and domain docs, charter supreme, until explicit supersession (§19 rule; charter §0).

*End of bootstrap manual. The original draft remains preserved verbatim at `bootstrap/inputs/bootstrap-original.md` for audit.*
