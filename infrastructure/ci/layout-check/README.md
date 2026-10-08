# layout-check — enforces the repo layout (ADR-0015)

Keeps the repository in the shape set by [ADR-0015](../../../docs/adr/0015-repo-layout-frontend-backend.md): browser UI in `frontend/`, server processes and server-owned data in `backend/`, shared libraries in `packages/`, check/build/deploy tooling in `infrastructure/`.

## What fails

| Rule | Fails when |
|---|---|
| `workspace-location` | a `package.json` sits anywhere other than the root or `{frontend,backend,packages}/<name>/package.json`, or `pnpm-workspace.yaml`'s `packages:` globs are not exactly `frontend/*`, `backend/*`, `packages/*` |
| `top-level` | a top-level folder exists outside `.claude`, `.github`, `docs`, `frontend`, `backend`, `packages`, `infrastructure`, `tests`, `integrations` (the last two are documented future folders); a tracked top-level symlink or submodule counts as a folder |
| `cross-zone-dependency` | a `backend/*` workspace lists a `frontend/*` workspace in `dependencies`, `devDependencies`, `peerDependencies` or `optionalDependencies`, or the reverse — by package name, by a pnpm alias (`workspace:<name>@…`, `npm:<name>`) or by a local path (`link:`, `file:`, `portal:`, `workspace:<path>`) |

Input is `git ls-files -co --exclude-standard`: tracked files plus untracked, non-ignored ones. `node_modules/`, `.turbo/` and editor folders never count, but a new folder is caught before it is committed. Symlinks and submodules come from the index (`git ls-files -s`), so only tracked ones are seen.

Not covered: source-level imports (a relative `../../backend/...` import or a tsconfig `paths` alias). This check reads manifests, not code.

## Run it

```bash
node infrastructure/ci/layout-check/check.mjs                 # this repo
node infrastructure/ci/layout-check/check.mjs --root <dir>    # another checkout
node infrastructure/ci/layout-check/check.mjs --json
node --test infrastructure/ci/layout-check/check.test.mjs     # its own tests
```

Exit 0 = layout OK · 1 = violations (blocks the merge) · 2 = could not run (for example, not a git repository). It is never 0 when it could not look.

CI runs both commands in the `lint-typecheck` lane (`.github/workflows/ci.yml`). Node built-ins only; it is not a pnpm workspace.

## Proven blocking (RULES.md §8.11)

`check.test.mjs` feeds each rule a deliberately bad input, and runs the CLI against throwaway git repositories: a good one exits 0; one with an `apps/` workspace, a `scripts/` folder and a backend → frontend dependency exits 1 and names all three rules; one with a tracked top-level symlink and submodule exits 1.

## Changing the allowed sets

Adding a top-level folder, a workspace glob or a dependency exception is an amendment to ADR-0015, reviewed like any gate change. Never widen these sets to get a build green (RULES.md §4.4, §8.1). Known future cases: `tests/` or `integrations/woocommerce/` gaining a `package.json`.
