/**
 * Adaptive batch sizing (02-lld §2.1): halve on "query returned more than…"
 * or a timeout; grow ×1.5 after 10 clean scans, up to 4× the default.
 */
import { VendorError, VendorTimeout } from '@gateway/chain-adapter';

export const CLEAN_SCANS_TO_GROW = 10;

export class AdaptiveRange {
  private current: bigint;
  private clean = 0;
  readonly max: bigint;

  constructor(readonly initial: bigint) {
    if (initial < 1n) throw new RangeError(`range default must be ≥ 1 (${initial})`);
    this.current = initial;
    this.max = initial * 4n;
  }

  get size(): bigint {
    return this.current;
  }

  /** A range scanned without a size error. */
  onClean(): void {
    this.clean += 1;
    if (this.clean < CLEAN_SCANS_TO_GROW) return;
    this.clean = 0;
    const grown = (this.current * 3n) / 2n;
    this.current = grown > this.max ? this.max : grown;
  }

  /** The vendor refused the range as too large or timed out on it. */
  onTooLarge(): void {
    this.clean = 0;
    const halved = this.current / 2n;
    this.current = halved < 1n ? 1n : halved;
  }
}

/** Whether `error` is the vendor saying the range was too much (§2.1). */
export function isRangeTooLarge(error: unknown): boolean {
  if (error instanceof VendorTimeout) return true;
  return (
    error instanceof VendorError &&
    /more than|too many|response size|range (is )?too (large|wide)|limit exceeded/i.test(
      error.message,
    )
  );
}
