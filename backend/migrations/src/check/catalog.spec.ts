/**
 * Migration 007 is the reviewed catalog as of P1.T8.S1: the file equals the
 * rendering of @gateway/config's catalog, and that catalog keeps its rules.
 * 007 is FROZEN (manifest.ts FROZEN_FILES): once it may have run anywhere, a
 * catalog change ships as a new forward migration. When that first happens,
 * this render-equality test is retired (it then fails by design), and the DB
 * gate's pristine step (catalog-tables.pristine.ts) carries the guarantee
 * that the loaded tables equal the catalog, whole.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { catalogProblems } from '@gateway/config';
import { CATALOG_FILE, renderCatalogMigration } from './catalog-sql.js';
import { SQL_DIR } from './load.js';

const path = `${SQL_DIR}/${CATALOG_FILE}`;

describe(`${CATALOG_FILE} is the reviewed catalog`, () => {
  it('the catalog keeps its rules', () => {
    expect(catalogProblems()).toEqual([]);
  });
  it('the SQL equals the rendering, byte for byte (regenerate with `pnpm run gen:catalog`)', () => {
    if (process.env['WRITE_CATALOG'] === '1') writeFileSync(path, renderCatalogMigration());
    expect(readFileSync(path, 'utf8')).toBe(renderCatalogMigration());
  });
  it('a hand edit is caught: BSC USDT at 6 decimals instead of 18', () => {
    const file = readFileSync(path, 'utf8');
    const row =
      "('asset_usdt_bsc', 'bsc', 'USDT', 'erc20', '0x55d398326f99059ff775485246999027b3197955', 18, true)";
    expect(file).toContain(row);
    expect(file.replace(row, row.replace(', 18, ', ', 6, '))).not.toBe(renderCatalogMigration());
  });
});
