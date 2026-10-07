# DEPENDENCY_POLICY.md — supply-chain policy (P0.T4.S1)

**Sources:** `docs/design/bootstrap/02-project-bootstrap.md` §33, §34, §35, §36, §42 P6; `docs/design/05-lld-security-dashboard-ops.md` §2.4 (gate 2); `docs/design/bootstrap/01-stack-and-workflow.md` A.3 (R4, R6); `docs/design/bootstrap/03-graph-os-core.md` §72 (signer isolation note).

## 1. Lockfile-only installs

- All installs go through pnpm with a committed `pnpm-lock.yaml`; CI uses `pnpm install --frozen-lockfile` — a lockfile drift fails the build.
- No `npm install`, no ad-hoc global installs in CI, no resolution overrides without a recorded reason in the PR description (02-bootstrap §33: "no new libraries without a recorded reason").
- Every PR that changes the lockfile gets its **lockfile diff inspected** by the reviewer before merge (02-bootstrap §34).

## 2. Audit gate (blocking)

Per 05-lld §2.4 gate 2, blocking on every lockfile change:

- `pnpm audit` — build fails on high/critical advisories without a recorded, time-boxed exception.
- A supply-chain scanner (Socket-class) on lockfile changes — flags install scripts, network/filesystem access, typosquats, maintainer changes.
- Renovate (or equivalent) provides patch cadence; updates still flow through the same gates.

The gate is wired (failing closed) in `.github/workflows/ci.yml` from Phase 0; the real tooling lands in Phase 1 (PHASES.md Phase 1 exit: six gates blocking).

## 3. High-risk dependency rule

- **`services/signer` imports only vetted packages** (03-graph-os-core §72): any new or updated dependency in the signer's graph requires a named human reviewer via CODEOWNERS, in the same class as migrations and financial logic (02-bootstrap §34; 05-lld §2.4 gate 6 discipline).
- Dependencies touching crypto primitives, key handling, HMAC/signature verification, or money arithmetic are high-risk everywhere: adoption requires a recorded decision (why, alternative, risk) in the PR, and removal of any unused high-risk dependency is part of the change.
- No dependency may be added to satisfy an agent's convenience: tools and packages agents introduce follow the same provenance rule as plugins (01-stack A.3 R6 — registry-listed, decision recorded).
- Agents MUST NOT weaken, skip, or threshold-loosen this gate (A.3 R4).

## 4. What never enters the dependency tree

- Smart-contract tooling (OpenZeppelin, Foundry, Slither) — dormant, no contracts in MVP (02-bootstrap §32; GD-12).
- Packages that read `process.env` into client bundles outside the `NEXT_PUBLIC_` allowlist (05-lld §2.4 gates 3–4).
- Anything embedding an MCP/agent workflow into shipped application code (02-bootstrap §31).
