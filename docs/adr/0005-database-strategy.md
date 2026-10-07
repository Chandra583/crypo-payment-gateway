# ADR-0005 — Database strategy: Postgres 16 single source of truth, ULID typed-prefix PKs, NUMERIC(78,0), partitions

**Status:** Accepted (recorded from design, 2026-10-05) — pre-made by charter §2.4/§2.11 + 04-lld; records, does not re-open

## Context

Money correctness is transactional integrity plus auditability. The stack decision rejected event-store-first architectures (operational weight at 2 engineers) and floating-point or chain-fetched numerics (the 6-vs-18-decimal USDT class, T §7).

## Decision

- **PostgreSQL 16 is the single source of truth** ("Postgres is truth, chain is events" — DESIGN I.4 #3); Redis is always a rebuildable projection and may never make a money decision different (II.4.8).
- **ULID-as-TEXT PKs with typed prefixes** + regex CHECK on every PK; the binding prefix registry is DESIGN IV.3 (sortable, log-greppable, self-describing).
- **Money at rest: `NUMERIC(78,0)` base units + `asset_id` FK** (crypto), `BIGINT` minor units (fiat); JSON strings in transit; decimals only from the `assets` table; no floats anywhere.
- **The 53-table registry (04-lld §0) is frozen** — names verbatim, never re-normalized; state columns TEXT + CHECK against charter vocabulary; FKs `ON DELETE RESTRICT`; `timestamptz` UTC.
- **Partitioning:** monthly on `chain_txs`, `webhook_deliveries`, `audit_log`; partition pre-creation is a scheduled job with an alarm, not a migration.
- **Append-only enforcement** (REVOKE + trigger) on `ledger_entries` and `audit_log`; deferred balanced-group trigger (ADR-0004).
- **Migrations:** node-pg-migrate, raw SQL, forward-only in shared envs, expand/contract (04-lld §7.4); multi-AZ RDS + PITR per NFR-8.

## Consequences

Hand-written DDL (triggers, REVOKEs, partitions) stays first-class; every table self-describes its ids; schema review is a CODEOWNERS human gate; RDS multi-AZ + WAL/PITR carry RPO ≤5 min; the `packages/shared` vocabulary module and the DB CHECKs must agree byte-for-byte.

## Sources

`docs/design/00-design-charter.md` §2.4, §2.11; `docs/design/04-lld-data-billing.md` §0, §2 (§2.1 conventions, §2.7), §7.3–§7.4; `docs/design/DESIGN.md` I.4, II.4.1–II.4.3, II.4.8–II.4.9, IV.3; `docs/design/bootstrap/02-project-bootstrap.md` §26.
