# packages/chain-adapter

The frozen `ChainAdapter` interface with viem (EVM) and TronWeb 6 (TRON) implementations and the RPC vendor pool.

- **Package:** `@gateway/chain-adapter` — a shared library, never deployed alone
- **Status:** Buildable shell; filled with the chain spine (Phase 2).
- **Uses packages:** none yet.

## Owning design docs

- [`02-lld-chain.md`](../../docs/design/02-lld-chain.md) §1
- [`DESIGN.md`](../../docs/design/DESIGN.md) II.1.1
- [`.claude/rules/blockchain.md`](../../.claude/rules/blockchain.md)

## Run, build, test

```bash
pnpm --filter @gateway/chain-adapter run build      # tsc -> dist/
pnpm --filter @gateway/chain-adapter run test
pnpm --filter @gateway/chain-adapter run typecheck
pnpm --filter @gateway/chain-adapter run lint
```

## Must never

- Be bypassed: shipped code reaches a chain only through this package and the two managed RPC vendors (RULES.md §3.9).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
