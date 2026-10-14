/**
 * The one thing the library needs from a database driver. A `pg.Client` or
 * `pg.PoolClient` satisfies it. The library never connects, begins or commits:
 * the caller owns the transaction (04-lld §3.3: "inside the same DB
 * transaction as its trigger").
 */
export interface Queryable {
  query(text: string, values?: unknown[]): Promise<{ rows: unknown[]; rowCount: number | null }>;
}

/** Reads a column as a string, failing loudly on anything else. */
export function str(row: unknown, column: string): string {
  const value = (row as Record<string, unknown>)[column];
  if (typeof value !== 'string')
    throw new TypeError(`column ${column}: expected text, got ${typeof value}`);
  return value;
}

/** Reads a nullable text column. */
export function strOrNull(row: unknown, column: string): string | null {
  const value = (row as Record<string, unknown>)[column];
  if (value === null) return null;
  if (typeof value !== 'string')
    throw new TypeError(`column ${column}: expected text, got ${typeof value}`);
  return value;
}
