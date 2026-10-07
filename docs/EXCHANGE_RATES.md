# EXCHANGE_RATES — Gateway

**Purpose:** how fiat-pegged quoting works — the `pricing` service, quote lock/TTL/refresh, staleness and fallback, gas re-bill pricing — and what is still open (the vendor).

**Sources (authoritative):** `docs/design/DESIGN.md` II.2.6 (quote mechanics at checkout), II.2.3 (quote block on the payment), I.8 (price-feed staleness/fallback rows), II.1.5 (gas re-billing / `gas_cost` DTO); GD-23 / GD-29 / **GD-59** in DESIGN IV.1; `docs/design/bootstrap/02-project-bootstrap.md` §11.

**Supersession:** This doc summarizes; docs/design/ governs until an explicit supersession note appears here.

## Decided mechanics (build these)

- **`pricing` owns fiat quotes** (charter §2.5 service list): cached feed reads with a staleness ceiling (~60 s working value ⚠), quote TTL default 15 min — final numbers are GD-23 (quote TTL / payment window vs volatility data).
- **The quote is a record, never a calculator.** `{fiat_amount, crypto_amount, asset_decimals, rate, quote_expires_at}` is locked server-side at checkout `select` (or at create when asset+chain are pinned) and **persisted with the payment** (`payments.quote_rate` is evidence, not arithmetic input — 04-lld §2.3). Never let the client choose or compute the conversion rate (02-bootstrap §11, kept verbatim).
- **Expiry UX:** quote expiry pre-deposit ⇒ checkout blurs + `refresh-quote` re-prices **on the same address**; a deposit within tolerance of an expired quote is honored if it confirms inside the payment window — quote = payer promise, `expires_at` = the hard boundary (DESIGN II.2.6).
- **Tolerance interplay:** under/over tolerances (CR-16) are evaluated against the locked quote amount; see `docs/BLOCKCHAIN_SPEC.md` amount policy.
- **`GET /v1/rates`** is a non-binding preview; the binding quote lives only inside a payment (DESIGN II.2.3).
- **Degradation (DESIGN I.8):** stale feed ⇒ serve last-good up to the ceiling, then **new-quote creation fails fast**; in-flight quotes stay locked. Sandbox quotes use live rates against worthless testnet assets (real rounding — II.2.7).

## Gas re-billing pricing (CR-09; boundary with billing)

Gas is re-billed **at cost, USD-priced at execution** via the frozen `gas_cost` DTO (`native_base_units`, `usd_minor`, `quoted_at` — 02-lld §7.3) carried on `sweeps.finality` and posted as R3a/R3b inside the settlement transaction. The quote-id persistence contract between `billing` and `pricing` (which quote priced the spend) is **GD-29** (open detail; at-spend pricing itself is pinned). Invariant I-12: gas re-billed ≤ gas actually spent on that merchant's payments.

## Open: the price-feed vendor (GD-59)

The vendor `pricing` consumes is **not pinned** — minted as GD-59 by the 2026-10-05 senior review (procurement weight equal to GD-03/GD-05): owner C (pricing) + operator/procurement; needed by Q2 (first live quotes at checkout); **non-blocking** — sandbox runs on a stub. The dual-source/fallback posture (principle 9, "two of everything external") is evaluated in the same decision. ADR stub: `docs/adr/0014-price-feed-vendor.md`. Carried on the procurement list with GD-03 (IDV) and GD-05 (RPC).

## Related open knobs

- GD-23 — quote TTL / payment window finals (+ staleness ceiling ~60 s working value; DESIGN IV.2 "Product").
- GD-29 — gas re-bill quote-id persistence contract.
- GD-22 — crypto-denominated pricing (no fiat peg): deferred post-MVP.

Live register: `docs/DECISION_LOG.md`.

## Repo-operational notes

- `pricing` lands in Q1 (v1, DESIGN III.2) against a stubbed feed; the vendor decision must close before first live checkout quotes (Q2).
- Rates never appear in money arithmetic paths: display conversion is presentation-only; ledger cross-unit linkage uses recorded quote ids (04-lld §3.1).
- Fiat is integer minor units everywhere; crypto is base-unit strings; no floats (charter §2.11).
