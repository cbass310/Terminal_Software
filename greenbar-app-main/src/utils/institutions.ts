import type { Account } from '../types/finance';

export type InstitutionCategory = 'bank' | 'credit_card' | 'fintech' | 'brokerage' | 'network' | 'generic';

export interface InstitutionDefinition {
  id: string;
  name: string;
  shortName: string;
  category: InstitutionCategory;
  defaultAccountType: Account['type'];
  defaultSubtype: Account['subtype'];
  bgHex: string;
  accentHex: string;
  keywords: string[];
  subtitle: string;
}

export const INSTITUTIONS: Record<string, InstitutionDefinition> = {
  // 1. Major National Banks & Credit Card Issuers
  chase: {
    id: 'chase',
    name: 'Chase',
    shortName: 'Chase',
    category: 'bank',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#117ACA',
    accentHex: '#FFFFFF',
    keywords: ['chase', 'jpmorgan', 'jp morgan', 'sapphire', 'freedom', 'ink business'],
    subtitle: 'Checking, Savings & Sapphire / Freedom Cards',
  },
  bofa: {
    id: 'bofa',
    name: 'Bank of America',
    shortName: 'BofA',
    category: 'bank',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#012169',
    accentHex: '#E31837',
    keywords: ['bank of america', 'bofa', 'b of a', 'bankofamerica', 'customized cash', 'travel rewards'],
    subtitle: 'Checking, Savings & Cash Rewards Cards',
  },
  wells_fargo: {
    id: 'wells_fargo',
    name: 'Wells Fargo',
    shortName: 'Wells Fargo',
    category: 'bank',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#D71E28',
    accentHex: '#FFCD41',
    keywords: ['wells fargo', 'wellsfargo', 'wells', 'active cash', 'autograph'],
    subtitle: 'Checking, Loans & Credit Cards',
  },
  citi: {
    id: 'citi',
    name: 'Citi',
    shortName: 'Citi',
    category: 'credit_card',
    defaultAccountType: 'credit',
    defaultSubtype: 'credit_card',
    bgHex: '#003B70',
    accentHex: '#D9261C',
    keywords: ['citi', 'citibank', 'citigroup', 'double cash', 'custom cash', 'costco anywhere'],
    subtitle: 'Double Cash, Custom Cash & Checking',
  },
  capital_one: {
    id: 'capital_one',
    name: 'Capital One',
    shortName: 'Capital One',
    category: 'credit_card',
    defaultAccountType: 'credit',
    defaultSubtype: 'credit_card',
    bgHex: '#004977',
    accentHex: '#D03027',
    keywords: ['capital one', 'capitalone', 'capone', 'cap one', 'venture', 'quicksilver', 'savor', '360'],
    subtitle: '360 Checking, Savings & Venture / Savor Cards',
  },
  amex: {
    id: 'amex',
    name: 'American Express',
    shortName: 'Amex',
    category: 'credit_card',
    defaultAccountType: 'credit',
    defaultSubtype: 'credit_card',
    bgHex: '#006FCF',
    accentHex: '#FFFFFF',
    keywords: ['amex', 'american express', 'americanexpress', 'blue cash', 'gold card', 'platinum card', 'everyday card'],
    subtitle: 'Gold, Platinum & Blue Cash Cards',
  },
  discover: {
    id: 'discover',
    name: 'Discover',
    shortName: 'Discover',
    category: 'credit_card',
    defaultAccountType: 'credit',
    defaultSubtype: 'credit_card',
    bgHex: '#1D252C',
    accentHex: '#FF6000',
    keywords: ['discover', 'discover it', 'discover bank'],
    subtitle: 'Discover it Cards & Online Banking',
  },
  us_bank: {
    id: 'us_bank',
    name: 'U.S. Bank',
    shortName: 'U.S. Bank',
    category: 'bank',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#0C2074',
    accentHex: '#CF2A36',
    keywords: ['u.s. bank', 'us bank', 'usbank', 'altitude go', 'altitude reserve'],
    subtitle: 'Checking, Savings & Altitude Cards',
  },
  pnc: {
    id: 'pnc',
    name: 'PNC Bank',
    shortName: 'PNC',
    category: 'bank',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#0069AA',
    accentHex: '#F58025',
    keywords: ['pnc', 'pnc bank', 'virtual wallet'],
    subtitle: 'Virtual Wallet, Checking & Credit Cards',
  },
  td_bank: {
    id: 'td_bank',
    name: 'TD Bank',
    shortName: 'TD Bank',
    category: 'bank',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#008A00',
    accentHex: '#FFFFFF',
    keywords: ['td bank', 'tdbank', 'td'],
    subtitle: 'Convenience Checking & Double Up Card',
  },
  truist: {
    id: 'truist',
    name: 'Truist',
    shortName: 'Truist',
    category: 'bank',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#2E1A47',
    accentHex: '#B09CD9',
    keywords: ['truist', 'suntrust', 'bb&t'],
    subtitle: 'Checking, Savings & Credit Cards',
  },
  barclays: {
    id: 'barclays',
    name: 'Barclays',
    shortName: 'Barclays',
    category: 'credit_card',
    defaultAccountType: 'credit',
    defaultSubtype: 'credit_card',
    bgHex: '#00AEEF',
    accentHex: '#00395D',
    keywords: ['barclays', 'barclaycard', 'aadvantage aviator', 'jetblue'],
    subtitle: 'Credit Cards & Online Savings',
  },
  synchrony: {
    id: 'synchrony',
    name: 'Synchrony',
    shortName: 'Synchrony',
    category: 'credit_card',
    defaultAccountType: 'credit',
    defaultSubtype: 'credit_card',
    bgHex: '#2C2A29',
    accentHex: '#FBC600',
    keywords: ['synchrony', 'carecredit', 'amazon store card', 'lowes card', 'venmo credit card'],
    subtitle: 'Store Credit Cards & High-Yield Savings',
  },
  fifth_third: {
    id: 'fifth_third',
    name: 'Fifth Third Bank',
    shortName: '5/3 Bank',
    category: 'bank',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#1D4094',
    accentHex: '#6EC800',
    keywords: ['fifth third', 'fifth-third', '5/3', '53bank'],
    subtitle: 'Momentum Checking & Cash/Back Cards',
  },
  regions: {
    id: 'regions',
    name: 'Regions Bank',
    shortName: 'Regions',
    category: 'bank',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#52B848',
    accentHex: '#FFFFFF',
    keywords: ['regions', 'regions bank'],
    subtitle: 'LifeGreen Checking & Savings',
  },
  citizens: {
    id: 'citizens',
    name: 'Citizens Bank',
    shortName: 'Citizens',
    category: 'bank',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#009D78',
    accentHex: '#FFFFFF',
    keywords: ['citizens', 'citizens bank'],
    subtitle: 'Checking, Student Loans & Cards',
  },
  bmo: {
    id: 'bmo',
    name: 'BMO',
    shortName: 'BMO',
    category: 'bank',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#0079C1',
    accentHex: '#ED1C24',
    keywords: ['bmo', 'bank of montreal', 'bmo harris'],
    subtitle: 'Smart Advantage Checking & Alto Savings',
  },
  huntington: {
    id: 'huntington',
    name: 'Huntington Bank',
    shortName: 'Huntington',
    category: 'bank',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#5BA63C',
    accentHex: '#FFFFFF',
    keywords: ['huntington', 'huntington bank'],
    subtitle: 'Asterisk-Free Checking & Voice Card',
  },
  keybank: {
    id: 'keybank',
    name: 'KeyBank',
    shortName: 'KeyBank',
    category: 'bank',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#CC0000',
    accentHex: '#FFFFFF',
    keywords: ['keybank', 'key bank'],
    subtitle: 'Checking, Savings & Key Cashback Card',
  },

  // 2. Online Banks, Credit Unions & Fintechs
  ally: {
    id: 'ally',
    name: 'Ally Bank',
    shortName: 'Ally',
    category: 'fintech',
    defaultAccountType: 'cash',
    defaultSubtype: 'savings',
    bgHex: '#650360',
    accentHex: '#FFFFFF',
    keywords: ['ally', 'ally bank'],
    subtitle: 'High-Yield Savings & Auto Loans',
  },
  sofi: {
    id: 'sofi',
    name: 'SoFi',
    shortName: 'SoFi',
    category: 'fintech',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#00A2C7',
    accentHex: '#FFFFFF',
    keywords: ['sofi', 'sofi money', 'sofi invest'],
    subtitle: 'Checking, Savings & Invest Accounts',
  },
  chime: {
    id: 'chime',
    name: 'Chime',
    shortName: 'Chime',
    category: 'fintech',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#1EC677',
    accentHex: '#FFFFFF',
    keywords: ['chime', 'stride bank', 'bancorp'],
    subtitle: 'Spending & High-Yield Savings',
  },
  apple_card: {
    id: 'apple_card',
    name: 'Apple Card / Goldman Sachs',
    shortName: 'Apple Card',
    category: 'credit_card',
    defaultAccountType: 'credit',
    defaultSubtype: 'credit_card',
    bgHex: '#1D1D1F',
    accentHex: '#A1A1AA',
    keywords: ['apple card', 'apple savings', 'apple cash', 'applecard'],
    subtitle: 'Apple Card & Apple Savings Account',
  },
  marcus: {
    id: 'marcus',
    name: 'Marcus by Goldman Sachs',
    shortName: 'Marcus',
    category: 'fintech',
    defaultAccountType: 'cash',
    defaultSubtype: 'savings',
    bgHex: '#142A4F',
    accentHex: '#FFFFFF',
    keywords: ['marcus', 'goldman sachs'],
    subtitle: 'High-Yield Online Savings & CDs',
  },
  navy_federal: {
    id: 'navy_federal',
    name: 'Navy Federal Credit Union',
    shortName: 'Navy Federal',
    category: 'bank',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#003865',
    accentHex: '#F47920',
    keywords: ['navy federal', 'navyfederal', 'nfcu'],
    subtitle: 'Credit Union Checking, Auto & Cards',
  },
  usaa: {
    id: 'usaa',
    name: 'USAA',
    shortName: 'USAA',
    category: 'bank',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#0F3D6E',
    accentHex: '#F4C430',
    keywords: ['usaa'],
    subtitle: 'Classic Checking, Savings & Cards',
  },
  paypal: {
    id: 'paypal',
    name: 'PayPal',
    shortName: 'PayPal',
    category: 'fintech',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#003087',
    accentHex: '#0079C1',
    keywords: ['paypal', 'paypal credit', 'paypal balance'],
    subtitle: 'PayPal Balance & Cashback Card',
  },
  venmo: {
    id: 'venmo',
    name: 'Venmo',
    shortName: 'Venmo',
    category: 'fintech',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#008CFF',
    accentHex: '#FFFFFF',
    keywords: ['venmo'],
    subtitle: 'Venmo Balance & Debit/Credit Card',
  },
  cash_app: {
    id: 'cash_app',
    name: 'Cash App',
    shortName: 'Cash App',
    category: 'fintech',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#00D632',
    accentHex: '#FFFFFF',
    keywords: ['cash app', 'cashapp', 'square cash'],
    subtitle: 'Cash Balance & Cash Card',
  },

  // 3. Major Brokerages & Investment Accounts
  fidelity: {
    id: 'fidelity',
    name: 'Fidelity',
    shortName: 'Fidelity',
    category: 'brokerage',
    defaultAccountType: 'investment',
    defaultSubtype: 'brokerage',
    bgHex: '#4E8542',
    accentHex: '#FFFFFF',
    keywords: ['fidelity', 'netbenefits'],
    subtitle: 'Brokerage, 401(k), Roth IRA & HSA',
  },
  schwab: {
    id: 'schwab',
    name: 'Charles Schwab',
    shortName: 'Schwab',
    category: 'brokerage',
    defaultAccountType: 'investment',
    defaultSubtype: 'brokerage',
    bgHex: '#00A0DF',
    accentHex: '#FFFFFF',
    keywords: ['schwab', 'charles schwab'],
    subtitle: 'Brokerage & Investor Checking',
  },
  vanguard: {
    id: 'vanguard',
    name: 'Vanguard',
    shortName: 'Vanguard',
    category: 'brokerage',
    defaultAccountType: 'investment',
    defaultSubtype: 'brokerage',
    bgHex: '#96151D',
    accentHex: '#FFFFFF',
    keywords: ['vanguard'],
    subtitle: 'Index Funds, Brokerage & IRA',
  },
  robinhood: {
    id: 'robinhood',
    name: 'Robinhood',
    shortName: 'Robinhood',
    category: 'brokerage',
    defaultAccountType: 'investment',
    defaultSubtype: 'brokerage',
    bgHex: '#00C805',
    accentHex: '#111827',
    keywords: ['robinhood', 'robinhood gold'],
    subtitle: 'Brokerage, IRA & Robinhood Gold Card',
  },
  etrade: {
    id: 'etrade',
    name: 'E*TRADE',
    shortName: 'E*TRADE',
    category: 'brokerage',
    defaultAccountType: 'investment',
    defaultSubtype: 'brokerage',
    bgHex: '#6633CC',
    accentHex: '#99CC00',
    keywords: ['etrade', 'e*trade', 'e-trade', 'morgan stanley private'],
    subtitle: 'Brokerage, ESPP & Retirement',
  },
  merrill: {
    id: 'merrill',
    name: 'Merrill',
    shortName: 'Merrill',
    category: 'brokerage',
    defaultAccountType: 'investment',
    defaultSubtype: 'brokerage',
    bgHex: '#012169',
    accentHex: '#FFFFFF',
    keywords: ['merrill', 'merrill lynch', 'merrill edge'],
    subtitle: 'Merrill Edge Brokerage & IRA',
  },
  coinbase: {
    id: 'coinbase',
    name: 'Coinbase',
    shortName: 'Coinbase',
    category: 'brokerage',
    defaultAccountType: 'investment',
    defaultSubtype: 'brokerage',
    bgHex: '#0052FF',
    accentHex: '#FFFFFF',
    keywords: ['coinbase'],
    subtitle: 'Crypto Wallet & Exchange',
  },

  // 4. Card Networks & Fallbacks
  visa: {
    id: 'visa',
    name: 'Visa',
    shortName: 'Visa',
    category: 'network',
    defaultAccountType: 'credit',
    defaultSubtype: 'credit_card',
    bgHex: '#1A1F71',
    accentHex: '#F7B600',
    keywords: ['visa'],
    subtitle: 'Visa Credit / Debit Card',
  },
  mastercard: {
    id: 'mastercard',
    name: 'Mastercard',
    shortName: 'Mastercard',
    category: 'network',
    defaultAccountType: 'credit',
    defaultSubtype: 'credit_card',
    bgHex: '#1A1A1A',
    accentHex: '#EB001B',
    keywords: ['mastercard', 'master card'],
    subtitle: 'Mastercard Credit / Debit Card',
  },

  // Generic category fallbacks
  generic_checking: {
    id: 'generic_checking',
    name: 'Other Checking / Cash',
    shortName: 'Checking',
    category: 'generic',
    defaultAccountType: 'cash',
    defaultSubtype: 'checking',
    bgHex: '#00A86B',
    accentHex: '#FFFFFF',
    keywords: [],
    subtitle: 'Generic Checking / Cash Account',
  },
  generic_savings: {
    id: 'generic_savings',
    name: 'Other Savings / HYSA',
    shortName: 'Savings',
    category: 'generic',
    defaultAccountType: 'cash',
    defaultSubtype: 'savings',
    bgHex: '#0D9488',
    accentHex: '#FFFFFF',
    keywords: [],
    subtitle: 'Generic High-Yield Savings Account',
  },
  generic_credit: {
    id: 'generic_credit',
    name: 'Other Credit Card',
    shortName: 'Credit Card',
    category: 'generic',
    defaultAccountType: 'credit',
    defaultSubtype: 'credit_card',
    bgHex: '#D97706',
    accentHex: '#FFFFFF',
    keywords: [],
    subtitle: 'Generic Credit Card Account',
  },
  generic_investment: {
    id: 'generic_investment',
    name: 'Other Brokerage / Retirement',
    shortName: 'Brokerage',
    category: 'generic',
    defaultAccountType: 'investment',
    defaultSubtype: 'brokerage',
    bgHex: '#2563EB',
    accentHex: '#FFFFFF',
    keywords: [],
    subtitle: 'Generic Investment Account',
  },
  generic_property: {
    id: 'generic_property',
    name: 'Real Estate & Property',
    shortName: 'Property',
    category: 'generic',
    defaultAccountType: 'investment',
    defaultSubtype: 'brokerage',
    bgHex: '#0F766E',
    accentHex: '#FFFFFF',
    keywords: ['real estate', 'property', 'zillow', 'mortgage', 'home equity'],
    subtitle: 'Home Equity & Real Estate Asset',
  },
};

export const INSTITUTION_OPTIONS: InstitutionDefinition[] = Object.values(INSTITUTIONS);

/**
 * Legacy ID aliases so saved keys like `capitalone`, `wellsfargo`, `navyfederal` resolve cleanly.
 */
const INSTITUTION_ID_ALIASES: Record<string, string> = {
  capitalone: 'capital_one',
  wellsfargo: 'wells_fargo',
  usbank: 'us_bank',
  tdbank: 'td_bank',
  fifththird: 'fifth_third',
  navyfederal: 'navy_federal',
  applecard: 'apple_card',
  cashapp: 'cash_app',
  citibank: 'citi',
  other: 'generic_checking',
  wealthfront: 'generic_investment',
  zillow: 'generic_property',
};

const BRAND_MATCH_ORDER: string[] = [
  // Multi-word / specific issuers first to prevent false partial matches
  'navy_federal',
  'bank_of_america_placeholder',
  'bofa',
  'wells_fargo',
  'capital_one',
  'apple_card',
  'fifth_third',
  'us_bank',
  'td_bank',
  'amex',
  'merrill',
  'marcus',
  'cash_app',
  'keybank',
  'huntington',
  'synchrony',
  'barclays',
  'truist',
  'regions',
  'citizens',
  'bmo',
  'pnc',
  'chase',
  'citi',
  'discover',
  'ally',
  'sofi',
  'chime',
  'usaa',
  'paypal',
  'venmo',
  'fidelity',
  'schwab',
  'vanguard',
  'robinhood',
  'etrade',
  'coinbase',
  'generic_property',
  'visa',
  'mastercard',
].filter((id) => Boolean(INSTITUTIONS[id]));

/**
 * Matches freeform text (account name, institution string, filename, or statement header)
 * to a canonical `INSTITUTIONS` key. Returns `undefined` when no known brand matches.
 */
export function matchInstitutionFromText(...texts: Array<string | undefined | null>): string | undefined {
  const combined = texts
    .filter((t): t is string => Boolean(t && t.trim()))
    .join(' ')
    .toLowerCase();
  if (!combined) return undefined;

  for (const id of BRAND_MATCH_ORDER) {
    const def = INSTITUTIONS[id];
    if (!def) continue;
    for (const kw of def.keywords) {
      // Short 2-3 char keywords use word boundary checks
      if (kw.length <= 3) {
        const re = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        if (re.test(combined)) return id;
      } else if (combined.includes(kw)) {
        return id;
      }
    }
  }
  return undefined;
}

export function getGenericInstitutionIdForAccount(
  type?: Account['type'],
  subtype?: Account['subtype']
): string {
  if (type === 'credit' || subtype === 'credit_card') return 'generic_credit';
  if (type === 'investment' || subtype === 'brokerage' || subtype === 'retirement') {
    return 'generic_investment';
  }
  if (subtype === 'savings') return 'generic_savings';
  return 'generic_checking';
}

/**
 * Resolves the canonical `INSTITUTIONS` key for an Account record,
 * preferring explicit `institutionId`, then matching `institution` + `name`,
 * and gracefully falling back to the account-type icon key.
 */
export function resolveInstitutionIdForAccount(
  account?: Pick<Account, 'institutionId' | 'institution' | 'name' | 'type' | 'subtype'> | null
): string {
  if (!account) return 'generic_checking';
  const explicit = (account.institutionId || '').trim().toLowerCase();
  if (explicit) {
    const mapped = INSTITUTION_ID_ALIASES[explicit] || explicit;
    if (INSTITUTIONS[mapped]) return mapped;
  }

  const matched = matchInstitutionFromText(account.institution, account.name);
  if (matched) return matched;

  return getGenericInstitutionIdForAccount(account.type, account.subtype);
}

export function resolveInstitutionDefinition(institutionId?: string): InstitutionDefinition {
  const raw = (institutionId || '').trim().toLowerCase();
  const mapped = INSTITUTION_ID_ALIASES[raw] || raw;
  return INSTITUTIONS[mapped] || INSTITUTIONS.generic_checking;
}

export function resolveDefaultInstitutionId(
  hint?: string,
  accountType?: Account['type'],
  accountSubtype?: Account['subtype']
): string {
  if (hint) {
    const mapped = INSTITUTION_ID_ALIASES[hint.toLowerCase()] || hint.toLowerCase();
    if (INSTITUTIONS[mapped]) return mapped;
    const matched = matchInstitutionFromText(hint);
    if (matched) return matched;
  }
  return getGenericInstitutionIdForAccount(accountType, accountSubtype);
}
