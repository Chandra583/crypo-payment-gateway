/**
 * Things that must stay equal across files no single tool owns:
 * the Postgres image the gate tests against is the one developers run, CI
 * actually runs the gate and requires it, and the runtime pins are exact.
 */
import { describe, expect, it } from 'vitest';
import { readRepoFile } from './load.js';

const IMAGE = /postgres:[0-9.]+@sha256:[0-9a-f]{64}/g;

describe('drift', () => {
  it('db-gate.sh tests against the exact compose Postgres image (tag and digest)', () => {
    const compose = readRepoFile('infrastructure/docker/compose.yaml').match(IMAGE) ?? [];
    const gate = readRepoFile('infrastructure/ci/migrations/db-gate.sh').match(IMAGE) ?? [];
    expect(compose).toHaveLength(1);
    expect(gate).toHaveLength(1);
    expect(gate[0]).toBe(compose[0]);
  });

  it('CI runs the gate in a `migrations` job that ci-gates-complete requires', () => {
    const ci = readRepoFile('.github/workflows/ci.yml');
    const job = /\n {2}migrations:\n([\s\S]*?)(?=\n {2}[a-z-]+:\n|\n# )/.exec(ci)?.[1] ?? '';
    expect(job).toContain('run: infrastructure/ci/migrations/db-gate.sh');
    const needs =
      /\n {2}ci-gates-complete:\n[\s\S]*?needs:\n((?:\s+- [a-z-]+\n)+)/.exec(ci)?.[1] ?? '';
    expect(needs.split('\n').map((l) => l.trim())).toContain('- migrations');
  });

  it('runtime dependencies are exact pins (docs/DEPENDENCY_POLICY.md)', () => {
    const pkg = JSON.parse(readRepoFile('backend/migrations/package.json')) as {
      dependencies: Record<string, string>;
    };
    expect(pkg.dependencies).toEqual({ 'node-pg-migrate': '9.0.0', pg: '8.23.1' });
  });
});
