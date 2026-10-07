# ADR-0009 — RPC vendor pair per chain

**Status:** Proposed — awaiting **GD-05** (owner: B + A; needed by **Q1 — blocks Q1 exit**; operator item O1, PHASES.md)

## Context

The architecture pins **two managed RPC vendors per chain** with health-scored failover and the consistency guard (ADR-0003; 02-lld §1.3) — but the vendors themselves are procurement, not design. Requirements the shortlist must satisfy: per-chain coverage incl. a demonstrated-BSC pair and a TRON pair (TronGrid/TronStack-class, ⚠ `gettransactioninfobyblocknum` compat); `eth_getLogs` topic/range caps that fit the chunking math (GD-06); finality-tag support (BSC fast-finality, Polygon milestone — GD-07); pricing/CU tables; SLA; no archive requirement at MVP; testnet keys for all 7 sandbox chains.

## Decision (pending)

Record here, when GD-05 closes: the vendor pair per chain, contract/SLA references, per-vendor caps feeding `packages/config`, and the standby third endpoint stance (RB-01 ⚠).

## Consequences (expected)

Unblocks P1.T9 (dev keys in Secrets Manager, vendor-pool config) and therefore Phase-2's exit (testnet chain spine on real vendors); cap measurements close GD-06/GD-07 defaults.

## Sources

GD-05 in `docs/DECISION_LOG.md` (= DESIGN IV.1); `docs/design/02-lld-chain.md` §1.3; DESIGN IV.2 "Chain / RPC"; `PHASES.md` P1.T9; `docs/design/bootstrap/02-project-bootstrap.md` §42 P5.
