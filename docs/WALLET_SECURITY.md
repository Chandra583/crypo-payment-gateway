# WALLET_SECURITY — Gateway

**Purpose:** key-custody rules — the isolated `signer`, KMS envelope, derivation planes, policy guards, nonce contract, ceremony/rotation — plus the absolute prohibitions that bind humans and AI tooling alike.

**Sources (authoritative):** `docs/design/00-design-charter.md` §2.6 (signer pin), §2.1/§2.3; `docs/design/02-lld-chain.md` §9 (API §9.1, ceremony §9.3, guards §9.5, no-export §9.6, idempotency §9.7, nonce contract §9.9, audit §9.10) and §5.1 (derivation); `docs/design/DESIGN.md` II.1.7, II.5.2 (key zones, secret inventory, rotation table); GD-13/GD-56 in DESIGN IV.1; `docs/design/bootstrap/02-project-bootstrap.md` §12.

**Supersession:** This doc summarizes; docs/design/ governs until an explicit supersession note appears here.

## Absolute prohibitions (02-bootstrap §12 — kept verbatim-in-force; same rank as RULES.md)

Claude Code / AI tooling must NEVER receive production private keys; never print/commit keys; never put keys in source, CLAUDE.md, or docs; never expose production signing credentials through MCP; never broadcast production transactions via an agent; never use a production wallet for development. Development uses **testnet wallets only** (the 7 sandbox testnets); **prod and sandbox are separate master seeds** (02-lld §5.1). Agent-reachable credentials are testnet-only; `signer` and KMS are never agent-reachable (NFR-11; 02-bootstrap §15).

## The NO-export rule (permanent)

**There is no private-key export endpoint, no raw-key read, no generic sign-blob op — ever** (charter §2.1/§2.6; 02-lld §9.6; T §13 Avoid E5 — the single clearest anti-pattern this design deletes). There is also no admin route on the signer: rotation and ceremony are deploy-time procedures, not API. No service other than `signer` may hold KMS decrypt grants on seed material (NFR-11; RULES.md §8 class).

## Signer architecture (decided — 02-lld §9; DESIGN II.1.7)

- **Sole key custodian:** envelope-encrypted master seed under AWS KMS, unwrapped at boot into an mlock'd sodium buffer (zeroized on exit; keys never enter V8 strings ⚠ BIP-32 lib support), HD derivation in-service.
- **Isolation:** private subnet, no outbound internet except the KMS VPC endpoint; **no RPC access** (chain context is supplied and validated, never fetched); inbound = mTLS CN allow-list only (`api` derive-only, `sweeper` sweep/topup, `payout` payout).
- **Four allow-listed ops + health:** DeriveAddress, SignSweep, SignGasTopup, SignPayout (+ NonceObservation); transport mTLS HTTP/1.1 + JSON; all requests carry `X-Idempotency-Key`; all responses carry `audit_id`.
- **Policy guards at the signature boundary (02-lld §9.5):** (a) SignSweep — `from` re-derives exactly, is live-bound to the payment; **`to` MUST equal the live registered payout binding** (and the job snapshot); amount ≤ confirmed deposit; fees ≤ per-chain caps; state ∈ {confirmed, energy_provisioning, sweeping}. (b) SignGasTopup — operator plane only; `to` must be a platform deposit address (or self for stake ops); amount ≤ 2× p99. (c) SignPayout — pre-registered activation-elapsed destination or `approval_ref`. (d) DeriveAddress — DB-first: never derives an index Postgres hasn't allocated. A fully compromised `sweeper` cannot redirect funds (I-2); refusals page.
- **Refusal codes (P-06, canonical enum):** `REFUSED_DESTINATION_NOT_ACTIVE | REFUSED_AMOUNT_EXCEEDS_CONFIRMED | REFUSED_CALLER_NOT_ALLOWED | REFUSED_OP_NOT_ALLOWED | REFUSED_STALE_BINDING | REFUSED_NONCE_CONFLICT | REFUSED_MALFORMED_TX` — refusals are first-class audit rows; a refusal spike is the intrusion signal.
- **Audit:** append-only, hash-chained `signing_audit` (`aud_`), every approval **and refusal** recorded before the response leaves; daily anchor into the audit stream; 7-year financial retention class (04-lld §7.1).
- **Nonce contract (frozen, EVM — 02-lld §9.9):** signer owns allocation (`chain_nonces`, `SELECT … FOR UPDATE`, `n = max(next_nonce, max_observed_pending)`); observations may only raise the counter (external spend ⇒ P1); bumps reuse the audited nonce; reaper cancels stale allocations with 0-value self-transfers.
- **TRON:** node-built `raw_data` is decoded and must semantically equal the declared intent; EVM txs are constructed inside the signer — callers never submit EVM bytes.

## Derivation planes (charter §2.3; details in `docs/BLOCKCHAIN_SPEC.md`)

One BIP-32 master per environment; deposit planes (`m/44'/60'/0'/0/i`, `m/44'/195'/0'/0/i`) and operator planes (`…/1'/0/k`) never share an account subtree; `merchant-xpub` (phase-2) is refused for signing by plane check.

## Ceremony, rotation, DR

- **Ceremony (02-lld §9.3):** per-environment two-operator ceremony generates a 256-bit seed, derives verification vectors, wraps under a KMS data key (`signer_keys` holds ciphertext + wrapped DEK + `key_version`); boot self-tests vectors and refuses to serve on mismatch. **No mnemonic is ever displayed — DR relies on KMS durability + ciphertext backups, not paper shards.** Seed ceremony executed + documented and KMS restore drill passed are GA DoD 22.
- **Rotation (05-lld §2.3):** master seed rotates **only on suspected compromise** (RB-08: freeze derivation → new plane via ceremony → priority-sweep old plane) — scheduled rotation deliberately avoided ⚠ revisit annually; gas-wallet keys rotate on compromise/migration under dual control.
- **Open hardening items:** **GD-13** — CloudHSM/MPC upgrade path + Shamir-offline-backup question (post-GA/annual); **GD-56** — seed-DR & KMS regional-outage posture (KMS-durability-only vs multi-region key replication vs sharded offline backup; leadership + B sign-off) — **BLOCKS first mainnet alpha**; human gate G3; ADR stub `docs/adr/0010-seed-dr-kms-outage.md`. Surface GD-56 in every phase report until closed.

## Gas wallets (custody-adjacent)

Per-chain operator gas wallets + `energy-stake-tron` live in `signer` under the same discipline; funding is a manual treasury runbook action (RB-05); **no withdrawal op exists at MVP** (CR-17; phase-2 revisit = GD-17); every outflow lands on a platform deposit address or a self/stake op (I-5).

## Repo-operational notes

- Signer v1 is the first spine node after Foundations (DESIGN III.1 `F→S`); policy guards are four-eyes-reviewed on every change (DESIGN III.5; CODEOWNERS).
- GD-58 (absolute fee-cap semantics: `chain_policy` value vs `fee_cap_ratio_bps`) must be resolved or defaulted before the guard is implemented (PHASES.md P1 exit gate).
- Tests: policy-guard table tests incl. refusal codes (DESIGN III.4 L1); red-team unregistered-destination sign attempt fails and pages (DoD 4); replayed sign returns byte-identical bytes without burning a nonce (DoD 5).
