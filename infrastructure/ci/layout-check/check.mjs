#!/usr/bin/env node
/**
 * Repository layout check — enforces ADR-0015
 * (docs/adr/0015-repo-layout-frontend-backend.md), which supersedes the
 * directory layout of docs/design/bootstrap/03-graph-os-core.md §72.
 *
 * Placement rule: browser UI → frontend/; server processes and server-owned
 * data → backend/; code imported by more than one workspace → packages/;
 * provisioning/build/check/deploy → infrastructure/. This check fails on:
 *
 *   (1) workspace-location — a package.json anywhere other than
 *       {frontend,backend,packages}/<name>/package.json (or the root), or
 *       pnpm-workspace.yaml `packages:` globs other than exactly those three;
 *   (2) top-level — a top-level folder outside ALLOWED_TOP_LEVEL (the four
 *       zones, .claude, .github, docs, and the documented future folders),
 *       including a tracked top-level symlink or submodule, which git lists as
 *       a single entry with no `/`;
 *   (3) cross-zone-dependency — a backend/* workspace depending on a
 *       frontend/* workspace, or the reverse, whether by package name, by a
 *       pnpm alias (`workspace:<name>@…`, `npm:<name>`), or by a local path
 *       (`link:`, `file:`, `portal:`, `workspace:<path>`). Code both sides need
 *       belongs in packages/.
 *
 * Input is `git ls-files -co --exclude-standard`: tracked files plus untracked
 * ones that are not ignored, so node_modules/, .turbo/ and editor folders never
 * count, but a new folder is caught before it is committed. Symlinks and
 * submodules are read from the index modes (`git ls-files -s`), so only
 * tracked ones are seen — which is all CI ever has.
 *
 * Node built-ins only. Extending an allowed set is an ADR-0015 amendment,
 * reviewed like any gate change (RULES.md §4.4, §8.1).
 *
 * Usage:  node check.mjs [--root <repo-dir>] [--json]
 * Exit 0 = layout OK. Exit 1 = violations (blocks the merge). Exit 2 = could not run.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';

export const ZONES = ['frontend', 'backend', 'packages'];
export const ALLOWED_GLOBS = ZONES.map((z) => `${z}/*`);
export const ALLOWED_TOP_LEVEL = [
  '.claude',
  '.github',
  'docs',
  'frontend',
  'backend',
  'packages',
  'infrastructure',
  // Documented future folders (ADR-0015): cross-cutting suites, and the
  // WooCommerce plugin (P6.T6). backend/migrations/ sits inside a zone.
  'tests',
  'integrations',
];
const DEP_FIELDS = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];
const WORKSPACE_MANIFEST = new RegExp(`^(${ZONES.join('|')})/([^/]+)/package\\.json$`);
const WHY = {
  'workspace-location':
    'Workspaces live only at frontend/<name>, backend/<name> or packages/<name> (ADR-0015).',
  'top-level':
    'Top-level folders are fixed by ADR-0015; a new one needs an ADR amendment, not a quiet mkdir.',
  'cross-zone-dependency':
    'frontend/* and backend/* never depend on each other; move shared code to packages/ (ADR-0015).',
};

/**
 * Reads the `packages:` list from pnpm-workspace.yaml text. Deliberately
 * narrow (no YAML library — Node built-ins only): it reads the block-sequence
 * form this repo uses. Returns null when there is no `packages:` key.
 */
export function parseWorkspaceGlobs(yamlText) {
  const lines = yamlText.split(/\r?\n/);
  const start = lines.findIndex((l) => /^packages:\s*(#.*)?$/.test(l));
  if (start < 0) return null;
  const globs = [];
  for (const line of lines.slice(start + 1)) {
    if (/^\s*(#.*)?$/.test(line)) continue; // blank or comment
    const item = /^\s+-\s+(['"]?)([^'"#\s]+)\1\s*(#.*)?$/.exec(line);
    if (item) {
      globs.push(item[2]);
      continue;
    }
    if (/^\S/.test(line)) break; // the next top-level key ends the sequence
    // An indented line this narrow reader cannot parse is reported, never
    // skipped: stopping here would hide any glob that follows it.
    globs.push(line.trim());
  }
  return globs;
}

/**
 * The workspace a dependency entry actually points at, when that is not simply
 * its key: pnpm's alias forms (`workspace:<name>@<range>`, `npm:<name>[@…]`)
 * give a package name; local-path forms (`link:`, `file:`, `portal:`,
 * `workspace:<relative path>`) give a repo-relative POSIX path.
 */
export function dependencyTarget(spec, manifestPath) {
  if (typeof spec !== 'string') return {};
  const alias =
    /^workspace:((?:@[^/@\s]+\/)?[^/@\s]+)@/.exec(spec) ??
    /^npm:((?:@[^/@\s]+\/)?[^/@\s]+)/.exec(spec);
  if (alias) return { name: alias[1] };
  const local = /^(?:link|file|portal):(.+)$/.exec(spec) ?? /^workspace:([./].*)$/.exec(spec);
  if (local) return { path: posix.join(posix.dirname(manifestPath), local[1]) };
  return {};
}

/**
 * The check itself, pure: no filesystem or git access.
 *   files           repo-relative POSIX paths
 *   workspaceGlobs  parsed pnpm-workspace.yaml globs, or null if absent
 *   readPackageJson (path) => parsed manifest, for workspace manifests only
 *   links           tracked symlink / submodule paths (index mode 120000/160000)
 */
export function checkLayout({ files, workspaceGlobs, readPackageJson, links = [] }) {
  const findings = [];
  const add = (rule, path, detail) => findings.push({ rule, path, detail, why: WHY[rule] });

  // (1) workspace-location
  if (workspaceGlobs === null) {
    add('workspace-location', 'pnpm-workspace.yaml', 'no `packages:` list found');
  } else {
    for (const g of workspaceGlobs) {
      if (!ALLOWED_GLOBS.includes(g))
        add('workspace-location', 'pnpm-workspace.yaml', `glob "${g}" is not allowed`);
    }
    for (const g of ALLOWED_GLOBS) {
      if (!workspaceGlobs.includes(g))
        add('workspace-location', 'pnpm-workspace.yaml', `glob "${g}" is missing`);
    }
  }
  const manifests = [];
  for (const f of files) {
    if (f !== 'package.json' && !f.endsWith('/package.json')) continue;
    if (f === 'package.json') continue; // the monorepo root
    const m = WORKSPACE_MANIFEST.exec(f);
    if (m) manifests.push({ path: f, zone: m[1] });
    else
      add(
        'workspace-location',
        f,
        'package.json outside frontend/<name>, backend/<name> or packages/<name>',
      );
  }

  // (2) top-level
  const topLevel = new Set(files.filter((f) => f.includes('/')).map((f) => f.split('/')[0]));
  for (const dir of [...topLevel].sort()) {
    if (!ALLOWED_TOP_LEVEL.includes(dir))
      add('top-level', `${dir}/`, 'top-level folder is not in the allowed set');
  }
  // A top-level symlink or submodule is a folder in effect, but git lists it as
  // one entry with no `/`, so the scan above would read it as a root file.
  for (const link of [...links].sort()) {
    if (!link.includes('/') && !ALLOWED_TOP_LEVEL.includes(link))
      add('top-level', `${link}/`, 'top-level symlink or submodule is not in the allowed set');
  }

  // (3) cross-zone-dependency
  const zoneOf = new Map();
  const parsed = manifests.map((m) => ({ ...m, pkg: readPackageJson(m.path) }));
  for (const m of parsed) {
    if (m.zone !== 'packages' && typeof m.pkg.name === 'string') zoneOf.set(m.pkg.name, m.zone);
  }
  const zoneOfPath = (p) => /^(frontend|backend)(\/|$)/.exec(p)?.[1];
  for (const m of parsed) {
    if (m.zone === 'packages') continue;
    const forbidden = m.zone === 'backend' ? 'frontend' : 'backend';
    for (const field of DEP_FIELDS) {
      for (const [dep, spec] of Object.entries(m.pkg[field] ?? {})) {
        const target = dependencyTarget(spec, m.path);
        const zones = [
          zoneOf.get(dep),
          target.name === undefined ? undefined : zoneOf.get(target.name),
          target.path === undefined ? undefined : zoneOfPath(target.path),
        ];
        if (zones.includes(forbidden)) {
          add(
            'cross-zone-dependency',
            m.path,
            `${m.zone} workspace lists ${forbidden} workspace "${dep}" (${JSON.stringify(spec)}) in ${field}`,
          );
        }
      }
    }
  }

  return findings;
}

/** Gathers the inputs for `checkLayout` from a real repository. Throws on IO errors. */
export function collect(root) {
  const out = execFileSync('git', ['-C', root, 'ls-files', '-co', '--exclude-standard', '-z'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const files = out.split('\0').filter(Boolean);
  // Index records are "<mode> <object> <stage>\t<path>"; 120000 = symlink,
  // 160000 = submodule (gitlink).
  const staged = execFileSync('git', ['-C', root, 'ls-files', '-s', '-z'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const links = staged
    .split('\0')
    .filter((rec) => rec.startsWith('120000 ') || rec.startsWith('160000 '))
    .map((rec) => rec.slice(rec.indexOf('\t') + 1));
  const wsPath = join(root, 'pnpm-workspace.yaml');
  const workspaceGlobs = existsSync(wsPath)
    ? parseWorkspaceGlobs(readFileSync(wsPath, 'utf8'))
    : null;
  const readPackageJson = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));
  return { files, workspaceGlobs, readPackageJson, links };
}

function main(argv) {
  const json = argv.includes('--json');
  const rIdx = argv.indexOf('--root');
  const root = resolve(rIdx >= 0 ? (argv[rIdx + 1] ?? '') : process.cwd());

  let findings;
  try {
    findings = checkLayout(collect(root));
  } catch (err) {
    console.error(`layout check could not run in ${root}: ${err.message}`);
    return 2;
  }

  if (json) {
    console.log(JSON.stringify({ root, findings }, null, 2));
  } else {
    for (const f of findings) {
      console.log(`✗ [${f.rule}] ${f.path}: ${f.detail}`);
      console.log(`    ${f.why}`);
    }
  }
  if (findings.length > 0) {
    if (!json) {
      console.error(
        `\n${findings.length} layout violation(s) — FAILS. Move the code to where the ADR-0015 ` +
          `placement rule puts it; do not widen the allowed sets to get green (RULES.md §4.4, §8.1).`,
      );
    }
    return 1;
  }
  if (!json)
    console.log(
      'layout check PASS — frontend/ · backend/ · packages/ · infrastructure/ (ADR-0015).',
    );
  return 0;
}

// Only run when invoked directly, so the module stays importable by tests.
// exitCode (not exit()) lets piped --json output flush before the process ends.
if (process.argv[1] && process.argv[1].endsWith('check.mjs')) {
  process.exitCode = main(process.argv.slice(2));
}
