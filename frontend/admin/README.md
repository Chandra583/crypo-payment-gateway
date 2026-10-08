# frontend/admin

Staff console on its own origin behind SSO + hardware keys; internal-only.

- **Canonical name:** `admin` (charter §2.5)
- **Package:** `@gateway/admin`
- **Status:** health-endpoint-only skeleton; no domain logic yet.
- **Uses packages:** none yet.

## Owning design docs

- [`05-lld-security-dashboard-ops.md`](../../docs/design/05-lld-security-dashboard-ops.md) §6 (admin console)
- [`DESIGN.md`](../../docs/design/DESIGN.md) II.5.6
- [`.claude/rules/frontend.md`](../../.claude/rules/frontend.md)

## Run, build, test

```bash
pnpm --filter @gateway/admin run dev        # next dev on port 3003
pnpm --filter @gateway/admin run build
pnpm --filter @gateway/admin run start      # next start on port 3003
pnpm --filter @gateway/admin run test
pnpm --filter @gateway/admin run typecheck
pnpm --filter @gateway/admin run lint
```

Health: `GET http://localhost:3003/v1/health`. CI's gate 5 starts this app on port 3103 and gate 4 scans its `.next/static` after build.

## Must never

- Share an origin with the dashboard or skip SSO + hardware keys; listed staff actions need dual control, initiator ≠ approver (RULES.md §4.10).
- Give silent support access — view-as is consented, banner-disclosed and fully audited (RULES.md §4.11).
- Expose secrets or raw KYB documents beyond purpose-logged access (RULES.md §4.19).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
