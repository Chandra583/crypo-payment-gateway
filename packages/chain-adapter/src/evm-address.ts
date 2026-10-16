/**
 * EVM addresses at the adapter boundary. The repo stores and emits them
 * lower-case (GD-10 Q4); any input case is accepted and normalised (operator
 * ruling 2026-10-16). EIP-55 checksum verification needs keccak-256, which
 * `node:crypto` does not provide; it arrives with the viem implementation.
 */
import { InvalidAddress } from './errors.js';

const EVM_ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export function isEvmAddress(value: string): boolean {
  return EVM_ADDRESS.test(value);
}

/** Validates and lower-cases; throws `InvalidAddress`. */
export function normaliseEvmAddress(value: string): string {
  if (!isEvmAddress(value))
    throw new InvalidAddress(`not an EVM address: ${JSON.stringify(value)}`);
  return value.toLowerCase();
}
