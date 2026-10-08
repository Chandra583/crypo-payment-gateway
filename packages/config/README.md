# packages/config

Typed env/config schemas per service and the chain catalog loaders.

- **Package:** `@gateway/config` — a shared library, never deployed alone
- **Status:** Buildable shell; the chain/asset catalog arrives at P1.T8 (blocked on GD-10).
- **Uses packages:** none yet.

## Owning design docs

- [`02-lld-chain.md`](../../docs/design/02-lld-chain.md) §1
- [`04-lld-data-billing.md`](../../docs/design/04-lld-data-billing.md) §2
- [`.claude/rules/security.md`](../../.claude/rules/security.md)

## Run, build, test

```bash
pnpm --filter @gateway/config run build      # tsc -> dist/
pnpm --filter @gateway/config run test
pnpm --filter @gateway/config run typecheck
pnpm --filter @gateway/config run lint
```

## Must never

- Carry a secret value — secrets come from Secrets Manager at runtime (RULES.md §4.2).
- Hardcode tolerances, dust floors or value tiers — they come from `chain_policy` (RULES.md §3.17).
- Hardcode or chain-fetch asset decimals — they come from the `assets` table (RULES.md §2.1).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
