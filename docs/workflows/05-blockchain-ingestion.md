# Workflow 05 — blockchain-ingestion (EVM + TRON)

**Source:** `docs/design/bootstrap/04-graph-catalog-roles.md` §2.5 (Mermaid flow lives there — not redrawn), with §0 shared conventions. Spec of record per the step-3 verdict (`docs/CLAUDE_CODE_STACK.md` §3). Owner hats: B (Blockchain Architect; EVM Specialist / TRON Specialist lanes). Used by: P2.T3–T5 watcher builds + every detection-touching change; S6 testnet lanes.

## Goal

Build/verify deposit detection as **server-side ranged scanning — never payer-submitted hashes** (T §6b; DESIGN II.1.2): events + cursor advance committed atomically, deduped, correlated to the watch-set, queued for confirmation — on both chain families.

## Nodes

| # | Node | Role | Objective | Acceptance | Evidence |
|---|---|---|---|---|---|
| 1 | EVM cursor scan | EVM Specialist | Cursor semantics `finalized ≤ safe ≤ last_scanned ≤ head` (02-lld §2.3) | Cursor invariant holds; backfill at `head − last_scanned > 3× range_default` with true block refs | Cursor history |
| 2 | EVM token lane | EVM Specialist | Ranged `eth_getLogs` topic chunks ≤ vendor cap + local membership re-check | **No per-tx EVM finality events** — finality derives from `cursor_advanced` (P-04) | Scan logs |
| 3 | EVM native lane | EVM Specialist | Full-tx scan while a native quote is active + balance backstop | Balance hit with no tx ⇒ **manual-match queue — heuristics never move money** (II.1.2) | Queue rows |
| 4 | TRON head loop | TRON Specialist | Provisional detection | Provisional only; never a final basis | Loop logs |
| 5 | TRON solidified loop | TRON Specialist | Per-block TRC-20 logs + native TransferContract; per-tx `transfer_finality_update`; final basis = ≤ solidified AND depth ≥ 19 | Reverted TRC-20 transfers excluded via tx result; TVM↔base58 conversion correct (03 §44 TRON rows) | Event rows |
| 6 | dedupe | B | Frozen keys (02-lld §2.5): token `(chain,tx,log_index)`; native `(chain,tx,'native',to)`; balance `(chain,addr,'balance',epoch)` | Replays die on keys (I-8); crash recovery = resume-from-cursor | Replay test |
| 7 | correlate | B | Match to watch-set (pub/sub deltas + 60 s full reconcile — CR-19) | Watch-set sync protocol honored | Reconcile log |
| 8 | commit | B | Chain events + cursor advance in **ONE Postgres tx** → `chain.events.{chain_id}` queues (CR-08) with P-03 job ids | Atomicity proven; chain-event schema v1 (02-lld §2.6) verbatim | Tx/queue rows |
| 9 | independent-verify | Independent Verifier (blockchain-verifier, 03 §8) | Cross-check a sampled event on the **second** RPC vendor + explorer as cross-check-not-truth (02 §31) | Amounts/recipient/contract/decimals reproduced; decimals only from `assets` | Verifier verdict |

## Edges

(1→2, 1→3) ∥ (4,5) → 6 → 7 → 8 → 9. Node 1 parent-hash mismatch → reorg procedure (workflow 06). Node 1 finalized-hash vendor divergence → **FREEZE chain + P1 page** (RB-02/RB-08).

## Failure routing (§0.2)

TRANSIENT: RPC timeout/429 → budget-shaped retry. PERMANENT: malformed log → DLQ attempt 1 + finding. UNKNOWN: vendor divergence below finalized ⇒ FREEZE (never auto-heal); stray/wrong-asset ⇒ never auto-credited, ops runbook; balance-only hits ⇒ manual-match.

## Human gates

None in steady state. The freeze path exits **only** via the two-human runbook ack (03 §53 G8 class — `docs/HUMAN_GATES.md`).

## Exit condition

Detection green on the target chain(s) with: dedupe/job-id replay tests proving exactly-once effect, the independent second-vendor cross-check PASS, and the 03 §71 report. Status ∈ {PASS, BLOCKED(freeze→G8)}.
