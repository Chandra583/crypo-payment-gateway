/**
 * TRON addresses: base58check ("T…", 25 bytes = 0x41 prefix + 20-byte body +
 * 4-byte checksum, the checksum being the first 4 bytes of a double SHA-256)
 * ↔ 21-byte hex ("41…"), and the 20-byte TVM form logs carry (02-lld §1.2
 * TRON notes: the adapter converts log addresses to base58). Base58 is
 * case-sensitive, so a valid address is its own normal form.
 */
import { createHash } from 'node:crypto';
import { base58Decode, base58Encode } from './base58.js';
import { InvalidAddress } from './errors.js';

const PREFIX = 0x41;

function doubleSha256(bytes: Uint8Array): Buffer {
  return createHash('sha256').update(createHash('sha256').update(bytes).digest()).digest();
}

function decodeChecked(value: string): Uint8Array | undefined {
  if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(value)) return undefined;
  const bytes = base58Decode(value);
  if (bytes?.length !== 25 || bytes[0] !== PREFIX) return undefined;
  const payload = bytes.subarray(0, 21);
  const check = doubleSha256(payload).subarray(0, 4);
  return Buffer.from(bytes.subarray(21)).equals(check) ? payload : undefined;
}

export function isTronAddress(value: string): boolean {
  return decodeChecked(value) !== undefined;
}

/** Validates; base58 is case-sensitive, so the address is returned unchanged. Throws `InvalidAddress`. */
export function normaliseTronAddress(value: string): string {
  if (!isTronAddress(value))
    throw new InvalidAddress(`not a TRON address: ${JSON.stringify(value)}`);
  return value;
}

/** "T…" → "41…" (42 lower-case hex characters). Throws `InvalidAddress`. */
export function tronBase58ToHex(value: string): string {
  const payload = decodeChecked(value);
  if (payload === undefined)
    throw new InvalidAddress(`not a TRON address: ${JSON.stringify(value)}`);
  return Buffer.from(payload).toString('hex');
}

/**
 * "41…" (21 bytes) or a 20-byte TVM-form address ("0x…" or bare hex, as in
 * logs) → "T…". Throws `InvalidAddress`.
 */
export function tronHexToBase58(value: string): string {
  const hex = value.toLowerCase().replace(/^0x/, '');
  let payload: Buffer;
  if (/^41[0-9a-f]{40}$/.test(hex)) payload = Buffer.from(hex, 'hex');
  else if (/^[0-9a-f]{40}$/.test(hex))
    payload = Buffer.concat([Buffer.from([PREFIX]), Buffer.from(hex, 'hex')]);
  else throw new InvalidAddress(`not a TRON hex address: ${JSON.stringify(value)}`);
  return base58Encode(Buffer.concat([payload, doubleSha256(payload).subarray(0, 4)]));
}
