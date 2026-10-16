/**
 * A deterministic generator for test inputs: SHA-256 over a counter. Good for
 * reproducible fixtures, never for anything secret.
 */
import { createHash } from 'node:crypto';

export class Prng {
  private counter = 0;

  constructor(private readonly label: string) {}

  bytes(n: number): Uint8Array {
    const out: number[] = [];
    while (out.length < n) {
      const block = createHash('sha256').update(`${this.label}:${this.counter}`).digest();
      this.counter += 1;
      out.push(...block);
    }
    return Uint8Array.from(out.slice(0, n));
  }

  /** A uniform-ish integer in [0, max). */
  int(max: number): number {
    if (!Number.isSafeInteger(max) || max <= 0)
      throw new RangeError('max must be a positive integer');
    return Number(Buffer.from(this.bytes(6)).readUIntBE(0, 6) % max);
  }

  hex(nBytes: number): string {
    return Buffer.from(this.bytes(nBytes)).toString('hex');
  }
}
