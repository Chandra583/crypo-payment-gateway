# Scoped rules — database

Authoritative: /RULES.md §6 (database). Pointers only (02-bootstrap §22); RULES.md wins.

Load when touching: migrations, DDL, queries on money tables, Redis usage, caching.

- Postgres 16 is the single source of truth; Redis holds only rebuildable projections — RULES.md §6.1.
- Redis may make a request faster or a limit approximate; it must never make a money decision different — §6.2 (DESIGN II.4.8).
- Never-cache list (ledger balances, money-state reads, `payout_destinations`, webhook secrets, KYB/suspension gates, R1–R9 inputs) — §6.3.
- Sessions live in Postgres, never Redis — §6.4.
- 53-table registry names verbatim; no ad-hoc renormalization — §6.5 (04-lld §0).
- Column conventions: typed-prefix CHECK PKs, `NUMERIC(78,0)` + `asset_id` FK, TEXT states CHECKed vs charter §2.7, `ON DELETE RESTRICT`, `timestamptz` UTC — §6.6 (04-lld §2.1).
- Append-only enforcement (REVOKE + trigger) on `ledger_entries`/`audit_log`; partial-unique posting index; deferred balanced-group trigger — §6.7.
- `chain_txs` monthly partitions via scheduled pre-creation job — §6.8.
- Migrations: node-pg-migrate raw SQL, forward-only in shared envs, expand/contract, `NOT VALID → VALIDATE` — §6.9.
- Every migration gets a named human reviewer (CODEOWNERS); agent-authored migrations never merge on agent review alone — §6.10.
- Locking per design; payment transitions are CAS on `(payment_id, state)` — §6.11.

Design sources: 04-lld §§0–3, §7; DESIGN II.4; 02-bootstrap §26.
