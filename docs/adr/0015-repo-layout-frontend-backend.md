# ADR-0015 — Repository layout: frontend/ · backend/ · packages/ · infrastructure/

**Status:** Accepted (operator decision, 2026-10-08)

**Supersedes: docs/design/bootstrap/03-graph-os-core.md §72 — directory layout only; service names, boundaries and package names unchanged.**

## Context

03-graph-os-core §72 is the pinned target tree. It splits deployable code into an "apps" folder (web + API surfaces) and a "services" folder (long-running workers). Those folder names do not tell a reader which side of the wire the code runs on: the API is a server and checkout is a browser app, yet both sat in the same "apps" folder. The operator asked for a layout a new developer can read at a glance, and for it to stay that way.

The design package is frozen (02-bootstrap §19), so §72 cannot be edited. Per the §19 rule, a repo doc supersedes a named design section by saying so in its header. This ADR is that doc, scoped to directory layout only.

## Decision

1. **Four code zones at the repo root:**

   | Folder | What lives there |
   |---|---|
   | `frontend/` | Browser-facing Next.js apps: `checkout`, `dashboard`, `admin` |
   | `backend/` | Server-side NestJS deployables: `api`, `watcher-evm`, `watcher-tron`, `confirmator`, `sweeper`, `payout`, `signer`, `webhook-dispatcher`, `billing`, `pricing` |
   | `packages/` | Shared libraries, never deployed alone: `chain-adapter`, `ledger`, `shared`, `api-contract`, `auth`, `observability`, `config` (unchanged) |
   | `infrastructure/` | How code is checked, built and deployed: `ci/` today; `terraform/` and `docker/` arrive with P1.T3 |

   `.claude/`, `.github/` and `docs/` are unchanged.

2. **Placement rule for all new code:**
   - Runs in or serves a browser UI → `frontend/`.
   - Runs as a server process or owns server data → `backend/`.
   - Imported by more than one workspace → `packages/`.
   - Provisions, builds, checks or deploys → `infrastructure/`.

3. **Folder names are the canonical service names, verbatim** (charter §2.5): `frontend/checkout`, `backend/sweeper`, and so on. No renames and no sub-grouping. `backend/` stays flat, so every workspace keeps today's depth and relative config paths (`../../tsconfig.base.json`) keep working.

4. **Unchanged by this ADR:** the 13 canonical service names, service boundaries, the 7 packages, every `@gateway/*` package name, exports, dependency versions and scripts. Everything in §72 other than *where folders sit* stays in force: the signer imports only vetted packages and has CODEOWNERS on every path; `packages/shared` is the one vocabulary source; `contracts/` stays omitted (GD-12).

## Old → new mapping (translate any path in the frozen design with this table)

| Path in §72 / design docs | Path in this repo |
|---|---|
| `apps/checkout/` | `frontend/checkout/` |
| `apps/dashboard/` | `frontend/dashboard/` |
| `apps/admin/` | `frontend/admin/` |
| `apps/api/` | `backend/api/` |
| `services/watcher-evm/` | `backend/watcher-evm/` |
| `services/watcher-tron/` | `backend/watcher-tron/` |
| `services/confirmator/` | `backend/confirmator/` |
| `services/sweeper/` | `backend/sweeper/` |
| `services/payout/` | `backend/payout/` |
| `services/signer/` | `backend/signer/` |
| `services/webhook-dispatcher/` | `backend/webhook-dispatcher/` |
| `services/billing/` | `backend/billing/` |
| `services/pricing/` | `backend/pricing/` |
| `packages/*` | `packages/*` (unchanged) |
| `migrations/` (root) | `backend/migrations/` (arrives with P1.T5) |
| `tests/` | `tests/` (unchanged; cross-cutting E2E, drills, load) |
| `integrations/woocommerce/` | `integrations/woocommerce/` (unchanged; P6.T6) |
| `infrastructure/{terraform,docker,ci}/` | unchanged |

**Future folders — documented here, not created until their task lands:** `backend/migrations/` (P1.T5, server-owned data), `tests/` (cross-cutting suites that don't live next to code), `integrations/woocommerce/` (P6.T6, PHP, outside the TS workspace), `infrastructure/terraform/` and `infrastructure/docker/` (both P1.T3).

## Consequences

- Readers of the frozen design translate paths with the table above. Repo docs, CI config, CODEOWNERS, semgrep, ESLint and Renovate rules use the new paths (moved 2026-10-08, in the change that introduced this ADR).
- The move was done with `git mv`, so `git log --follow` crosses it.
- CODEOWNERS owns both `/backend/migrations/` and the old `/migrations/`, so no ownership rule narrowed.
- A new top-level folder, or a `package.json` anywhere other than `frontend/<name>/`, `backend/<name>/` or `packages/<name>/`, now fails CI. Known future cases: `tests/` and `integrations/woocommerce/` may each need a `package.json` (an E2E harness; the plugin's own JS build). Each such case needs an amendment to this ADR and to the layout check's allowed set, reviewed like any gate change.
- `frontend/*` and `backend/*` may not depend on each other; code both sides need goes in `packages/`.

## Enforcement

`infrastructure/ci/layout-check/` (Node built-ins only, with its own tests) runs in the CI `lint-typecheck` lane. It fails when:
1. a workspace lives outside `frontend/*`, `backend/*` or `packages/*` (including extra `pnpm-workspace.yaml` globs);
2. a top-level folder exists outside `.claude`, `.github`, `docs`, `frontend`, `backend`, `packages`, `infrastructure` and the documented future folders `tests`, `integrations`;
3. a `backend/*` workspace depends on a `frontend/*` workspace, or the reverse.

Its tests prove each case blocks on a deliberately bad input (RULES.md §8.11). Scoped agent guidance: `.claude/rules/layout.md`.

## Sources

- docs/design/bootstrap/03-graph-os-core.md §72 (the superseded tree)
- docs/design/bootstrap/02-project-bootstrap.md §19 (supersession by explicit header)
- docs/design/00-design-charter.md §2.5 (canonical service names), §2.6 (signer isolation)
- docs/adr/0001-record-architecture-decisions.md (ADR format and process)
