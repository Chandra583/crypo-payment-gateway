# packages/api-contract

`openapi.yaml` (OpenAPI 3.1), the source of truth for the public API, plus generated types.

- **Package:** `@gateway/api-contract` — a shared library, never deployed alone
- **Status:** Buildable shell; `openapi.yaml` arrives at P1.T7 (CI's contract job fails closed until then).
- **Uses packages:** none yet.

## Owning design docs

- [`DESIGN.md`](../../docs/design/DESIGN.md) II.2.1, II.6.3
- [`docs/API_SPEC.md`](../../docs/API_SPEC.md)
- [`.claude/rules/api.md`](../../.claude/rules/api.md)

## Run, build, test

```bash
pnpm --filter @gateway/api-contract run build      # tsc -> dist/
pnpm --filter @gateway/api-contract run test
pnpm --filter @gateway/api-contract run typecheck
pnpm --filter @gateway/api-contract run lint
```

## Must never

- Make a breaking `/v1` change — the API is additive-only (RULES.md §5.1).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
