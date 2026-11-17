/**
 * Per-chain confirmation policy (02-lld §4.1; charter §2.8: "`confirmator`
 * config owns exact values"). Reviewed reference data like the catalog: it
 * changes only by a reviewed code change (operator ruling 2026-10-16: this
 * table lives here, not in the database).
 *
 * A basis says when a credit counts at a level:
 *   - `tag`: the cursor height the credit's block must be at or below
 *     (`finalized` or `safe`, from the watcher's `chain_cursors`, P-04);
 *   - `belowTag`: extra blocks below that tag (ethereum's high-value
 *     "finalized + 32");
 *   - `minDepth`: confirmations required as well (depth = last_scanned −
 *     block + 1), e.g. TRON's "solidified and ≥ 19".
 *
 * `provisionalDepth` is the depth at which a credit moves a payment from
 * `detected` to `confirming` (§4.2).
 *
 * `confirmed` is entered only at the FINAL basis (§4.1, RULES.md §3.2).
 * Operator ruling 2026-10-16: until a USD source for the ≥ $50k value tier
 * is ruled, every payment uses the HIGH-VALUE final basis (`highValueFinal`),
 * the strictest one (GD-93). `final` is kept for when the tier is wired.
 *
 * Tag fallbacks ("finalized, fallback 12") are where a vendor lacks the
 * tag: the adapter then synthesises it at that depth below head (02-lld
 * §1.2), so the confirmator still reads one cursor. They are recorded here
 * (`tagFallbackDepth`) for the adapter configuration (P2.T3); on BSC the
 * fallback is GD-86's 120 blocks with an alert, and bsc-testnet follows it
 * (GD-93).
 */
import { CHAIN_KEYS, type ChainKey } from '@gateway/shared';

export type ConfirmationTag = 'safe' | 'finalized';

export interface ConfirmationBasis {
  readonly tag: ConfirmationTag;
  readonly belowTag: bigint;
  readonly minDepth: bigint;
}

export interface ConfirmationPolicy {
  readonly chain: ChainKey;
  readonly provisionalDepth: bigint;
  /** The final basis below the value tier (§4.1). Not used until the tier has a USD source (GD-93). */
  readonly final: ConfirmationBasis;
  /** The final basis at or above the value tier; used for every payment for now. */
  readonly highValueFinal: ConfirmationBasis;
  /** Depth the adapter synthesises the tag at when a vendor lacks it (P2.T3); null where the tag is native everywhere. */
  readonly tagFallbackDepth: bigint | null;
}

const at = (tag: ConfirmationTag, belowTag = 0n, minDepth = 0n): ConfirmationBasis => ({
  tag,
  belowTag,
  minDepth,
});

/** 02-lld §4.1, with GD-86 for BSC. */
export const CONFIRMATION_POLICY: Readonly<Record<ChainKey, ConfirmationPolicy>> = {
  ethereum: {
    chain: 'ethereum',
    provisionalDepth: 1n,
    final: at('finalized'),
    highValueFinal: at('finalized', 32n),
    tagFallbackDepth: 12n,
  },
  // GD-86 (ruled 2026-10-15): the `finalized` tag (fast finality) from both vendors, else 120 blocks + alert.
  bsc: {
    chain: 'bsc',
    provisionalDepth: 3n,
    final: at('finalized'),
    highValueFinal: at('finalized'),
    tagFallbackDepth: 120n,
  },
  polygon: {
    chain: 'polygon',
    provisionalDepth: 3n,
    final: at('finalized'),
    highValueFinal: at('finalized'),
    tagFallbackDepth: 128n,
  },
  arbitrum: {
    chain: 'arbitrum',
    provisionalDepth: 10n,
    final: at('safe'),
    highValueFinal: at('finalized'),
    tagFallbackDepth: null,
  },
  optimism: {
    chain: 'optimism',
    provisionalDepth: 10n,
    final: at('safe'),
    highValueFinal: at('finalized'),
    tagFallbackDepth: null,
  },
  base: {
    chain: 'base',
    provisionalDepth: 10n,
    final: at('safe'),
    highValueFinal: at('finalized'),
    tagFallbackDepth: null,
  },
  // Solidified and 19 deep (§4.1); TRON finality arrives per transaction (P2.T5), not used yet.
  tron: {
    chain: 'tron',
    provisionalDepth: 1n,
    final: at('finalized', 0n, 19n),
    highValueFinal: at('finalized', 0n, 19n),
    tagFallbackDepth: null,
  },
  // Testnets: §4.1's testnet rows; their value tier mirrors their mainnet's (GD-93).
  'ethereum-sepolia': {
    chain: 'ethereum-sepolia',
    provisionalDepth: 1n,
    final: at('finalized'),
    highValueFinal: at('finalized', 32n),
    tagFallbackDepth: 2n,
  },
  'bsc-testnet': {
    chain: 'bsc-testnet',
    provisionalDepth: 1n,
    final: at('finalized'),
    highValueFinal: at('finalized'),
    tagFallbackDepth: 120n,
  },
  'polygon-amoy': {
    chain: 'polygon-amoy',
    provisionalDepth: 1n,
    final: at('finalized'),
    highValueFinal: at('finalized'),
    tagFallbackDepth: 16n,
  },
  'arbitrum-sepolia': {
    chain: 'arbitrum-sepolia',
    provisionalDepth: 3n,
    final: at('safe'),
    highValueFinal: at('finalized'),
    tagFallbackDepth: null,
  },
  'optimism-sepolia': {
    chain: 'optimism-sepolia',
    provisionalDepth: 3n,
    final: at('safe'),
    highValueFinal: at('finalized'),
    tagFallbackDepth: null,
  },
  'base-sepolia': {
    chain: 'base-sepolia',
    provisionalDepth: 3n,
    final: at('safe'),
    highValueFinal: at('finalized'),
    tagFallbackDepth: null,
  },
  'tron-nile': {
    chain: 'tron-nile',
    provisionalDepth: 1n,
    final: at('finalized', 0n, 19n),
    highValueFinal: at('finalized', 0n, 19n),
    tagFallbackDepth: null,
  },
};

/** Problems with the table: every ChainKey once, keyed by itself, sane numbers. Empty when clean. */
export function confirmationPolicyProblems(
  table: Readonly<Record<string, ConfirmationPolicy>> = CONFIRMATION_POLICY,
): string[] {
  const problems: string[] = [];
  const keys = Object.keys(table).sort();
  if (keys.join(',') !== [...CHAIN_KEYS].sort().join(','))
    problems.push(`chains ${keys.join(',')} ≠ the ChainKeys`);
  for (const [key, p] of Object.entries(table)) {
    if (p.chain !== key) problems.push(`${key}: keyed under another chain (${p.chain})`);
    if (p.provisionalDepth < 1n) problems.push(`${key}: provisional depth below 1`);
    for (const [name, b] of [
      ['final', p.final],
      ['highValueFinal', p.highValueFinal],
    ] as const) {
      if (b.belowTag < 0n || b.minDepth < 0n) problems.push(`${key}.${name}: negative`);
    }
    // The high-value basis is never weaker than the normal one.
    const rank = (b: ConfirmationBasis) => (b.tag === 'finalized' ? 1 : 0);
    if (
      rank(p.highValueFinal) < rank(p.final) ||
      (rank(p.highValueFinal) === rank(p.final) &&
        (p.highValueFinal.belowTag < p.final.belowTag ||
          p.highValueFinal.minDepth < p.final.minDepth))
    )
      problems.push(`${key}: the high-value basis is weaker than the normal one`);
    if (p.tagFallbackDepth !== null && p.tagFallbackDepth < 1n)
      problems.push(`${key}: fallback depth below 1`);
  }
  return problems;
}
