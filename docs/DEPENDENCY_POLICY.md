# DEPENDENCY_POLICY.md — supply-chain policy (P0.T4.S1)

**Sources:** `docs/design/bootstrap/02-project-bootstrap.md` §33, §34, §35, §36, §42 P6; `docs/design/05-lld-security-dashboard-ops.md` §2.4 (gate 2); `docs/design/bootstrap/01-stack-and-workflow.md` A.3 (R4, R6); `docs/design/bootstrap/03-graph-os-core.md` §72 (signer isolation note); `docs/design/00-design-charter.md` §2.4 (pinned stack); `docs/design/bootstrap/04-graph-catalog-roles.md` §2.21 (graph 20, dependency review); `PHASES.md` §3 (P1 graph list). Summarize-and-point per 02-bootstrap §19; the design package wins on divergence.

## 1. Lockfile-only installs

- All installs go through pnpm with a committed `pnpm-lock.yaml`; CI uses `pnpm install --frozen-lockfile` — a lockfile drift fails the build.
- **Pinned engines (charter §2.4):** Node 22 LTS via `"engines"` + `engine-strict=true` in `.npmrc`; the exact pnpm version via the root `package.json` `"packageManager"` field (Corepack). CI runs the pinned versions only; a build on an unpinned engine is a defect. Terraform provider versions are pinned via the committed `.terraform.lock.hcl`.
  > **Mechanism correction, 2026-10-08 (P1.T1).** The requirement stands unchanged; only the *location* moved. **pnpm 11.13.0 does not read `engine-strict` from `.npmrc`** — `pnpm config get engine-strict` returns `undefined` when it is set there. The enforcing key is **`engineStrict: true` in `pnpm-workspace.yaml`**. As implemented: `.nvmrc` = `22`; root `package.json` carries `engines.node ">=22 <23"` + `engines.pnpm ">=11 <12"` + `packageManager "pnpm@11.13.0"`; `pnpm-workspace.yaml` carries `engineStrict: true`; `.npmrc` keeps `engine-strict=true` as defence-in-depth for a stray `npm` call only. **Verified empirically, not assumed:** `pnpm install` exits **1** on Node v24.18.0 ("Expected version: >=22 <23") and **0** on Node v22.23.3. `pnpm-workspace.yaml` is the authoritative pin.
  >
  > **Generalized: `pnpm-workspace.yaml` is where pnpm 11 config lives.** Three settings this policy references were all relocated out of `.npmrc` / `package.json` by pnpm 10+, and pnpm 11 **silently ignores two of them** in their documented-here locations — `package.json` → `pnpm.overrides` at least warns ("The `pnpm` field in package.json is no longer read by pnpm"), while `.npmrc` → `engine-strict` fails silently. All three now live in `pnpm-workspace.yaml`: **`engineStrict`** (§1), **`onlyBuiltDependencies`** (§6), **`overrides`** (§1). When adding any future pnpm setting named by this policy, **test it functionally** — do not trust the file it is written in, and do not trust `pnpm config get` either. That check is actively misleading here: run at this repo root, `pnpm config get engine-strict` returns `true`, but not because `.npmrc` is honoured — pnpm surfaces `pnpm-workspace.yaml`'s `engineStrict` under the kebab-case alias. A scratch project carrying only `.npmrc engine-strict=true` returns `undefined` **and installs successfully on the wrong Node**. The only trustworthy check is to make the setting matter and observe the exit code (for the engine pin: switch Node and confirm `pnpm install` exits 1).
- No `npm install`, no ad-hoc global installs in CI, no resolution overrides without a recorded reason in the PR description (02-bootstrap §33: "no new libraries without a recorded reason").
  > **Override register (every active override, with its reason — 2026-10-08, updated 2026-11-17).** Three overrides are in force. **`next>postcss: 8.5.29`** (scoped to the one consumer, exact version — not a repo-wide caret) — `next@15.5.27` pins postcss to the exact version `8.4.31`, which carries four advisories (2 high, 2 moderate: arbitrary `.map` file disclosure and path traversal via attacker-controlled `sourceMappingURL`; XSS via unescaped `</style>`). §2 forbids shipping with a high advisory, charter §2.4 pins Next.js **15** so a major upgrade is unavailable, and the highest patched range is `>=8.5.23` — so an override is the only route. Resolves to 8.5.29, a semver-compatible minor inside postcss 8.x. Scope: build-time CSS tooling, not a direct dependency of any workspace, never on a money path — so §3's high-risk classes are not engaged. **Two** paths reach it, not one: `next` (the vulnerable pin, in `frontend/{checkout,dashboard,admin}`) and `vite@8.3.3 → @vitest/mocker → vitest` (already resolving ≥8.5.23 on its own). The override is therefore scoped to `next>postcss` and the tree still converges on a single postcss 8.5.29 — verified with `pnpm why postcss -r`. Verified after applying: `pnpm audit` reports **0 vulnerabilities at both `--audit-level high` and `moderate`**, and all three Next apps still build, test and serve `GET /v1/health`. **Retire this override when a 15.x release bumps its own postcss pin past 8.5.23.** Full rationale lives beside the entry in `pnpm-workspace.yaml`.
  >
  > **Added 2026-11-17 (gate 2 audit fix, advisories published after `main` went green on 2026-10-16):** (1) **`express>body-parser: 2.4.0`** — `express@5.2.1` (the pinned peer of `@nestjs/platform-express`, the HTTP layer of every NestJS service) pins body-parser to 2.3.0, which carries GHSA-27r3 (high DoS via trailing bytes after a compressed request body; patched ≥2.4.0). Scoped to the express edge so no other body-parser consumer is touched; 2.4.0 is a semver-compatible minor inside the range express declares. (2) **`@nestjs/platform-express>multer: 2.5.0`** — platform-express's auto-installed optional multer peer resolves to 2.4.0, which carries GHSA-q7qp (high DoS via a pending file; patched ≥2.5.0). No service calls multer today (no file-upload handler exists; webhook bodies are raw JSON), so the override only keeps the auto-installed peer clean. Both verified after applying: `pnpm audit --audit-level high` reports **0 high/critical** (7 remaining: 5 moderate, 2 low — below the gate threshold), and the full matrix (build, typecheck, test, lint, all 24 workspaces) is green. Retire either when the owning package's next release carries the patched version.
- Every PR that changes the lockfile gets its **lockfile diff inspected** by the reviewer before merge (02-bootstrap §34).

## 2. Audit gate (blocking)

Per 05-lld §2.4 gate 2, blocking on every lockfile change:

- `pnpm audit` — build fails on high/critical advisories without a recorded, time-boxed exception.
- A supply-chain scanner (Socket-class) on lockfile changes — flags install scripts, network/filesystem access, typosquats, maintainer changes.
- Renovate (or equivalent) provides patch cadence; updates still flow through the same gates.

The gate is wired (failing closed) in `.github/workflows/ci.yml` from Phase 0; the real tooling lands in Phase 1 (PHASES.md Phase 1 exit: six gates blocking).

## 3. High-risk dependency rule

High-risk classes (02-bootstrap §33 "no new libraries without a recorded reason", applied strictest here):

| Class | Examples |
|---|---|
| Crypto / signing / key handling | HMAC, hashing, HD derivation, envelope encryption, viem/TronWeb-adjacent signing helpers |
| Auth / session | password hashing, TOTP, session, CSRF, JWT-anything |
| Database | drivers, migration tooling, query builders |
| Network / HTTP egress | HTTP clients, DNS/SSRF-relevant code, RPC transports |
| Money arithmetic / serialization | big-integer math, decimal handling, (de)serializers on money paths |

- Adding or upgrading **any** dependency in these classes runs **graph 20 (dependency review — 04-graph-catalog-roles §2.21; PHASES.md §3)**: provenance check, changelog/diff read, permission/IO surface review, decision recorded (why, alternative, risk) in the PR. Removal of any unused high-risk dependency is part of the change.
- **`backend/signer` imports only vetted packages** (03-graph-os-core §72): any new or updated dependency in the signer's graph requires a named human reviewer via CODEOWNERS, in the same class as migrations and financial logic (02-bootstrap §34; 05-lld §2.4 gate 6 discipline).
- No dependency may be added to satisfy an agent's convenience: tools and packages agents introduce follow the same provenance rule as plugins (01-stack A.3 R6 — registry-listed, decision recorded).
- Agents MUST NOT weaken, skip, or threshold-loosen this gate (A.3 R4).

## 4. What never enters the dependency tree

- Smart-contract tooling (OpenZeppelin, Foundry, Slither) — dormant, no contracts in MVP (02-bootstrap §32; GD-12).
- Packages that read `process.env` into client bundles outside the `NEXT_PUBLIC_` allowlist (05-lld §2.4 gates 3–4).
- Anything embedding an MCP/agent workflow into shipped application code (02-bootstrap §31).

## 5. Update cadence

- **Security patches:** Renovate-raised PRs for high/critical advisories are triaged within 48 h; they still pass every gate and (for high-risk classes) graph 20 — Renovate is cadence, never a bypass (05-lld §2.4 gate 2).
- **Routine patch/minor:** weekly Renovate batch, merged only on a green six-gate run.
- **Major versions:** per-package PR with a recorded decision (02-bootstrap §33); majors in high-risk classes additionally get the graph-20 review and a named human reviewer.
- **Engines (Node/pnpm/Terraform providers):** deliberate, standalone PRs — never ride a feature change.

## 6. Provenance rules

- **No forks of unknown origin:** only packages published by their canonical maintainer/org on the public npm registry; a fork is adopted only with a recorded decision naming the upstream, the reason, and the maintenance plan (02-bootstrap §33).
- First-party/official SDKs preferred over community wrappers for vendor integrations (02-bootstrap §18 discipline).
- Install scripts are denied by default (`pnpm` `onlyBuiltDependencies` allowlist); an exception is a recorded decision.
- No git/HTTP/tarball dependency sources; registry resolution only, verified by the lockfile integrity hashes.
- Tools and packages introduced by agents follow the same provenance rule as plugins — registry-listed, decision recorded (01-stack A.3 R6; see also §3 above).
