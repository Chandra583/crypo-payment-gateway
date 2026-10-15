#!/usr/bin/env node
// Changelog enforcement for the API contract (DESIGN II.6.3; 03-lld §10.2;
// RULES.md §5.1): "every additive spec change ships a changelog entry in the
// same PR (CI-enforced: spec diff without changelog diff fails)."
//
// Given a base ref and a head ref, the rule is:
//   openapi.yaml changed between base and head  ⇒  CHANGELOG.md must also change.
// A new spec (absent at base) counts as a change. No spec change ⇒ pass.
//
// Node built-ins only (like the other infrastructure/ci checkers). Runs the
// same way in CI and on a laptop; check.test.mjs proves it blocks (§8.11).
//
// Usage: node infrastructure/ci/api-contract/check.mjs <base-ref> <head-ref> [repo-dir]
import { execFileSync } from 'node:child_process';

export const SPEC_PATH = 'packages/api-contract/openapi.yaml';
export const CHANGELOG_PATH = 'packages/api-contract/CHANGELOG.md';

function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/** Paths changed between two refs (added, modified, deleted, renamed). */
export function changedPaths(repoDir, baseRef, headRef) {
  const out = git(repoDir, ['diff', '--name-only', `${baseRef}..${headRef}`]);
  return out.split('\n').filter((l) => l.length > 0);
}

/**
 * Pure decision: given the changed path list, is the changelog rule satisfied?
 * Returns { ok, reason }.
 */
export function evaluate(changed) {
  const specChanged = changed.includes(SPEC_PATH);
  const changelogChanged = changed.includes(CHANGELOG_PATH);
  if (!specChanged)
    return { ok: true, reason: `${SPEC_PATH} unchanged; changelog rule not engaged` };
  if (changelogChanged)
    return { ok: true, reason: `${SPEC_PATH} changed and ${CHANGELOG_PATH} changed` };
  return {
    ok: false,
    reason: `${SPEC_PATH} changed but ${CHANGELOG_PATH} did not — every spec change ships a changelog entry in the same PR (DESIGN II.6.3)`,
  };
}

export function run(repoDir, baseRef, headRef) {
  // An unknown base (first push, shallow clone) is not a pass: the gate cannot
  // decide, so it fails closed and says why.
  try {
    git(repoDir, ['rev-parse', '--verify', `${baseRef}^{commit}`]);
  } catch {
    return {
      ok: false,
      reason: `base ref ${baseRef} is not a commit in this checkout (fetch-depth too shallow?)`,
    };
  }
  return evaluate(changedPaths(repoDir, baseRef, headRef));
}

// Same convention as the other checkers: comparing URLs fails silently (exit 0)
// when the path goes through a symlink, so the check would never run.
if (process.argv[1] && process.argv[1].endsWith('check.mjs')) {
  const [base, head = 'HEAD', dir = process.cwd()] = process.argv.slice(2);
  if (!base) {
    process.stderr.write('usage: check.mjs <base-ref> [head-ref] [repo-dir]\n');
    process.exit(2);
  }
  const result = run(dir, base, head);
  if (result.ok) {
    process.stdout.write(`changelog check PASS — ${result.reason}\n`);
  } else {
    process.stderr.write(`::error::changelog check FAIL — ${result.reason}\n`);
    process.exit(1);
  }
}
