# Scoped rules — git

Authoritative: /RULES.md §11 (git). Pointers only (02-bootstrap §22); RULES.md wins.

Load when: committing, branching, opening PRs, reviewing diffs.

- Never commit env files, secrets, private keys/seeds (testnet seeds included), certs, cloud creds, mnemonics, DB passwords, merchant secrets — RULES.md §11.1; `.gitignore` enforces, `.env.example` placeholders only (§4.3).
- `main` protected; branches `feat/… | fix/… | chore/…`; `ci-gates-complete` is the required status — §11.2.
- Small, meaningful commits; no mixed-concern commits on money paths — §11.3.
- Pre-PR checklist: tests, security review, diff inspection, lockfile diff, migrations, authz changes, financial-logic changes — §11.4.
- CODEOWNERS human reviewers on signer paths, migrations, ledger paths at minimum — §11.5.
- Lockfile diffs are reviewer-inspected on every change — §11.6 (docs/DEPENDENCY_POLICY.md).
- Update docs (incl. supersession headers) in the same change — §11.7.
- Commit only after verification, with §55-class evidence — never "Done." — §11.8.

Design sources: 02-bootstrap §34; 05-lld §2.4; 03-graph §55/§71.
