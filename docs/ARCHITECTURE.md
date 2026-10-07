# ARCHITECTURE — Gateway

**Purpose:** short orientation layer over the master design — the one architectural idea, trust zones, service list, and where every diagram lives.

**Sources (authoritative):** `docs/design/DESIGN.md` (whole; esp. Part 0, I.4–I.8, Part II, IV.4 diagram index); `docs/design/00-design-charter.md` §2 (pinned decisions, esp. §2.5 service names); `docs/design/DIAGRAMS.md` (atlas); `docs/design/bootstrap/02-project-bootstrap.md` §24/§30.

**Supersession:** This doc summarizes; docs/design/ governs until an explicit supersession note appears here.

## The one architectural idea

**Disclosed short-dwell custody with direct sweep** (DESIGN 0.2). Platform-held HD deposit keys, custody window as short and legible as possible: deposit address → merchant payout address in **one hop** (Option B), gas fronted from per-chain operator wallets and re-billed at cost, dwell time (`confirmed → settled`) a published per-chain SLO with a 24 h hard cap (NFR-5). Everything money-moving is an explicit, replayable state machine over PostgreSQL (double-entry ledger, single source of truth); exactly one service (`signer`) touches key material, in a no-egress subnet, with policy checks at the signature boundary. Guiding principles (DESIGN I.4): "Postgres is truth, chain is events"; async by default on money paths; fail toward safety and visibility; two of everything external; ship only what is marketed.

## Five trust zones (DESIGN I.6; full table I.6 "Trust zones and data classes")

| Zone | Contents | Key rule |
|---|---|---|
| Public edge | CloudFront + WAF; public faces of `checkout`/`dashboard`/`api` | Never touches KEY material; reaches app zone only |
| App zone | `api`, web runtimes, all workers | Egress restricted to RPC/feed/Stripe/IDV/email/webhook URLs (SSRF-filtered); money zone only via mTLS allow-listed named ops |
| Money zone | `signer` (+ KMS VPC endpoint) | KEY in-process only; inbound mTLS from `api`/`sweeper`/`payout` only; outbound = KMS endpoint only; never initiates calls |
| Data zone | `postgres`, `redis` | All classes except KEY; `postgres` is the only durable truth; `redis` always reconstructible |
| Staff zone | `admin` (separate origin, SSO + hardware keys) | Reachable only by humans; reaches only the `api` staff surface |

Edges point inward only. Deployment realization (isolated signer subnet, multi-AZ RDS, OIDC CI/CD): DESIGN I.7.

## The 13 services (canonical names verbatim — charter §2.5)

| Service | One line |
|---|---|
| `api` | Single business-logic ingress: public REST `/v1` (HMAC keys), dashboard BFF, staff surface; enqueues, never does chain I/O inline |
| `checkout` | Payer web at `pay.<domain>`: hosted pages/links/invoices, local QR, SSE status |
| `dashboard` | Merchant web at `app.<domain>`: onboarding/KYB, apps/keys, payments, RBAC, step-up |
| `admin` | Staff console on its own origin behind SSO + hardware keys; dual control, view-as |
| `watcher-evm` (×6) | One deployment per EVM chain: ranged log/tx scanning → chain events + cursors |
| `watcher-tron` | TRON detection: head + solidified loops, TRC-20 logs |
| `confirmator` | Confirmation policy engine; owns `detected→confirming→confirmed`, branches, reorg reverts, and the terminal `settled` transaction (sole writer, CR-11/P-01) |
| `sweeper` | Gas top-up + one-hop direct-sweep orchestration; TRON energy manager; emits `sweeps.finality` |
| `payout` | Single sends at MVP (overpayment refunds); batch + maker-checker lane is Phase-2 |
| `signer` | Sole key custodian: KMS-enveloped seed, HD derivation, four allow-listed signing ops, policy guards, append-only hash-chained audit |
| `webhook-dispatcher` | Relays the transactional outbox: signed delivery, retry ladder, DLQ, SSRF-filtered egress |
| `billing` | Plans, metering, fee ledger (incl. gas re-billing), Stripe + per-invoice stablecoin collection |
| `pricing` | Cached fiat quotes with staleness ceiling; quotes persist with the payment |

Plus shared infra `postgres`, `redis`. Async topology (frozen queue names, per-chain event queues, deterministic job-ids, DLQs): DESIGN II.4.7 — the draft's worker list maps onto these canonical services/queues; **no new workers**. A repo-package ↔ service mapping table will be added here once the monorepo lands (02-bootstrap §24).

## Where the detail lives

- Subsystem LLDs: chain DESIGN II.1 (watchers, confirmator, sweeper, signer) · API/checkout II.2 · webhooks II.3 · data/ledger II.4 · security/dashboard/ops II.5 · integrations II.6. Deep per-owner detail: `docs/design/01-hld.md` … `05-lld-security-dashboard-ops.md` (map at DESIGN 0.4).
- Scaling, backpressure and the failure/degradation table: DESIGN I.8.
- **Diagrams — do not redraw:** the atlas is `docs/design/DIAGRAMS.md`; the binding index is **DESIGN IV.4 (21 diagrams, 12 inlined in DESIGN.md)**. The twelve inlined in DESIGN.md (IV.4 numbering): #1 system context (I.5) · #2 container view + trust zones (I.6) · #3 deployment view (I.7) · #4 dependency spine (III.1) · #6 reorg detection & rollback (II.1.3) · #7 sweep job state machine (II.1.5) · #8 signer trust boundary (II.1.7) · #9 end-to-end payment sequence (II.2.5) · #10 webhook delivery + retry (II.3.3) · #17 key-management zones (II.5.2) · #19 step-up / destination change (II.5.4) · #21 core ERD (II.4.2). The remaining nine (EVM detection sequence, Woo lifecycle, ERDs 1–3 originals, ledger-posting sequence, plan-enforcement path, KYB flow, observability map) live in their LLDs at the IV.4-listed locations. The nine "minimum diagrams" map: system context → DESIGN I.5; payment creation + container view → I.6/II.2.5; detection → 02-lld §2.8; confirmation → II.1.3; webhook delivery → II.3.3; refund flow → overpaid-resolution + single-send payout (03-lld §2.1/§5.4); settlement → II.1.5 sweep machine + `sweeps.finality`; reconciliation → 04-lld §3.6/§4.5; failure/recovery → I.8 + 02-lld §4.4.
