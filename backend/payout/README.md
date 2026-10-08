# backend/payout

Outbound sends: single sends at MVP (overpaid-surplus returns); the batch lane is phase-2.

- **Canonical name:** `payout` (charter §2.5)
- **Package:** `@gateway/payout`
- **Status:** health-endpoint-only skeleton; no domain logic yet.
- **Uses packages:** none yet.

## Owning design docs

- [`02-lld-chain.md`](../../docs/design/02-lld-chain.md) §10
- [`03-lld-api-integrations.md`](../../docs/design/03-lld-api-integrations.md) §2.4
- [`.claude/rules/blockchain.md`](../../.claude/rules/blockchain.md)

## Run, build, test

```bash
pnpm --filter @gateway/payout run build
pnpm --filter @gateway/payout run start      # node dist/main.js on port 3014 (or $PORT)
pnpm --filter @gateway/payout run test
pnpm --filter @gateway/payout run typecheck
pnpm --filter @gateway/payout run lint
```

Health: `GET http://localhost:3014/v1/health` (the signer's frozen route, 02-lld §9.1).

## Must never

- Re-send without re-polling `getTxStatus` first, or allocate an EVM nonce twice (RULES.md §3.10).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
