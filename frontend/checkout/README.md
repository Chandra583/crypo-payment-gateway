# frontend/checkout

Payer-facing hosted checkout at `pay.<domain>`: rail picker, quote lock and countdown, deposit address + locally rendered QR, live payment status.

- **Canonical name:** `checkout` (charter §2.5)
- **Package:** `@gateway/checkout`
- **Status:** health-endpoint-only skeleton; no domain logic yet.
- **Uses packages:** none yet.

## Owning design docs

- [`03-lld-api-integrations.md`](../../docs/design/03-lld-api-integrations.md) §5 (checkout app LLD)
- [`DESIGN.md`](../../docs/design/DESIGN.md) II.2.6
- [`.claude/rules/frontend.md`](../../.claude/rules/frontend.md)

## Run, build, test

```bash
pnpm --filter @gateway/checkout run dev        # next dev on port 3001
pnpm --filter @gateway/checkout run build
pnpm --filter @gateway/checkout run start      # next start on port 3001
pnpm --filter @gateway/checkout run test
pnpm --filter @gateway/checkout run typecheck
pnpm --filter @gateway/checkout run lint
```

Health: `GET http://localhost:3001/v1/health`. CI's gate 5 starts this app on port 3101 and gate 4 scans its `.next/static` after build.

## Must never

- Imply payment success before the backend has verified it; rendered states map 1:1 to canonical states (RULES.md §2.16).
- Ship a secret or a non-allowlisted env var in the client bundle — gate 4 scans every build (RULES.md §4.14).
- Load a third-party origin or analytics, or show the payer `metadata`, `app_id` or ledger data (RULES.md §4.16).
- Send a QR or secret to a third-party URL — QR codes are rendered locally (RULES.md §4.15).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
