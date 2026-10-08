# packages/auth

HMAC request canonicalization and verification, API-key lookup, session and step-up helpers.

- **Package:** `@gateway/auth` — a shared library, never deployed alone
- **Status:** Buildable shell; filled at P1.T7.
- **Uses packages:** none yet.

## Owning design docs

- [`03-lld-api-integrations.md`](../../docs/design/03-lld-api-integrations.md) §1
- [`DESIGN.md`](../../docs/design/DESIGN.md) II.2.2, II.5.3
- [`.claude/rules/security.md`](../../.claude/rules/security.md)

## Run, build, test

```bash
pnpm --filter @gateway/auth run build      # tsc -> dist/
pnpm --filter @gateway/auth run test
pnpm --filter @gateway/auth run typecheck
pnpm --filter @gateway/auth run lint
```

## Must never

- Accept a signature outside the ±300 s window or a canonical string other than the frozen 4-line form (RULES.md §5.2).
- Issue JWT session tokens or JS-readable auth tokens (RULES.md §4.5).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
