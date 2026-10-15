# packages/api-contract

`openapi.yaml` (OpenAPI 3.1), the source of truth for the public API, plus its generated types, the Spectral ruleset, the changelog and the golden contract-test pairs.

- **Package:** `@gateway/api-contract` — a shared library, never deployed alone
- **Status:** Filled at P1.T7.S1 (spec + codegen) and P1.T7.S2 (contract-test rig). The CI contract job (`api-contract`) is real and blocking.
- **Uses packages:** `@gateway/shared` (vocabulary the contract tests assert the spec against)

## Owning design docs

- [`DESIGN.md`](../../docs/design/DESIGN.md) II.2.1, II.2.3, II.2.4, II.6.3
- [`03-lld-api-integrations.md`](../../docs/design/03-lld-api-integrations.md) §1–§4, §7, §10
- [`docs/API_SPEC.md`](../../docs/API_SPEC.md)
- [`.claude/rules/api.md`](../../.claude/rules/api.md)

## What is here

| File | Role |
|---|---|
| `openapi.yaml` | THE contract. 41 operations under `/v1`; closed enums (payment status, chains, events, scopes, 20 problem slugs) mirrored from `@gateway/shared` |
| `.spectral.yaml` | Lint ruleset the CI gate runs: operationIds, `/v1` prefix, every 4xx/5xx is the shared problem+json response, every POST declares `Idempotency-Key`, snake_case properties, closed-enum sizes |
| `CHANGELOG.md` | One entry per spec change, in the same PR — CI refuses a spec diff without a changelog diff |
| `src/generated/schema.ts` | `openapi-typescript` output, committed; the gate regenerates and diffs (`pnpm run generate:check`) |
| `src/index.ts` | `API_VERSION` and typed aliases (`Payment`, `Problem`, `paths`, `operations`, …) |
| `golden/*.json` | Request/response pairs validated both ways against the spec by `src/contract.spec.ts`; includes a deliberately invalid pair that must be rejected |

## Run, build, test

```bash
pnpm --filter @gateway/api-contract run generate        # openapi.yaml -> src/generated/schema.ts
pnpm --filter @gateway/api-contract run generate:check  # drift check (CI)
pnpm --filter @gateway/api-contract run test            # vocabulary + golden-pair contract tests
pnpm --filter @gateway/api-contract run build
pnpm --filter @gateway/api-contract run typecheck
pnpm --filter @gateway/api-contract run lint
infrastructure/ci/api-contract/gate.sh origin/main      # the full CI gate, locally (Docker)
```

## Changing the spec

1. Edit `openapi.yaml`. Keep `/v1` additive: new endpoints, new optional fields, new enum values only where the enum is open (payment `status` is closed).
2. `pnpm run generate` and commit the regenerated types.
3. Add a `CHANGELOG.md` entry in the same PR.
4. If a closed enum changes, change `@gateway/shared` first — `contract.spec.ts` fails otherwise.
5. Run `infrastructure/ci/api-contract/gate.sh origin/main` before pushing.

## Must never

- Make a breaking `/v1` change — the API is additive-only (RULES.md §5.1); oasdiff blocks it in CI.
- Add a 21st problem slug or a 13th payment status as a convenience (P-02; charter §2.7).
- Hand-edit `src/generated/schema.ts`.

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
