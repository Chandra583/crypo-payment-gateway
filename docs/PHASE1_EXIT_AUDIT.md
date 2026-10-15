# Phase 1 exit audit — 2026-10-15 (updated after the merges and the §8.11 proof)

Walks PHASES.md §3 (Phase 1) task by task and criterion by criterion, with the evidence for each or the gap. Result states are the graph vocabulary (PASS / FAIL / UNVERIFIABLE / BLOCKED / AWAITING_HUMAN); a task whose human gate is open is never PASS. **Phase 1 status: AWAITING_HUMAN — not exitable yet** (blockers at the end). Update 2026-10-15: #5–#13 merged on the operator's instruction (accepted in place of named reviews); `main` CI green for the first time (run 38698098785); the §8.11 proof done in CI.

## Tasks

| Task | State | Evidence / what is missing |
|---|---|---|
| P1.T1.S1–S2 monorepo, package skeletons | PASS | ticked in PHASES; on `main` |
| P1.T2.S1 shared vocabulary, state machine | PASS | ticked; 288-case transition oracle + seeded walks |
| P1.T3.S1 Terraform skeleton, signer zone as policy | AWAITING_HUMAN | merged (#3, and its review fixes #6); the four-eyes check on the signer rules is the operator's |
| P1.T3.S2 GitHub Actions + OIDC pipeline skeleton | **BLOCKED (not started)** | no workflow requests `id-token: write`; needs an AWS account/role decision before even a stub is meaningful |
| P1.T4.S1 six blocking gates | AWAITING_HUMAN | all six gates and the API-contract job are real (CLAUDE.md CI status); **"un-skippable" is not enforceable: GitHub refuses branch protection and rulesets on this repo's plan** (HTTP 403) — GD-84. `renovate.json` exists; whether the Renovate app is installed is the operator's to confirm; the Socket-class scanner is not procured (CLAUDE_CODE_STACK §4) |
| P1.T5.S1–S2 migrations 001–004, conventions | AWAITING_HUMAN | merged (#8, operator acceptance); open only for A.0-2 of node-pg-migrate + pg |
| P1.T5.S3 `chain_policy` (006) | PASS for `chain_policy` | merged (#10); the line stays open for the registry tables later phases add |
| P1.T6.S1–S2 posting library, property tests | PASS | merged (#9, operator acceptance); three review rounds; ticked |
| P1.T7.S1–S2 API contract, HMAC vectors, golden pairs | AWAITING_HUMAN | merged (#7, operator acceptance); open only for A.0-2 of the OpenAPI toolchain |
| P1.T8.S1 catalog (007) | PASS | merged (#11, #12, operator acceptance); ticked |
| P1.T9.S1 RPC vendor contracts | BLOCKED | GD-05 (O1): two managed vendors per chain, signed by the operator |

## Acceptance criteria (PHASES.md P1)

| Criterion | State | Evidence |
|---|---|---|
| CI fully blocking on a deliberately-bad PR (secret, unbalanced posting, breaking spec change each rejected; RULES.md §8.11) | **PASS** (rejection proven; merge enforcement waived by the operator, GD-84) | Three throwaway PRs, closed unmerged: **#14** planted fake phrase → Gate 1 failed (`gateway-seed-or-mnemonic-phrase`, run 38698956314); **#15** R1 one minor unit short → the migrations job failed (`LedgerError: unbalanced: … debits ≠ credits`, run 38698960660); **#16** `GET /v1/rates` removed with types and CHANGELOG updated → the API-contract job failed at oasdiff (`api-path-removed-without-deprecation`, run 38699535628; a first run had stopped earlier at Spectral on the orphaned `Rate` schemas, so the proof was redone until oasdiff decided), and the contract spec's operation floor failed too. Every job rejected its change; but a red run can still be merged until GD-84 makes `ci-gates-complete` required |
| Migrations 001–004 apply + rollback-in-expand cleanly on compose PG16 | PASS | `db-gate.sh` on the compose image (same digest, `drift.spec.ts`): up → up no-op → down all → up; CI `migrations` job green on #8–#12 |
| P1.T6.S2 and P1.T7.S2 suites green | PASS | ledger DB suite 34/34 in CI (#9–#12); HMAC vectors both ways + golden pairs (#7) |
| Idempotency-store replay test green (DoD 5 API half) | PASS | `packages/auth` idempotency spec: same key + fingerprint ⇒ stored response + `Idempotency-Replayed`; different fingerprint ⇒ 409 (in-memory store implementing the contract; the Postgres store arrives with `api`) |
| `turbo run build/test/lint` green | PASS | 23/23 locally and in CI on #12 (run 38696140796) |
| State-machine table property-tested in `packages/shared` | PASS | P1.T2.S1 |

**Evidence expected (03 §55):** CI run links (above); node-pg-migrate output (`db-gate.sh` logs, CI `migrations` job); posting-rule tests vs the trigger (ledger DB suite); golden-vector results (#7); Terraform plan for the signer subnet (gate 6 runs credential-free plans on every PR). `main`'s own CI is red by design until #7 merges (its API-contract job was the deliberate placeholder P1.T7 replaces).

**Exit gate:** GD-58 — **RULED 2026-10-15** (signer fee caps live in the signer's own reviewed config; see DECISION_LOG).

## Blockers to Phase 1 exit (all the operator's)

1. ~~Merge #5 → #13~~ done 2026-10-15. A.0-2 sign-offs remain: node-pg-migrate + pg (P1.T5), the OpenAPI toolchain (P1.T7); the four-eyes check on the signer rules (P1.T3.S1).
2. ~~GD-84~~ ruled 2026-10-15: risk accepted (merges are not technically blocked on red); revisit before the first production deploy, which RULES.md §12.12 forbids on red.
3. ~~The three deliberately-bad PRs~~ done 2026-10-15 (#14–#16, all rejected).
4. GD-05 vendor contracts (P1.T9; also Phase 2 entry).
5. P1.T3.S2: the AWS account / OIDC role decision.
