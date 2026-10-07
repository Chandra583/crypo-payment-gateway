# ADR-0003 — Blockchain strategy: 6 EVM + TRON, 7 testnets, chains-as-config, dual RPC vendors

**Status:** Accepted (recorded from design, 2026-10-05) — pre-made by charter §2.2/§2.4; records, does not re-open

## Context

The draft proposed "Ethereum and BNB Smart Chain first" and "viem or ethers after evaluating." The teardown shows stale chain curation and four bundled web3 libraries as anti-patterns (T §4, §13 Avoid); TRON is where stablecoin payment volume lives and cannot be an afterthought.

## Decision

- **Chains at launch:** Ethereum, BNB Smart Chain, Polygon PoS, Arbitrum One, OP Mainnet, Base + **TRON first-class** (own watcher, derivation plane `m/44'/195'`, energy manager, `energy_provisioning` state). Sandbox: Sepolia, BSC Testnet, Polygon Amoy, Arbitrum Sepolia, OP Sepolia, Base Sepolia, TRON Nile.
- **Chains are configuration** (DESIGN I.4 #4): one EVM code path + one TRON path behind the thin `chain-adapter` (viem / TronWeb 6; interface frozen at 02-lld §1.2); adding a chain = one `watcher-evm` deployment + config (NFR-10); coverage pages generate from the live `chains`/`assets` catalog.
- **Two managed RPC vendors per chain** with health-scored failover and the pinned consistency guard (finalized-hash divergence freezes the chain). Vendor pair selection = **GD-05** (ADR-0009).
- Detection is server-side ranged scanning, never payer-submitted hashes; per-chain confirmation policy with provisional-vs-final credit (charter §2.8; 02-lld §4.1).

## Consequences

One spelling of ChainKeys everywhere (CR-02a); no per-chain forks of business logic; TRON's energy economics become a first-class operational system (GD-11/GD-20); token contract addresses + decimals must be confirmed per chain incl. testnets (**GD-10, blocks testnet E2E**); BTC and further chains are future config, not MVP scope.

## Sources

`docs/design/00-design-charter.md` §2.2, §2.4, §2.8; `docs/design/DESIGN.md` I.4 #4, II.1.1–II.1.3; `docs/design/02-lld-chain.md` §1–§4, §8; `docs/design/bootstrap/02-project-bootstrap.md` §2 (deviation 3), §5.
