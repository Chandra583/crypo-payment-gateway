# Scoped rules — blockchain

Authoritative: /RULES.md §3 (blockchain). Pointers only (02-bootstrap §22); RULES.md wins.

Load when touching: `chain-adapter`, `watcher-evm`/`watcher-tron`, `confirmator`, `sweeper`, `signer`, `payout`, gas/energy, derivation, RPC.

- Sweep destination must equal the live registered payout binding at sign time; signer refuses + pages on mismatch — RULES.md §3.1 (I-2).
- `confirmed` only at the final per-chain basis; never reverts; allowed reorg reverts are exactly `detected→pending`, `confirming→detected|pending`; finalized divergence freezes the chain — §3.2, §3.3 (I-3).
- No `settled` without a final `collect_txid` — §3.4 (I-1).
- Detection = server-side ranged scanning, never payer-submitted hashes; heuristics never move money; strays never auto-credited — §3.5, §3.6.
- Frozen dedupe keys, exactly one per credit, at-most-once ledger effect — RULES.md rule 3.7 (I-8; not a 04-lld citation).
- ChainKeys = CR-02a set, one spelling everywhere — §3.8.
- Chain access only via `chain-adapter` + the two managed vendors; MCP/explorers are dev-only cross-checks — §3.9.
- Nonce discipline + re-poll `getTxStatus` before re-send; replayed sign returns identical bytes — §3.10, §3.11 (I-6).
- Derivation index uniqueness; signed `from` re-derives to claimed address — §3.12 (I-7).
- Gas outflows only to platform addresses/self-ops — §3.13 (I-5). Sweep job per confirmed `(payment, asset)`; never auto-terminate with funds stranded — §3.14 (I-9).
- Monotonic finalized cursors — §3.15 (I-10). Signing audit row before response — §3.16 (I-11).
- Tolerances/dust/value tiers from `chain_policy`, never hardcoded — §3.17. Order by `(block.number, log_index)` — §3.18.

Design sources: 02-lld §§1–9, §11 (I-1…I-12); DESIGN II.1; charter §2.2/§2.3/§2.6/§2.8.
