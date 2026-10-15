# A.0-2 sign-off sheet — tools awaiting the operator (prepared 2026-10-15)

A.0-2 is the 9-point gate every tool passes before it is trusted here (01-stack A.0-2; `docs/CLAUDE_CODE_STACK.md`). Points 1, 2 and 9 (source, reputation, record) are done by an agent. **Points 3–8 are yours** (01-stack open item 3: human-paired). Each takes a few minutes: read the row, spot-check the cited line, tick.

These two sign-offs are the last code-side items keeping P1.T5.S1–S2 and P1.T7 open (`docs/PHASE1_EXIT_AUDIT.md`).

## 1. node-pg-migrate 9.0.0 + pg 8.23.1 — P1.T5 (record: `docs/CLAUDE_CODE_STACK.md` §4.4)

| Point | What to confirm | Where to look |
|---|---|---|
| 3 Permissions | It can do only what its database URL allows; no agent holds a shared-environment URL | `backend/migrations/src/runner.ts`; RULES.md §12.6 |
| 4 Network | It talks only to the Postgres URL it is given | §4.4 row 4; the package has no `fetch`/`http` |
| 5 Filesystem | It reads only `backend/migrations/sql/` | `dir` pinned in `runner.ts` |
| 6 Shell | No `child_process`; its CLI is not used | §4.4 row 6 |
| 7 Sensitive data | The DB URL comes from `MIGRATIONS_DATABASE_URL` and is never printed | `backend/migrations/src/cli.ts` |
| 8 File writes | Nothing on disk; only the schema and `pgmigrations` in the database | §4.4 row 8 |

Also accept, as part of P1.T5: the tightened grants (the ledger insert-only, the catalog read-only) and the NaN guard deviation (`backend/migrations/src/check/manifest.ts` `DEVIATIONS`).

- [ ] Signed off by the operator — date: ________

## 2. The OpenAPI toolchain — P1.T7 (record: `docs/CLAUDE_CODE_STACK.md` §4.5)

Spectral 6.17.0 and oasdiff v1.33.0 (images pinned by digest), openapi-typescript 7.13.0, ajv 8.20.0 + ajv-formats 3.0.1.

| Point | What to confirm | Where to look |
|---|---|---|
| 3 Permissions | No token or secret reaches any of them | `infrastructure/ci/api-contract/gate.sh`; `.github/workflows/ci.yml` job `api-contract` |
| 4 Network | Spectral and oasdiff run with `--network none`; the npm tools make no calls | `gate.sh` (both `docker run` lines) |
| 5 Filesystem | Both images get read-only mounts; codegen writes one file | `gate.sh`; `packages/api-contract/scripts/generate.mjs` |
| 6 Shell | Image entrypoints only; no `child_process` in the npm tools' use | §4.5 row 6 |
| 7 Sensitive data | None: the spec is a public contract | — |
| 8 File writes | Only `packages/api-contract/src/generated/schema.ts` (drift-checked in CI) | §4.5 row 8 |

- [ ] Signed off by the operator — date: ________

## Still yours, not tool sign-offs

- The second-person (four-eyes) check of the signer-zone rules in `infrastructure/terraform` (P1.T3.S1; RULES.md §12.4).
- GD-05 (RPC vendors), GD-85 (where the CI deploy role is defined), and the deploy role itself (`infrastructure/ci/deploy/README.md`).
