# packages/observability

OpenTelemetry wiring, the structured logger with its CI-tested redaction deny-list, and metric names.

- **Package:** `@gateway/observability` — a shared library, never deployed alone
- **Status:** Buildable shell.
- **Uses packages:** none yet.

## Owning design docs

- [`05-lld-security-dashboard-ops.md`](../../docs/design/05-lld-security-dashboard-ops.md) §8
- [`DESIGN.md`](../../docs/design/DESIGN.md) II.5.8
- [`docs/OBSERVABILITY.md`](../../docs/OBSERVABILITY.md)

## Run, build, test

```bash
pnpm --filter @gateway/observability run build      # tsc -> dist/
pnpm --filter @gateway/observability run test
pnpm --filter @gateway/observability run typecheck
pnpm --filter @gateway/observability run lint
```

## Must never

- Log auth headers, cookies, secrets, TOTP codes or key material (RULES.md §9.2).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
