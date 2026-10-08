# backend/signer

The isolated signing service — the **sole key custodian**. Today it is the thinnest skeleton on purpose: no crypto dependency, no KMS client, no key handling.

- **Canonical name:** `signer` (charter §2.5)
- **Package:** `@gateway/signer`
- **Status:** health-endpoint-only skeleton; no domain logic yet.
- **Uses packages:** none yet.

## Owning design docs

- [`02-lld-chain.md`](../../docs/design/02-lld-chain.md) §9
- [`DESIGN.md`](../../docs/design/DESIGN.md) II.1.7
- [`00-design-charter.md`](../../docs/design/00-design-charter.md) §2.6
- [`docs/adr/0007-signer-architecture.md`](../../docs/adr/0007-signer-architecture.md)
- [`.claude/rules/security.md`](../../.claude/rules/security.md)

## Run, build, test

```bash
pnpm --filter @gateway/signer run build
pnpm --filter @gateway/signer run start      # node dist/main.js on port 3018 (or $PORT)
pnpm --filter @gateway/signer run test
pnpm --filter @gateway/signer run typecheck
pnpm --filter @gateway/signer run lint
```

Health: `GET http://localhost:3018/v1/health` (the signer's frozen route, 02-lld §9.1).

**Review rule.** Every path under `backend/signer/` has a named human reviewer in `.github/CODEOWNERS`, and any change to its dependencies needs one too (`docs/DEPENDENCY_POLICY.md`; the `renovate.json` signer rule). Agents never reach this service (RULES.md §10.2).

## Must never

- Offer key export, raw-key read or a generic sign-blob operation — ever (RULES.md §4.1).
- Reach the internet: it sits in a no-egress subnet with only the KMS VPC endpoint (charter §2.6, §2.14).
- Sign a sweep whose destination differs from the live registered payout binding — refuse and page (RULES.md §3.1).
- Release a money-moving signature before its append-only audit row is written (RULES.md §3.16).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
