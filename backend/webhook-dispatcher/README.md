# backend/webhook-dispatcher

Outbox relay, signed delivery, the retry ladder and the DLQ.

- **Canonical name:** `webhook-dispatcher` (charter §2.5)
- **Package:** `@gateway/webhook-dispatcher`
- **Status:** health-endpoint-only skeleton; no domain logic yet.
- **Uses packages:** none yet.

## Owning design docs

- [`03-lld-api-integrations.md`](../../docs/design/03-lld-api-integrations.md) §6
- [`DESIGN.md`](../../docs/design/DESIGN.md) II.3
- [`.claude/rules/api.md`](../../.claude/rules/api.md)

## Run, build, test

```bash
pnpm --filter @gateway/webhook-dispatcher run build
pnpm --filter @gateway/webhook-dispatcher run start      # node dist/main.js on port 3015 (or $PORT)
pnpm --filter @gateway/webhook-dispatcher run test
pnpm --filter @gateway/webhook-dispatcher run typecheck
pnpm --filter @gateway/webhook-dispatcher run lint
```

Health: `GET http://localhost:3015/v1/health` (the signer's frozen route, 02-lld §9.1).

## Must never

- Send an event outside the closed catalog (RULES.md §7.1).
- Follow redirects or skip the SSRF guard on egress (RULES.md §7.8, §4.17).
- Promise delivery ordering to consumers (RULES.md §7.9).
- Let a merchant's response drive state beyond delivery bookkeeping (RULES.md §7.11).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
