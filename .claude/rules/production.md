# Scoped rules — production restrictions

Authoritative: /RULES.md §12 (deployment) + §10 (AI-agent, R1–R8). Pointers only (02-bootstrap §22; 03-graph §6); RULES.md wins.

Load when: anything touches deploys, production config, mainnet, treasury, releases, or incident response.

- Agents/graphs prepare evidence, identify risk, recommend; they never approve, deploy, broadcast, withdraw, or rewrite ledger history — RULES.md §12.7 (03-graph §53 can/cannot; principles 22–24 = the S9–S11 gated releases).
- A.3 R1–R8 apply to every graph node (03-graph §2 principle 29): testnet keys only — §10.1; signer/KMS never agent-reachable — §10.2; no mainnet broadcast ever — §10.3; no gate weakening — §10.4; secrets hygiene — §10.5; registry-listed tools only — §10.6; precedence — §10.7; prompt-injection posture — §10.8.
- Human-gate list (03-graph §53): G1/G2/G5 satisfied with evidence; **G3 = GD-56 OPEN, blocks mainnet alpha**; G4 dormant (no contracts); G6 = the dated GA sequence (GD-56 → counsel OK → 30-day dwell + 14-day zero-drift → DoD 1–25 → GD-01 full sign-off) — RULES.md §12.8; G7 high-risk change approval — §12.9; G8 emergency financial ops, two-human — §12.10. Live register: `docs/HUMAN_GATES.md`.
- No production deploy on a red `ci-gates-complete`; no rerun-until-green without a fix — §12.12.
- Production migrations: never automatic, human-reviewed, expand/contract — §12.6.
- Terraform owns infra; signer subnet rules are policy-as-code + CODEOWNERS — §12.2, §12.4.
- Release-gate criteria (S9–S11) are never modified casually — §12.11 (03-graph §59).
- Prod and sandbox are separate master seeds; sandbox is the permanent testnet staging surface — RULES.md §12.3 (02-lld §5.1; NFR-12).
