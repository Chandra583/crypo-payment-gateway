# backend/

Server-side NestJS deployables: the public API plus the long-running workers. Each folder is a canonical service name from charter §2.5, verbatim.

| Workspace | Package | Role | Default port |
|---|---|---|---|
| [`api/`](api/README.md) | `@gateway/api` | Public REST `/v1` + dashboard BFF + staff surface | 3000 |
| [`watcher-evm/`](watcher-evm/README.md) | `@gateway/watcher-evm` | EVM deposit detection (one codebase, 6 per-chain deployments) | 3010 |
| [`watcher-tron/`](watcher-tron/README.md) | `@gateway/watcher-tron` | TRON deposit detection | 3011 |
| [`confirmator/`](confirmator/README.md) | `@gateway/confirmator` | Confirmation policy engine; sole writer of `settled` | 3012 |
| [`sweeper/`](sweeper/README.md) | `@gateway/sweeper` | Gas top-up + direct-sweep orchestration | 3013 |
| [`payout/`](payout/README.md) | `@gateway/payout` | Single sends at MVP; batch lane phase-2 | 3014 |
| [`webhook-dispatcher/`](webhook-dispatcher/README.md) | `@gateway/webhook-dispatcher` | Outbox relay + signed delivery | 3015 |
| [`billing/`](billing/README.md) | `@gateway/billing` | Plans, metering, fee ledger | 3016 |
| [`pricing/`](pricing/README.md) | `@gateway/pricing` | Fiat quotes | 3017 |
| [`signer/`](signer/README.md) | `@gateway/signer` | **Isolated** signing service — the sole key custodian | 3018 |

Ports are the local defaults in each `src/main.ts`; deployments inject `PORT`/`HOST`. Today every service is a health-endpoint-only skeleton.

[`migrations/`](migrations/README.md) (`@gateway/migrations`, P1.T5) is not a service: it holds the schema (node-pg-migrate over raw SQL) and is run as a reviewed release step, never deployed. Every path under it needs the named human reviewer in `.github/CODEOWNERS` (RULES.md §6.10).

**`signer/` is special:** every path under it needs the named human reviewer in `.github/CODEOWNERS`, and so does any change to its dependencies (`docs/DEPENDENCY_POLICY.md`). Read [`signer/README.md`](signer/README.md) before touching it.

## What belongs here

Code that runs as a server process or owns server data — including `backend/migrations/` (landed with P1.T5). Browser UI goes in `frontend/`; code more than one workspace imports goes in `packages/`. A backend workspace never depends on a frontend workspace — CI blocks it ([ADR-0015](../docs/adr/0015-repo-layout-frontend-backend.md)).

## Run and test

```bash
pnpm --filter @gateway/confirmator run build
pnpm --filter @gateway/confirmator run start   # node dist/main.js, then GET http://localhost:3012/v1/health
pnpm --filter @gateway/confirmator run test
```

## Owning design docs

- Chain side (watchers, confirmator, sweeper, payout, signer): `docs/design/02-lld-chain.md`; DESIGN II.1
- API and webhooks: `docs/design/03-lld-api-integrations.md` §1–§4, §6; DESIGN II.2–II.3
- Billing and data: `docs/design/04-lld-data-billing.md`; DESIGN II.4
- Scoped rules: [`.claude/rules/`](../.claude/rules/) — blockchain, payments, api, database, security
