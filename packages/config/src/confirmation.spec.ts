import { describe, expect, it } from 'vitest';
import { CONFIRMATION_POLICY, confirmationPolicyProblems } from './confirmation.js';

describe('confirmation policy (02-lld §4.1)', () => {
  it('covers every ChainKey once, with no problems', () => {
    expect(confirmationPolicyProblems()).toEqual([]);
  });

  it('pins the §4.1 values', () => {
    const p = CONFIRMATION_POLICY;
    expect(p.ethereum.provisionalDepth).toBe(1n);
    expect(p.ethereum.final).toEqual({ tag: 'finalized', belowTag: 0n, minDepth: 0n });
    expect(p.ethereum.highValueFinal).toEqual({ tag: 'finalized', belowTag: 32n, minDepth: 0n });
    expect(p.ethereum.tagFallbackDepth).toBe(12n);
    expect(p.polygon.tagFallbackDepth).toBe(128n);
    for (const l2 of ['arbitrum', 'optimism', 'base'] as const) {
      expect(p[l2].provisionalDepth).toBe(10n);
      expect(p[l2].final.tag).toBe('safe');
      expect(p[l2].highValueFinal.tag).toBe('finalized');
    }
    expect(p.tron.final).toEqual({ tag: 'finalized', belowTag: 0n, minDepth: 19n });
    expect(p['tron-nile'].final.minDepth).toBe(19n);
    expect(p['polygon-amoy'].tagFallbackDepth).toBe(16n);
    expect(p['ethereum-sepolia'].tagFallbackDepth).toBe(2n);
    for (const l2 of ['arbitrum-sepolia', 'optimism-sepolia', 'base-sepolia'] as const)
      expect(p[l2].provisionalDepth).toBe(3n);
  });

  it('BSC follows GD-86: the finalized tag, 120-block fallback (testnet too)', () => {
    for (const chain of ['bsc', 'bsc-testnet'] as const) {
      expect(CONFIRMATION_POLICY[chain].final.tag).toBe('finalized');
      expect(CONFIRMATION_POLICY[chain].tagFallbackDepth).toBe(120n);
    }
  });

  it('refuses a table with a missing chain, a mis-keyed row or a weaker high-value basis', () => {
    const { base: _drop, ...missing } = CONFIRMATION_POLICY;
    void _drop;
    expect(confirmationPolicyProblems(missing).length).toBeGreaterThan(0);
    expect(
      confirmationPolicyProblems({
        ...CONFIRMATION_POLICY,
        base: { ...CONFIRMATION_POLICY.base, chain: 'optimism' },
      }).length,
    ).toBeGreaterThan(0);
    expect(
      confirmationPolicyProblems({
        ...CONFIRMATION_POLICY,
        base: {
          ...CONFIRMATION_POLICY.base,
          highValueFinal: { tag: 'safe', belowTag: 0n, minDepth: 0n },
          final: { tag: 'finalized', belowTag: 0n, minDepth: 0n },
        },
      }).length,
    ).toBeGreaterThan(0);
  });
});
