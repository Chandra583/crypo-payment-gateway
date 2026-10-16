# packages/

Shared TypeScript libraries. They are imported by the deployables in `frontend/` and `backend/` and are **never deployed alone**. A package exists only when more than one workspace needs it (03-graph-os-core §72 rule) — domain logic lives in its owning service.

| Package | Holds | Status |
|---|---|---|
| [`shared/`](shared/README.md) | The one vocabulary source: ID prefixes, state enums, ChainKeys, event names | Filled (P1.T2.S1) |
| [`chain-adapter/`](chain-adapter/README.md) | The frozen `ChainAdapter` interface; viem + TronWeb 6 implementations | Prep (P2.T3.S1, vendor-free): interface, fakes, conformance suite, pool logic |
| [`ledger/`](ledger/README.md) | Posting library R1–R9 + `gas_cost` DTO | Shell (P1.T6) |
| [`api-contract/`](api-contract/README.md) | `openapi.yaml`, the API source of truth, + generated types | Shell (P1.T7) |
| [`auth/`](auth/README.md) | HMAC canonicalization, key verify, session/step-up helpers | Shell (P1.T7) |
| [`observability/`](observability/README.md) | OTel wiring, logger + redaction deny-list, metric names | Shell |
| [`config/`](config/README.md) | Typed env/config schemas; chain catalog loaders | Shell |

## What belongs here

Code imported by more than one workspace. Code for one service lives in that service's folder; browser UI goes in `frontend/`; server processes go in `backend/` ([ADR-0015](../docs/adr/0015-repo-layout-frontend-backend.md)).

## Build and test

```bash
pnpm --filter @gateway/shared run build      # tsc -> dist/
pnpm --filter @gateway/shared run test       # vitest
pnpm --filter @gateway/shared run typecheck
```

`packages/ledger/` has a named human reviewer in `.github/CODEOWNERS` (RULES.md §11.5).

## Owning design docs

- Package list and rules: `docs/design/bootstrap/03-graph-os-core.md` §72 (layout superseded by ADR-0015; contents unchanged)
- Per package: see each package's README
