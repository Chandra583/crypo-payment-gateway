# backend/api

Public REST `/v1` + dashboard BFF + staff surface — the single ingress for business logic. Also hosts the address service module (DESIGN II.1.4).

- **Canonical name:** `api` (charter §2.5)
- **Package:** `@gateway/api`
- **Status:** health-endpoint-only skeleton; no domain logic yet.
- **Uses packages:** none yet.

## Owning design docs

- [`03-lld-api-integrations.md`](../../docs/design/03-lld-api-integrations.md) §1–§4
- [`DESIGN.md`](../../docs/design/DESIGN.md) II.2; I §1.6 note 1
- [`.claude/rules/api.md`](../../.claude/rules/api.md)

## Run, build, test

```bash
pnpm --filter @gateway/api run build
pnpm --filter @gateway/api run start      # node dist/main.js on port 3000 (or $PORT)
pnpm --filter @gateway/api run test
pnpm --filter @gateway/api run typecheck
pnpm --filter @gateway/api run lint
```

Health: `GET http://localhost:3000/v1/health` (the signer's frozen route, 02-lld §9.1).

## Must never

- Perform chain I/O inline — it enqueues (DESIGN I §1.6 note 1).
- Answer with an error slug outside the closed 20-slug catalog (RULES.md §5.5).
- Ignore `Idempotency-Key` on a POST; it is required on money-mutating POSTs (RULES.md §5.3).
- Offer a private-key export, raw-key read or generic sign-blob endpoint — ever (RULES.md §4.1).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
