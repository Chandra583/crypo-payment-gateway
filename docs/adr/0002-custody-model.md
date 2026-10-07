# ADR-0002 — Custody model: disclosed short-dwell custody, Option-B direct sweep

**Status:** Accepted (recorded from design, 2026-10-05) — pre-made by charter §2.1; this ADR records, it does not re-open (02-bootstrap §9/§42 P5)

## Context

The operator's draft demanded: "document whether custodial; do not choose silently; record in an ADR." The Cryptrum teardown's central finding (T §5 H1b, §13 Avoid) is a platform that markets "non-custodial" while generating and holding every key, routing funds through platform wallets, deducting fees from a pooled custodial balance, and offering key export. Mislabeled custody is worse than disclosed custody (T §13.1).

## Decision

**Disclosed short-dwell custody with Option-B direct sweep — "honesty as architecture" (DESIGN 0.2):**

- Deposit keys are platform-held (HD-derived, signer-isolated); we say so everywhere; the word "non-custodial" is banned for the custodial rail (DESIGN II.5.10).
- Sweeps go deposit address → merchant payout address **in one hop**; gas is fronted from per-chain operator wallets and re-billed at cost (never deducted — no pooled custodial fee balance, ever).
- Dwell time (`confirmed → settled`) is a **published per-chain SLO** (NFR-5 table, CR-01) with a 24 h hard cap.
- **No private-key export endpoint, ever** (T §13 Avoid E5).
- The Phase-2 merchant-xpub watch-only tier is the true non-custodial option and the only thing allowed to carry that label.

## Consequences

Custody exposure is the dwell window itself — measurable, published, auditable (`sweep_dwell_seconds`); the evidenced failure modes are structurally deleted; licensing analysis must address platform-keyed routing honestly (**GD-01 blocks mainnet GA**; custody-disclosure page ⚠ counsel for insolvency language); sweep economics (min-sweep/fee gates/batching) must live inside the published SLO.

## Sources

`docs/design/00-design-charter.md` §2.1; `docs/design/teardown/synthesis-final.md` §13/§13.1, §5; `docs/design/DESIGN.md` 0.2, I §1.3 NFR-5 (CR-01), II.5.10; `docs/design/bootstrap/04-graph-catalog-roles.md` §5.2.
