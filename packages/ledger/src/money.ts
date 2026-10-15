/**
 * Integer money arithmetic for the posting library (RULES.md §2.1: never
 * float; 04-lld §3.1). Every amount is a bigint in base or minor units.
 *
 * Rounding (operator ruling 2026-10-14, GD-78): a fractional unit is dropped
 * (round down). A fee is never more than its exact value; at most one minor
 * unit per posting stays with the platform.
 *
 * Products and quotients live only here, behind neutral parameter names, so
 * gate 3's float-on-money rule keeps meaning "a float touched money" in the
 * rest of the package: these functions take and return bigint only.
 */
export const BASIS_POINTS_DENOMINATOR = 10_000n;

const UNSIGNED_INTEGER = /^(0|[1-9][0-9]*)$/;

/** Parses an unsigned decimal integer string ("310000000000000") exactly. */
export function parseUnsigned(text: unknown, what: string): bigint {
  if (typeof text !== 'string' || !UNSIGNED_INTEGER.test(text)) {
    throw new RangeError(`${what} must be an unsigned integer string, got ${JSON.stringify(text)}`);
  }
  return BigInt(text);
}

/** floor(x × num / den) for x ≥ 0, num ≥ 0, den > 0. */
export function mulDivFloor(x: bigint, num: bigint, den: bigint): bigint {
  if (x < 0n || num < 0n || den <= 0n) {
    throw new RangeError('mulDivFloor takes x ≥ 0, num ≥ 0, den > 0');
  }
  // BigInt division truncates toward zero, which is floor for non-negatives.
  return (x * num) / den;
}

/** floor(x × bp / 10 000): a basis-point fee on a minor-unit value, rounded down. */
export function basisPointsFloor(x: bigint, bp: number | bigint): bigint {
  const points = typeof bp === 'bigint' ? bp : BigInt(assertInteger(bp, 'basis points'));
  return mulDivFloor(x, points, BASIS_POINTS_DENOMINATOR);
}

/** 10^decimals as a bigint, for 0 ≤ decimals ≤ 36 (the assets.decimals CHECK). */
export function scaleOf(decimals: number): bigint {
  assertInteger(decimals, 'decimals');
  if (decimals < 0 || decimals > 36) throw new RangeError(`decimals out of range: ${decimals}`);
  return 10n ** BigInt(decimals);
}

function assertInteger(n: number, what: string): number {
  if (!Number.isSafeInteger(n) || n < 0)
    throw new RangeError(`${what} must be a non-negative integer, got ${n}`);
  return n;
}
