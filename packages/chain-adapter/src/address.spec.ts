import { describe, expect, it } from 'vitest';
import { base58Decode, base58Encode } from './base58.js';
import { InvalidAddress } from './errors.js';
import { isEvmAddress, normaliseEvmAddress } from './evm-address.js';
import { Prng } from './testing/prng.js';
import {
  isTronAddress,
  normaliseTronAddress,
  tronBase58ToHex,
  tronHexToBase58,
} from './tron-address.js';

describe('EVM addresses (GD-10 Q4: lower-case; any input case accepted, operator ruling 2026-10-16)', () => {
  it('accepts any case and emits lower-case', () => {
    const mixed = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';
    expect(isEvmAddress(mixed)).toBe(true);
    expect(normaliseEvmAddress(mixed)).toBe(mixed.toLowerCase());
  });
  it('refuses anything else', () => {
    for (const bad of [
      '',
      '0x',
      `0x${'1'.repeat(39)}`,
      `0x${'1'.repeat(41)}`,
      `0x${'g'.repeat(40)}`,
      '1'.repeat(40),
    ]) {
      expect(() => normaliseEvmAddress(bad)).toThrow(InvalidAddress);
    }
  });
});

describe('base58', () => {
  it('round-trips arbitrary bytes, leading zeros included', () => {
    const prng = new Prng('base58');
    for (let i = 0; i < 300; i += 1) {
      const zeros = prng.int(3);
      const bytes = Uint8Array.from([
        ...new Array<number>(zeros).fill(0),
        ...prng.bytes(prng.int(40) + 1),
      ]);
      expect(base58Decode(base58Encode(bytes))).toEqual(bytes);
    }
  });
  it('rejects characters outside the alphabet (0, O, I, l)', () => {
    for (const bad of ['0', 'O', 'I', 'l']) expect(base58Decode(`abc${bad}`)).toBeUndefined();
  });
});

describe('TRON addresses (base58check ↔ 41-hex)', () => {
  it('known vectors: mainnet USDT and the zero (black-hole) address', () => {
    expect(tronBase58ToHex('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t')).toBe(
      '41a614f803b6fd780986a42c78ec9c7f77e6ded13c',
    );
    expect(tronHexToBase58('41a614f803b6fd780986a42c78ec9c7f77e6ded13c')).toBe(
      'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
    );
    const zero = `41${'00'.repeat(20)}`;
    expect(tronHexToBase58(zero)).toBe('T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb');
    expect(tronBase58ToHex('T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb')).toBe(zero);
  });
  it('the 20-byte TVM form (as in logs) converts too', () => {
    expect(tronHexToBase58('0xa614f803b6fd780986a42c78ec9c7f77e6ded13c')).toBe(
      'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
    );
  });
  it('round-trips 500 generated bodies', () => {
    const prng = new Prng('tron');
    for (let i = 0; i < 500; i += 1) {
      const hex = `41${prng.hex(20)}`;
      const addr = tronHexToBase58(hex);
      expect(isTronAddress(addr)).toBe(true);
      expect(tronBase58ToHex(addr)).toBe(hex);
      expect(normaliseTronAddress(addr)).toBe(addr);
    }
  });
  it('refuses a bad checksum, alphabet, length or prefix', () => {
    const good = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';
    const flipped = `${good.slice(0, -1)}${good.endsWith('t') ? 'u' : 't'}`;
    for (const bad of [
      flipped,
      `${good.slice(0, -1)}0`,
      good.slice(0, -1),
      `${good}1`,
      'XR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t',
      '',
    ]) {
      expect(isTronAddress(bad)).toBe(false);
      expect(() => tronBase58ToHex(bad)).toThrow(InvalidAddress);
    }
    // A valid base58check body with the wrong prefix byte (0x42) is not a TRON address.
    expect(
      isTronAddress(base58Encode(Uint8Array.from([0x42, ...new Array<number>(24).fill(1)]))),
    ).toBe(false);
    expect(() => tronHexToBase58('42' + '00'.repeat(20))).toThrow(InvalidAddress);
  });
});
