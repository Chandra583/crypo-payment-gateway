# Workflow 19 — database-migration

**Source:** `docs/design/bootstrap/04-graph-catalog-roles.md` §2.17, with §0 shared conventions. Spec of record per the step-3 verdict (`docs/CLAUDE_CODE_STACK.md` §3). Owner hat: D (Database Architect) + CODEOWNERS human reviewer. Used by: P1.T5 migrations 001–004 and every schema change thereafter.

## Goal

Ship schema changes as node-pg-migrate raw-SQL migrations that are expand/contract, forward-only in shared envs, registry-faithful, and provably safe before production — with a human approving every production apply.

## Nodes

| # | Node | Role | Objective | Acceptance | Evidence |
|---|---|---|---|---|---|
| 1 | scope + schema analysis | Database Architect (D) | Diff the change against the **frozen 53-table registry** (04-lld §0) | Table/column names verbatim — never re-normalized (02 §26) | Registry citation |
| 2 | data impact | D | Money tables? Append-only tables? Partitioned tables? | Impact statement names every touched invariant | Impact note |
| 3 | backward compatibility | D | **Expand/contract**; CHECK changes `NOT VALID → VALIDATE`; forward-only in shared envs (DESIGN II.4.9; 04-lld §7.4) | No breaking step without its expand phase | Plan diff |
| 4 | migration plan | D | node-pg-migrate, raw SQL | Conventions per 04-lld §2.1 (typed-prefix CHECKs, state CHECKs vs charter vocabulary, `NUMERIC(78,0)`, RESTRICT FKs, timestamptz) | SQL files |
| 5 | test-DB run + rollback test | QA | Apply on compose PG16; prove expand-phase reversibility | Apply + rollback-in-expand clean | node-pg-migrate output |
| 6 | performance review | D | Partitioned `chain_txs`, hot-state partial indexes | No unindexed hot path introduced | EXPLAIN notes |
| 7 | CODEOWNERS review | **human** (Database Reviewer) | Named-reviewer path on every migration (02 §34) | Approval on record | PR review |
| 8 | staging apply | D | Sandbox env apply | Zero-downtime proven on staging | Staging log |
| 9 | production apply | **human-approved** | Apply after the G7 gate | Gate recorded | Apply log |
| 10 | post-migration verify | Independent Verifier | Reconciliations (a)–(d) + the L1 suite on the migrated schema + app health | Append-only enforcement survives (REVOKE + trigger intact, tested); CHECKs regenerate without drift | Recon pass + suite run |

## Edges

1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10. Any FAIL at 5/6/8/10 routes back to 4. Node 10 drift ⇒ graph 26 investigation, never a hotfix UPDATE.

## Failure routing (§0.2)

PERMANENT: a migration violating append-only/registry rules dies at review with a finding. UNKNOWN (ambiguous data impact): BLOCKED + investigation — never applied on hope.

## Human gates

**Production apply = human approval (03 §53 G7 class** — `docs/HUMAN_GATES.md`); agent-authored migrations are **always** human-reviewed (02 §15.4); CODEOWNERS is un-bypassable (A.3-R4).

## Exit condition

Migration applied through staging + production (or parked pre-production) with node-10 verification green and the 03 §71 report. Status ∈ {PASS, AWAITING_HUMAN(G7), FAIL(finding)}.
