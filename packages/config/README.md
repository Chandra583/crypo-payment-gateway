# packages/config

Typed env/config schemas per service, and the reviewed chain/asset catalog.

- **Package:** `@gateway/config` — a shared library, never deployed alone
- **Status:** The GD-10 catalog built at P1.T8.S1 (2026-10-15), AWAITING_HUMAN (named review, as for a migration).
- **Uses packages:** `@gateway/shared` (ChainKeys).

## The catalog

`src/catalog.ts` is the operator-confirmed list (GD-10; `docs/ASSET_CATALOG.md` has each row's issuer source and the explorer cross-check): 14 chains, 14 native coins, 18 stablecoins, and 32 `chain_policy` rows. `catalogProblems()` holds its rules (ChainKeys exactly, lower-case EVM / base58 TRON addresses, USDT/USDC only at launch, one native per chain, a policy row per token, the tier on chain-wide rows only), each proven by a planted defect in `catalog.spec.ts` (20 tests, 15 planted defects; 21 with the package test). `backend/migrations` rendered migration 007 from it, and 007 is frozen: a later change here ships as a new forward migration, and the DB gate proves the loaded tables equal this catalog, whole.

## Owning design docs

- [`02-lld-chain.md`](../../docs/design/02-lld-chain.md) §1
- [`04-lld-data-billing.md`](../../docs/design/04-lld-data-billing.md) §2
- [`.claude/rules/security.md`](../../.claude/rules/security.md)

## Run, build, test

```bash
pnpm --filter @gateway/config run build      # tsc -> dist/
pnpm --filter @gateway/config run test
pnpm --filter @gateway/config run typecheck
pnpm --filter @gateway/config run lint
```

## Must never

- Carry a secret value — secrets come from Secrets Manager at runtime (RULES.md §4.2).
- Be read at run time. The catalog is reviewed reference data that migration 007 loads; services read decimals from `assets` (RULES.md §2.1) and limits from `chain_policy` (RULES.md §3.17), never from this package.
- Chain-fetch decimals for use. An on-chain read is only a check against the catalog (GD-83), never a source.

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
