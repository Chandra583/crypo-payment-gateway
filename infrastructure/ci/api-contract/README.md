# infrastructure/ci/api-contract — the API contract gate

**Sources:** `docs/design/DESIGN.md` II.2.1, II.6.3; `docs/design/03-lld-api-integrations.md` §1.1 (gates a–b), §10.2; `RULES.md` §5.1, §8.1, §8.11; `docs/DEPENDENCY_POLICY.md` §3, §6. Summarize-and-point; the design package wins on divergence.

What `gate.sh <base-ref> [head-ref]` does, in order, failing closed on any step:

| # | Step | Tool | Fails when |
|---|---|---|---|
| 1 | Spectral lint of `packages/api-contract/openapi.yaml` with `.spectral.yaml` | `stoplight/spectral:6.17.0` (image pinned by digest) | any error or warning: missing `operationId`, a missing or unknown `x-scope`, a 4xx/5xx response that is not the shared `application/problem+json` Problem, a `default` response, a path outside `/v1`, a POST without `Idempotency-Key`, a non-snake_case property, a 13th payment status, a 21st problem slug. Every rule that requires a field first checks the field is present (`truthy`): Spectral skips a `field` check when the field is absent, which once let a new operation with no scope and a `text/html` 500 pass |
| 2 | Codegen drift | `node scripts/generate.mjs --check` (openapi-typescript, devDependency) | `src/generated/schema.ts` differs from a fresh generation |
| 3 | Breaking-change detection against the base ref's spec | `tufin/oasdiff:v1.33.0` (image pinned by digest) | any BREAKING finding — `/v1` is additive-only. `oasdiff-severity.txt` raises three removals oasdiff rates INFO to errors (an optional response property, an optional response header, an `operationId`, which renames the generated client method); additive changes still pass. The base ref must be a commit in the checkout (an unknown ref fails, never reads as "no spec there"); a spec absent at a real base is a first introduction and passes this step |
| 4 | Changelog enforcement | `check.mjs` (Node built-ins only) | `openapi.yaml` changed in the range but `CHANGELOG.md` did not; or the base ref is unknown (fails closed, never silently) |

CI (`.github/workflows/ci.yml`, job `api-contract`) passes the PR base SHA (pull requests) or the previous commit (pushes to `main`) as the base ref, with a full-depth checkout so both refs exist.

Blocking proof (§8.11): `node --test infrastructure/ci/api-contract/check.test.mjs` runs first in the job and builds throwaway git repos to show a spec-only commit is rejected and an unknown base fails closed. The negative golden pair in `packages/api-contract/golden/createPayment.invalid.json` is the equivalent proof for the schema validator. `packages/api-contract/src/contract.spec.ts` also walks every operation (an allowed `x-scope`; every 4xx/5xx a shared problem response; no `default`; every POST that accepts `Idempotency-Key` declares 400, 409 and `Idempotency-Replayed`), a second layer under the Spectral rules.

The P1.T7 graph-03 review (2026-10-14) proved each tightening against the pinned images: six probe specs that the earlier ruleset passed (no `x-scope`, an inline error, a new operation with a `text/html` 500, a `default` response, a shared response switched to `application/json`, a POST without parameters) now fail Spectral; removing an optional response property or renaming an `operationId` now fails oasdiff while an additive change passes; an unknown base ref and a symlinked checkout path both fail closed.

Why Spectral runs from an image and not from npm: `@stoplight/spectral-cli@6.17.0` pulls `@scarf/scarf` (install-time telemetry, blocked by the empty `onlyBuiltDependencies` allowlist) and a `braces` version with an open high advisory, which gate 2 (`pnpm audit --audit-level high`) rejects. The pinned image keeps the lockfile clean; decision recorded in `docs/DECISION_LOG.md` (2026-10-13 entry).

Run locally:

```bash
infrastructure/ci/api-contract/gate.sh origin/main
```
