# Scoped rules — testing

Authoritative: /RULES.md §8 (testing). Pointers only (02-bootstrap §22); RULES.md wins.

Load when touching: any test, CI lanes, fixtures, simulators, drills.

- Never disable, skip, weaken, or threshold-loosen a test or gate to get green — RULES.md §8.1 (A.3 R4).
- Three binding layers: CI unit/integration, nightly 7-testnet E2E, chaos/ops drills; release gate = layers 1–2 green + latest drill passed — §8.2 (DESIGN III.4).
- State-machine property tests (legal + illegal transitions) in `packages/shared` — §8.3.
- Posting rules R1–R9: balanced-group property tests; unbalanced dies on the COMMIT trigger; replays no-op — §8.4.
- HMAC + webhook golden vectors as CI fixtures, both sign and verify paths — §8.5.
- OpenAPI golden pairs contract-tested both ways — §8.6.
- Chain-sim reorg fixtures; signer policy-guard tables incl. every refusal code — §8.7.
- Testnet E2E covers TRON energy + forced burn-fallback, under/over/expiry via the simulator — §8.8.
- Drill classes: RDS failover (no-double-sweep), Redis flush ≤10 min, vendor failover, signer outage fail-closed, webhook blackhole → DLQ → redelivery — §8.9.
- Money-path changes ship tests in the same PR (tests-first where practical) — §8.10.
- Gates proven blocking with deliberately-bad inputs before Phase 1 exits — §8.11.

Design sources: DESIGN III.4; 02-bootstrap §27; PHASES.md Phase 1 acceptance.
