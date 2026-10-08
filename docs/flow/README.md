# docs/flow — flow-diagram index

**Sources (authoritative):** `docs/design/DIAGRAMS.md` (the 40-diagram atlas); `docs/design/DESIGN.md` IV.4 (the binding diagram index, 21 rows, 12 inlined); `docs/design/bootstrap/02-project-bootstrap.md` §19 (docs tree), §24 ("do not redraw what exists"); `docs/ARCHITECTURE.md` §Diagrams; `docs/design/00-design-charter.md` §3 (diagram conventions). Summarize-and-point per 02-bootstrap §19 / `RULES.md` §1.8 — this directory forks no design content.

## What this directory is, and what it deliberately is not

It is **an index first and a drawing second.** The design package already contains **40 Mermaid diagrams** inline in `docs/design/DIAGRAMS.md`, and two independent rulings forbid re-rendering them:

- `02-project-bootstrap.md` §24: *"**Do not redraw what exists.** … Trust zones, failure domains, scaling: DESIGN I.6–I.8 (cite, don't copy)."*
- `docs/ARCHITECTURE.md` §Diagrams: *"**Diagrams — do not redraw:** the atlas is `docs/design/DIAGRAMS.md`; the binding index is DESIGN IV.4."*
- `RULES.md` §1.8: repo docs *"MUST summarize-and-point at `docs/design/`… forking design content is prohibited."*

So of the five core flows, **three resolve to existing diagrams** and are pointed at below. **Two have no standalone, full-fidelity rendering** and are authored here. That split is the whole design of this directory.

## The five core flows

| # | Flow | Status | Where it lives |
|---|---|---|---|
| 1 | **Service architecture** — 13 canonical services + `postgres`/`redis`, trust zones, `signer` isolation | **Pointer** | Atlas **#2** (container view + trust zones, `DESIGN` I.6) · **#3** (deployment view incl. the no-NAT signer subnet, I.7) · **#10** (key-management zones, II.5.2) · **#20** (signer component / trust boundary, `02-lld` §9.2) · **#29** (`05-lld` §2.1 zone diagram) · **#14**/**#15** (`01-hld` originals). Service list: charter §2.5. Zone table: `DESIGN` I.6 |
| 2 | **Payment lifecycle state machine** | **→ [`payment-lifecycle.md`](payment-lifecycle.md)** | **Authored here, at full fidelity.** Atlas **#23** (`03-lld` D3) does render this machine, but compressed and embedded in a WooCommerce order-status mapping — it collapses `created`/`pending` into one node and omits the reorg reverts. Atlas #5/#19 are the *job-level* `sw_*` sweep machine, a different machine that maps into `sweeping`. Prose owner: **`docs/PAYMENT_STATE_MACHINE.md`** |
| 3 | **Detect-to-settle sequence** — watcher → confirmator → sweeper → signer → chain | **Pointer** | Atlas **#17** (EVM detection sequence, `02-lld` §2.8) · **#21** (`03-lld` D1 end-to-end — **use this one for the settle edge**, see F-4) · **#7** (`DESIGN` II.2.5 — ⚠ stale settle edge, see F-4) · **#5** (sweeper, II.1.5) · **#6** (signer, II.1.7) · **#27** (ledger-posting settlement flow, `04-lld` §3.6) · **#38** (graph 06, `sweeps.finality` + the `settled` write) · **#40** (graph 11 SWEEP) |
| 4 | **Truth model / data flow** — Postgres as truth, chain as events, Redis as projection, ledger append-only | **→ [`truth-model.md`](truth-model.md)** | **Authored here.** No diagram *is* a truth model. Nearest is atlas **#39** (reconciliation), which labels authority across all three stores but in service of the recon run; atlas #27 is a settlement *sequence*. Prose owners: **`docs/DATABASE.md`**, **`docs/LEDGER.md`** |
| 5 | **Webhook delivery** — outbox in the same transaction, HMAC, retry ladder → DLQ | **Pointer** | Atlas **#8** (`DESIGN` II.3.3) and **#22** (`03-lld` D2) — **near-identical**: same 10 nodes and the same ladder string, differing in one node label (`#22` adds `(LLD-E)` to the redelivery node). Verified by diff, not assumed. Contract: charter §2.9. Ladder with jitter and the 9-attempt cap: `03-lld` §6.4 |

## Regeneration

Both authored diagrams are **hand-maintained Mermaid**, per charter §3 ("Mermaid only"). There is no generator and no build step: edit the fenced block, keep the numbered notes keyed to node IDs in step, and update the citations if a source section moves.

Rendering: GitHub renders ```` ```mermaid ```` natively; so does any Mermaid-aware viewer. Nothing here loads a third-party origin, needs a CDN, or requires a toolchain — which is the point (`RULES.md` §4.16).

A diagram-generator skill (Archify) was assessed through the A.0-2 gate for this work and **not adopted** — the scope resolved without it. The decision, its conditions and the install-path cautions are recorded in `docs/CLAUDE_CODE_STACK.md` §1.

## When to regenerate — the sync triggers

Any change touching these must update the matching diagram **in the same change** (`RULES.md` §11.7 applied to diagrams; `PHASES.md` §0 definition of done):

| If you change… | Update |
|---|---|
| The payment or payout state machine, its codes, or the reorg-revert set | `payment-lifecycle.md` |
| Posting rules R1–R9, the ledger invariants, the never-cached list, or what is authoritative | `truth-model.md` |
| The canonical service set, trust zones, or the signer's isolation | *Nothing here* — the atlas owns it; update the design package through its amendment process and re-point row 1 |
| Sweep or settlement flow, or who writes `settled` | *Nothing here* — re-point row 3 (and check F-4 is still open) |
| The webhook contract, event list, or retry ladder | *Nothing here* — re-point row 5 |
| The chain list | Both authored diagrams, if TRON's `energy_provisioning` branch or the per-chain ingestion set changes |

A change that is purely a pointer update needs no redraw — that is the benefit of pointing rather than copying.

---

## Recorded deviation — this directory extends the §19 docs tree (2026-10-08)

`02-project-bootstrap.md` §19 defines the `docs/` tree as a source-mapping table of named files, and `01-stack-and-workflow.md` records that *"the §19 tree… **stands**"*. `docs/flow/` is **not** a §19 row, and before this change `docs/` held exactly three subdirectories (`adr/`, `design/`, `workflows/`).

This directory is therefore an **operator-directed extension**, created on explicit instruction on 2026-10-08. Recorded here rather than by editing the frozen package, following the precedent of `docs/INITIAL_AUDIT.md` §8 (which records the curation deviation the same way). The §19 table itself has been extended once before — the graph-OS senior review added four rows, ratified and dated — so extension is a known move; this note is its audit trail.

**No design file was touched:** `docs/design/**` remains frozen and byte-identical.

**§19 already allocates homes for both authored topics — and they exist.** This is the part the first version of this note omitted, and it matters more than the new-directory question:

| §19 row | Already holds |
|---|---|
| `PAYMENT_STATE_MACHINE.md` — sourced from *"charter §2.7 + DESIGN II.1.5/II.2.3 + 02-lld §4/§6"*, the same sources used here | The status↔event table, the reorg-revert invariant, the CR-11 writer map, the cancel rule (`created\|pending` only), and the 12-item per-state checklist |
| `DATABASE.md` | *"PostgreSQL 16 is the only durable truth; Redis is always a rebuildable projection… 'Postgres is truth, chain is events'"* |
| `LEDGER.md` | The money rules, R1–R9, the COMMIT-time balanced trigger, derived-balances-only, the `total_unpaid_fees` contrast |

So `docs/flow/` does **not** introduce content the docs tree lacked a home for — it adds *diagrams* of content three existing docs already own in prose. That is not a RULES §1.8 fork (repo docs restating repo docs, not design content), but it **is** a drift hazard: four documents now cover overlapping ground. Mitigation, applied: each authored diagram names its prose owner in a "Companion doc" line at the top and defers factual authority to it, and `docs/PAYMENT_STATE_MACHINE.md` carries a reciprocal pointer. **The §19 docs are authoritative for facts; this directory owns topology.** The split is about authority, not strict exclusion — the diagram notes do restate some literals (tolerances, the grace window, the event vocabulary) as convenience copies, and each defers to its companion doc where they could ever disagree. If the restatement grows to the point where the two could drift meaningfully, fold the diagrams into their owning docs rather than maintaining both.

**On charter §3.** §3 pins "Mermaid only" among five diagram conventions. The operator's ruling is that §3 governs the design package's own deliverables, so a derived artifact outside `docs/design/` is not bound by it. That reading is **moot in practice here**, because both authored diagrams are Mermaid and both carry the §3-required numbered notes keyed to node IDs. If an interactive or non-Mermaid format is ever wanted in this directory, that becomes a live charter question and takes the `RULES.md` §1.1 route — a "Design note — alternative considered" box plus a GD row — not a unilateral decision.

## Open findings this work surfaced

**F-4 — a drift defect inside the frozen package. Needs an operator ruling.**
`DESIGN.md` II.2.5 (atlas #7), the end-to-end payment sequence, still draws:

```
SW->>API: sweep landed - state settled
```

That edge has **`sweeper` writing `settled`**, which `RULES.md` §2.5 forbids: `settled` *"MUST only be written by `confirmator`… triggered by `sweeps.finality`"* (CR-11, P-01). The correct pair is in `03-lld-api-integrations.md` D1 (atlas #21). DESIGN patches it in **prose only** (II.2.5 note 2), and the V-wave record at `DESIGN.md` Appendix B confirms the sequence diagrams were harmonized for the `detected` write but **not** the settle edge.

Consequence: anyone sourcing a settlement diagram from the most obvious place draws a rule-violating edge. Row 3 above is annotated accordingly. This is the same class as the known **F18** miscite — a defect in a frozen file — so it is recorded and left for the operator, not edited. (The operator previously reverted a fix to F18, so the standing posture is: record, do not touch.)

**GD-60 — `sweeping → failed`: the package contradicts itself.** Registered in `docs/DECISION_LOG.md`. **RULED 2026-10-08 (operator): the edge is absent** — along with GD-60's other three points (`overpaid` from `confirming`; TRON re-entry via `energy_provisioning`; codes 8–9 stay reserved). See the DECISION_LOG Live update and `payment-lifecycle.md` notes 9, 15–17.

`02-lld` §6.2 note 3 (B, chain LLD) says a stalled sweep parks in `sw_failed_operator` as an ops queue and *"the payment stays `sweeping`"* — i.e. **no** `sweeping → failed` edge. But `03-lld` D3 (C, integration LLD) and atlas #23 both draw `g6 -.-> gf`. Charter §5.4 interface ownership does not obviously settle a *payment-state* edge, so this needs an owner ruling (C + D) rather than more reading. Also carried: the **intent of reserved codes 8–9**, which is unstated package-wide.

> **Scope correction, 2026-10-08.** GD-60 was first registered far wider — claiming the legal exits from `underpaid`/`overpaid`, `overpaid`'s state-vs-flag status, and the whole entry set for `failed` were unspecified, and that this **blocked P1.T2's acceptance criterion**. Independent verification refuted all of that. `02-lld` §4.2 defers the resolution sub-flow to *"LLD-C/E's surface"*, and **LLD-C is `03-lld-api-integrations.md`** (charter §4) — whose §2.1 specifies `accept_partial → sweep`, `write_off → failed`, the `underpaid → confirming` top-up re-entry, `overpaid`'s continuation to `settled`, and cancel's legal source states. The original row cited that deferral as evidence of ambiguity instead of following the pointer. The transition table P1.T2 needs **can** be written today, and `docs/PAYMENT_STATE_MACHINE.md` already says so: *"the material exists in the cited sections; transcribe, do not invent."* The diagram and the row were both corrected; the P1.T2 blocker claim was withdrawn.
