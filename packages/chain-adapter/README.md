# packages/chain-adapter

The frozen `ChainAdapter` interface, address helpers and the RPC provider pool logic; the viem (EVM) and TronWeb 6 (TRON) implementations arrive with P2.T3.S1 once the RPC vendors are signed (GD-05).

- **Package:** `@gateway/chain-adapter` — a shared library, never deployed alone
- **Status:** **Prep (vendor-free part of P2.T3.S1), 2026-10-16**, operator-authorized ahead of GD-05. No network access, no vendor, no new dependency. AWAITING_HUMAN (review).
- **Uses packages:** `@gateway/shared` (ChainKey, ChainFamily).

## Owning design docs

- [`02-lld-chain.md`](../../docs/design/02-lld-chain.md) §1
- [`DESIGN.md`](../../docs/design/DESIGN.md) II.1.1
- [`.claude/rules/blockchain.md`](../../.claude/rules/blockchain.md)

## What is here

| Entry | Contents |
|---|---|
| `@gateway/chain-adapter` | `types.ts`: 02-lld §1.1 and the §1.2 FROZEN interface, verbatim (signatures pinned by `types.spec.ts`), plus `ChainIdProbe` for the pool's chain-id check. `errors.ts`: stable `code`s. Address helpers: EVM (any case in, lower-case out, GD-10 Q4; no EIP-55 check until viem — operator ruling 2026-10-16) and TRON base58check ↔ `41…` hex and the 20-byte log form, with `node:crypto` only. `pool/`: health scoring (the worst of errors incl. 429s, head lag and latency — GD-89), failover with 5-minute hysteresis, CU budgets (70/20/10, degrade at 20 % and 5 %), and `ProviderPool` with the consistency guard (`scanRange` is the only way in; one vendor per range; failover mid-scan or mid-check → `RangeAborted`; anchor check on every vendor change → `VendorBehind` / `ReorgSuspected` / `VendorDivergence` + an in-memory freeze that two distinct people clear — the durable, authenticated freeze is P2.T6.S2's) |
| `@gateway/chain-adapter/testing` | **Tests only, never production code.** `FakeChain` + `FakeChainAdapter` (EVM and TRON, deterministic, reorgs, faults), `standardFixture`, reorg fixtures (RULES.md §8.7), and the reusable suites `describeChainAdapterConformance` (18 black-box cases, safe on a live testnet) and `describeChainAdapterScenarios` (driven cases: drop, re-inclusion, orphaned logs, finality guards, failed transfers, idempotent broadcast). Built into `dist` (unlike `@gateway/ledger`'s internal `testing/`), with no vitest import at run time: `dist` is CommonJS, so the suites take `describe`/`it` from the caller |

Pinned where the design is silent, open points as GD rows (`docs/DECISION_LOG.md` GD-87…GD-90): a block above head is `BlockNotFound`; an inverted range, no contracts or too many topic2 addresses is `InvalidQuery`; balances default to `'latest'`; timestamps in seconds; TRON log indexes block-level; hashes EVM `0x`+64 hex, TRON 64 hex; TRON never lists `'safe'` (it aliases finalized). The Transfer `topic0` is not in source (a 64-hex value gate 1 flags); the fake uses a marker and the real value comes with the implementations.

## Run, build, test

```bash
pnpm --filter @gateway/chain-adapter run build      # tsc -> dist/ (incl. dist/testing)
pnpm --filter @gateway/chain-adapter run test       # 129 tests: types, addresses, fakes, suites ×3, pool
pnpm --filter @gateway/chain-adapter run typecheck
pnpm --filter @gateway/chain-adapter run lint
```

## Must never

- Be bypassed: shipped code reaches a chain only through this package and the two managed RPC vendors (RULES.md §3.9).
- Mix vendors inside one range scan, or commit a range that a failover interrupted (02-lld §1.3).
- Trust decimals from a chain at run time: they come from `assets` (02-lld §1.1).

Placement and layout: [ADR-0015](../../docs/adr/0015-repo-layout-frontend-backend.md).
