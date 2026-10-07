# 04 — Reusable Graph Catalog & Agent Registry (adapted from the operator's Graph OS paste, §§12–42, 46, 50–52)

Author: G2 (Domain Graph Author), graph-OS adaptation wave, 2026-10-05. **Status: binding once senior-reviewed.**
Inputs: `bootstrap/inputs/graph-os-original.md` ("paste", preserved verbatim), `00-design-charter.md` ("charter", binding), `DESIGN.md` (II.1–II.5, III.3–III.4, IV.1, Appendix A/B), `02-lld-chain.md`, `03-lld-api-integrations.md`, `04-lld-data-billing.md`, `05-lld-security-dashboard-ops.md`, `bootstrap/01-stack-and-workflow.md` ("01-stack", Parts A–C), `bootstrap/02-project-bootstrap.md` ("02-bootstrap").

> **Amendment log (senior review 2026-10-05, G3 — Part 2).** (1) §2.6/§2.11: `sweeps.finality: "failed"` ownership seam adjudicated to **one owner — graph 11** (open item 8): graph 06 takes no action on `failed` (payment stays pre-settled; nothing posts); all retry/`sw_failed_operator`/RB-03 mechanics live in graph 11 per 02-lld §6. (2) §2.18: one QR-decode Playwright assertion added as the UI-tamper tripwire (open item 7). (3) §7 open items re-titled and resolved item-by-item; the citation-drift finding (open item 4) is CONFIRMED — the real heading is **04-lld §3.5** and this file's citations were already correct; the stale §3.7 refs in bootstrap/01/02/03 were fixed by this review. (4) docs-tree rows (open item 3) ratified and applied to 02-bootstrap §19 by this review — G2 need not patch. No graph disposition, count, or deviation row changed.

**Scope split:** the sibling file `03-graph-os-core.md` (G1) adapts the core OS — principles, source-of-truth hierarchy, node contract, result states, master graph, invariant graphs (paste §§43–45), tool matrix, human-gate list (paste §53), failure/evidence models, governance, repo tree, bootstrap order. This file adapts only the **reusable graph catalog** (paste §§12–42), the **agent registry** (paste §46), and the **domain-decision sections** (paste §§50–52). Where this file says "gate per 03-graph-os-core.md §53", G1's numbering is authoritative; the paste's gate names (G1 Architecture … G8 Emergency Financial Operation) are used here as stable labels only.

**Authority order (per 01-stack):** charter → FIX-PLAN → DESIGN.md → 01…05-lld → RULES.md (to-be) → this catalog → any installed skill. A graph never re-opens a pinned decision (charter §0); a graph that *wants* to is a GD-register entry (02-bootstrap §40), never a silent divergence.

---

## 0. Shared conventions (stated once so the per-graph entries stay small)

1. **Node contract & result states** are G1's (paste §§8–9 adapted in 03-graph-os-core.md): every important node declares objective/inputs/output/evidence/acceptance/failure; results are `PASS / FAIL / REFUTED / UNVERIFIABLE / BLOCKED / AWAITING_HUMAN`; `UNVERIFIABLE` never becomes `PASS`.
2. **Failure routing (default for every graph)** = 02-bootstrap §39: **TRANSIENT** → retry per the pinned queue policies (DESIGN II.4.7 backoff tables); **PERMANENT** (deterministic: validation, wrong chain, signature failure, reverted tx) → short-circuit to the real `{queue}.dlq` on attempt 1 + a finding; **UNKNOWN** (vendor disagreement, partial processing, unclear finality) → hold state + alert + route to graph 09/26 — *never guess* (DESIGN I.4 principle 8; `sw_failed_operator` parks funds for RB-03 rather than terminating, DESIGN II.1.5 note 3).
3. **Verification separation** (paste §2.7 kept): the worker node never self-certifies; each graph names its verification node. For the compact graphs (§2.21–§2.24) the verifier may be the built-in `/code-review`–`/security-review` pair plus deterministic evidence — paste §57's cost rule ("smallest graph that provides sufficient confidence") applied.
4. **Tools inside graphs defer to 01-stack Part A verdicts:** gstack nodes are conditional (dashed) on its A.0-2 gate; Slither/contract nodes exist only on the dormant contracts shelf; browser E2E = Playwright **via the simulate endpoint** (01-stack open item 7 — Playwright never drives a wallet; real-chain truth lives in the S6 testnet harness); review nodes = built-in `/security-review` + `/code-review`.
5. **Pipeline embedding:** every implementation-type graph below runs *inside* the delivery pipeline of 01-stack Part B (stages S1–S11) and the 19-step loop (B.5). Graphs do not bypass stages; they decompose them.
6. **Evidence** is deterministic artifacts (test output, receipts, ledger rows, audit ids, drill logs) per G1's evidence model; agent assertions are never evidence (paste §55).

---

## 1. Catalog index (paste §12's 00–29, adjudicated)

| # | Paste graph | Status | Ours (disposition + citation) |
|---|---|---|---|
| 00 | bootstrap | **MERGED → G1** | The unified bootstrap order is 02-bootstrap §42 P1–P8 (design-package intake, not repo audit) as sequenced in 03-graph-os-core.md. No second bootstrap graph here. |
| 01 | requirements | **ADAPTED** | §2.1 — PRD is largely done (02-bootstrap §23); the graph handles *new* scope only. |
| 02 | architecture-decision | **ADAPTED** | §2.2 — wired to the GD register + ADR seeds (02-bootstrap §40, §42 P5); charter pins are not re-openable inputs. |
| 03 | generic-payment-feature | **ADAPTED** | §2.3 — the B.5 19-step loop expressed as a graph. |
| 04 | payment-creation | **ADAPTED** (Mermaid) | §2.4 — per DESIGN II.2.2–II.2.4, 04-lld §4.5. |
| 05 | blockchain-ingestion | **ADAPTED** (Mermaid) | §2.5 — **EVM + TRON lanes** (TRON absent from the paste — charter §2.2; 01-stack C2). |
| 06 | confirmation-finality | **ADAPTED** (Mermaid) | §2.6 — includes `sweeps.finality` consumption + the `settled` write (CR-11/P-01). |
| 07 | webhook | **ADAPTED** | §2.7 — pinned contract charter §2.9 + outbox II.3.2. |
| 08 | ledger | **ADAPTED** | §2.8 — posting rules R1–R9, 04-lld §3. |
| 09 | reconciliation | **ADAPTED** (Mermaid) | §2.9 — queries (a)–(d) + chain reads via the RPC pool (see §5). |
| 10 | refund | **ADAPTED as refund-MVP** | §2.10 — overpaid-resolution + single-send payout (02-bootstrap §1). **Full refund workflow = DEFERRED-PHASE-2** (batch lane + `/v1/payouts` surface). |
| 11 | settlement | **ADAPTED-RECAST as SWEEP** (Mermaid) | §2.11 — no settlement window, no batch, no merchant balance (charter §2.1/§2.12). |
| 12 | merchant-onboarding | **ADAPTED** | §2.12 — KYB hard gate per 05-lld §3 / DESIGN II.5.3. |
| 13 | api-key-security | **ADAPTED** | §2.13 — HMAC scheme + scopes (DESIGN II.2.2, CR-10). |
| 14 | wallet-withdrawal | **ADAPTED-RECAST as TREASURY-OPS** | §2.14 — operator treasury (gas wallets, TRON energy pool) under 05-lld §6.4 dual control. **Merchant withdrawals do not exist** — merchants are paid by sweep (charter §2.1); batch payouts = DEFERRED-PHASE-2. |
| 15 | smart-contract-development | **DORMANT** | §3 — no contracts in MVP (charter §2.1; GD-12; 02-bootstrap §32). |
| 16 | smart-contract-security-audit | **DORMANT** | §3 — same basis. |
| 17 | application-security-audit | **ADAPTED** | §2.15 — fan-out aligned to 05-lld §1 assets A1–A12 + AI-plane threats (02-bootstrap §14). |
| 18 | incident-response | **ADAPTED** | §2.16 — wired to RB-01…RB-10 + SEV ladder (DESIGN II.5.8–II.5.9). |
| 19 | database-migration | **ADAPTED** | §2.17 — node-pg-migrate expand/contract (DESIGN II.4.9; 04-lld §7.4). |
| 20 | dependency-update | **ADAPTED (compact)** | §2.21 — CI gates 05-lld §2.4; lockfile-diff review (02-bootstrap §34). |
| 21 | performance | **ADAPTED (compact)** | §2.22 — k6 lane, NFR-1/NFR-2, DoD 21 (01-stack A.1). |
| 22 | checkout-e2e | **ADAPTED** | §2.18 — Playwright-via-simulate + S6 testnet harness split (01-stack open item 7). |
| 23 | release-gate | **MERGED → 01-stack Part B** | The release gate IS pipeline stages S3–S10 + the DoD-25 production gate (+ GD-01/GD-56 sign-offs). A second release-gate graph would be a duplicate source of truth (paste §5 rule). |
| 24 | production-deployment | **MERGED (24+25, compact)** | §2.23 — one deploy + post-deploy-verify graph = stage S11 (charter §2.14). |
| 25 | post-deployment | **MERGED into 24** | §2.23. |
| 26 | reconciliation-investigation | **ADAPTED** | §2.19 — manual-match + DLQ queues included (01-stack B.3 S8). |
| 27 | code-review | **ADAPTED** | §2.20 — built-ins + the step-17 payment-risk review (B.5). |
| 28 | architecture-drift | **ADAPTED (compact)** | §2.24 — drift measured against the vendored design package (02-bootstrap §19/§41). |
| 29 | documentation-drift | **ADAPTED (compact)** | §2.24 — summarize-and-point + explicit-supersession headers are the drift mechanic. |

Counts: **20 fully adapted** (two of them recast: 11→SWEEP, 14→TREASURY-OPS), **5 compact** (20, 21, 24+25, 28, 29), **2 dormant** (15, 16), **2 merged away** (00 → G1's bootstrap, 23 → the Part B pipeline), **2 phase-2 deferrals recorded inside adapted graphs** (full-refund lane in 10; batch-payout lane in 14). Per paste §12's own rule, the graphs are deliberately *not* equally large.

---

## 2. Adapted graphs

Template per graph — **Flow** (nodes), **Accept** (acceptance criteria wired to our artifacts), **Verify** (verification node), **Fail** (deviations from the §0.2 default only), **Gate** (human gates, labeled with paste §53 names, final numbering per 03-graph-os-core.md §53).

### 2.1 Graph 01 — requirements

- **Flow:** Product request → locate in charter §1 / DESIGN I.1 scope split (MVP / phase-2 / out-of-scope stubs) → if already covered: STOP, cite the section (the PRD exists in substance, 02-bootstrap §23) → else (Payment ∥ Chain ∥ Security ∥ Ops analysis, one node per affected hat) → requirements merge → acceptance criteria drafted against DESIGN III.3 DoD style → risk review (05-lld §1 threat rows touched?) → GD-register entry if a decision is needed (02-bootstrap §40) → PRD-delta verification.
- **Accept:** new FRs phrased against DESIGN I.2's table format; NFR deltas against I.3; no state, event, service, or ID vocabulary invented (charter §5.1; DESIGN IV.3/IV.5); every open question has a GD row with owner + needed-by, not prose.
- **Verify:** Independent Verifier diffs the output against charter §1 — any scope expansion beyond MVP is flagged `AWAITING_HUMAN`, never merged silently (paste §10: the graph may decompose approved objectives, not invent scope).
- **Gate:** operator approval on any scope change (paste §53 "G1 Architecture Approval" class, per 03-graph-os-core.md §53). No code from this graph (paste §14 kept).

### 2.2 Graph 02 — architecture-decision

- **Flow:** Decision statement → **register check first**: is it pinned (charter §2) or already a GD row (DESIGN IV.1, 59 open + 6 closed)? Pinned ⇒ STOP, output = citation + optional "Design note — alternative considered" box (charter §0). Genuinely new ⇒ current-state analysis (named DESIGN/LLD sections) → (Option A ∥ B ∥ C) → tradeoff + security + failure-mode + operational analysis (DESIGN I.9 / Appendix A model the required format: why, alternative, tradeoff, failure mode, operational consequence — 02-bootstrap §44) → Architect review → **Adversarial Refuter** → ADR + GD-row update.
- **Accept:** ADR follows the §42 P5 seed format (records, does not re-decide); the GD register gains/closes a row with next free number; no frozen interface (DESIGN 0.4 owner map) changed without its owner hat in the graph.
- **Verify:** Adversarial Refuter attacks the chosen option's failure modes; Independent Verifier confirms no pinned decision was re-opened (grep against charter §2 vocabulary).
- **Gate:** operator decision on every ADR (02-bootstrap §7: disagreement → register, never silently different docs). Never choose an architecture silently (paste §15 kept verbatim).

### 2.3 Graph 03 — generic-payment-feature

- **Flow:** the 01-stack B.5 19-step loop as a graph: feature scope (DESIGN III.2 quarter + the GD item it closes) → read rules + owning design section (02-bootstrap §19 mapping) → frozen-interface check (signer API II.1.7, chain-event schema, webhook contract II.3.1, error catalog P-02, table/queue names II.4.1/II.4.7) → dependency check vs the III.1 spine (no sweeper work before confirmator) → (Payment ∥ API ∥ Database ∥ Security analysis, affected hats only) → tests-first (III.4 L1 classes) → smallest safe change → unit + integration (incl. webhook/ledger/reconciliation classes) → `/security-review` → `/code-review` → **step-17 payment-risk review** → testnet/Playwright E2E if surface-touching → Independent Verify → docs sync (spec-diff ⇒ changelog-diff CI-enforced, DESIGN II.6.3).
- **Accept:** the step-17 checklist passes in full — every touched state transition legal per charter §2.7; posting rules R1–R9 untouched or paired with their test (DESIGN III.5); signer invariants I-1…I-12 undisturbed (02-lld §11); idempotency semantics intact (DESIGN II.2.4); webhook contract intact (II.3.1).
- **Verify:** Independent Verifier runs the III.4 L1 suite + the retired-literal grep (02-bootstrap §42 P1 precedent) on the diff.
- **Gate:** none intrinsic; signer-policy / migration / ledger diffs trigger CODEOWNERS human review (02-bootstrap §34; 01-stack A.3-R4 — agents may not weaken gates).

### 2.4 Graph 04 — payment-creation

The paste's §17 chain, re-pointed at our decided mechanics. The paste's "Recipient Resolution" becomes deposit-address binding from the pre-derived pool — the merchant's payout address is *never* resolved at creation; it matters only at sweep time (charter §2.1).

```mermaid
flowchart TD
    RQ["Merchant request: POST /v1/payments + Idempotency-Key"] --> AU["Authenticate: HMAC canonical string (II.2.2), ts window 300s"]
    AU --> AZ["Authorize: scope write:payments (CR-10); IP allowlist"]
    AZ --> VA["Validate: closed slugs, fiat minor units, chain/asset matrix (CR-21)"]
    VA --> ID["Idempotency store check (II.2.4): replay / conflict / in-flight"]
    ID --> BE["Billing enforcement (04-lld 4.5): billing_suspended / daily_limit_reached / account_suspended (P-02 three-way)"]
    BE --> RR["Rail resolution: asset+chain pinned now, or payer picks at checkout (03-lld 2.1)"]
    RR --> QL["Quote lock via pricing: record never calculator (II.2.6; vendor = GD-59)"]
    RR --> AB["Address bind from pre-derived pool (CR-18/CR-19); signer DeriveAddress only on pool refill (guard d)"]
    QL --> TX["ONE Postgres tx: payments row + events + webhook_outbox (II.3.2)"]
    AB --> TX
    TX --> RS["201: pay_ id, status created or pending, checkout_url"]
    TX --> PV["Parallel verification: financial / security / idempotency checks"]
    PV --> FG["Final gate: PASS or finding"]
```

- **Accept (the paste's mandatory checks, bound to artifacts):** amounts are integer base units, `NUMERIC(78,0)`/JSON strings (charter §2.11); decimals only from `assets` (02-lld §1.2); state written is exactly `created`/`pending` by `api` — the CR-11 writer map; `payments_app_idem_uq` + idempotency-store replay proven by test (DoD 5); quote block persisted `{fiat_amount, crypto_amount, asset_decimals, rate, quote_expires_at}`; merchant isolation (uniform `not_found` anti-enumeration); `expires_in` bounds 600–86400; fee calculation **absent by design** — fees are billed, not deducted (charter §2.12).
- **Verify:** Independent Verifier replays the create with the same key (expects stored response + `Idempotency-Replayed: true`), a mutated body (expects 409 `idempotency_conflict`), and a foreign-app id (expects `not_found`).
- **Fail:** default §0.2; `pricing` staleness beyond ceiling ⇒ fail-fast new quotes, in-flight quotes stay locked (DESIGN I.8) — that is PERMANENT for the request, not UNKNOWN.
- **Gate:** none (sandbox-safe surface); billing-gate changes are RULES.md-governed (Rule 4: money-path services never read billing — 04-lld §4.6).

### 2.5 Graph 05 — blockchain-ingestion (EVM + TRON)

The paste has no TRON lane; TRON is half our chain-family surface (charter §2.2; 01-stack C2). Detection is server-side ranged scanning — **never payer-submitted hashes** (T §6b; 02-lld §2).

```mermaid
flowchart TD
    subgraph EVM["watcher-evm (one per chain)"]
        EC["Cursor scan: finalized <= safe <= last_scanned <= head (02-lld 2.3)"]
        EC --> ET["Token lane: ranged eth_getLogs, topic chunks <= vendor cap (P-04); local membership re-check"]
        EC --> EN["Native lane: full-tx scan while native quote active + balance backstop"]
        EN -. "balance hit, no tx" .-> MM["manual-match queue - heuristics never move money (II.1.2)"]
    end
    subgraph TRON["watcher-tron"]
        TH["Head loop: provisional detection"]
        TS["Solidified loop: per-block TRC-20 logs + native TransferContract; per-tx finality events"]
    end
    ET --> DK["Dedupe keys (frozen 02-lld 2.5): token (chain,tx,log_index); native (chain,tx,'native',to); balance (chain,addr,'balance',epoch)"]
    EN --> DK
    TH --> DK
    TS --> DK
    DK --> CO["Correlate to watch-set (deposit_addresses watch columns; pub/sub deltas + 60s full reconcile)"]
    CO --> OX["Commit chain events + cursor advance in ONE Postgres tx"]
    OX --> Q["chain.events.{chain_id} queues (CR-08) with P-03 job ids"]
    Q --> IV["Independent verification node"]
    EC -- "parent-hash mismatch" --> RG["reorg procedure (graph 06)"]
    EC -- "finalized-hash vendor divergence" --> FZ["FREEZE chain + P1 (RB-02/RB-08)"]
```

- **Accept:** every paste verification item (chain id, receipt, logs, recipient, token contract, decimals, amount, duplicates) maps onto the frozen chain-event schema v1 (02-lld §2.6) + dedupe keys + job ids; EVM emits **no per-tx finality events** — `confirmator` derives depth from `cursor_advanced` (P-04); TRON emits per-tx `transfer_finality_update` at solidification; backfill mode triggers at `head − last_scanned > 3× range_default` with true block refs; crash recovery = resume-from-cursor, replays die on dedupe keys (I-8).
- **Verify:** independent node cross-checks a sample event against the **second** RPC vendor (pool consistency guard, 02-lld §1.3) and against a block explorer as cross-check-not-truth (02-bootstrap §31).
- **Fail:** TRANSIENT = RPC timeout/429 (budget-shaped retry); PERMANENT = malformed log (DLQ attempt 1); UNKNOWN = vendor divergence below finalized ⇒ FREEZE (never auto-heal), stray/wrong-asset ⇒ never auto-credited, ops runbook.
- **Gate:** none in steady state; the freeze path exits only via the two-human runbook (paste §53 "G8 Emergency Financial Operation" class).

### 2.6 Graph 06 — confirmation-finality (incl. `sweeps.finality` consumption and the `settled` write)

The paste's graph ends at CONFIRMED. Ours cannot: per CR-11/P-01, `confirmator` is also the **sole writer of `settled`**, so this graph owns both ends of finality — deposit finality in, sweep finality out. **Ownership ruling (senior review 2026-10-05):** on `sweeps.finality` this graph owns **only** the `settled` transition on `status: "final"`. On `status: "failed"` it takes **no action** — no payment transition, nothing posts, the payment stays pre-settled — because the retry / `sw_failed_operator` / RB-03 mechanics belong to **graph 11 alone** (02-lld §6; P-01's "confirmator routes to the §6 path" reads as *defers to the path graph 11 owns*, never *executes it*). No second handler is ever instantiated for a failed sweep.

```mermaid
flowchart TD
    CE["Consume chain.events.{chain} + cursor_advanced ticks"] --> PE["Policy evaluation per chain (II.1.3 table): provisional basis -> confirming (n/N); FINAL basis only -> confirmed"]
    PE --> VT["Value-tier escalation >= $50k: finalized(+32) per chain_policy (P-07)"]
    PE --> AMT["Amount policy (CR-16): under 50bps / over max(100bps, dust_floor); multi-tx accumulation to expires_at + 15min"]
    AMT -- "below at expiry" --> UP["underpaid -> resolution sub-flow (graph 10)"]
    AMT -- "above tolerance" --> OP["overpaid -> full amount continues; surplus recorded"]
    PE -- "reorg_detected" --> RV["Revert frontier: detected->pending, confirming->detected or pending ONLY; tombstone + re-credit under new keys; ledger R9 compensation"]
    VT --> CF["confirmed (irreversible by construction, I-3)"]
    OP --> CF
    CF --> SJ["Create sweep job swp:{sweep_id} (graph 11); TRON enters energy_provisioning"]
    CF -.-> XP["phase-2 xpub tier: short-circuit confirmed -> settled, no sweep leg (I-1 exempt, II.1.4)"]
    style XP stroke-dasharray: 5 5
    SF["Consume sweeps.finality (P-01): status final or failed, plus the gas_cost DTO"] --> ST{"status?"}
    ST -- "final" --> SETTLE["ONE Postgres tx: payment->settled + events/webhook_outbox (payment.completed) + postings R2/R2b/R3a/R3b; metering Lua post-commit"]
    ST -- "failed" --> RT["no action here: payment stays pre-settled; retry / sw_failed_operator mechanics owned by graph 11 (02-lld 6)"]
    SETTLE --> IV["Independent verify"]
```

- **Accept:** no payment reaches `confirmed` off the FINAL per-chain basis (charter §2.8; DESIGN II.1.3 table); **no state ≥ `confirmed` ever reverts** (I-3) — the only legal reverts are the two listed edges (02-lld §4.4); `settled` written only here, in one transaction with `payment.completed`, ledger postings, and `settled_at` (CR-11/P-01; metering point 04-lld §4.2); the status↔event table (DESIGN II.2.3) is reproduced verbatim — `confirming`/`energy_provisioning`/`sweeping` emit no webhooks; reorg drill passes = DoD 3.
- **Verify:** Independent Verifier (the paste §8 blockchain-verifier node, kept): re-fetches receipt/status/depth for a sampled confirmed payment from the second vendor; REFUTED on any invariant mismatch. State-machine property tests (III.4 L1) are the deterministic layer: every charter transition legal/illegal case + CAS idempotency under double delivery.
- **Fail:** UNKNOWN finality (tag unsupported, vendor disagreement) holds state + alerts (02-bootstrap §39); catastrophic fork below finalized ⇒ freeze + P1.
- **Gate:** none per-payment (by design — see §4 note on paste rule 24); chain un-freeze is two-human (RB-02).

### 2.7 Graph 07 — webhook

- **Flow:** State transition commits → `events` row (envelope frozen at creation) + `webhook_outbox` rows per matching endpoint, **same Postgres tx** (II.3.2) → dispatcher claims `FOR UPDATE SKIP LOCKED` → BullMQ `webhooks.deliver` (accelerator only — Redis loss loses no webhooks) → POST stored bytes, 10 s timeout, HTTPS-only, 3xx = failure, SSRF guard (DNS resolve + private/metadata reject + IP pinning) → 2xx ⇒ delivered; else ladder 1m/5m/30m/2h/6h/24h + jitter → daily tail → dead-letter ≈3 d (90 d retention, CR-15) → dashboard redelivery (byte-identical envelope, fresh timestamp/signature).
- **Accept (paste §20 requirements, satisfied by pinned artifacts):** signature = HMAC-SHA256 over raw body, per-endpoint `whsec_`, headers `Webhook-Id` (= the `evt_` ULID, stable across retries — CR-02) / `Webhook-Timestamp` / `Webhook-Signature: v1=<hex>` (space-separated dual values in rotation — CR-13); ±5 min tolerance; consumer dedupe on `Webhook-Id`; **retries cannot cause duplicate financial effects** because webhooks carry no money — the ledger posts in the settlement tx, not on delivery (CR-09/P-01); **no ordering promise** (CR-14); no auto-disable at MVP, alert at 24 h streaks (GD-38). The DESIGN II.3.4 computed example is the **golden vector** — it must verify from Node and PHP in CI (DoD 6).
- **Verify:** harness consumer (S6) verifies signatures, checks timestamps, dedupes; SSRF guard proven in tests against RFC1918/metadata/redirects (DoD 6).
- **Fail:** per-endpoint only; a failing endpoint never blocks siblings of the same event.
- **Gate:** none; endpoint secrets are step-up surfaces (graph 13 / II.5.4 list).

### 2.8 Graph 08 — ledger

- **Flow:** Financial event → posting-rule resolution — **R1–R9 are the only ways money appears** (DESIGN II.4.5) → account resolution against the chart of accounts (II.4.4: `ar.fees:{mer}`, `rev.gas_recovery`, `gas_wallet:{chain}`, …) → debit/credit legs under one `txn_group_id` → transactional write **inside the same tx as the trigger** → (double-entry check ∥ invariant check ∥ duplicate check ∥ authorization check) → ledger verification.
- **Accept:** per-group per-unit Σdebits = Σcredits enforced by the `DEFERRABLE INITIALLY DEFERRED` COMMIT trigger — an unbalanced commit **dies in test** (DoD 8); append-only enforced by REVOKE + trigger; corrections are R9 reversals under a new `txn_group_id`, never UPDATEs (02-bootstrap §3); idempotent via the partial unique index `(event_type, source_id, account_id, direction)` — redelivered jobs no-op; **derived balances only, no `balance` column exists anywhere** (vs Cryptrum's scalar, T §7); R8 manual adjustments are maker-checker postings referencing audit rows.
- **Verify:** posting-rules test class (III.4 L1) runs every R-rule against the trigger; Independent Verifier recomputes a sampled day's balances from entries and compares with the API's `GET /v1/balances`.
- **Fail:** a trigger rejection is PERMANENT (a bug, never retried into place); a missing posting surfaces as reconciliation (c) drift — graph 09, not a hotfix UPDATE.
- **Gate:** R8 adjustments = staff dual control (initiator ≠ approver, 05-lld §6.4) — paste §53 "G8" class.

### 2.9 Graph 09 — reconciliation

The §52 independence principle made mechanical — see §5 for the full statement.

```mermaid
flowchart TD
    ST["Daily run inside billing.rollup + scheduled chain-side checks"] --> SRC1["Internal truth: Postgres (payments, ledger_entries, usage_rollups)"]
    ST --> SRC2["Chain truth: RPC pool DIRECT reads (balances, receipts) - NOT the chain.events pipeline"]
    ST --> SRC3["Projections: Redis meters (rebuildable, never authoritative)"]
    SRC1 --> CMP["Comparison engine: queries (a)-(d) (04-lld 3.5)"]
    SRC2 --> CMP
    SRC3 --> CMP
    CMP --> QA2["(a) AR balances vs dashboard figures"]
    CMP --> QB["(b) gas_wallet:{chain} ledger vs on-chain balance +/- in-flight"]
    CMP --> QC["(c) exactly one R2 overage entry per over-N settled payment"]
    CMP --> QD["(d) usage_rollups vs payments recount"]
    QA2 --> CLS{"classify"}
    QB --> CLS
    QC --> CLS
    QD --> CLS
    CLS -- "MATCH" --> OK["zero-drift day recorded (14 consecutive gate GA, DoD 8)"]
    CLS -- "MISMATCH" --> INV["graph 26 investigation; classes: MISSING_INTERNAL / MISSING_ONCHAIN / AMOUNT / ASSET / CHAIN / RECIPIENT / STATE / DUPLICATE"]
    CLS -- "UNKNOWN" --> INV
    INV --> HG["HUMAN GATE: corrective action only as R8/R9 postings via dual control - never rewrite history"]
```

- **Accept:** non-zero drift on any of (a)–(d) alerts (04-lld §3.5); hourly rollups recompute whole days idempotently; Redis counters rebuild from Postgres (Postgres always wins, DESIGN II.4.6); chain-side backstops live: `GET /v1/events` serves the merchant-facing reconciliation surface (II.2.3), watcher cursors + targeted backfill close detection gaps, manual-match queue holds orphans; the paste's mismatch classes map 1:1 (RECIPIENT_MISMATCH additionally pages — it implies a signer-guard breach, I-2).
- **Verify:** the reconciliation job *is* the verifier for the money system; its own verification is the drill: Redis flush + requeue sweep ≤10 min and RDS failover with no-double-sweep (III.4 L3; DoD 15).
- **Fail:** UNKNOWN ⇒ graph 26 with evidence bundle; **never automatically rewrite historical records** (paste §22 kept; enforcement is structural — append-only + REVOKE).
- **Gate:** every corrective posting = staff dual control (paste §53 "G8" class).

### 2.10 Graph 10 — refund-MVP (overpaid/underpaid resolution + single-send payout)

The paste's refund graph assumed a pull-refund rail and refund states. We have neither: **no refund state machine exists** (02-bootstrap §1; charter §2.7 verbatim states). MVP "refund" = three lanes:

- **Flow (lane A — overpaid surplus return):** `overpaid` payment settles **in full** (graph 06) → surplus recorded in `overpayment{amount_surplus, refund_address}` → payer optionally leaves a refund address at checkout (03-lld §2.1/§5.4) → merchant (role ≥ finance, RBAC row 4) initiates a **single-send payout** via the `payout` service's MVP lane → `signer.SignPayout` under guard (c): destination = pre-registered address-book entry or `approval_ref` to a step-up/maker-checker row, amount ≤ approval (DESIGN II.1.7) → payout machine `created → approved → queued → signed → broadcast → confirming → confirmed | failed` → `payout.*` webhooks → ledger + reconciliation.
  **Flow (lane B — underpaid resolution):** `POST /v1/payments/{id}/resolve` with `accept_partial` (proceed to sweep what arrived) | `write_off` (→ `failed`, `failure_reason: "underpaid_written_off"`); unresolved auto-resolves 24 h after expiry per app policy, default `accept_partial` (03-lld §2.1).
  **Flow (lane C — principal refunds):** manual and out-of-band, documented (Woo `process_refund()` returns an explanatory `WP_Error`, 03-lld §8.5; DESIGN II.6.1) — the gateway holds no payer funds post-sweep (charter §2.1).
- **Accept:** refund cannot occur twice — per-item `client_reference` + signer idempotency (`X-Idempotency-Key`; replayed sign returns byte-identical bytes, DoD 5); resolving a non-branch state ⇒ `state_conflict`; lane A never pays from custody funds in flight — the surplus was swept and is returned as a payout, a distinct money movement; payout approval is **dashboard-only, never an API scope** (II.5.5).
- **Verify:** Independent Verifier confirms the payout destination lineage (address-book/approval row), the amount ≤ surplus, and exactly one ledger group for the return.
- **Fail:** a payer's sending address is **not** assumed a safe return address (DESIGN II.6.1) — missing refund address is a parked item, not a guess.
- **Gate:** step-up on initiation (II.5.4 list); maker-checker where the merchant enables it; **full refund workflow + batch lane = phase-2** (adds a caller, not an interface — the `SignPayout` op is frozen now, DESIGN II.1.7 note 7).

### 2.11 Graph 11 — SWEEP (recast of the paste's "settlement" graph)

The paste's graph is a batch pipeline: settlement window → eligible payments → merchant balance → fee deduction → batch → human gate → broadcast. **Every one of those premises is false here** (charter §2.1/§2.12): settlement is per-payment Option-B direct sweep (deposit address → merchant payout binding, one hop), there is no settlement window-as-batch (ETH "batching" is *scheduling* only, GD-12), no merchant payment balance exists anywhere, and fees are billed, never deducted. The paste's "never execute settlement twice" maps to our idempotency stack: CAS on `sweeps.state` + unique job per payment (H-6) + sign idempotency `sweep_id:leg:attempt` + partial-unique ledger postings + sole-`settled`-writer (I-8/I-9; CR-11). **Failed-sweep ownership (senior ruling 2026-10-05):** this graph is the **sole owner** of failed-sweep handling — attempt caps, bump/rebuild, `sw_failed_operator` parking, RB-03 operator retry (02-lld §6); the `sweeps.finality` `"failed"` message leaves graph 06 with nothing to do (payment stays pre-settled) and never spawns a second handler.

```mermaid
flowchart TD
    CJ["Job created at confirmed (EVM) / energy_provisioning (TRON); BullMQ id swp:{sweep_id} (P-03); destination SNAPSHOT taken"] --> EL["sw_eligible"]
    EL -- "below min-sweep / ETH batching window (II.1.5 table)" --> DF["sw_deferred (payment stays confirmed; dwell clock runs; max 24h - SLO outranks gas thrift)"]
    DF --> EL
    EL --> FK{"funding fork"}
    FK -- "TRON: pool has energy" --> ED["DelegateResource JIT at estEnergy x1.3; 120s timeout -> burn fallback"]
    FK -- "EVM token / TRON fallback" --> GT["SignGasTopup (guard b: to = OUR deposit address only, I-5)"]
    FK -- "native sufficient" --> SS["SignSweep"]
    ED --> SS
    GT --> GC["top-up broadcast + provisional confirm; stuck -> bump x1.25, <=3"]
    GC --> SS
    SS --> POL["signer guard (a): from re-derives; live binding == snapshot == to; amount <= confirmed deposit; state in (confirmed, energy_provisioning, sweeping); REFUSAL PAGES"]
    POL --> BC["broadcast collect tx"]
    BC --> SC["sw_sweep_confirming: sweeper polls getTxStatus itself (watchers never watch payout addresses)"]
    SC -- "EVM stuck" --> BP["bump same nonce x1.25 <=3"] --> BC
    SC -- "TRON expired" --> RB["rebuild raw_data, fresh ref block"] --> SS
    SC -- "final (policy basis)" --> SWPT["sw_swept -> emit sweeps.finality (status final + gas_cost DTO) -> graph 06 settles"]
    SWPT --> UD["TRON: undelegate energy"]
    BC -- "5 attempts exhausted" --> FO["sw_failed_operator: funds parked on platform deposit address; ops queue RB-03 - never auto-abandon"]
```

- **Accept:** destination invariant I-2 (signer refuses any sweep whose `to` ≠ live registered `payout_destinations` binding — even from an authenticated, compromised `sweeper`; red-team attempt fails and pages = DoD 4); gas fronted from operator wallets and re-billed at cost **at execution** via the `gas_cost` DTO (CR-09; I-12 — re-billed ≤ spent); no double effect: replayed `SignSweep` returns identical bytes without burning a nonce (I-6; DoD 5); dwell SLO instrumented `confirmed → settled` per chain (`sweep_dwell_seconds` — NFR-5 table per CR-01; 30 clean alpha days = DoD 2); suspension never blocks sweeps (Rule 4 — `sweeper` has no billing reads; DoD 9); xpub tier (phase-2, dashed) short-circuits `confirmed → settled` with no sweep leg (I-1 exemption).
- **Verify:** Independent Verifier checks a sampled sweep end-to-end: signer audit row (approved, hash-chained, I-11) ↔ broadcast tx ↔ `sweeps.finality` payload ↔ settlement postings; signer policy-guard **table tests incl. the seven refusal codes** (P-06) are the deterministic layer.
- **Fail:** `sw_failed_operator` is UNKNOWN-class parking, not failure-terminal (funds sit on a platform-controlled address); gas-float dust ⇒ sweeps park, payments stay `confirmed` — degraded but safe (II.1.6).
- **Gate:** **no per-sweep human gate — deliberately.** The paste's rule 24 ("settlement broadcasting requires explicit human-controlled policy") is satisfied by the *policy*, not per-tx clicks: signer allow-listed ops + guard (a) + the destination lifecycle (step-up, 24 h cooldown, undo, first-use notice — II.5.4) are the human-controlled policy; humans gate the policy's inputs, the machine executes within it. Human gates remain at: alpha (GD-56 + counsel GD-01 partial), RB-03 operator retry, chain un-freeze.

### 2.12 Graph 12 — merchant-onboarding

- **Flow (05-lld §3.1 order, kept verbatim):** registration → email verify → ToS/Privacy/AUP versioned acceptance (`tos_acceptances`; signup refuses to deploy without published docs — II.5.1) → mandatory TOTP enrollment (locally rendered QR; 10 hashed recovery codes) → **sandbox unlocked immediately** (`pk_test_` before KYB) → KYB via IDV vendor (GD-03; statuses `pending/approved/rejected/needs-info`; vendor webhook signature-verified) → **live keys hard-gated server-side on `kyb = approved`** → webhook endpoint config → rate-limit profile (per-key defaults II.2.2) → plan selection → activation.
- **Accept:** `pk_live_` issuance impossible pre-approval **including via staff paths** (server-side test; overrides are dual-control KYB status changes) = DoD 10; merchant isolation verified at every data-access boundary (paste §25 kept): anti-enumeration `not_found`, hard live/test partition, RBAC deny-by-default across the 24-row matrix (DoD 12).
- **Verify:** Independent Verifier attempts live-key issuance for an unapproved merchant through API, dashboard, and an `admin` staff path — all three must fail closed.
- **Gate:** KYB approval is the vendor+ops human decision; staff overrides = dual control (paste §53 "G7" class).

### 2.13 Graph 13 — api-key-security

- **Flow:** key design (pinned: `pk_`/`sk_` pair, HMAC request signing II.2.2) → secret generation (32 random bytes base64url, displayed once) → storage (envelope-encrypted `secret_enc` + `dek_id` — **not a hash**, verification needs the raw secret, CR-03) → scopes (`read / write:payouts / write:payments / admin` — CR-10; immutable after creation) → rotation (24 h dual-validity window) → revocation (immediate; 60 s cache ceiling with `key.revoked` pub/sub, II.4.8) → audit (`keys.*` taxonomy) → security verification.
- **Accept (the paste's test list, runnable):** wrong merchant ⇒ `not_found`; revoked ⇒ `authentication_error` within the 60 s documented lag; expired timestamp ⇒ `timestamp_out_of_range`; wrong scope ⇒ `permission_denied` + `required_scope`; stolen-key blast radius bounded structurally — **no scope reaches payout destinations, team, KYB, exports, or org security** (II.5.5); brute force ⇒ per-key token bucket + per-IP auth throttles; replay ⇒ ±300 s window + required `Idempotency-Key` (nonce cache = GD-39). The II.2.2 worked examples are CI golden vectors (DoD 6-class).
- **Verify:** `/security-review` + a key-abuse test sweep across the scope×endpoint matrix.
- **Gate:** key creation/reveal are step-up surfaces (II.5.4).

### 2.14 Graph 14 — treasury-ops (recast of the paste's "wallet/withdrawal" graph)

The paste's graph is a *merchant/platform withdrawal* pipeline. We have **no merchant withdrawals** (merchants are paid by sweep, charter §2.1) and — CR-17 — **no gas-wallet withdrawal op exists at MVP** (signer guard (b) restricts gas wallets to platform deposit addresses or self/stake ops, I-5; the stricter posture shrinks the threat model: operator float is not externally drainable through the signing plane even by compromised staff flows). What remains is operator treasury:

- **Flow:** treasury need (gas float low / energy pool sizing) → float math check (`float(chain) = sweeps/day × avg_gas × 2.0 × 3d`, II.1.6; runway alerts <1.5 d warn, <0.5 d page) → **dual-control action request** (`dual_control_requests`: `{action, params_hash, ttl 24h}`, initiator ≠ approver server-enforced, approver step-up, executor validates hash — 05-lld §6.4) → execution lane: (a) cold-custody → gas-wallet funding = manual transfer per RB-05 + R4 posting; (b) TRON stake/unstake = `SignGasTopup(kind: tron_stake|tron_unstake)` restricted to self-ops + treasury `approval_ref`; (c) energy delegation sizing (GD-20) → ledger postings (R4; `gas_wallet:{chain}` mirror accounts) → reconciliation (b) closes the loop vs on-chain balance.
- **Accept:** I-5 holds on every gas-wallet outflow; every treasury action has an `admin.*` audit row referencing the signer `aud_` id (II.5.7); no "receive" or withdrawal signer op exists (frozen API surface II.1.7); phase-2 `treasury_withdrawal` kind is a registered future decision (GD-17), not an implicit capability.
- **Verify:** Independent Verifier diffs signer audit ↔ dual-control rows ↔ R4 postings ↔ reconciliation (b) for the period.
- **Fail:** stuck undelegations strand capacity, not funds (II.1.6) — SEV2, not money-risk.
- **Gate:** every action dual-control (paste §53 "G8" class); production keys never reach agents (01-stack A.3-R1–R3).

### 2.15 Graph 17 — application-security-audit

- **Flow:** fan-out keyed to **our ranked assets A1–A12** (05-lld §1) rather than the paste's flat list: authn/authz/IDOR → A5/A7 + RBAC matrix; injection/XSS/CSRF → session contract + CSP pins (02-bootstrap §37); SSRF/webhook attacks → A6 + II.3.3 egress rules; replay/rate limiting → II.2.2 + 02-bootstrap §29; secret leakage → bundle scan + redaction deny-list; merchant isolation/privilege escalation → RBAC + anti-enumeration; wallet security → A1–A3 (signer invariants); admin security → A9 (dual control, view-as); dependency/CI-CD supply chain → 05-lld §2.4 gates; **AI tool permissions → 02-bootstrap §14/§15 + 01-stack A.3 R1–R8** (prompt injection, malicious MCP, agent permission abuse — the paste's lane, strengthened). Then: findings merge → dedupe → severity → **Independent Refuter per high/critical finding** → fix → retest → report.
- **Accept:** every finding carries evidence (paste §29 rule kept); every mitigation names its design citation or GD item — none invented ad hoc (02-bootstrap §14); the external pen test (booked Q2, run Q3) consumes this graph's report; sev-high+ remediated = DoD 19.
- **Verify:** Adversarial Refuter attempts to falsify each high finding; `/security-review` is the continuous lane, this graph is the periodic deep audit (they do not replace each other — 01-stack A.1).
- **Gate:** findings touching signer policy, posting rules, or destination lifecycle require the paired-review rule (DESIGN III.5 "shared, explicitly paired").

### 2.16 Graph 18 — incident-response

- **Flow:** incident → severity per the SEV1/2/3 ladder (II.5.8 alert table) → impact analysis (money-path? chain-scoped? merchant-facing?) → containment via the matching runbook (RB-01 vendor failover · RB-02 reorg beyond policy · RB-03 stuck sweeps/gas spike · RB-04 signer fail-closed · RB-05 gas depletion · RB-06 energy exhaustion · RB-07 webhook outage · RB-08 key compromise · RB-09 PG failover · RB-10 comms) → (ledger ∥ blockchain ∥ API ∥ security analysis) → root cause → containment verification → recovery plan → **HUMAN GATE** → recovery → reconciliation run (graph 09 full pass before close) → postmortem ≤5 business days (RB-10) → preventive actions as GD rows/PRs.
- **Accept:** never delete evidence (paste §31 kept; audit/`signing_audit` are append-only + WORM-anchored, A10); status page first post ≤15 min from SEV1, settlement incidents name the chain (RB-10); SEV1 game day passed = DoD 14.
- **Verify:** containment verification is its own node (paste kept); post-recovery reconciliation must be zero-drift before CLOSE.
- **Fail:** UNKNOWN financial outcomes within the incident route to graph 26, never to assumption.
- **Gate:** recovery execution human-approved (paste §53 "G8"); key-compromise path (RB-08: freeze sweeper/payout, rotate to new plane, priority-sweep) is leadership-gated.

### 2.17 Graph 19 — database-migration

- **Flow:** migration scope → schema analysis against the frozen 53-table registry (04-lld §0; names verbatim, no re-normalizing — 02-bootstrap §26) → data impact (money tables? append-only tables?) → backward compatibility (**expand/contract**; CHECK changes `NOT VALID → VALIDATE`; forward-only in shared envs — DESIGN II.4.9) → migration plan (node-pg-migrate, raw SQL) → test DB run → rollback test (expand-phase reversibility) → performance review (partitioned `chain_txs`; hot-state partial indexes) → human review via CODEOWNERS (migrations are a named-reviewer path, 02-bootstrap §34) → staging (sandbox env) → **human approval** → production → post-migration verification (reconciliations (a)–(d) + app health).
- **Accept:** append-only enforcement survives (REVOKE + trigger intact post-migration — tested); typed-prefix CHECKs + state CHECKs against charter vocabulary regenerate, never drift; zero-downtime proven on staging.
- **Verify:** post-migration reconciliation pass + the III.4 L1 suite green on the migrated schema.
- **Gate:** production apply = human approval (paste §53 "G7" class); agent-authored migrations always human-reviewed (02-bootstrap §15.4).

### 2.18 Graph 22 — checkout-e2e

- **Flow (two lanes, split per 01-stack open item 7):** **S7 Playwright lane (UI truth):** merchant login → create payment → open checkout `pay.<domain>/p/{id}` → payer picks rail → quote lock + address bind → **payment arrival via `POST /v1/test/payments/{id}/simulate`** (P-11; Playwright never drives a wallet) → SSE pushes `detected → confirming (n/N) → "Confirmed — finishing up" → settled` → webhook received by harness → merchant dashboard shows settled → backend state asserted last. **S6 testnet-harness lane (chain truth):** same lifecycle with real faucet txs on the 7 testnets, incl. TRON `energy_provisioning`, delegation, forced burn-fallback (III.4 L2).
- **Accept (paste §35 negative paths, mapped):** expired, underpaid (top-up UX on same address), overpaid (success-with-notice + refund-address capture), wrong token/stray asset (never auto-credited — watcher assertion, not a UI path), wrong chain (EVM plane watched across all chains ⇒ observable, exception queue), failed tx, slow confirmation (`confirming (n/N)` honest), duplicate event (consumer dedupe), webhook failure (ladder → DLQ → redelivery). **The UI never asserts success before backend confirmation** (paste §35 rule = 02-bootstrap §37 pins, verbatim): "payment seen" ≠ paid; a single "Confirmed — finishing up" covers `confirmed/energy_provisioning/sweeping`; payer projection whitelist holds (no `metadata`/`app_id`/ledger data); QR rendered locally; zero bundle secrets (CI).
  *Note:* the paste's "wrong recipient" path is unreachable by construction at checkout — the deposit address is server-derived and server-rendered; it survives as the signer-side red-team assertion (DoD 4) instead. **Senior ruling (open item 7):** one cheap UI-tamper tripwire joins the S7 scenario list all the same — Playwright decodes the rendered QR and asserts payload == the address text shown == the address the API returned (catches the bundle/DOM-compromise class the CSP pins exist to prevent); local-QR + CSP (02-bootstrap §37) remain the primary control.
- **Verify:** backend-truth check closes every Playwright scenario (paste §64: browser evidence → backend truth → PASS/FAIL); Lighthouse a11y ≥95 in CI.
- **Gate:** none; sandbox parity suite green is DoD 7.

### 2.19 Graph 26 — reconciliation-investigation

- **Flow:** mismatch (from graph 09, the manual-match queue, a DLQ, or a merchant report via `GET /v1/events` diff) → classify (the §2.9 classes) → internal evidence (payment row, `chain_txs`, ledger group, idempotency records) → blockchain evidence (**direct RPC receipt/log fetch via the pool — second vendor mandatory**; explorer as cross-check only, 02-bootstrap §31) → logs/trace (one trace per payment life, II.5.8) → webhook evidence (`webhook_deliveries`) → timeline reconstruction → root cause → candidate fix → financial-impact statement → Independent Verification → **human approval** → corrective action (R8/R9 postings via dual control; manual-match credit attach with full audit — heuristics never move money, II.1.3) → re-run graph 09 → close.
- **Accept:** every correction is a compensating entry (no history rewrite); the manual-match flow's human attach is audited; recurring root causes mint GD rows or graphs-28/29 drift findings.
- **Verify:** Independent Verifier re-derives the timeline from raw evidence before the human gate.
- **Gate:** corrective action human-approved + dual-control posted (paste §53 "G8" class).

### 2.20 Graph 27 — code-review

- **Flow:** changed files → diff analysis → built-ins first: `/code-review` + `/security-review` (01-stack A.1 — no marketplace double-install) → parallel lanes on risk-tagged diffs only (paste §57 cost rule): correctness ∥ security ∥ **payment invariants (B.5 step 17: charter §2.7 transition legality, R1–R9, I-1…I-12, idempotency II.2.4, webhook contract II.3.1)** ∥ blockchain (dedupe keys, cursor semantics, finality bases) ∥ database (append-only, expand/contract) ∥ API (spec-first, closed catalogs P-02) ∥ testing (III.4 L1 class coverage) ∥ observability (redaction deny-list, trace propagation) → dedupe → severity (financial/security above cosmetic — paste §40 kept) → Independent Verification on highs → fixes → re-review.
- **Accept:** CODEOWNERS satisfied on signer/migrations/ledger paths (02-bootstrap §34); no gate weakened by an agent (A.3-R4); pre-PR checklist (tests, diff, lockfile, migrations, authz, financial logic) complete.
- **Verify:** the re-review is the verification node; REFUTED findings documented, not dropped.
- **Gate:** four-eyes on signer policy, posting rules, destination lifecycle (DESIGN III.5).

### 2.21 Graph 20 — dependency-update (compact)

Update intent → release+security research (changelog, advisories) → compatibility check → lockfile-diff review (02-bootstrap §34) → full CI incl. 05-lld §2.4 gates (pnpm audit + Socket-class, secret/bundle scan) → `/code-review`. **High-risk classes get graph-27 treatment:** crypto, signing, auth, database, networking libs — plus ours: **viem, TronWeb, BullMQ, node-pg-migrate** (charter §2.4 pins; a pinned-SDK major bump is an intake item, not a routine update). Renovate automates the long tail (01-stack A.1). Verify: CI gates are the verifier. Fail: PERMANENT on gate red — never merged "to unblock".

### 2.22 Graph 21 — performance (compact)

Only against a named NFR (paste §34 kept): goal (NFR-1 10k payments/day sustained, NFR-2 20 rps burst at the H-1 latency floors) → baseline → load model → **k6 run against the production-shaped stage env** (01-stack A.1; DoD 21) → bottleneck analysis (API/queue/RPC/DB/webhook latencies + `watcher_lag_blocks`, II.5.8 metric names) → optimize → retest → acceptance vs the SLO table. Verify: the k6 report is the evidence; `/code-review` on any optimization diff. Gate: none; DoD 21 consumes the final pre-GA run.

### 2.23 Graph 24+25 — production-deployment + post-deploy verify (merged, compact)

Release approved (S10: DoD-25 + GD-01/GD-56 sign-offs) → readiness: backup/PITR verified, migration strategy staged, secrets/config via Secrets Manager, monitors + rollback armed → GH Actions OIDC → ECS Fargate canary (charter §2.14) → health checks → smoke: API, checkout, webhook path, detection per chain → metrics/logs/traces green → **reconciliation pass (a)–(d)** → release report. **Deployment success does not imply financial-path correctness** (paste §37 kept — the reconciliation pass is the financial smoke). Critical anomaly ⇒ graph 18. Gate: production approval = operator (S10/S11); rollback rehearsed. Verify: post-deploy monitors + the reconciliation pass are the verifier.

### 2.24 Graphs 28 + 29 — architecture & documentation drift (compact)

**28:** compare code/infra/DB/chain config against the **vendored design package** (docs/design/, authoritative until explicit supersession — 02-bootstrap §19/§41) + ADRs → classify ALIGNED / DRIFT / RISK / UNDOCUMENTED-DECISION → undocumented decisions mint GD rows + ADRs (02-bootstrap §40) → fix or supersede, never silently diverge. **29:** compare CLAUDE.md, RULES.md, the §19 docs tree, and `.claude/workflows/*` against implementation → ALIGNED / STALE / MISSING / CONTRADICTORY / UNVERIFIED → contradictions with the design package escalate (the package wins until a supersession header says otherwise); the retired-literal grep (02-bootstrap §42 P1) is the mechanical check. Cadence: quarterly + before GA. Verify: Grounded-Audit pattern — every claim cites file+section; no claim without a citation.

---

## 3. Dormant graphs 15/16 — smart-contract development & audit

**Status: DORMANT, kept in the catalog by name only.** Gateway's MVP deploys **no smart contracts**: checkout links to third-party wallets via standard URI schemes/QR; CREATE2 forwarder aggregation was evaluated and rejected for MVP (charter §2.1; GD-12; DESIGN I.1); the phase-2 xpub tier is watch-only. Accordingly the whole contract tool lane (OpenZeppelin, Foundry, Slither, Trail of Bits contract skills) is `defer-phase-2` (01-stack A.2-C1) and `.claude/rules/smart-contracts.md` is omitted (02-bootstrap §22).

**Activation condition (one paragraph, binding):** if contracts ever enter scope — realistically only a GD-12 forwarder revisit with fee data — reactivation is a new ADR referencing GD-12 (02-bootstrap §32), which wholesale reactivates: the paste's graphs 15 and 16 as written (design → OpenZeppelin → implementation → unit/fuzz/invariant tests → Slither → Trail of Bits → differential + gas analysis → independent security review; audit fan-out with Independent Refuters), the dormant §32 rules, the contract tool rows in 01-stack A.1, the dormant agent-registry roles (§4), and — non-negotiable — **mandatory external human security review before any mainnet deployment; Claude review alone never qualifies a contract as production-safe** (02-bootstrap §32; paste §28's no-autonomous-mainnet rule, which also restates paste §53 "G4").

---

## 4. §46 — AGENT_ROLES registry, adapted

The paste's 30 narrow roles presume a large org. Ours is **roles-as-hats over 2 engineers + operator** (01-stack B.4; DESIGN III.5): a hat = a design-doc ownership domain, worn by whichever engineer (or Claude role agent) executes the node. The orchestrator spawns role agents per graph node; the hat column below tells each agent which documents it owns and which frozen interfaces it may touch. One primary responsibility each (paste §46 rule kept). This table seeds `docs/AGENT_ROLES.md` (see Open item 5 on its §19 placement).

| Paste role | Our hat | When active | Notes (primary responsibility) |
|---|---|---|---|
| Product Analyst | operator (+ A support) | Graph 01; S1 intake | Scope authority; charter §1 owner. Operator decides, agents prepare evidence. |
| Requirements Analyst | A (HLD, 01-hld) | Graph 01 | FR/NFR phrasing per DESIGN I.2–I.3; GD-row drafting. |
| Principal Architect | A (HLD) | Graphs 02, 28; S1 | Architecture coherence vs the vendored package; ADR author. |
| Backend Architect | A, with C/D for surfaces | Graph 02 (options analysis) | Folded into A — no separate backend-architecture domain exists outside the LLDs. |
| API Designer | C (API, 03-lld) | Graphs 04, 07, 13, 22; S2 API lane | Spec-first OpenAPI (II.2.1); error catalog closed at 20 (P-02); webhook contract. |
| Database Architect | D (data-billing, 04-lld) | Graphs 08, 19 | 53-table registry, DDL, partitioning; table names are D's (charter §5.4). |
| Blockchain Architect | B (chain, 02-lld) | Graphs 05, 06, 11, 14; S2 chain lane | Chain-adapter, chain-event schema, signer API, nonce contract (frozen interfaces). |
| EVM Specialist | B — EVM lane | Graphs 05/06/11 on EVM chains; S6 EVM lane | viem + GD-05 vendor pair; Alchemy MCP = dev investigation only (01-stack A.1). |
| BNB Chain Specialist | **folded into the EVM lane** | — | BSC is a ChainKey, not a discipline: same adapter, same watcher code, 15-block/fast-finality policy row (II.1.3). BNB Chain MCP adopts at Q1 as an EVM-lane tool, not a role (A.1). |
| **TRON Specialist (ADDED — missing from the paste)** | B — TRON lane | Graphs 05/06/11 TRON paths; S6 TRON lane | **The paste's chain roles are EVM/BNB-only while TRON is half our chain-family surface** (charter §2.2/§2.3/§2.7; 01-stack C2): TronWeb 6, solidified cursors, TVM↔base58, `energy_provisioning`, delegation/burn-fallback, rebuild-not-bump. Flagged as a paste gap. |
| Smart Contract Engineer | **dormant** | Only on §3 activation | No `.sol` files exist (GD-12). |
| Payment Domain Specialist | all five hats jointly — **the design package is the domain authority, not a person or plugin** | Graphs 03, 04, 06, 10 | Every paste keyword has a pinned owner section (01-stack Part C PMAP); crypto-payments skill is subordinate-or-reject (C5). |
| Ledger Specialist | D | Graph 08; S2 DB lane | R1–R9 + balanced-group trigger + derived-balances-only. |
| Reconciliation Specialist | D (+ B for chain reads) | Graphs 09, 26 | Queries (a)–(d); independence mechanism (§5). |
| Webhook Specialist | C | Graph 07 | Outbox + ladder + golden signature vectors; `Webhook-Id` = `evt_` (CR-02). |
| Security Engineer | E (security-ops, 05-lld) | Graphs 13, 17; S3/S4 gates | CI gate set §2.4; threat model upkeep. |
| Threat Modeler | E | Graph 17; per-feature extension | STRIDE per asset A1–A12 + AI-plane rows (02-bootstrap §14) — extended, never re-created. |
| Smart Contract Security Reviewer | **dormant** | Only on §3 activation | — |
| TypeScript Reviewer | engineering loop (any hat) | S2 type-review stage | tsc + generated OpenAPI types in sync (II.2.1); `/code-review` built-in carries it. |
| Database Reviewer | D + CODEOWNERS second reviewer | Graphs 19, 27 | Migrations/ledger paths get a named human reviewer (02-bootstrap §34). |
| Test Engineer | QA (rotating hat) | S2–S3; graph 03 step 8 | III.4 L1 classes: property tests, posting rules, golden vectors, policy-guard tables. |
| Integration Test Engineer | QA | S3 | Webhook/ledger/reconciliation integration classes (draft §27 ∪ III.4). |
| E2E Engineer | QA + C | Graph 22; S6/S7 | Testnet harness (chain truth) + Playwright-via-simulate (UI truth) — the two-lane split is the role's core judgment (01-stack open item 7). |
| Performance Engineer | QA + A | Graph 21; pre-GA | k6 lane vs NFR-1/NFR-2 (DoD 21). |
| DevOps Engineer | E | S11; graph 24+25 | Terraform + OIDC pipeline; signer-subnet rules are policy-as-code (A.3-R2). |
| Observability Engineer | E | Continuous from Q1 (P-13a) | Metric names, SLOs, alert ladder, redaction deny-list (II.5.8). |
| QA Engineer | QA (rotating) | S5, S8 | Pre-PR checklist; drill evidence collection (DoD 2/3/8/14/15). |
| Incident Investigator | E + on-call rotation | Graph 18 | RB-01…RB-10 execution; evidence preservation. |
| Release Engineer | QA + operator | S9–S11; graphs 23(merged)/24+25 | DoD-25 checklist tracking; GD-01/GD-56 gate custody. |
| **Treasury Operator (ADDED)** | operator/staff `treasury` tier (05-lld §6) | Graph 14; RB-05/RB-06 | Human role, not an agent: dual-control initiator/approver for gas floats, TRON stake/unstake, energy pool. Exists because the paste's withdrawal graph became treasury-ops (CR-17) — someone accountable must hold the approval side. **Never an AI agent** (01-stack A.3-R2/R3). |
| Independent Verifier | **first-class, kept** | Every graph's verification node | Our wave pattern already uses it; it never shares context with the worker node (paste §2.7). Prefers deterministic evidence over re-reasoning. |
| Adversarial Refuter | **first-class, kept** | Graphs 02, 17, 27 highs; any high-risk claim | Attacks claims; REFUTED is a recorded result state, not a deleted finding. |

Dormant rows stay in `docs/AGENT_ROLES.md` marked dormant (same pattern as the contracts shelf) so §3 activation has a ready registry.

---

## 5. Paste §§50–52 — domain decisions (pointers, not re-decisions)

### 5.1 §50 — payment state machine: DECIDED, pointer + retained checklist

The paste says "analyze business requirements first; do not assume these names are final." **The analysis is done and the machine is pinned** — this section is a pointer, per 02-bootstrap §4:

> `created → pending → detected → confirming → confirmed → [energy_provisioning (TRON)] → sweeping → settled`, branches `underpaid`, `overpaid` (resolution sub-flow), `expired`, `failed` (charter §2.7, verbatim everywhere). Numeric codes + labels per DESIGN II.2.3 (codes 8–9 reserved; terminal = `settled`/`expired`/`failed`); `settled` emits **`payment.completed`** — the status↔event asymmetry is reconciled in exactly one place (DESIGN II.2.3). Sweep sub-machine + `sweeps.finality` seam: DESIGN II.1.5; confirmator transitions + reorg reverts: 02-lld §4; sweep job states `sw_*`: 02-lld §6. Sole-writer map (CR-11, harmonized): `api` → `created/pending/expired(canceled)`; `confirmator` → `detected/confirming/confirmed/branches/settled`; `sweeper` → job progress + the `energy_provisioning`/`sweeping` marks.

**The paste's §50 extra states are NOT adopted** (02-bootstrap §4; Appendix deviation 5): `REFUND_REQUESTED/REFUND_PROCESSING/REFUNDED` → the refund-MVP lanes of graph 10 (no payment-side refund states exist); `CANCELLED` → `expired` with `expiry_reason: "canceled"` (allowed from `created|pending` only; emits `payment.expired`; the non-canceled literal is `window_elapsed` — senior-review resolution, 02-bootstrap §9 amendment); `REORG_DETECTED` → **not a payment state**: reorg is a chain *event* (`reorg_detected`, 02-lld §2.6) whose only payment effect is the bounded revert pair `detected → pending` / `confirming → detected|pending` — `confirmed` never reverts (I-3; 02-lld §4.4), so a reorg state above the provisional frontier is unrepresentable by design.

**Retained from the paste: the per-state documentation checklist**, as the template `docs/PAYMENT_STATE_MACHINE.md` must satisfy for *every* state (02-bootstrap §4 already orders this; transcribe from the cited sections, do not invent): meaning · valid entry transitions · valid exit transitions · trigger · timeout behavior · retry behavior · webhook behavior (incl. "emits none" rows) · ledger behavior · reconciliation behavior · forbidden transitions · allowed operations · DB invariants. No core payment code before that file exists.

### 5.2 §51 — custody/ledger model: DECIDED

The paste demands "decide custodial / non-custodial / semi-custodial; do not silently assume; record in docs/adr/0002." **Decided, loudly, before this OS existed:** Gateway runs **disclosed short-dwell custody** — deposit keys platform-held (HD-derived, signer-isolated), **Option-B direct sweep** deposit→merchant-payout in one hop, gas fronted and re-billed at cost, dwell time a published per-chain SLO (NFR-5 per CR-01) with a 24 h hard cap, **no private-key export endpoint ever, no pooled custodial fee balance ever** (fees billed, not deducted), and the phase-2 xpub watch-only tier as the true non-custodial option — the word "non-custodial" is banned for the custodial rail (charter §2.1/§2.12; DESIGN II.5.10). The decision implements the teardown's §13.1 lesson — *honesty as architecture*: Cryptrum's fatal tension was custodial mechanics marketed as non-custodial with fees deducted from a pooled balance; we invert all three. ADR-0002 **records** this as pre-made and does not re-open it (02-bootstrap §9, §42 P5). Ledger consequences are equally decided: double-entry, append-only, R1–R9, derived balances only (04-lld §3; ADR-0004).

### 5.3 §52 — reconciliation independence: KEPT and strengthened

The paste's principle — *reconciliation must not depend solely on the same event pipeline that created the original state, or the system simply agrees with its own corrupted data* — is **adopted as a binding design rule**, and our mechanism makes it concrete on three independent axes:

1. **Different data path.** Daily state was built from the watcher pipeline (`eth_getLogs`/TRON log scans → `chain.events.{chain}` → `confirmator`). Reconciliation's chain-side reads go **directly through the RPC pool** via chain-adapter calls the pipeline never uses for crediting: query (b) compares `gas_wallet:{chain}` ledger balances against **live on-chain balance reads** ± in-flight (04-lld §3.5); graph 26 re-fetches receipts/logs per-tx on demand, **second vendor mandatory**, explorer as cross-check (02-bootstrap §31). A corrupted or gapped event stream cannot certify itself: a missed credit shows up as an on-chain balance the ledger can't explain, and the cursor/backfill machinery plus the balance-check backstop (II.1.2) catch what the log path dropped.
2. **Different computation path.** Queries (a), (c), (d) recompute from **Postgres ground truth** (`ledger_entries`, `payments` recounts) against the derived surfaces (dashboard figures, R2 accrual presence, `usage_rollups`), and the hourly rollup recomputes whole days idempotently — Redis meters are rebuildable projections that never win (DESIGN II.4.6; II.4.8's binding rule: Redis may never make a money decision different). The metering Lua and the rollup recount are two independent implementations of the same definition; (d) is their continuous differential test.
3. **Different vendor.** The two-vendor pool with the consistency guard (pinned-vendor ranged scans; divergence on a finalized hash freezes the chain with a P1 — 02-lld §1.3) means even the *detection* layer never rests on a single external truth source; reconciliation inherits the same two-of-everything posture (DESIGN I.4 principle 9).

Closing the loop merchant-side: `GET /v1/events` returns the exact delivered envelope bytes as the merchant-facing reconciliation backstop (II.2.3), so an integrator can independently audit us — the paste's principle extended outward. Corrections only ever enter as R8/R9 compensating postings under dual control (graph 26); **the reconciliation subsystem has no write path into payment state at all** — it can only open investigations, which is the strongest form of the paste's warning.

---

## 6. Deviations from the pasted catalog

| # | Paste said | We do | Why / citation |
|---|---|---|---|
| 1 | §24 graph 11: settlement window → eligible payments → merchant balance → fee calc → batch → human gate → broadcast | Per-payment **SWEEP** graph (§2.11): direct sweep at `confirmed`, no window-as-batch, no merchant balance, no fee deduction, no per-sweep human gate | charter §2.1/§2.12; GD-12 (batching = scheduling only); CR-11/P-01; T §13.1 |
| 2 | §24 "never execute settlement twice" | Mapped to the idempotency stack: unique sweep job per payment (H-6), CAS transitions, sign idempotency `sweep_id:leg:attempt`, partial-unique postings, sole-`settled`-writer | I-6/I-8/I-9; DESIGN II.1.5/II.4.5; DoD 5 |
| 3 | §2 rule 24: settlement broadcasting requires explicit human-controlled policy (read as per-tx gate in §24) | The human-controlled **policy** is the signer policy engine + destination lifecycle (step-up, 24 h cooldown, undo, first-use notice) + dual-control treasury; per-sweep execution is autonomous within it | charter §2.6; DESIGN II.1.7 guards, II.5.4; I-2 |
| 4 | §23 graph 10: refund workflow with refund states + wallet impact | Refund-MVP = overpaid-resolution (`/resolve`) + optional single-send payout of surplus; principal refunds manual/out-of-band; full workflow + batch = phase-2 | 02-bootstrap §1; 03-lld §2.1/§8.5; DESIGN I.6 note 7, II.1.7 guard (c) |
| 5 | §50 states incl. `REFUND_*`, `CANCELLED`, `REORG_DETECTED` | charter §2.7 verbatim; cancel → `expired` + `expiry_reason: "canceled"` (`window_elapsed` otherwise); reorg = event with bounded reverts, never a state; `settled` emits `payment.completed` | charter §2.7; 02-bootstrap §4/§9-amendment; 02-lld §4.4; DESIGN II.2.3 |
| 6 | §27 graph 14: wallet/withdrawal pipeline ("use only if custody or platform-managed withdrawals exist") | Condition half-true: custody exists, withdrawals don't. Recast as **treasury-ops**; no merchant withdrawals (paid by sweep); no gas-withdrawal signer op at MVP | charter §2.1; CR-17 (GD-17 phase-2 additive kind); 05-lld §6.4; I-5 |
| 7 | §§28–29 graphs 15/16 fully specified | Dormant catalog entries with a one-paragraph activation condition (new ADR referencing GD-12; external human audit mandatory) | charter §2.1; GD-12; 02-bootstrap §32; 01-stack A.2-C1 |
| 8 | §18 ingestion graph: EVM-flavored, no TRON; implicit per-tx verification | TRON lane first-class (solidified cursors, per-block TRC-20 fetch, `transfer_finality_update`); EVM finality via `cursor_advanced` comparison, **no per-tx EVM finality events**; never payer-submitted hashes | charter §2.2; 01-stack C2; P-04; 02-lld §2–§3; T §6b |
| 9 | §12 graph 00 bootstrap (repo audit first) | Merged into G1's unified order = 02-bootstrap §42 P1–P8 (design-package **intake**, greenfield) | 02-bootstrap §0/§42; 03-graph-os-core.md |
| 10 | §36 graph 23 release-gate as its own graph | Merged into the delivery pipeline: S3–S10 stages + DoD-25 production gate + GD-01/GD-56 sign-offs — one release truth, not two | 01-stack B.2/B.3; DESIGN III.3; paste §5 (no duplicate sources of truth) |
| 11 | §§37–38 graphs 24/25 separate | Merged into one deploy+post-deploy-verify compact graph (S11); reconciliation pass is the financial smoke | charter §2.14; 01-stack B.3 S11; paste §37's own rule kept |
| 12 | §20 webhook graph: generic signing/retry requirements | Pinned contract verbatim; `Webhook-Id` = `evt_` ULID (CR-02); space-separated rotation signatures (CR-13); **no ordering promise** (CR-14); no auto-disable at MVP (GD-38); money effects decoupled from delivery (CR-09/P-01) | charter §2.9; DESIGN II.3 |
| 13 | §35 graph 22 drives payment via browser/wallet | Playwright asserts UI truth with arrival via the simulate endpoint; chain truth lives in the S6 testnet harness (incl. TRON energy + burn-fallback) | 01-stack A.1 + open item 7; P-11; DESIGN III.4 |
| 14 | §46: 30 standing roles incl. BNB Chain Specialist, contract roles; no TRON, no treasury role | Hats over 2 engineers + operator; BNB folded into the EVM lane; contract roles dormant; **TRON Specialist + Treasury Operator added**; Independent Verifier/Adversarial Refuter kept first-class | 01-stack B.4/Part C; DESIGN III.5; charter §2.2; CR-17 |
| 15 | §§13–42 tool mentions (Slither, gstack, Playwright, OpenZeppelin, code review) assumed installed | All tool nodes defer to the 01-stack A.1 verdict table: built-ins first, third-party gated, contracts shelf dormant, no fabricated installs | 01-stack A.0–A.2 |
| 16 | §22/§39 human gates on reconciliation corrections (generic) | Sharpened to the concrete mechanism: R8/R9 postings via staff dual control (initiator ≠ approver, server-enforced), referencing audit rows | 05-lld §6.4; 04-lld §3; DESIGN II.5.6 |

---

## 7. Open items — adjudicated (senior review 2026-10-05)

All ten items are closed by ruling below. Original numbering kept.

1. **RESOLVED — gate numbering handshake.** 03-graph-os-core.md §53 keeps the paste's G1–G8 names and numbers verbatim (mapped to our gates), so the labels used here already match G1's table; no substitution needed. Spot-audited: this file's "G7" uses (KYB staff overrides §2.12, production migration apply §2.17) and "G8" uses (chain un-freeze, R8/R9 dual-control postings, treasury ops, incident recovery) land on the same rows G1 §53 assigns them.
2. **CONFIRMED — result states.** G1 §9 adopts `PASS/FAIL/REFUTED/UNVERIFIABLE/BLOCKED/AWAITING_HUMAN` unchanged; vocabulary identical across both files.
3. **RATIFIED & APPLIED — docs-tree rows.** 02-bootstrap §19 now carries the four rows (`GRAPH_ENGINEERING.md`, `AGENT_ROLES.md`, `VERIFICATION_POLICY.md`, `HUMAN_GATES.md`), sourced from bootstrap/03 + this file, added by this review under the same summarize-and-point regime. Neither G1 nor G2 patches §19 further.
4. **CONFIRMED & FIXED — citation drift.** Verified: the reconciliation-queries heading is **04-lld §3.5** (post-patch); this file's citations were already correct. The nine stale "§3.7" references in bootstrap/01 (Part C PMAP ×1), bootstrap/02 (§10 ×3, §19 table ×1) and bootstrap/03 (coverage map ×2, INV8 ×1, deviation 24 ×1) were fixed by this review. Design files untouched (04-lld's own heading is right). The vendoring-time grep stays as belt-and-braces.
5. **STANDS — 24+25 merge.** No gate reason found to split; the one compact deploy+post-deploy graph is the cheaper true mapping of stage S11. If release cadence later separates deploy execution from a longer observation window, split per the B.3 S11 note — a stage-table change, not a re-design.
6. **CONFIRMED — verifier economics on compact graphs.** Paste §57's smallest-sufficient-graph rule legitimately covers graphs 20/21/24+25/28/29: separation survives because the verification evidence there is deterministic (CI gates, k6 report, reconciliation pass, grounded-audit citations) plus built-in reviewers — none of it authored by the worker node. Boundary condition: if a compact graph ever acquires a money-path side effect, it re-acquires a spawned Independent Verifier (paste §2.7 resumes in full).
7. **RESOLVED — graph 22 "wrong recipient".** Unreachable-by-construction reading confirmed; the signer red-team assertion (DoD 4) is the real control. One QR-decode Playwright tripwire added to §2.18 (decoded QR == shown address == API address); no dedicated recipient-tamper graph.
8. **RESOLVED — `sweeps.finality: failed` single owner = graph 11.** §2.6 and §2.11 amended: graph 06 takes no action on `failed` (payment stays pre-settled; nothing posts); graph 11 alone owns attempt caps, bump/rebuild, `sw_failed_operator`, RB-03. P-01's "confirmator routes to the §6 path" is read as *defers to*, never *executes* — no double-handling is possible because only graph 11's job machine (CAS on `sweeps.state`, one BullMQ job per sweep) can act.
9. **NOTED — TRON Specialist staffing.** Stays an engineering-capacity flag for the Q2 retro; the lever is scope, not headcount (DESIGN III.5). Not an operator item.
10. **KEEP — dormant-role visibility.** Dormant contract-role rows stay in `docs/AGENT_ROLES.md` marked dormant (symmetry with the tooling shelf; costless; makes §3 activation turnkey).

*End of 04-graph-catalog-roles.md. The paste remains preserved verbatim at `bootstrap/inputs/graph-os-original.md`; every departure from it above carries its citation, and none re-opens a charter pin.*
