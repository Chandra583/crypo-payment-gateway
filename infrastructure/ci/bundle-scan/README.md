# Gate 4 — client-bundle scanner

Implements CI gate 4 of `docs/design/05-lld-security-dashboard-ops.md` §2.4. **We write this one ourselves** (01-stack A.1); it is not a vendored tool.

## Why it blocks rather than warns

The Cryptrum teardown found `REACT_APP_SECRET_KEY` shipped in the public bundle, where it keyed the app's AES helpers (E13/C10). The verdict — *"client-held constants are public"* — is why this gate fails the build. See `docs/design/teardown/synthesis-final.md`.

## What it checks (§2.4.4)

| Rule | Fails on |
|---|---|
| **a** | any `process.env.X` read in a client chunk whose name is not on the reviewed allowlist — a `NEXT_PUBLIC_` prefix alone is **not** sufficient |
| **b** | known credential formats: AWS keys, `pk_live_`/`sk_*`/`whsec_`, PEM and OpenSSH blocks, Google API keys, Slack/GitHub tokens, JWTs, 32-byte hex, BIP39-shaped mnemonics |
| **c** | high-entropy literals (≥ 32 chars, ≥ 4.6 bits/char) that are not on the exclusion list |

Findings print a **truncated** candidate, never the full string — a CI log is not a place to echo a secret.

## Scope: `.next/static/**` only

Measured at P1.T1: `static/` had **0** `process.env` reads across 15 js files; `server/` had **14** across 18 files, every one a Next framework internal (`__NEXT_BUILD_ID`, `NEXT_OTEL_*`, `NEXT_PRIVATE_*`, `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, `PORT`, `VERCEL`). Server chunks never reach a browser. §2.4.4 says "client artifact", and scanning `server/` would fail every build on framework noise — which is how a gate gets ignored.

## Running it

```bash
pnpm run build                                    # gate 4 is POST-build
node infrastructure/ci/bundle-scan/scan.mjs frontend/checkout frontend/dashboard frontend/admin
node infrastructure/ci/bundle-scan/scan.mjs frontend/checkout --json
node --test infrastructure/ci/bundle-scan/scan.test.mjs   # the gate's own tests
```

Exit 0 clean · 1 findings (blocks merge) · 2 usage/IO error, including "no `.next/static`" so a skipped build can never look like a pass.

## Do not loosen it

Raising `--entropy-threshold` or extending `allowlist.json` to get a green build is forbidden (RULES.md §4.4, §8.1, §10.4 / A.3 R4). A hit means a credential or non-public env var is shipping to browsers. Fix the leak.

No dependencies — plain Node 22, so there is nothing to audit transitively and no lockfile surface.
