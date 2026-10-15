# Phase 1 exit audit — 2026-10-15

Walks PHASES.md §3 (Phase 1) task by task and criterion by criterion, with the evidence for each or the gap. Result states are the graph vocabulary (PASS / FAIL / UNVERIFIABLE / BLOCKED / AWAITING_HUMAN); a task whose human gate is open is never PASS. **Phase 1 status: AWAITING_HUMAN — not exitable yet** (blockers at the end).

## Tasks

| Task | State | Evidence / what is missing |
|---|---|---|
| P1.T1.S1–S2 monorepo, package skeletons | PASS | ticked in PHASES; on `main` |
| P1.T2.S1 shared vocabulary, state machine | PASS | ticked; 288-case transition oracle + seeded walks |
| P1.T3.S1 Terraform skeleton, signer zone as policy | AWAITING_HUMAN | merged as PR #3 (`5931441`); its skipped review nodes run on PR #6 (open); four-eyes on the signer rules is the operator's |
| P1.T3.S2 GitHub Actions + OIDC pipeline skeleton | **BLOCKED (not started)** | no workflow requests `id-token: write`; needs an AWS account/role decision before even a stub is meaningful |
| P1.T4.S1 six blocking gates | AWAITING_HUMAN | all six gates and the API-contract job are real (CLAUDE.md CI status); **"un-skippable" is not enforceable: GitHub refuses branch protection and rulesets on this repo's plan** (HTTP 403) — GD-84. `renovate.json` exists; whether the Renovate app is installed is the operator's to confirm; the Socket-class scanner is not procured (CLAUDE_CODE_STACK §4) |
| P1.T5.S1–S2 migrations 001–004, conventions | AWAITING_HUMAN | PR #8, CI green; named review per migration (RULES.md §6.10); A.0-2 for node-pg-migrate + pg |
| P1.T5.S3 `chain_policy` (006) | AWAITING_HUMAN | PR #10, CI green; the other 24 registry tables stay with their phases |
| P1.T6.S1–S2 posting library, property tests | AWAITING_HUMAN | PR #9, CI green; three review rounds |
| P1.T7.S1–S2 API contract, HMAC vectors, golden pairs | AWAITING_HUMAN | PR #7, CI green; A.0-2 for the OpenAPI toolchain; CODEOWNERS review of `packages/auth` |
| P1.T8.S1 catalog (007) | AWAITING_HUMAN | PRs #11 (GD-10, ruled) and #12, CI green; named review of 007 + catalog |
| P1.T9.S1 RPC vendor contracts | BLOCKED | GD-05 (O1): two managed vendors per chain, signed by the operator |

## Acceptance criteria (PHASES.md P1)

| Criterion | State | Evidence |
|---|---|---|
| CI fully blocking on a deliberately-bad PR (secret, unbalanced posting, breaking spec change each rejected; RULES.md §8.11) | **AWAITING_HUMAN** | in-repo negative proofs exist (gate 1/4 planted fixtures, `iac-policy` and `api-contract` check tests, the ledger "unbalanced dies at COMMIT" DB test, oasdiff breaking-change proof in the P1.T7 commit), but the three throwaway PRs rejected **by CI** are not run: they open PRs on the repo, so they wait for the operator's go-ahead. And "blocking" itself needs GD-84 |
| Migrations 001–004 apply + rollback-in-expand cleanly on compose PG16 | PASS | `db-gate.sh` on the compose image (same digest, `drift.spec.ts`): up → up no-op → down all → up; CI `migrations` job green on #8–#12 |
| P1.T6.S2 and P1.T7.S2 suites green | PASS | ledger DB suite 34/34 in CI (#9–#12); HMAC vectors both ways + golden pairs (#7) |
| Idempotency-store replay test green (DoD 5 API half) | PASS | `packages/auth` idempotency spec: same key + fingerprint ⇒ stored response + `Idempotency-Replayed`; different fingerprint ⇒ 409 (in-memory store implementing the contract; the Postgres store arrives with `api`) |
| `turbo run build/test/lint` green | PASS | 23/23 locally and in CI on #12 (run 38696140796) |
| State-machine table property-tested in `packages/shared` | PASS | P1.T2.S1 |

**Evidence expected (03 §55):** CI run links (above); node-pg-migrate output (`db-gate.sh` logs, CI `migrations` job); posting-rule tests vs the trigger (ledger DB suite); golden-vector results (#7); Terraform plan for the signer subnet (gate 6 runs credential-free plans on every PR). `main`'s own CI is red by design until #7 merges (its API-contract job was the deliberate placeholder P1.T7 replaces).

**Exit gate:** GD-58 — **RULED 2026-10-15** (signer fee caps live in the signer's own reviewed config; see DECISION_LOG).

## Blockers to Phase 1 exit (all the operator's)

1. Review and merge #5 → #12 in order (RULES.md §6.10 named reviews; A.0-2 sign-offs).
2. **GD-84:** make `ci-gates-complete` a required check — GitHub plan upgrade (Pro/Team) or an equivalent the operator rules.
3. Go-ahead for the three deliberately-bad PRs (RULES.md §8.11).
4. GD-05 vendor contracts (P1.T9; also Phase 2 entry).
5. P1.T3.S2: the AWS account / OIDC role decision.
