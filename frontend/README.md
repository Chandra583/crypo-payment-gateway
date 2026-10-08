# frontend/

Browser-facing Next.js 15 apps. Each folder is a canonical service name from charter §2.5, verbatim.

| Workspace | Package | Serves |
|---|---|---|
| [`checkout/`](checkout/README.md) | `@gateway/checkout` | Payer web, `pay.<domain>` |
| [`dashboard/`](dashboard/README.md) | `@gateway/dashboard` | Merchant web, `app.<domain>` |
| [`admin/`](admin/README.md) | `@gateway/admin` | Staff console on its own origin, internal-only |

Today these are health-endpoint-only skeletons: a placeholder page plus `GET /v1/health`.

## What belongs here

Code that runs in, or serves, a browser UI. Server processes and server-owned data go in `backend/`; code more than one workspace imports goes in `packages/`. A frontend workspace never depends on a backend workspace — CI blocks it ([ADR-0015](../docs/adr/0015-repo-layout-frontend-backend.md)).

## Run and test

```bash
pnpm --filter @gateway/checkout run dev      # next dev on port 3001 (dashboard 3002, admin 3003)
pnpm --filter @gateway/checkout run build
pnpm --filter @gateway/checkout run test
```

## Gates that watch this folder

- **Gate 4 — bundle scan:** after `build`, `infrastructure/ci/bundle-scan/scan.mjs` scans each app's `.next/static` for secrets and non-allowlisted env vars (RULES.md §4.14).
- **Gate 5 — headers/CSP:** `infrastructure/ci/headers-check/check.mjs` starts all three apps (ports 3101–3103) and asserts the security headers on live responses (RULES.md §4.15).
- **Gate 3 — SAST:** `.semgrep.yml` forbids non-`NEXT_PUBLIC_` `process.env` reads under `frontend/{checkout,dashboard,admin}/src/**` (the three apps are listed by name, so a new app must be added there).

## Owning design docs

- Checkout: `docs/design/03-lld-api-integrations.md` §5; `docs/design/DESIGN.md` II.2.6
- Dashboard and admin: `docs/design/05-lld-security-dashboard-ops.md` §5–§6; DESIGN II.5.4–II.5.6
- Scoped rules: [`.claude/rules/frontend.md`](../.claude/rules/frontend.md)
