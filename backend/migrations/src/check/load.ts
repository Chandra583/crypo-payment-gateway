import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { MigrationSource } from './rules.js';

export const PACKAGE_DIR = fileURLToPath(new URL('../..', import.meta.url));
export const SQL_DIR = fileURLToPath(new URL('../../sql', import.meta.url));
export const REPO_ROOT = fileURLToPath(new URL('../../../..', import.meta.url));

/** Every file in sql/, sorted the way node-pg-migrate orders them. */
export function loadMigrationSources(): MigrationSource[] {
  return readdirSync(SQL_DIR)
    .filter((file) => !file.startsWith('.'))
    .sort()
    .map((file) => ({ file, content: readFileSync(`${SQL_DIR}/${file}`, 'utf8') }));
}

export function readRepoFile(path: string): string {
  return readFileSync(`${REPO_ROOT}/${path}`, 'utf8');
}
