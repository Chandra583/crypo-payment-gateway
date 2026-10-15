import { describe, expect, it } from 'vitest';
import { checkMigrations } from './rules.js';
import { loadMigrationSources } from './load.js';

describe('migrations 001–004 follow the database conventions (RULES.md §6; 04-lld §2.1)', () => {
  it('no rule finds a violation', () => {
    expect(checkMigrations(loadMigrationSources())).toEqual([]);
  });
});
