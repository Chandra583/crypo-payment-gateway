/**
 * Layout check's own tests — RULES.md §8.11: a gate is only trusted once it
 * has been watched rejecting deliberately bad input. Each ADR-0015 rule gets a
 * bad case here, plus a CLI-level proof against throwaway git repositories.
 *
 * Node 22 built-in runner, zero dependencies:  node --test infrastructure/ci/layout-check/
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ALLOWED_GLOBS,
  ALLOWED_TOP_LEVEL,
  checkLayout,
  collect,
  parseWorkspaceGlobs,
} from './check.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..', '..', '..');
const CLI = join(HERE, 'check.mjs');

/** A minimal good layout; each test mutates a copy. */
function goodLayout() {
  const manifests = {
    'frontend/checkout/package.json': {
      name: '@gateway/checkout',
      dependencies: { '@gateway/shared': 'workspace:*' },
    },
    'backend/api/package.json': {
      name: '@gateway/api',
      dependencies: { '@gateway/shared': 'workspace:*' },
    },
    'backend/signer/package.json': { name: '@gateway/signer' },
    'packages/shared/package.json': { name: '@gateway/shared' },
  };
  return {
    files: [
      'package.json',
      'pnpm-workspace.yaml',
      'README.md',
      '.github/workflows/ci.yml',
      '.claude/rules/layout.md',
      'docs/adr/0015-repo-layout-frontend-backend.md',
      'infrastructure/ci/layout-check/check.mjs',
      'frontend/README.md',
      'frontend/checkout/src/app/page.tsx',
      'backend/api/src/main.ts',
      'backend/migrations/001_catalog.sql',
      'packages/shared/src/index.ts',
      ...Object.keys(manifests),
    ],
    workspaceGlobs: [...ALLOWED_GLOBS],
    manifests,
  };
}

function run(layout) {
  return checkLayout({
    files: layout.files,
    workspaceGlobs: layout.workspaceGlobs,
    readPackageJson: (p) => {
      if (!(p in layout.manifests)) throw new Error(`fixture has no manifest for ${p}`);
      return layout.manifests[p];
    },
    links: layout.links ?? [],
  });
}

const rules = (findings) => findings.map((f) => f.rule);

describe('a good layout passes', () => {
  test('the fixture layout has no findings', () => {
    assert.deepEqual(run(goodLayout()), []);
  });

  test('the documented future folders are allowed', () => {
    const l = goodLayout();
    l.files.push('tests/drills/reorg.sh', 'integrations/woocommerce/gateway.php');
    assert.deepEqual(run(l), []);
  });

  test('this repository passes', () => {
    assert.deepEqual(checkLayout(collect(REPO)), []);
  });
});

describe('rule 1 — workspace-location', () => {
  test('a workspace under an old apps/ folder is caught', () => {
    const l = goodLayout();
    l.files.push('apps/checkout/package.json');
    assert.ok(rules(run(l)).includes('workspace-location'));
  });

  test('a package.json nested inside a workspace is caught', () => {
    const l = goodLayout();
    l.files.push('frontend/checkout/src/lib/package.json');
    const f = run(l);
    assert.deepEqual(rules(f), ['workspace-location']);
    assert.equal(f[0].path, 'frontend/checkout/src/lib/package.json');
  });

  test('a package.json at a zone root is caught', () => {
    const l = goodLayout();
    l.files.push('backend/package.json');
    assert.deepEqual(rules(run(l)), ['workspace-location']);
  });

  test('an extra pnpm-workspace glob is caught', () => {
    const l = goodLayout();
    l.workspaceGlobs.push('services/*');
    assert.deepEqual(rules(run(l)), ['workspace-location']);
  });

  test('a missing zone glob is caught', () => {
    const l = goodLayout();
    l.workspaceGlobs = ['frontend/*', 'packages/*'];
    assert.deepEqual(rules(run(l)), ['workspace-location']);
  });

  test('a missing packages: list is caught', () => {
    const l = goodLayout();
    l.workspaceGlobs = null;
    assert.deepEqual(rules(run(l)), ['workspace-location']);
  });
});

describe('rule 2 — top-level', () => {
  test('an unknown top-level folder is caught', () => {
    const l = goodLayout();
    l.files.push('scripts/release.sh');
    const f = run(l);
    assert.deepEqual(rules(f), ['top-level']);
    assert.equal(f[0].path, 'scripts/');
  });

  test('the old apps/ and services/ folders are caught', () => {
    const l = goodLayout();
    l.files.push('apps/README.md', 'services/README.md');
    assert.deepEqual(
      run(l).map((f) => f.path),
      ['apps/', 'services/'],
    );
  });

  test('a top-level symlink or submodule is caught (git lists it with no slash)', () => {
    const l = goodLayout();
    l.files.push('apps', 'vendor');
    l.links = ['apps', 'vendor'];
    assert.deepEqual(
      run(l).map((f) => [f.rule, f.path]),
      [
        ['top-level', 'apps/'],
        ['top-level', 'vendor/'],
      ],
    );
  });

  test('a symlink inside an allowed folder is not a top-level finding', () => {
    const l = goodLayout();
    l.files.push('docs/flow/latest.md');
    l.links = ['docs/flow/latest.md'];
    assert.deepEqual(run(l), []);
  });

  test('root files are not folders and pass', () => {
    const l = goodLayout();
    l.files.push('.semgrep.yml', 'renovate.json', 'CLAUDE.md');
    assert.deepEqual(run(l), []);
  });

  test('the allowed set is exactly the ADR-0015 set', () => {
    assert.deepEqual([...ALLOWED_TOP_LEVEL].sort(), [
      '.claude',
      '.github',
      'backend',
      'docs',
      'frontend',
      'infrastructure',
      'integrations',
      'packages',
      'tests',
    ]);
  });
});

describe('rule 3 — cross-zone-dependency', () => {
  for (const field of [
    'dependencies',
    'devDependencies',
    'peerDependencies',
    'optionalDependencies',
  ]) {
    test(`backend → frontend in ${field} is caught`, () => {
      const l = goodLayout();
      l.manifests['backend/api/package.json'] = {
        name: '@gateway/api',
        [field]: { '@gateway/checkout': 'workspace:*' },
      };
      const f = run(l);
      assert.deepEqual(rules(f), ['cross-zone-dependency']);
      assert.match(f[0].detail, /@gateway\/checkout/);
    });
  }

  test('frontend → backend is caught', () => {
    const l = goodLayout();
    l.manifests['frontend/checkout/package.json'] = {
      name: '@gateway/checkout',
      devDependencies: { '@gateway/signer': 'workspace:*' },
    };
    assert.deepEqual(rules(run(l)), ['cross-zone-dependency']);
  });

  // The name-keyed check alone misses these: the key is an arbitrary alias and
  // only the spec says which workspace it resolves to.
  for (const [label, spec] of [
    ['a pnpm workspace alias', 'workspace:@gateway/api@*'],
    ['an npm: alias', 'npm:@gateway/api@*'],
    ['a link: path', 'link:../../backend/api'],
    ['a file: path', 'file:../../backend/api'],
    ['a portal: path', 'portal:../../backend/api'],
    ['a workspace: relative path', 'workspace:../../backend/api'],
  ]) {
    test(`frontend → backend through ${label} is caught`, () => {
      const l = goodLayout();
      l.manifests['frontend/checkout/package.json'] = {
        name: '@gateway/checkout',
        dependencies: { 'innocent-name': spec },
      };
      const f = run(l);
      assert.deepEqual(rules(f), ['cross-zone-dependency']);
      assert.match(f[0].detail, /innocent-name/);
    });
  }

  test('backend → frontend through a workspace alias is caught', () => {
    const l = goodLayout();
    l.manifests['backend/api/package.json'] = {
      name: '@gateway/api',
      devDependencies: { ui: 'workspace:@gateway/checkout@^' },
    };
    assert.deepEqual(rules(run(l)), ['cross-zone-dependency']);
  });

  test('either side depending on packages/* is fine', () => {
    assert.deepEqual(run(goodLayout()), []);
  });

  test('aliases and paths into packages/* are fine', () => {
    const l = goodLayout();
    l.manifests['frontend/checkout/package.json'] = {
      name: '@gateway/checkout',
      dependencies: {
        a: 'workspace:@gateway/shared@*',
        b: 'link:../../packages/shared',
        '@gateway/shared': 'workspace:^',
      },
    };
    assert.deepEqual(run(l), []);
  });

  test('scope: packages/* → frontend/backend is NOT a check (operator ruling 2026-10-08)', () => {
    const l = goodLayout();
    l.manifests['packages/shared/package.json'] = {
      name: '@gateway/shared',
      dependencies: { '@gateway/api': 'workspace:*' },
    };
    assert.deepEqual(run(l), []);
  });
});

describe('parseWorkspaceGlobs', () => {
  test('reads quoted and unquoted items, skips comments, stops at the next key', () => {
    const yaml = [
      '# header',
      'packages:',
      "  - 'frontend/*'",
      '  # a comment',
      '  - "backend/*"',
      '  - packages/*   # trailing',
      '',
      'onlyBuiltDependencies: []',
      "  - 'not/this'",
    ].join('\n');
    assert.deepEqual(parseWorkspaceGlobs(yaml), ['frontend/*', 'backend/*', 'packages/*']);
  });

  test('returns null when there is no packages: key', () => {
    assert.equal(parseWorkspaceGlobs('engineStrict: true\n'), null);
  });

  test('an indented line it cannot read is surfaced (and fails), not skipped', () => {
    // Valid YAML: an item on a continuation line. Stopping at the `-` would
    // hide 'apps/*' and pass; surfacing the line makes the check fail closed.
    const yaml = [
      'packages:',
      "  - 'frontend/*'",
      "  - 'backend/*'",
      "  - 'packages/*'",
      '  -',
      "    'apps/*'",
    ].join('\n');
    const globs = parseWorkspaceGlobs(yaml);
    assert.deepEqual(globs.slice(0, 3), ['frontend/*', 'backend/*', 'packages/*']);
    const l = goodLayout();
    l.workspaceGlobs = globs;
    assert.ok(run(l).length >= 1);
    assert.ok(rules(run(l)).every((r) => r === 'workspace-location'));
  });
});

describe('CLI blocking proof (§8.11) — throwaway git repositories', () => {
  function tempRepo(files) {
    const dir = mkdtempSync(join(tmpdir(), 'layout-check-'));
    execFileSync('git', ['init', '-q', dir]);
    for (const [path, body] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), body);
    }
    return dir;
  }
  const wsYaml = "packages:\n  - 'frontend/*'\n  - 'backend/*'\n  - 'packages/*'\n";
  const pkg = (name, deps = {}) => JSON.stringify({ name, dependencies: deps });

  test('a good repository exits 0', () => {
    const dir = tempRepo({
      'package.json': pkg('gateway'),
      'pnpm-workspace.yaml': wsYaml,
      'frontend/checkout/package.json': pkg('@gateway/checkout'),
      'backend/api/package.json': pkg('@gateway/api'),
    });
    const r = spawnSync(process.execPath, [CLI, '--root', dir], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  });

  test('a deliberately bad repository exits 1 and names all three rules', () => {
    const dir = tempRepo({
      'package.json': pkg('gateway'),
      'pnpm-workspace.yaml': wsYaml + "  - 'apps/*'\n",
      'apps/checkout/package.json': pkg('@gateway/old-checkout'),
      'scripts/release.sh': 'echo\n',
      'frontend/checkout/package.json': pkg('@gateway/checkout'),
      'backend/api/package.json': pkg('@gateway/api', { '@gateway/checkout': 'workspace:*' }),
    });
    const r = spawnSync(process.execPath, [CLI, '--root', dir, '--json'], { encoding: 'utf8' });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    const seen = new Set(JSON.parse(r.stdout).findings.map((f) => f.rule));
    assert.deepEqual([...seen].sort(), [
      'cross-zone-dependency',
      'top-level',
      'workspace-location',
    ]);
  });

  test('a tracked top-level submodule or symlink exits 1', () => {
    const dir = tempRepo({
      'package.json': pkg('gateway'),
      'pnpm-workspace.yaml': wsYaml,
      'frontend/checkout/package.json': pkg('@gateway/checkout'),
    });
    symlinkSync('frontend', join(dir, 'apps'));
    execFileSync('git', ['-C', dir, 'add', '-A']);
    execFileSync('git', [
      '-C',
      dir,
      'update-index',
      '--add',
      '--cacheinfo',
      `160000,${'1'.repeat(40)},vendor`,
    ]);
    const r = spawnSync(process.execPath, [CLI, '--root', dir, '--json'], { encoding: 'utf8' });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.deepEqual(
      JSON.parse(r.stdout).findings.map((f) => [f.rule, f.path]),
      [
        ['top-level', 'apps/'],
        ['top-level', 'vendor/'],
      ],
    );
  });

  test('a directory that is not a git repository exits 2, never 0', () => {
    const dir = mkdtempSync(join(tmpdir(), 'layout-check-nogit-'));
    const r = spawnSync(process.execPath, [CLI, '--root', dir], {
      encoding: 'utf8',
      env: { ...process.env, GIT_CEILING_DIRECTORIES: tmpdir() },
    });
    assert.equal(r.status, 2, r.stdout + r.stderr);
  });
});
