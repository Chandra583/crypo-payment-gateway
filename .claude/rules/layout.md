# Scoped rules — repository layout

Authoritative: /docs/adr/0015-repo-layout-frontend-backend.md (supersedes 03-graph-os-core §72 for directory layout only). Pointers only (02-bootstrap §22); RULES.md wins. RULES.md has no placement rule yet, so ADR-0015 is the authority.

Load when: creating, moving or renaming files or workspaces.

- Placement: browser UI → `frontend/<canonical-name>`; server process or server-owned data → `backend/<canonical-name>`; imported by more than one workspace → `packages/<name>`; provisions/builds/checks/deploys → `infrastructure/` — ADR-0015 Decision 2.
- Folder names are the charter §2.5 service names verbatim; no renames, no sub-grouping — ADR-0015 Decision 3; RULES.md §1.2.
- Allowed top-level folders: `.claude`, `.github`, `docs`, `frontend`, `backend`, `packages`, `infrastructure`, plus the future `tests`, `integrations`. Migrations go in `backend/migrations/` (P1.T5) — ADR-0015 mapping table.
- `frontend/*` and `backend/*` never depend on each other; shared code goes in `packages/` — ADR-0015 Consequences.
- Move with `git mv` so history follows; never delete and re-create.
- Reading the frozen design? Translate old directory paths with the ADR-0015 mapping table; never edit `docs/design/**`.
- Enforced by `infrastructure/ci/layout-check` in the CI lint lane. Widening its allowed sets is an ADR-0015 amendment, reviewed like any gate change — RULES.md §4.4, §8.1.

Design sources: docs/adr/0015-repo-layout-frontend-backend.md; 03-graph-os-core §72 (superseded layout); charter §2.5.
