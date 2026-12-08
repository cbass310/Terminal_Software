import type { PartnerReferralOffer } from '../types/finance.ts';

export const OFFICIAL_PARTNER_HOMEPAGE_BY_ID: Record<string, string> = {
  'hysa-wealthfront': 'https://www.wealthfront.com',
  'hysa-sofi': 'https://www.sofi.com',
  'hysa-marcus': 'https://www.marcus.com',
  'hysa-ally': 'https://www.ally.com',
  'card-savor-combo': 'https://www.capitalone.com',
  'card-active-cash': 'https://www.wellsfargo.com',
  'card-amex-gold': 'https://www.americanexpress.com',
  'card-chase-sapphire': 'https://www.chase.com',
  'brokerage-fidelity': 'https://www.fidelity.com',
  'brokerage-coinbase': 'https://www.coinbase.com',
};

export const DEFAULT_PARTNER_REFERRAL_OFFERS: PartnerReferralOffer[] = [
  // 1. High-Yield Savings / Cash Reserve Offers
  {
    id: 'hysa-wealthfront',
    category: 'hysa',
    title: 'Wealthfront Cash Reserve Account',
    provider: 'Wealthfront',
    apy: 4.75,
    minBalance: '$1',
    fee: '$0 monthly fee',
    highlight: 'Up to $8M FDIC insurance through partner banks · +0.50% APY referral boost',
    referralUrl: 'https://www.wealthfront.com',
    ctaLabel: 'Claim 4.75% APY Reserve',
  },
  {
    id: 'hysa-sofi',
    category: 'hysa',
    title: 'SoFi High-Yield Checking & Savings',
    provider: 'SoFi Bank, N.A.',
    apy: 4.6,
    minBalance: '$0',
    fee: '$0 monthly fee',
    highlight: 'Up to $300 direct deposit bonus · Up to $2M FDIC coverage',
    referralUrl: 'https://www.sofi.com',
    ctaLabel: 'Open 4.60% APY Account',
  },
  {
    id: 'hysa-marcus',
    category: 'hysa',
    title: 'Marcus by Goldman Sachs High-Yield',
    provider: 'Goldman Sachs',
    apy: 4.5,
    minBalance: '$0',
    fee: '$0 monthly fee',
    highlight: 'Same-day transfers up to $100k · Referral cash bonus',
    referralUrl: 'https://www.marcus.com',
    ctaLabel: 'Activate Referral Rate',
  },
  {
    id: 'hysa-ally',
    category: 'hysa',
    title: 'Ally Bank High-Yield Online Savings',
    provider: 'Ally Bank',
    apy: 4.4,
    minBalance: '$0',
    fee: '$0 monthly fee',
    highlight: 'Smart savings buckets & automatic round-ups · Member FDIC',
    referralUrl: 'https://www.ally.com',
    ctaLabel: 'Explore Ally Savings',
  },

  // 2. Cashback Credit Card Optimizations
  {
    id: 'card-savor-combo',
    category: 'cashback',
    title: 'Capital One SavorOne 3% Dining & Grocery Rewards',
    provider: 'Capital One',
    cashbackTier: 'smart3',
    fee: '$0 Annual Fee',
    bonusValue: 200,
    highlight: 'Unlimited 3% on Dining, Groceries & Entertainment + $200 welcome bonus',
    referralUrl: 'https://www.capitalone.com',
    ctaLabel: 'View 3% Cashback Offer',
  },
  {
    id: 'card-active-cash',
    category: 'cashback',
    title: 'Wells Fargo Active Cash 2% Flat-Rate Visa',
    provider: 'Wells Fargo',
    cashbackTier: 'flat2',
    fee: '$0 Annual Fee',
    bonusValue: 200,
    highlight: 'Unlimited 2.0% cash rewards on all purchases + $200 cash rewards bonus',
    referralUrl: 'https://www.wellsfargo.com',
    ctaLabel: 'View 2% Flat-Rate Offer',
  },
  {
    id: 'card-amex-gold',
    category: 'cashback',
    title: 'American Express Blue Cash Preferred',
    provider: 'American Express',
    cashbackTier: 'smart3',
    fee: '$0 Intro Annual Fee Yr 1',
    bonusValue: 250,
    highlight: 'Up to 6% back at U.S. Supermarkets & 3% on Transit + $250 statement credit',
    referralUrl: 'https://www.americanexpress.com',
    ctaLabel: 'View Amex Cashback Offer',
  },
  {
    id: 'card-chase-sapphire',
    category: 'cashback',
    title: 'Chase Freedom Unlimited Cashback Visa',
    provider: 'Chase',
    cashbackTier: 'smart3',
    fee: '$0 Annual Fee',
    bonusValue: 200,
    highlight: '3% on Dining & Drugstores + 1.5% on all other purchases + $200 bonus',
    referralUrl: 'https://www.chase.com',
    ctaLabel: 'View Chase Cashback Offer',
  },

  // 3. Brokerage & Digital Asset Allocations
  {
    id: 'brokerage-fidelity',
    category: 'brokerage',
    title: 'Fidelity Zero-Expense Index Core Brokerage',
    provider: 'Fidelity Investments',
    apy: 4.95,
    bonusRatePct: 1.5,
    bonusValue: 150,
    fee: '$0 Commissions · 0.00% Expense Ratio Funds',
    highlight: 'SPAXX Government Money Market core sweep (~4.95% 7-day yield) + $150 match bonus',
    referralUrl: 'https://www.fidelity.com',
    ctaLabel: 'Calculate Brokerage Bonus',
  },
  {
    id: 'brokerage-coinbase',
    category: 'brokerage',
    title: 'Coinbase One Digital Asset & USDC Treasury Allocation',
    provider: 'Coinbase',
    apy: 5.1,
    bonusRatePct: 2.0,
    bonusValue: 200,
    fee: '$0 Trading Fees on eligible tiers',
    highlight: '5.10% USDC rewards rate + up to $200 new portfolio allocation reward',
    referralUrl: 'https://www.coinbase.com',
    ctaLabel: 'Explore Digital Asset Yield',
  },
];

/**
 * Validates that a referral URL uses a safe http/https scheme and falls back to the partner's
 * clean official homepage if empty or still using a legacy placeholder URL.
 */
export function sanitizeReferralUrl(url: string, offerId?: string): string {
  const fallbackHomepage =
    (offerId && OFFICIAL_PARTNER_HOMEPAGE_BY_ID[offerId]) || 'https://www.marcus.com';
  const trimmed = (url || '').trim();
  if (!trimmed || /terminal[-_]software/i.test(trimmed)) {
    return fallbackHomepage;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return fallbackHomepage;
  } catch {
    return fallbackHomepage;
  }
}

/**
 * Normalizes stored partner offers so any legacy placeholder URLs from earlier localStorage
 * versions are upgraded to clean official partner homepages while custom user URLs are preserved.
 */
export function normalizePartnerReferralOffers(
  stored: PartnerReferralOffer[] | null | undefined
): PartnerReferralOffer[] {
  if (!Array.isArray(stored) || stored.length === 0) {
    return DEFAULT_PARTNER_REFERRAL_OFFERS;
  }
  const byId = new Map<string, PartnerReferralOffer>();
  for (const item of stored) {
    byId.set(item.id, {
      ...item,
      referralUrl: sanitizeReferralUrl(item.referralUrl, item.id),
    });
  }
  for (const def of DEFAULT_PARTNER_REFERRAL_OFFERS) {
    if (!byId.has(def.id)) {
      byId.set(def.id, def);
    }
  }
  return Array.from(byId.values());
}
