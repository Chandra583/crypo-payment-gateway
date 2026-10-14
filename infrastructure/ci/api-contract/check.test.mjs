// §8.11 blocking proof for the changelog checker: deliberately bad inputs must
// fail, and the pure decision must be exact. Builds throwaway git repos so the
// git path is exercised for real.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { CHANGELOG_PATH, SPEC_PATH, evaluate, run } from './check.mjs';

function git(cwd, ...args) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 't',
      GIT_AUTHOR_EMAIL: 't@x',
      GIT_COMMITTER_NAME: 't',
      GIT_COMMITTER_EMAIL: 't@x',
    },
  });
}

function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'contract-check-'));
  git(dir, 'init', '-q', '-b', 'main');
  mkdirSync(join(dir, 'packages/api-contract'), { recursive: true });
  writeFileSync(join(dir, SPEC_PATH), 'openapi: 3.1.0\n');
  writeFileSync(join(dir, CHANGELOG_PATH), '# changelog\n');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'base');
  return dir;
}

test('evaluate: no spec change passes regardless of the changelog', () => {
  assert.equal(evaluate([]).ok, true);
  assert.equal(evaluate(['README.md', CHANGELOG_PATH]).ok, true);
});

test('evaluate: spec change WITHOUT changelog change fails (the rule)', () => {
  const r = evaluate([SPEC_PATH, 'packages/api-contract/src/index.ts']);
  assert.equal(r.ok, false);
  assert.match(r.reason, /CHANGELOG\.md did not/);
});

test('evaluate: spec change WITH changelog change passes', () => {
  assert.equal(evaluate([SPEC_PATH, CHANGELOG_PATH]).ok, true);
});

test('git path: a commit that edits only the spec is blocked', () => {
  const dir = repo();
  writeFileSync(join(dir, SPEC_PATH), 'openapi: 3.1.0\ninfo: {}\n');
  git(dir, 'commit', '-q', '-am', 'spec only');
  const r = run(dir, 'HEAD~1', 'HEAD');
  assert.equal(r.ok, false);
});

test('git path: spec + changelog in the same range passes', () => {
  const dir = repo();
  writeFileSync(join(dir, SPEC_PATH), 'openapi: 3.1.0\ninfo: {}\n');
  git(dir, 'commit', '-q', '-am', 'spec');
  writeFileSync(join(dir, CHANGELOG_PATH), '# changelog\n- added info\n');
  git(dir, 'commit', '-q', '-am', 'changelog');
  assert.equal(run(dir, 'HEAD~2', 'HEAD').ok, true);
});

test('git path: an unknown base ref fails closed instead of passing silently', () => {
  const dir = repo();
  const r = run(dir, 'no-such-ref', 'HEAD');
  assert.equal(r.ok, false);
  assert.match(r.reason, /not a commit/);
});
