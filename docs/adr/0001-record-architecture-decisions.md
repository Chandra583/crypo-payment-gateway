# ADR-0001 — Record architecture decisions

**Status:** Accepted (process ADR, 2026-10-07)

## Context

This repository is built by transcribing a finished, reviewed design package (`docs/design/`, frozen 2026-10-05). The operator's bootstrap draft demanded documented decisions ("do not choose silently"); the design package institutionalized that demand via the GD register (DESIGN IV.1 → live copy `docs/DECISION_LOG.md`) and pinned charter decisions. ADRs are the third leg: durable, numbered records of architectural decisions and their reasoning.

## Decision

1. **Location & naming:** `docs/adr/NNNN-slug.md`, numbered sequentially, never renumbered or deleted.
2. **Format (MADR-lite):** Title; **Status**; Context; Decision; Consequences; **Sources** (exact design-section citations — every ADR summarizes and points per 02-bootstrap §19; it never forks design content).
3. **Statuses:** `Proposed — awaiting GD-nn` (bound to an open register row) · `Accepted` · `Accepted (recorded from design, <date>)` for decisions pre-made in the design package — **these record, they do not re-open** (02-bootstrap §42 P5) · `Superseded by ADR-NNNN` · `Rejected`.
4. **Relationship to the GD register (02-bootstrap §40):** open architectural questions live as GD rows in `docs/DECISION_LOG.md` with owner/needed-by/blocking; an ADR stub binds to its GD row and is completed when the row closes. New architectural ambiguity ⇒ new GD row first, then an ADR if architectural.
5. **Relationship to the charter:** charter §2 pins outrank ADRs. Changing a pinned decision or any DESIGN 0.4 frozen interface is out of ADR scope alone — it goes through the interface owner mapping and updates DESIGN Appendix A (02-bootstrap §41); disagreement is recorded as a "Design note — alternative considered" + GD row, never silent divergence (charter §0).
6. **Workflow hook:** step 7 of the development workflow (02-bootstrap §33) — update ADR + GD register whenever architecture changes; architecture-decision work runs graph 02 (04-catalog §2.2).

## Consequences

Decisions stay auditable and tied to their design authority; stubs make open blockers visible next to the decided record (0009–0014 each carry a GD binding and a real deadline); nobody re-litigates pinned decisions in code review.

## Sources

`docs/design/bootstrap/02-project-bootstrap.md` §40, §42 P5, §33, §41; `docs/design/00-design-charter.md` §0; `docs/design/DESIGN.md` IV.1, 0.4; `docs/design/bootstrap/04-graph-catalog-roles.md` §2.2.
