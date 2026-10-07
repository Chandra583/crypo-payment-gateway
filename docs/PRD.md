# PRD — Gateway (working name)

**Purpose:** one-page-deep product definition of the operator's crypto payment gateway: vision, users, scope split, and the genuinely open product inputs.

**Sources (authoritative):** `docs/design/DESIGN.md` Part I §1.1–1.3 (goals/non-goals, FRs, NFRs) + Part 0 §0.1–0.2; `docs/design/00-design-charter.md` §1 (scope); `docs/design/teardown/synthesis-final.md` §13/§13.1 (positioning); `docs/design/bootstrap/02-project-bootstrap.md` §23 (PRD mapping) and §1 (refund stance).

**Supersession:** This doc summarizes; docs/design/ governs until an explicit supersession note appears here.

## Vision

Gateway is the operator's own crypto payment gateway: merchants integrate a server-to-server REST API (`/v1`), hosted checkout, payment links, invoices, and a published WooCommerce plugin; payers pay native coin, USDT, or USDC on six EVM chains (Ethereum, BSC, Polygon PoS, Arbitrum One, OP Mainnet, Base) and TRON (DESIGN 0.1). The one architectural idea is **disclosed short-dwell custody with direct sweep — honesty as architecture** (DESIGN 0.2): we say we hold deposit keys, make the custody window short and legible (one hop deposit → merchant payout address, published per-chain dwell SLO), and structurally delete the teardown-evidenced failure modes — no key export ever, no pooled custodial fee balance, no secrets in bundles, docs/sandbox/status/ToS from day one (T §13 Avoid; T §13.1 "architecture and marketing agree by construction"). Pricing is subscription + daily-count metering with a hybrid value cap, marketed as **commission-capped, never "zero fees"** (T §13.1).

## Target users

Merchants (operator's customers), their developers (API/webhook integrators), payers (no account, no KYC — checkout + chain only), operator staff (support/ops/treasury via the separate-origin admin console), and finance (ledger, reconciliation, billing). See DESIGN I.5 context diagram.

## Goals / non-goals

Goals (DESIGN I.1, condensed): clean payment attribution (fresh address per payment); direct-sweep settlement under a published dwell SLO; integratable in an afternoon (OpenAPI-first, signed webhooks, instant testnet sandbox, published plugin source); a real merchant dashboard (RBAC, TOTP 2FA, step-up, KYB, consented "view-as"); honest billing; honest ops (status page, runbooks, admin on its own origin).

Non-goals — **interface stubs only** (DESIGN I.1): swap module (`/v1/swap-quotes`/`/v1/swaps` return `not_implemented`), card program (reserved `card.*` webhook namespace only), standalone wallet. Each is a separate licensed business per T §6d/§6e/§12.

## Scope split

- **MVP (build; full list 02-bootstrap §1 / charter §1):** merchant accounts + KYB; apps and `pk_`/`sk_` HMAC-signed API keys; payment intents, hosted checkout, payment links, invoices; per-payment deposit addresses; status tracking (SSE ≤5 s); own watchers + per-chain confirmation policy; signed webhooks; idempotency; under/overpayment branch states; expiration; direct-sweep settlement with gas re-billed at cost; double-entry ledger; reconciliation; fiat-pegged quotes with expiry; subscription + metered billing; isolated `signer` key management; chains/assets as data; risk controls; admin ops; audit logs; monitoring + status page; OpenAPI 3.1 docs; WooCommerce plugin.
- **Phase-2 (designed at architecture level, not built at MVP):** mass payouts/batching + maker-checker, POS checkout mode, Shopify app, merchant-xpub watch-only non-custodial tier, additional chains as config.
- **Out of scope:** the three stubs above.

**Refund stance (02-bootstrap §1 — deliberate delta):** there is **no refund state machine**. "Refund" = (a) overpayment-resolution sub-flow with optional payer refund address and a single-send payout; (b) `POST /v1/payments/{id}/resolve` (`accept_partial | write_off`) for underpayments; (c) principal refunds are manual and out-of-band (the Woo plugin's `process_refund()` returns an explanatory error). Cancel = `expired` with `expiry_reason: "canceled"`, allowed in `created|pending` only.

## Requirements, lifecycles, acceptance

- Functional requirements: the FR table at DESIGN I.2 (FR-PA … FR-P2).
- NFRs 1–12: DESIGN I.3 verbatim, including the resolved **NFR-5 dwell-SLO table** (per-chain tiers, 24 h hard cap) — 10k settled payments/day, ≤5 s checkout status, 99.9% availability, RPO ≤5 min / RTO ≤1 h, sandbox parity.
- Lifecycles: payment sequence DESIGN II.2.5; merchant onboarding II.5.3; settlement/sweep II.1.5. Canonical states: charter §2.7 (see `docs/PAYMENT_STATE_MACHINE.md`).
- Failure handling: DESIGN I.8 degradation table. Compliance items are counsel questions, never asserted here (GD-01/GD-02; DESIGN II.5.10).
- Acceptance criteria: DESIGN III.3 MVP definition of done, items 1–25.
- Supported assets: `ETH, BNB, POL, TRX, USDT, USDC` (CR-21); networks per charter §2.2; canonical token contract addresses are **not pinned** — GD-10.

## Requires operator decision (genuinely open product inputs)

| Item | What is open | Blocks |
|---|---|---|
| GD-01 | Operating jurisdiction + licensing posture for disclosed short-dwell custody (counsel; teardown §10.6 question set) | **Mainnet GA** |
| GD-04 | Brand, domain, email provider (single DMARC from day one) | Docs/plugin naming (GD-41) |
| GD-10 | Asset-list confirmation + canonical USDT/USDC contract addresses and decimals per chain incl. testnets | Testnet E2E |
| Pricing/plan catalog | Plan names, prices, included N/day, value-ceiling and bp fees — the engine is designed (04-lld §4), the **numbers are not pinned** | Billing launch |
| GD-21 / GD-23 / GD-25 / GD-28 | Resolution windows; quote TTL / payment window finals; launch locales; billing-invoice chains | Product knobs, non-blocking |

Full register: DESIGN IV.1 (live copy: `docs/DECISION_LOG.md`).
