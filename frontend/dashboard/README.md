# frontend/dashboard

Merchant web at `app.<domain>`: onboarding/KYB, apps and API keys, payments, RBAC, step-up.

- **Canonical name:** `dashboard` (charter §2.5)
- **Package:** `@gateway/dashboard`
- **Status:** health-endpoint-only skeleton; no domain logic yet.
- **Uses packages:** none yet.

## Owning design docs

- [`05-lld-security-dashboard-ops.md`](../../docs/design/05-lld-security-dashboard-ops.md) §3 (auth), §5 (dashboard IA)
- [`DESIGN.md`](../../docs/design/DESIGN.md) II.5.3–II.5.6
- [`.claude/rules/frontend.md`](../../.claude/rules/frontend.md)

## Run, build, test

```bash
pnpm --filter @gateway/dashboard run dev        # next dev on port 3002
pnpm --filter @gateway/dashboard run build
pnpm --filter @gateway/dashboard run start      # next start on port 3002
pnpm --filter @gateway/dashboard run test
pnpm --filter @gateway/dashboard run typecheck
pnpm --filter @gateway/dashboard run lint
```

Health: `GET http://localhost:3002/v1/health`. CI's gate 5 starts this app on port 3102 and gate 4 scans its `.next/static` after build.

## Must never

- Use JWT session tokens or any JS-readable auth token — sessions are server-side, opaque, `__Host-` cookies (RULES.md §4.5).
- Change a payout destination, reveal a webhook secret or create an API key without step-up (RULES.md §4.7).
- Ship a secret or a non-allowlisted env var in the client bundle (RULES.md §4.14).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
