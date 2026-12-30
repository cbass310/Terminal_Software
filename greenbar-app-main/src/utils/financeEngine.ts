import type {
  Account,
  AssetClass,
  BudgetCategory,
  BudgetComputedStatus,
  CashAvailabilityBreakdown,
  CircularHealthMetrics,
  ComputedGoalProgress,
  ContributionTargetConfig,
  ContributionTargetSummary,
  ContributionTrackerTotals,
  DedicatedFund,
  DedicatedFundActivityEntry,
  DedicatedFundComputedLedger,
  DetailedTransactionKind,
  FinancialGoal,
  ImportBatchRecord,
  ImportTransactionRole,
  IncomeCategoryVarianceSummary,
  InvestmentHolding,
  InvestmentTransferSuggestion,
  LeftToBudgetSummary,
  MembershipSubscription,
  MerchantRule,
  MonthlyIncomeBudgetResult,
  MonthlyIncomeBudgetRow,
  NetWorthBucketOrigin,
  NetWorthHistoryBucket,
  ParsedStatementItem,
  ParsedStatementMetadata,
  PlanTier,
  PropertyAsset,
  SubscriptionBillingCycle,
  Transaction,
  UserEntitlement,
} from '../types/finance.ts';
import { isMobileStoreApp } from './platform.ts';
import {
  INSTITUTIONS,
  matchInstitutionFromText,
  resolveInstitutionIdForAccount,
} from './institutions.ts';

export const DEFAULT_CATEGORIES = [
  'Housing',
  'Groceries',
  'Dining Out',
  'Utilities',
  'Entertainment',
  'Auto/Transport',
  'Shopping',
  'Income',
  'Rental Income',
  'Property Expenses',
  'Transfer',
  'Health & Fitness',
  'Travel',
];

/**
 * Calculates total assets, total debt, property equity, and net worth (Assets minus Debt).
 */
export function calculateNetWorth(
  accounts: Account[],
  properties: PropertyAsset[] = []
): {
  cashTotal: number;
  creditDebtTotal: number;
  investmentTotal: number;
  propertyValueTotal: number;
  propertyMortgageTotal: number;
  propertyEquityTotal: number;
  totalAssets: number;
  totalDebt: number;
  netWorth: number;
} {
  let cashTotal = 0;
  let creditDebtTotal = 0;
  let investmentTotal = 0;

  for (const acc of accounts) {
    if (acc.type === 'cash') {
      cashTotal += acc.balance;
    } else if (acc.type === 'investment') {
      investmentTotal += acc.balance;
    } else if (acc.type === 'credit') {
      creditDebtTotal += acc.balance;
    }
  }

  let propertyValueTotal = 0;
  let propertyMortgageTotal = 0;
  for (const prop of properties) {
    const val = Number.isFinite(prop.estimatedValue) ? prop.estimatedValue : 0;
    const mort = Number.isFinite(prop.mortgageBalance) ? prop.mortgageBalance : 0;
    propertyValueTotal += val;
    propertyMortgageTotal += mort;
  }

  const propertyEquityTotal = Number((propertyValueTotal - propertyMortgageTotal).toFixed(2));
  const totalAssets = Number((cashTotal + investmentTotal + propertyValueTotal).toFixed(2));
  const totalDebt = Number((creditDebtTotal + propertyMortgageTotal).toFixed(2));
  const netWorth = Number((totalAssets - totalDebt).toFixed(2));

  return {
    cashTotal: Number(cashTotal.toFixed(2)),
    creditDebtTotal: Number(creditDebtTotal.toFixed(2)),
    investmentTotal: Number(investmentTotal.toFixed(2)),
    propertyValueTotal: Number(propertyValueTotal.toFixed(2)),
    propertyMortgageTotal: Number(propertyMortgageTotal.toFixed(2)),
    propertyEquityTotal,
    totalAssets,
    totalDebt,
    netWorth,
  };
}

/**
 * Cleans a raw bank description string (stripping POS DEBIT, SQ *, ACH DEPOSIT, store numbers #1234).
 */
export function cleanRawMerchantName(raw: string): string {
  if (!raw || !raw.trim()) return 'Unknown Merchant';
  let cleaned = raw
    .replace(
      /^(POS DEBIT|POS PURCHASE|ACH DEBIT|ACH CREDIT|ACH DEPOSIT|DIRECT DEPOSIT|DIRECT DEP|PURCHASE|AUTHORIZED USER|CARD PURCHASE|DEBIT CARD|CHECKCARD|RECURRING DEBIT)\s+/i,
      ''
    )
    .replace(/^(SQ\s*\*|TST\s*\*|SP\s*\*|PP\s*\*|PAYPAL\s*\*|APL\s*\*|AMZN MKTP US\*)/i, '')
    .replace(/\s+#\d+[A-Z0-9-]*.*$/i, '')
    .replace(/\s+#?\d{3,}.*$/i, '')
    .replace(/\s+[A-Z]{2}\s*\d{5}?$/i, '')
    .replace(/\s+\d{2}\/\d{2}.*$/i, '')
    .replace(/[*_]+/g, ' ')
    .trim();

  if (!cleaned) cleaned = raw.trim();

  // Title case words unless known acronym
  return cleaned
    .split(/\s+/)
    .map((word) => {
      if (word.length <= 2 && /^[A-Z&]+$/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');
}

/**
 * Matches a transaction's rawDescription or cleanMerchant against saved Merchant Rules at $0 cost.
 */
export function matchMerchantRule(
  rawDescription: string,
  candidateMerchant: string,
  rules: MerchantRule[]
): { matched: boolean; cleanMerchant: string; category: string } | null {
  const rawUpper = (rawDescription || '').toUpperCase();
  const merchantUpper = (candidateMerchant || '').toUpperCase();

  for (const rule of rules) {
    const patternUpper = rule.merchantPattern.trim().toUpperCase();
    if (!patternUpper) continue;
    if (
      rawUpper.includes(patternUpper) ||
      merchantUpper.includes(patternUpper) ||
      rule.cleanMerchant.toUpperCase() === merchantUpper
    ) {
      return {
        matched: true,
        cleanMerchant: rule.cleanMerchant,
        category: rule.category,
      };
    }
  }
  return null;
}

export function isBankTransferDescription(
  rawDescription: string,
  cleanMerchant = ''
): boolean {
  if (isCreditCardPaymentDescription(rawDescription, cleanMerchant)) return false;
  const combined = `${rawDescription || ''} ${cleanMerchant || ''}`.toUpperCase();
  return (
    /\bACH\s+TRANSFER\b/.test(combined) ||
    /\bONLINE\s+TRANSFER\b/.test(combined) ||
    /\bINTERNAL\s+TRANSFER\b/.test(combined) ||
    /\bSAVINGS\s+TRANSFER\b/.test(combined) ||
    /\bVENMO\s+CASHOUT\b/.test(combined) ||
    /\bXFER\b/.test(combined) ||
    /\bTRANSFER\b/.test(combined)
  );
}

/**
 * Detects internal bank/card transfers (ACH TRANSFER, ONLINE TRANSFER, XFER, CREDIT CARD AUTOPAY)
 * which must remain neutral to Budget bars and Monthly Income/Expense totals.
 */
export function isInternalTransferDescription(
  rawDescription: string,
  cleanMerchant = ''
): boolean {
  return (
    isBankTransferDescription(rawDescription, cleanMerchant) ||
    isCreditCardPaymentDescription(rawDescription, cleanMerchant, false) ||
    `${rawDescription || ''} ${cleanMerchant || ''}`.toUpperCase().includes('CREDIT CARD AUTOPAY')
  );
}

/**
 * Canonical normalizer resolving any new or legacy transaction into one of 6 distinct kinds:
 * `expense` | `income` | `refund` | `cc_payment` | `transfer_in` | `transfer_out`
 */
export function resolveTransactionKind(
  tx: Pick<
    Transaction,
    'type' | 'transactionKind' | 'category' | 'isReimbursement' | 'rawDescription' | 'cleanMerchant' | 'accountId'
  >,
  accounts: Array<Pick<Account, 'id' | 'type' | 'subtype'>> = []
): DetailedTransactionKind {
  const rawKind = (tx.transactionKind || '').toLowerCase();
  if (
    rawKind === 'expense' ||
    rawKind === 'income' ||
    rawKind === 'refund' ||
    rawKind === 'cc_payment' ||
    rawKind === 'transfer_in' ||
    rawKind === 'transfer_out'
  ) {
    return rawKind;
  }
  if (rawKind === 'payment') return 'cc_payment';
  if (rawKind === 'transfer') {
    return tx.type === 'expense' ? 'transfer_out' : 'transfer_in';
  }
  if (tx.isReimbursement) return 'refund';

  const catNorm = normalizeCategoryKey(tx.category || '');
  if (
    catNorm === 'transfer' ||
    catNorm === 'cc payment' ||
    catNorm === 'credit card payment' ||
    catNorm === 'payment'
  ) {
    const linkedAcc = accounts.find((a) => a.id === tx.accountId);
    if (
      isCreditCardPaymentDescription(tx.rawDescription, tx.cleanMerchant) ||
      (linkedAcc && (linkedAcc.type === 'credit' || linkedAcc.subtype === 'credit_card'))
    ) {
      return 'cc_payment';
    }
    return tx.type === 'expense' ? 'transfer_out' : 'transfer_in';
  }

  return tx.type === 'income' ? 'income' : 'expense';
}

export function isTransactionNeutralTransferOrPayment(
  tx: Pick<
    Transaction,
    'type' | 'transactionKind' | 'category' | 'isReimbursement' | 'rawDescription' | 'cleanMerchant' | 'accountId'
  >,
  accounts: Array<Pick<Account, 'id' | 'type' | 'subtype'>> = []
): boolean {
  const kind = resolveTransactionKind(tx, accounts);
  return kind === 'cc_payment' || kind === 'transfer_in' || kind === 'transfer_out';
}

export function isTransactionExcludedByDedicatedFund(
  tx: Pick<Transaction, 'dedicatedFundId'>,
  dedicatedFunds: DedicatedFund[] = []
): boolean {
  if (!tx.dedicatedFundId || dedicatedFunds.length === 0) return false;
  const fund = dedicatedFunds.find((f) => f.id === tx.dedicatedFundId);
  if (!fund || fund.isArchived) return false;
  return fund.excludeFromGeneralBudget !== false;
}

export interface PreinstalledBudgetSubcategory {
  name: string;
  group: string;
  icon: string;
  kind: 'income' | 'expense';
  aliases: string[];
  keywords: string[];
}

export interface PreinstalledBudgetGroup {
  group: string;
  kind: 'income' | 'expense';
  icon: string;
  subcategories: PreinstalledBudgetSubcategory[];
}

export const PREINSTALLED_BUDGET_GROUPS: PreinstalledBudgetGroup[] = [
  {
    group: 'Income',
    kind: 'income',
    icon: 'wallet',
    subcategories: [
      {
        name: 'Paychecks',
        group: 'Income',
        icon: 'wallet',
        kind: 'income',
        aliases: ['income', 'paycheck', 'paychecks', 'salary', 'wages', 'payroll'],
        keywords: ['WORKADA', 'PAYROLL', 'DIRECT DEPOSIT', 'DIRECT DEP', 'ACH DEPOSIT', 'SALARY', 'PAYCHECK'],
      },
      {
        name: 'Other Income',
        group: 'Income',
        icon: 'dollar',
        kind: 'income',
        aliases: ['other income', 'bonus', 'dividend', 'interest'],
        keywords: ['DIVIDEND', 'INTEREST PAYMENT', 'BONUS', 'REFUND', 'REIMBURSEMENT'],
      },
    ],
  },
  {
    group: 'Housing',
    kind: 'expense',
    icon: 'home',
    subcategories: [
      {
        name: 'Rent',
        group: 'Housing',
        icon: 'home',
        kind: 'expense',
        aliases: ['housing', 'rent', 'apartment', 'lease'],
        keywords: [
          'RENT',
          'APARTMENT',
          'LEASE',
          'TIMBERS',
          'PROPERTY MGMT',
          'PROPERTY MANAGEMENT',
          'AVALON',
          'EQUITY RESIDENTIAL',
          'GREYSTAR',
          'ESSEX',
        ],
      },
      {
        name: 'Mortgage',
        group: 'Housing',
        icon: 'landmark',
        kind: 'expense',
        aliases: ['mortgage', 'hoa'],
        keywords: ['MORTGAGE', 'HOA', 'HOME LOAN', 'ROCKET MORTGAGE', 'PENNYMAC'],
      },
      {
        name: 'Home Improvement',
        group: 'Housing',
        icon: 'hammer',
        kind: 'expense',
        aliases: ['home improvement', 'home maintenance'],
        keywords: ['HOME DEPOT', 'LOWES', 'ACE HARDWARE', 'HANDYMAN', 'PLUMBING'],
      },
    ],
  },
  {
    group: 'Auto & Transport',
    kind: 'expense',
    icon: 'car',
    subcategories: [
      {
        name: 'Gas',
        group: 'Auto & Transport',
        icon: 'fuel',
        kind: 'expense',
        aliases: ['gas', 'fuel', 'ev charging'],
        keywords: ['SHELL', 'CHEVRON', 'EXXON', 'MOBIL', 'ARCO', 'TESLA SUPERCHARGER', 'EVGO', 'CHARGEPOINT', 'GAS'],
      },
      {
        name: 'Auto Maintenance',
        group: 'Auto & Transport',
        icon: 'wrench',
        kind: 'expense',
        aliases: ['auto maintenance', 'car repair'],
        keywords: ['JIFFY LUBE', 'AUTOZONE', 'TIRE', 'CAR WASH', 'AUTO REPAIR', 'SMOG'],
      },
      {
        name: 'Taxi & Ride Shares',
        group: 'Auto & Transport',
        icon: 'car',
        kind: 'expense',
        aliases: ['auto/transport', 'auto & transport', 'taxi & ride shares', 'transit', 'transportation'],
        keywords: ['UBER', 'LYFT', 'WAYMO', 'BART', 'MTA', 'PARKING', 'CITY TRANSIT', 'CLIPPER', 'FASTRAK'],
      },
      {
        name: 'Auto Insurance',
        group: 'Auto & Transport',
        icon: 'shield',
        kind: 'expense',
        aliases: ['auto insurance', 'car insurance'],
        keywords: ['GEICO', 'STATE FARM', 'PROGRESSIVE', 'ALLSTATE', 'USAA AUTO'],
      },
    ],
  },
  {
    group: 'Bills & Utilities',
    kind: 'expense',
    icon: 'zap',
    subcategories: [
      {
        name: 'Gas & Electric',
        group: 'Bills & Utilities',
        icon: 'zap',
        kind: 'expense',
        aliases: ['utilities', 'bills & utilities', 'gas & electric', 'electric'],
        keywords: ['PG&E', 'PGE', 'CON EDISON', 'DUKE ENERGY', 'EDISON', 'ELECTRIC', 'ENERGY'],
      },
      {
        name: 'Phone',
        group: 'Bills & Utilities',
        icon: 'smartphone',
        kind: 'expense',
        aliases: ['phone', 'mobile', 'wireless'],
        keywords: ['VERIZON', 'AT&T', 'T-MOBILE', 'MINT MOBILE', 'VISIBLE', 'WIRELESS'],
      },
      {
        name: 'Internet',
        group: 'Bills & Utilities',
        icon: 'wifi',
        kind: 'expense',
        aliases: ['internet', 'cable', 'wi-fi'],
        keywords: ['COMCAST', 'XFINITY', 'FIBER', 'SPECTRUM', 'SONIC', 'STARLINK', 'GOOGLE FIBER'],
      },
      {
        name: 'Water & Trash',
        group: 'Bills & Utilities',
        icon: 'droplets',
        kind: 'expense',
        aliases: ['water & trash', 'water', 'trash'],
        keywords: ['WATER', 'TRASH', 'WASTE MANAGEMENT', 'RECOLOGY', 'SEWER', 'UTILITY'],
      },
    ],
  },
  {
    group: 'Food & Dining',
    kind: 'expense',
    icon: 'utensils',
    subcategories: [
      {
        name: 'Groceries',
        group: 'Food & Dining',
        icon: 'shopping-cart',
        kind: 'expense',
        aliases: ['groceries', 'grocery', 'supermarket'],
        keywords: [
          'TRADER JOE',
          'WHOLE FOODS',
          'WHOLEFDS',
          'SAFEWAY',
          'KROGER',
          'COSTCO',
          'WEGMANS',
          'ALDI',
          'PUBLIX',
          'SPROUTS',
          'GROCERY',
          'MARKET',
          'EREWHON',
        ],
      },
      {
        name: 'Restaurants & Bars',
        group: 'Food & Dining',
        icon: 'utensils',
        kind: 'expense',
        aliases: ['dining out', 'restaurants & bars', 'restaurants', 'dining', 'bars', 'food & dining'],
        keywords: [
          'CHIPOTLE',
          'SWEETGREEN',
          'MANUFACTORY',
          'STATE BIRD',
          'DOORDASH',
          'UBER EATS',
          'GRUBHUB',
          'PIZZA',
          'BISTRO',
          'SUSHI',
          'RESTAURANT',
          'SHAKE SHACK',
          'PANERA',
          'DINER',
          'GRILL',
          'TACO',
          'TAVERN',
        ],
      },
      {
        name: 'Coffee Shops',
        group: 'Food & Dining',
        icon: 'coffee',
        kind: 'expense',
        aliases: ['coffee shops', 'coffee', 'cafe'],
        keywords: [
          'BLUE BOTTLE',
          'STARBUCKS',
          'TARTINE',
          'BAKERY',
          'PHILZ',
          'CAFE',
          'COFFEE',
          'PEETS',
          'DUNKIN',
        ],
      },
    ],
  },
  {
    group: 'Travel & Lifestyle',
    kind: 'expense',
    icon: 'plane',
    subcategories: [
      {
        name: 'Travel & Vacation',
        group: 'Travel & Lifestyle',
        icon: 'plane',
        kind: 'expense',
        aliases: ['travel', 'travel & vacation', 'vacation', 'flights', 'hotels'],
        keywords: ['UNITED AIRLINES', 'DELTA', 'AMERICAN AIRLINES', 'SOUTHWEST', 'AIRBNB', 'MARRIOTT', 'HILTON', 'HOTEL', 'EXPEDIA'],
      },
      {
        name: 'Entertainment & Recreation',
        group: 'Travel & Lifestyle',
        icon: 'film',
        kind: 'expense',
        aliases: ['entertainment', 'entertainment & recreation', 'streaming', 'recreation'],
        keywords: [
          'NETFLIX',
          'SPOTIFY',
          'HULU',
          'AMC',
          'STEAM',
          'PLAYSTATION',
          'NINTENDO',
          'HBO',
          'APPLE.COM/BILL',
          'NYTIMES',
          'CINEMA',
          'TICKETMASTER',
        ],
      },
      {
        name: 'Pets',
        group: 'Travel & Lifestyle',
        icon: 'paw',
        kind: 'expense',
        aliases: ['pets', 'pet care', 'vet'],
        keywords: ['CHEWY', 'PETCO', 'PETSMART', 'VETERINARY', 'VET CLINIC'],
      },
    ],
  },
  {
    group: 'Shopping',
    kind: 'expense',
    icon: 'shopping-bag',
    subcategories: [
      {
        name: 'Shopping',
        group: 'Shopping',
        icon: 'shopping-bag',
        kind: 'expense',
        aliases: ['shopping', 'general merchandise'],
        keywords: ['AMAZON', 'AMZN', 'TARGET', 'WALMART', 'ETSY', 'IKEA', 'EBAY'],
      },
      {
        name: 'Electronics',
        group: 'Shopping',
        icon: 'laptop',
        kind: 'expense',
        aliases: ['electronics', 'tech'],
        keywords: ['APPLE STORE', 'BEST BUY', 'B&H PHOTO', 'MICRO CENTER'],
      },
      {
        name: 'Clothing',
        group: 'Shopping',
        icon: 'shirt',
        kind: 'expense',
        aliases: ['clothing', 'apparel', 'shoes'],
        keywords: ['NIKE', 'UNIQLO', 'ZARA', 'NORDSTROM', 'LULULEMON', 'PATAGONIA', 'GAP'],
      },
    ],
  },
  {
    group: 'Health & Wellness',
    kind: 'expense',
    icon: 'heart-pulse',
    subcategories: [
      {
        name: 'Fitness',
        group: 'Health & Wellness',
        icon: 'dumbbell',
        kind: 'expense',
        aliases: ['health & fitness', 'fitness', 'gym'],
        keywords: ['EQUINOX', 'GYM', 'FITNESS', 'PELOTON', 'CLASSPASS', 'ORANGETHEORY', 'YOGA'],
      },
      {
        name: 'Medical & Pharmacy',
        group: 'Health & Wellness',
        icon: 'heart-pulse',
        kind: 'expense',
        aliases: ['medical & pharmacy', 'medical', 'pharmacy', 'healthcare', 'doctor'],
        keywords: ['CVS', 'WALGREENS', 'PHARMACY', 'KAISER', 'ONE MEDICAL', 'DENTAL', 'OPTOMETRY'],
      },
    ],
  },
  {
    group: 'Financial',
    kind: 'expense',
    icon: 'landmark',
    subcategories: [
      {
        name: 'Insurance',
        group: 'Financial',
        icon: 'shield-check',
        kind: 'expense',
        aliases: ['insurance', 'life insurance', 'renters insurance'],
        keywords: ['LEMONADE INS', 'RENTERS INSURANCE', 'LIFE INSURANCE'],
      },
      {
        name: 'Financial Fees',
        group: 'Financial',
        icon: 'landmark',
        kind: 'expense',
        aliases: ['financial fees', 'bank fees', 'atm fees'],
        keywords: ['ATM FEE', 'OVERDRAFT FEE', 'WIRE FEE', 'ANNUAL MEMBERSHIP FEE', 'SERVICE FEE'],
      },
      {
        name: 'Loan Repayment',
        group: 'Financial',
        icon: 'credit-card',
        kind: 'expense',
        aliases: ['loan repayment', 'debt payment', 'credit card payment', 'financial'],
        keywords: ['CITI AUTOPAY', 'CITI CARD', 'CITI', 'AMEX EPAYMENT', 'AMEX', 'DISCOVER PAYMENT', 'STUDENT LOAN', 'SOFI LOAN', 'NAVIENT', 'NELNET', 'AUTOPAY'],
      },
    ],
  },
  {
    group: 'Business',
    kind: 'expense',
    icon: 'briefcase',
    subcategories: [
      {
        name: 'Software & Tools',
        group: 'Business',
        icon: 'code',
        kind: 'expense',
        aliases: ['software & tools', 'software', 'saas'],
        keywords: ['GITHUB', 'VERCEL', 'AWS', 'OPENAI', 'ANTHROPIC', 'FIGMA', 'NOTION', 'ADOBE', 'GOOGLE WORKSPACE', 'SLACK'],
      },
      {
        name: 'Contractors & Services',
        group: 'Business',
        icon: 'briefcase',
        kind: 'expense',
        aliases: ['contractors & services', 'business services'],
        keywords: ['UPWORK', 'FIVERR', 'GUSTO', 'LEGALZOOM', 'STRIPE FEE'],
      },
    ],
  },
  {
    group: 'Other',
    kind: 'expense',
    icon: 'sparkles',
    subcategories: [
      {
        name: 'Gifts & Donations',
        group: 'Other',
        icon: 'gift',
        kind: 'expense',
        aliases: ['gifts & donations', 'gifts', 'charity', 'donations'],
        keywords: ['CHARITY', 'DONATION', 'GOFUNDME', 'PATREON', 'GIFT SHOP'],
      },
      {
        name: 'Miscellaneous',
        group: 'Other',
        icon: 'sparkles',
        kind: 'expense',
        aliases: ['miscellaneous', 'uncategorized', 'other'],
        keywords: ['MISC', 'UNCATEGORIZED'],
      },
    ],
  },
];

export const ALL_PREINSTALLED_SUBCATEGORIES: PreinstalledBudgetSubcategory[] =
  PREINSTALLED_BUDGET_GROUPS.flatMap((g) => g.subcategories);

export const ALL_STANDARD_CATEGORY_NAMES: string[] = Array.from(
  new Set([
    ...DEFAULT_CATEGORIES,
    ...ALL_PREINSTALLED_SUBCATEGORIES.map((s) => s.name),
  ])
);

export function normalizeCategoryKey(cat: string): string {
  return (cat || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * Resolves group, icon, and kind ('income' | 'expense') for any category name (pre-installed, legacy, or custom).
 */
export function getBudgetCategoryMeta(
  categoryName: string,
  explicitGroup?: string,
  explicitIcon?: string,
  explicitKind?: 'income' | 'expense'
): {
  group: string;
  icon: string;
  kind: 'income' | 'expense';
  sub: PreinstalledBudgetSubcategory | null;
} {
  const norm = normalizeCategoryKey(categoryName);

  if (norm === 'rental income') {
    return {
      group: explicitGroup || 'Income',
      icon: explicitIcon || 'home',
      kind: explicitKind || 'income',
      sub: null,
    };
  }

  if (norm === 'property expenses') {
    return {
      group: explicitGroup || 'Housing',
      icon: explicitIcon || 'home',
      kind: explicitKind || 'expense',
      sub: null,
    };
  }

  // Exact subcategory match
  const exactSub = ALL_PREINSTALLED_SUBCATEGORIES.find(
    (s) => normalizeCategoryKey(s.name) === norm
  );
  if (exactSub) {
    return {
      group: explicitGroup || exactSub.group,
      icon: explicitIcon || exactSub.icon,
      kind: explicitKind || exactSub.kind,
      sub: exactSub,
    };
  }

  // Alias match (e.g. 'Housing' -> Rent/Housing, 'Dining Out' -> Food & Dining, 'Utilities' -> Bills & Utilities, 'Auto/Transport' -> Auto & Transport, 'Income' -> Paychecks)
  const aliasSub = ALL_PREINSTALLED_SUBCATEGORIES.find((s) =>
    s.aliases.some((a) => normalizeCategoryKey(a) === norm)
  );
  if (aliasSub) {
    return {
      group: explicitGroup || aliasSub.group,
      icon: explicitIcon || aliasSub.icon,
      kind: explicitKind || aliasSub.kind,
      sub: aliasSub,
    };
  }

  // Group name match
  const groupMatch = PREINSTALLED_BUDGET_GROUPS.find(
    (g) => normalizeCategoryKey(g.group) === norm
  );
  if (groupMatch) {
    return {
      group: explicitGroup || groupMatch.group,
      icon: explicitIcon || groupMatch.icon,
      kind: explicitKind || groupMatch.kind,
      sub: groupMatch.subcategories[0] || null,
    };
  }

  const inferredKind: 'income' | 'expense' =
    explicitKind ??
    ((explicitGroup && normalizeCategoryKey(explicitGroup) === 'income') ||
    norm.includes('income') ||
    norm.includes('paycheck') ||
    norm.includes('salary') ||
    norm.includes('payroll')
      ? 'income'
      : 'expense');

  return {
    group: explicitGroup || (inferredKind === 'income' ? 'Income' : 'Other'),
    icon: explicitIcon || (inferredKind === 'income' ? 'wallet' : 'sparkles'),
    kind: inferredKind,
    sub: null,
  };
}

const KEYWORD_CATEGORY_MAPPING: Array<{
  keywords: string[];
  category: string;
  subcategory: string;
}> = [
  {
    keywords: [
      'RENT',
      'APARTMENT',
      'LEASE',
      'TIMBERS',
      'PROPERTY MGMT',
      'PROPERTY MANAGEMENT',
      'AVALON',
      'EQUITY RESIDENTIAL',
      'GREYSTAR',
    ],
    category: 'Housing',
    subcategory: 'Rent',
  },
  {
    keywords: ['MORTGAGE', 'HOA', 'HOME LOAN', 'ROCKET MORTGAGE'],
    category: 'Housing',
    subcategory: 'Mortgage',
  },
  {
    keywords: ['HOME DEPOT', 'LOWES', 'ACE HARDWARE', 'HOME IMPROVEMENT'],
    category: 'Housing',
    subcategory: 'Home Improvement',
  },
  {
    keywords: ['AMAZON MARKETPLACE', 'AMZN MKTP', 'AMAZON.COM'],
    category: 'Shopping',
    subcategory: 'Shopping',
  },
  {
    keywords: [
      'TRADER JOE',
      'WHOLE FOODS',
      'WHOLEFDS',
      'SAFEWAY',
      'KROGER',
      'COSTCO',
      'WEGMANS',
      'ALDI',
      'PUBLIX',
      'SPROUTS',
      'GROCERY',
      'MARKET',
    ],
    category: 'Groceries',
    subcategory: 'Groceries',
  },
  {
    keywords: [
      'BLUE BOTTLE',
      'STARBUCKS',
      'TARTINE',
      'BAKERY',
      'PHILZ',
      'CAFE',
      'COFFEE',
      'PEETS',
      'DUNKIN',
    ],
    category: 'Dining Out',
    subcategory: 'Coffee Shops',
  },
  {
    keywords: [
      'CHIPOTLE',
      'SWEETGREEN',
      'MANUFACTORY',
      'STATE BIRD',
      'DOORDASH',
      'UBER EATS',
      'GRUBHUB',
      'PIZZA',
      'BISTRO',
      'SUSHI',
      'RESTAURANT',
      'SHAKE SHACK',
      'PANERA',
      'DINER',
      'GRILL',
    ],
    category: 'Dining Out',
    subcategory: 'Restaurants & Bars',
  },
  {
    keywords: ['PG&E', 'PGE', 'CON EDISON', 'DUKE ENERGY', 'ELECTRIC'],
    category: 'Utilities',
    subcategory: 'Gas & Electric',
  },
  {
    keywords: ['VERIZON', 'AT&T', 'T-MOBILE', 'MINT MOBILE', 'WIRELESS'],
    category: 'Utilities',
    subcategory: 'Phone',
  },
  {
    keywords: ['COMCAST', 'XFINITY', 'FIBER', 'SPECTRUM', 'STARLINK', 'INTERNET'],
    category: 'Utilities',
    subcategory: 'Internet',
  },
  {
    keywords: ['WATER', 'TRASH', 'SEWER', 'WASTE', 'UTILITY'],
    category: 'Utilities',
    subcategory: 'Water & Trash',
  },
  {
    keywords: [
      'NETFLIX',
      'SPOTIFY',
      'HULU',
      'AMC',
      'STEAM',
      'PLAYSTATION',
      'NINTENDO',
      'HBO',
      'APPLE.COM/BILL',
      'NYTIMES',
      'CINEMA',
      'TICKETMASTER',
    ],
    category: 'Entertainment',
    subcategory: 'Entertainment & Recreation',
  },
  {
    keywords: [
      'CITI AUTOPAY',
      'CITI CARD',
      'CITI',
      'AMEX EPAYMENT',
      'AMEX',
      'DISCOVER',
      'STUDENT LOAN',
      'SOFI LOAN',
      'LOAN REPAYMENT',
      'AUTOPAY',
    ],
    category: 'Loan Repayment',
    subcategory: 'Loan Repayment',
  },
  {
    keywords: ['SHELL', 'CHEVRON', 'EXXON', 'MOBIL', 'ARCO', 'GAS', 'TESLA SUPERCHARGER'],
    category: 'Auto/Transport',
    subcategory: 'Gas',
  },
  {
    keywords: ['GEICO', 'STATE FARM', 'PROGRESSIVE', 'ALLSTATE', 'AUTO INS'],
    category: 'Auto/Transport',
    subcategory: 'Auto Insurance',
  },
  {
    keywords: ['JIFFY LUBE', 'AUTOZONE', 'TIRE', 'CAR WASH', 'AUTO REPAIR'],
    category: 'Auto/Transport',
    subcategory: 'Auto Maintenance',
  },
  {
    keywords: ['UBER', 'LYFT', 'WAYMO', 'BART', 'MTA', 'PARKING', 'TAXI', 'RIDESHARE', 'METRO', 'TRANSIT'],
    category: 'Auto/Transport',
    subcategory: 'Taxi & Ride Shares',
  },
  {
    keywords: ['APPLE STORE', 'BEST BUY', 'MICRO CENTER', 'ELECTRONICS'],
    category: 'Shopping',
    subcategory: 'Electronics',
  },
  {
    keywords: ['NIKE', 'UNIQLO', 'ZARA', 'NORDSTROM', 'LULULEMON', 'CLOTHING'],
    category: 'Shopping',
    subcategory: 'Clothing',
  },
  {
    keywords: ['AMAZON', 'AMZN', 'TARGET', 'WALMART', 'ETSY', 'IKEA'],
    category: 'Shopping',
    subcategory: 'Shopping',
  },
  {
    keywords: ['EQUINOX', 'GYM', 'FITNESS', 'PELOTON', 'CLASSPASS'],
    category: 'Health & Fitness',
    subcategory: 'Fitness',
  },
  {
    keywords: ['CVS', 'WALGREENS', 'PHARMACY', 'MEDICAL', 'DENTAL'],
    category: 'Health & Fitness',
    subcategory: 'Medical & Pharmacy',
  },
  {
    keywords: ['UNITED AIRLINES', 'DELTA', 'AIRBNB', 'MARRIOTT', 'HILTON', 'HOTEL', 'FLIGHT'],
    category: 'Travel',
    subcategory: 'Travel & Vacation',
  },
  {
    keywords: ['CHEWY', 'PETCO', 'PETSMART', 'VET'],
    category: 'Pets',
    subcategory: 'Pets',
  },
  {
    keywords: ['GITHUB', 'VERCEL', 'AWS', 'OPENAI', 'FIGMA', 'NOTION', 'ADOBE'],
    category: 'Software & Tools',
    subcategory: 'Software & Tools',
  },
];

export function hasKnownMerchantKeyword(rawDescription: string, cleanMerchant: string): boolean {
  if (isInternalTransferDescription(rawDescription, cleanMerchant)) return true;
  const combined = `${rawDescription || ''} ${cleanMerchant || ''}`.toUpperCase();
  if (
    /\b(WORKADA|PAYROLL|DIRECT\s+DEP|ACH\s+DEPOSIT|ACH\s+CREDIT|SALARY|DIVIDEND)\b/i.test(
      combined
    )
  ) {
    return true;
  }
  return KEYWORD_CATEGORY_MAPPING.some((item) =>
    item.keywords.some((kw) => combined.includes(kw))
  );
}

/**
 * Heuristic fallback categorization when Gemini is not needed or for instant local preview.
 * Automatically maps common aliases/keywords (rent, apartment, lease, timbers, property mgmt -> Rent / Housing;
 * citi, amex, autopay -> Loan Repayment; workada, payroll, direct deposit -> Paychecks / Income).
 */
export function inferCategoryFromMerchant(
  rawDescription: string,
  cleanMerchant: string,
  type: 'expense' | 'income',
  activeCategories: string[]
): string {
  if (isInternalTransferDescription(rawDescription, cleanMerchant)) {
    return 'Transfer';
  }

  const combined = `${rawDescription || ''} ${cleanMerchant || ''}`.toUpperCase();
  const findInActive = (candidates: string[]): string | null => {
    for (const cand of candidates) {
      const hit = activeCategories.find(
        (c) => normalizeCategoryKey(c) === normalizeCategoryKey(cand)
      );
      if (hit) return hit;
    }
    return null;
  };

  if (type === 'income') {
    const isOtherIncome = /\b(DIVIDEND|INTEREST|REFUND|BONUS|REIMBURSEMENT)\b/i.test(combined);
    if (isOtherIncome) {
      const otherHit = findInActive(['Other Income', 'Income', 'Paychecks']);
      if (otherHit) return otherHit;
    }
    // Prefer 'Income' if it's in activeCategories and 'Paychecks' is not, or 'Paychecks' if specifically added
    const hasPaychecks = activeCategories.some(
      (c) => normalizeCategoryKey(c) === 'paychecks'
    );
    const hasGenericIncome = activeCategories.some(
      (c) => normalizeCategoryKey(c) === 'income'
    );
    if (hasPaychecks && !hasGenericIncome) return 'Paychecks';
    if (hasGenericIncome) {
      return activeCategories.find((c) => normalizeCategoryKey(c) === 'income') || 'Income';
    }
    return findInActive(['Paychecks', 'Income', 'Other Income']) || 'Income';
  }

  for (const item of KEYWORD_CATEGORY_MAPPING) {
    if (item.keywords.some((kw) => combined.includes(kw))) {
      // If the user has a budget/active category for the specific subcategory (and not just default legacy categories), or if the legacy category is in activeCategories, return the matching active category
      const exactLegacy = activeCategories.find(
        (c) => normalizeCategoryKey(c) === normalizeCategoryKey(item.category)
      );
      const exactSub = activeCategories.find(
        (c) => normalizeCategoryKey(c) === normalizeCategoryKey(item.subcategory)
      );
      if (exactSub) return exactSub;
      if (exactLegacy) return exactLegacy;
      return item.subcategory;
    }
  }

  return findInActive(['Shopping', 'Miscellaneous', 'Uncategorized']) || activeCategories[0] || 'Shopping';
}

/**
 * Normalizes a merchant or raw description string for duplicate detection by lowercasing,
 * stripping POS prefixes, store numbers, trailing digits, and punctuation.
 */
export function normalizeMerchantForDupCheck(text: string): string {
  return cleanRawMerchantName(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b\d+\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Returns the absolute difference in days between two ISO YYYY-MM-DD dates.
 */
export function getDaysDifferenceIso(dateA: string, dateB: string): number {
  if (!dateA || !dateB) return 999;
  if (dateA === dateB) return 0;
  const parsedA = Date.parse(`${dateA.slice(0, 10)}T00:00:00Z`);
  const parsedB = Date.parse(`${dateB.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(parsedA) || !Number.isFinite(parsedB)) return 999;
  return Math.round(Math.abs(parsedA - parsedB) / (1000 * 60 * 60 * 24));
}

/**
 * Determines whether two transactions share a normalized or similar merchant description.
 */
export function areMerchantsSimilarForDupCheck(
  a: { cleanMerchant: string; rawDescription?: string },
  b: { cleanMerchant: string; rawDescription?: string }
): boolean {
  const normCleanA = normalizeMerchantForDupCheck(a.cleanMerchant);
  const normCleanB = normalizeMerchantForDupCheck(b.cleanMerchant);
  if (normCleanA && normCleanB) {
    if (normCleanA === normCleanB) return true;
    if (
      normCleanA.length >= 3 &&
      normCleanB.length >= 3 &&
      (normCleanA.includes(normCleanB) || normCleanB.includes(normCleanA))
    ) {
      return true;
    }
    const tokensA = normCleanA.split(' ').filter((t) => t.length >= 2);
    const tokensB = normCleanB.split(' ').filter((t) => t.length >= 2);
    if (tokensA.length > 0 && tokensB.length > 0) {
      const setB = new Set(tokensB);
      const shared = tokensA.filter((t) => setB.has(t)).length;
      const minLen = Math.min(tokensA.length, tokensB.length);
      if (shared > 0 && shared / minLen >= 0.6) return true;
    }
  }

  const normRawA = normalizeMerchantForDupCheck(a.rawDescription || '');
  const normRawB = normalizeMerchantForDupCheck(b.rawDescription || '');
  if (normRawA && normRawB) {
    if (normRawA === normRawB) return true;
    if (
      normRawA.length >= 4 &&
      normRawB.length >= 4 &&
      (normRawA.includes(normRawB) || normRawB.includes(normRawA))
    ) {
      return true;
    }
  }
  return false;
}

export function getDuplicatePairKey(idA: string, idB: string): string {
  return [idA, idB].sort().join(':');
}

export function normalizeDuplicatePairKey(key: string): string {
  const parts = (key || '').includes('::') ? key.split('::') : key.split(':');
  if (parts.length === 2 && parts[0] && parts[1]) {
    return [parts[0], parts[1]].sort().join(':');
  }
  return key;
}

export interface DuplicateTransactionPair {
  pairKey: string;
  primary: Transaction;
  duplicate: Transaction;
  daysApart: number;
  isExactDuplicate: boolean;
}

/**
 * Checks whether an incoming transaction is a potential duplicate of an existing one.
 * Matches either by exact ID or by:
 * - Same account (when accountId is provided on both)
 * - Exact amount (within $0.01)
 * - Date within ±1 day
 * - Normalized / similar merchant description
 */
export function isDuplicateTransaction(
  candidate: {
    id?: string;
    date: string;
    amount: number;
    cleanMerchant: string;
    rawDescription?: string;
    accountId?: string;
  },
  existingTransactions: Transaction[]
): boolean {
  return existingTransactions.some((tx) => {
    if (candidate.id && tx.id === candidate.id) return true;
    if (candidate.accountId && tx.accountId && candidate.accountId !== tx.accountId) {
      return false;
    }
    const sameAmount = Math.abs(tx.amount - candidate.amount) < 0.01;
    if (!sameAmount) return false;
    const daysDiff = getDaysDifferenceIso(tx.date, candidate.date);
    if (daysDiff > 1) return false;
    return areMerchantsSimilarForDupCheck(candidate, tx);
  });
}

/**
 * Scans a ledger of transactions for potential duplicate pairs:
 * - Same account (accountId match or normalized accountName match)
 * - Same transaction type ('expense' or 'income')
 * - Exact amount (within $0.01)
 * - Date within ±1 day
 * - Normalized / similar merchant description
 * - Excludes pairs that the user has explicitly dismissed via "Keep Both (Not a Duplicate)"
 */
export function detectPotentialDuplicatePairs(
  transactions: Transaction[],
  dismissedPairKeys: string[] = []
): DuplicateTransactionPair[] {
  const dismissedSet = new Set<string>();
  for (const key of dismissedPairKeys) {
    dismissedSet.add(key);
    dismissedSet.add(normalizeDuplicatePairKey(key));
  }
  const pairs: DuplicateTransactionPair[] = [];
  const pairedDuplicateIds = new Set<string>();

  // Sort deterministically by date desc then id
  const sorted = [...transactions].sort(
    (a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id)
  );

  for (let i = 0; i < sorted.length; i++) {
    const txA = sorted[i];
    if (pairedDuplicateIds.has(txA.id)) continue;

    for (let j = i + 1; j < sorted.length; j++) {
      const txB = sorted[j];
      if (txA.id === txB.id || pairedDuplicateIds.has(txB.id)) continue;

      const pairKey = getDuplicatePairKey(txA.id, txB.id);
      const legacyPairKey = [txA.id, txB.id].sort().join('::');
      if (dismissedSet.has(pairKey) || dismissedSet.has(legacyPairKey)) continue;

      if (txA.type !== txB.type) continue;
      if (Math.abs(txA.amount - txB.amount) >= 0.01) continue;

      const daysApart = getDaysDifferenceIso(txA.date, txB.date);
      if (daysApart > 1) continue;

      const sameAccount =
        txA.accountId === txB.accountId ||
        (txA.accountName || '').trim().toLowerCase() ===
          (txB.accountName || '').trim().toLowerCase();
      if (!sameAccount) continue;

      if (!areMerchantsSimilarForDupCheck(txA, txB)) continue;

      const isExactDuplicate =
        daysApart === 0 &&
        normalizeMerchantForDupCheck(txA.cleanMerchant) ===
          normalizeMerchantForDupCheck(txB.cleanMerchant);

      pairs.push({
        pairKey,
        primary: txA,
        duplicate: txB,
        daysApart,
        isExactDuplicate,
      });
      pairedDuplicateIds.add(txB.id);
      break;
    }
  }

  return pairs;
}

/**
 * Merges a duplicate pair into a single transaction, preserving the user's chosen category/merchant/notes
 * and removing the duplicate transaction from the ledger.
 */
export function mergeDuplicateTransactionPair(
  transactions: Transaction[],
  keepTxId: string,
  removeTxId: string,
  overrides?: Partial<Pick<Transaction, 'category' | 'cleanMerchant' | 'rawDescription'>>
): Transaction[] {
  return transactions
    .filter((tx) => tx.id !== removeTxId)
    .map((tx) => {
      if (tx.id !== keepTxId) return tx;
      return {
        ...tx,
        ...(overrides?.category ? { category: overrides.category } : {}),
        ...(overrides?.cleanMerchant ? { cleanMerchant: overrides.cleanMerchant } : {}),
        ...(overrides?.rawDescription ? { rawDescription: overrides.rawDescription } : {}),
      };
    });
}

/**
 * Merges all exact duplicate pairs (same date, same account, exact amount, same normalized merchant)
 * or all detected duplicate pairs when exactOnly is false.
 */
export function mergeAllExactDuplicateTransactions(
  transactions: Transaction[],
  dismissedPairKeys: string[] = [],
  exactOnly = false
): { transactions: Transaction[]; nextTransactions: Transaction[]; mergedCount: number } {
  const pairs = detectPotentialDuplicatePairs(transactions, dismissedPairKeys);
  const targetPairs = exactOnly
    ? pairs.filter((p) => p.isExactDuplicate)
    : pairs;
  const fallbackPairs =
    exactOnly && targetPairs.length === 0 ? pairs : targetPairs;

  if (fallbackPairs.length === 0) {
    return { transactions, nextTransactions: transactions, mergedCount: 0 };
  }

  const removeIds = new Set(fallbackPairs.map((p) => p.duplicate.id));
  const next = transactions.filter((tx) => !removeIds.has(tx.id));
  return {
    transactions: next,
    nextTransactions: next,
    mergedCount: removeIds.size,
  };
}

/**
 * Returns the effective YYYY-MM budget month for a transaction
 * (honoring optional `budgetMonth` override or falling back to `transaction.date.slice(0, 7)`).
 */
export function getEffectiveBudgetMonth(
  tx: Pick<Transaction, 'date' | 'budgetMonth'>
): string {
  if (tx.budgetMonth && /^\d{4}-\d{2}$/.test(tx.budgetMonth)) {
    return tx.budgetMonth;
  }
  return (tx.date || '').slice(0, 7);
}

/**
 * Shifts a YYYY-MM string by `deltaMonths` (positive or negative) using UTC calendar math.
 */
export function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec((yearMonth || '').trim());
  if (!match) return yearMonth;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1 + deltaMonths;
  const dt = new Date(Date.UTC(year, monthIdx, 1));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const LONG_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * Formats YYYY-MM as "Jan 2027".
 */
export function formatYearMonthShort(yearMonth: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec((yearMonth || '').trim());
  if (!match) return yearMonth;
  const monthIdx = Number(match[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return yearMonth;
  return `${SHORT_MONTH_NAMES[monthIdx]} ${match[1]}`;
}

/**
 * Formats YYYY-MM as "January 2027".
 */
export function formatYearMonthLong(yearMonth: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec((yearMonth || '').trim());
  if (!match) return yearMonth;
  const monthIdx = Number(match[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return yearMonth;
  return `${LONG_MONTH_NAMES[monthIdx]} ${match[1]}`;
}

/**
 * Expands a transaction into category spend amounts (handling split transactions cleanly).
 * Reimbursement credits target expense categories.
 */
export function getTransactionCategoryAmounts(
  tx: Transaction
): Array<{ category: string; amount: number; type: 'expense' | 'income'; isReimbursement?: boolean }> {
  const isReimb = Boolean(tx.isReimbursement);
  const effectiveEntryType: 'expense' | 'income' = isReimb ? 'expense' : tx.type;
  if (tx.isSplit && tx.splits && tx.splits.length > 0) {
    return tx.splits.map((s) => ({
      category: s.category,
      amount: s.amount,
      type: effectiveEntryType,
      isReimbursement: isReimb,
    }));
  }
  return [
    {
      category: tx.category,
      amount: tx.amount,
      type: effectiveEntryType,
      isReimbursement: isReimb,
    },
  ];
}

/**
 * Finds the best matching BudgetCategory for a transaction entry.
 * 1. Normalizes category names (case-insensitive, trimmed).
 * 2. Matches outflows ('expense' and reimbursement credits) to expense budgets and inflows ('income') to income budgets.
 * 3. Maps canonical aliases and parent/subcategory equivalents (e.g., 'Rent' <-> 'Housing',
 *    'Paychecks' <-> 'Income', 'Restaurants & Bars' / 'Coffee Shops' <-> 'Dining Out',
 *    'Gas & Electric' / 'Phone' / 'Internet' <-> 'Utilities', 'Loan Repayment' <-> citi/amex/autopay)
 *    when the transaction's literal category doesn't have its own separate budget row.
 * 4. Inspects rawDescription & cleanMerchant keywords when a transaction has a generic fallback category
 *    (like 'Shopping', 'Uncategorized', 'Other') so imported spend (e.g. 'TIMBERS LEASE', 'WORKADA PAYROLL',
 *    'CITI AUTOPAY') always shows up in the matching budget row.
 */
export function findMatchingBudgetForTransactionEntry(
  entry: { category: string; amount: number; type: 'expense' | 'income'; isReimbursement?: boolean },
  tx: Pick<Transaction, 'rawDescription' | 'cleanMerchant' | 'type' | 'isReimbursement'>,
  budgets: BudgetCategory[]
): BudgetCategory | null {
  if (!entry.category || normalizeCategoryKey(entry.category) === 'transfer') {
    return null;
  }

  const entryNorm = normalizeCategoryKey(entry.category);
  const isReimb = Boolean(entry.isReimbursement || tx.isReimbursement);
  const entryType: 'expense' | 'income' = isReimb ? 'expense' : entry.type || tx.type;

  // Filter budgets compatible with the transaction direction (income vs expense)
  const compatibleBudgets = budgets.filter((b) => {
    const meta = getBudgetCategoryMeta(b.category, b.group, b.icon, b.kind);
    return meta.kind === entryType;
  });

  if (compatibleBudgets.length === 0) return null;

  // Pass 1: Exact case-insensitive trimmed category match (e.g. 'rent' === 'Rent')
  const exactHit = compatibleBudgets.find(
    (b) => normalizeCategoryKey(b.category) === entryNorm
  );
  if (exactHit) return exactHit;

  // Pass 2: If transaction has a generic fallback category ('shopping', 'uncategorized', 'miscellaneous', 'other')
  // OR an alias category, check if rawDescription / cleanMerchant has specific keywords for a budgeted category
  // (e.g., 'TIMBERS APARTMENT LEASE' -> 'Rent', 'CITI AUTOPAY' -> 'Loan Repayment', 'WORKADA' -> 'Paychecks')
  const combinedDesc = `${tx.rawDescription || ''} ${tx.cleanMerchant || ''}`.toUpperCase();
  for (const b of compatibleBudgets) {
    const bNorm = normalizeCategoryKey(b.category);
    if (bNorm === 'shopping' || bNorm === 'miscellaneous' || bNorm === 'other') continue;
    const meta = getBudgetCategoryMeta(b.category, b.group, b.icon, b.kind);
    if (meta.sub && meta.sub.keywords.some((kw) => combinedDesc.includes(kw))) {
      return b;
    }
  }

  // Pass 3: Canonical alias & parent-group equivalence (e.g. tx is 'Housing' and budget is 'Rent', or tx is 'Rent' and budget is 'Housing')
  const entryMeta = getBudgetCategoryMeta(entry.category, undefined, undefined, entryType);
  for (const b of compatibleBudgets) {
    const bNorm = normalizeCategoryKey(b.category);
    const bMeta = getBudgetCategoryMeta(b.category, b.group, b.icon, b.kind);

    // Check if budget category is listed in entry's subcategory aliases or vice versa
    if (entryMeta.sub && entryMeta.sub.aliases.some((a) => normalizeCategoryKey(a) === bNorm)) {
      return b;
    }
    if (bMeta.sub && bMeta.sub.aliases.some((a) => normalizeCategoryKey(a) === entryNorm)) {
      return b;
    }
    // Check if entry category equals budget's parent group (e.g. tx is 'Housing' and budget is 'Rent' under 'Housing')
    if (normalizeCategoryKey(bMeta.group) === entryNorm) {
      return b;
    }
    if (normalizeCategoryKey(entryMeta.group) === bNorm) {
      return b;
    }
  }

  return null;
}

/**
 * Returns all transactions whose effective budget month matches `monthPrefix` (e.g. '2026-12')
 * that apply to a specific `BudgetCategory`.
 */
export function getMatchingTransactionsForBudget(
  budget: BudgetCategory,
  allBudgets: BudgetCategory[],
  transactions: Transaction[],
  monthPrefix: string,
  dedicatedFunds: DedicatedFund[] = []
): Array<{ transaction: Transaction; matchedAmount: number }> {
  const results: Array<{ transaction: Transaction; matchedAmount: number }> = [];

  for (const tx of transactions) {
    if (getEffectiveBudgetMonth(tx) !== monthPrefix) continue;
    if (isTransactionNeutralTransferOrPayment(tx)) continue;
    if (isTransactionExcludedByDedicatedFund(tx, dedicatedFunds)) continue;

    const entries = getTransactionCategoryAmounts(tx);
    let matchedAmountForTx = 0;

    for (const entry of entries) {
      if (normalizeCategoryKey(entry.category) === 'transfer') continue;
      const matchedBudget = findMatchingBudgetForTransactionEntry(entry, tx, allBudgets);
      if (matchedBudget && matchedBudget.id === budget.id) {
        matchedAmountForTx += entry.amount;
      }
    }

    if (matchedAmountForTx > 0) {
      results.push({
        transaction: tx,
        matchedAmount: Number(matchedAmountForTx.toFixed(2)),
      });
    }
  }

  return results.sort((a, b) => b.transaction.date.localeCompare(a.transaction.date));
}

export interface UnbudgetedCategorySummary {
  category: string;
  group: string;
  icon: string;
  kind: 'income' | 'expense';
  actualAmount: number;
  grossAmount?: number;
  reimbursedAmount?: number;
  transactions: Transaction[];
}

/**
 * Returns all non-Transfer transactions in `monthPrefix` (using `effectiveBudgetMonth`) that do not
 * match any active budget category, grouped by normalized category name.
 * Reimbursements offset unbudgeted expense totals rather than adding earned income.
 */
export function getUnbudgetedTransactionsForMonth(
  budgets: BudgetCategory[],
  transactions: Transaction[],
  monthPrefix: string,
  hiddenCategories: string[] = [],
  dedicatedFunds: DedicatedFund[] = []
): {
  unbudgetedExpenseCategories: UnbudgetedCategorySummary[];
  unbudgetedIncomeCategories: UnbudgetedCategorySummary[];
  totalUnbudgetedExpenses: number;
  rawNetUnbudgetedExpenses: number;
  totalUnbudgetedCredits: number;
  totalUnbudgetedIncome: number;
} {
  const hiddenSet = new Set(hiddenCategories.map((c) => normalizeCategoryKey(c)).filter(Boolean));
  const expenseMap = new Map<
    string,
    UnbudgetedCategorySummary & { grossAmount: number; reimbursedAmount: number }
  >();
  const incomeMap = new Map<string, UnbudgetedCategorySummary>();

  for (const tx of transactions) {
    if (getEffectiveBudgetMonth(tx) !== monthPrefix) continue;
    if (isTransactionNeutralTransferOrPayment(tx)) continue;
    if (isTransactionExcludedByDedicatedFund(tx, dedicatedFunds)) continue;

    const entries = getTransactionCategoryAmounts(tx);
    for (const entry of entries) {
      if (normalizeCategoryKey(entry.category) === 'transfer') continue;
      const matchedBudget = findMatchingBudgetForTransactionEntry(entry, tx, budgets);
      if (matchedBudget) continue;

      const isReimb = Boolean(entry.isReimbursement || tx.isReimbursement);
      const entryKind: 'income' | 'expense' = isReimb ? 'expense' : entry.type;

      // Determine best display category name using merchant inference if raw category is generic
      const inferredCat =
        entry.category && normalizeCategoryKey(entry.category) !== 'uncategorized'
          ? entry.category.trim()
          : inferCategoryFromMerchant(
              tx.rawDescription,
              tx.cleanMerchant,
              entryKind,
              ALL_STANDARD_CATEGORY_NAMES
            );

      const meta = getBudgetCategoryMeta(inferredCat, undefined, undefined, entryKind);
      const displayCat = meta.sub ? meta.sub.name : inferredCat;
      const key = normalizeCategoryKey(displayCat);
      if (hiddenSet.has(key) || hiddenSet.has(normalizeCategoryKey(entry.category))) {
        continue;
      }

      if (entryKind === 'income') {
        const existing = incomeMap.get(key);
        if (existing) {
          existing.actualAmount = Number((existing.actualAmount + entry.amount).toFixed(2));
          if (!existing.transactions.some((t) => t.id === tx.id)) {
            existing.transactions.push(tx);
          }
        } else {
          incomeMap.set(key, {
            category: displayCat,
            group: meta.group,
            icon: meta.icon,
            kind: 'income',
            actualAmount: Number(entry.amount.toFixed(2)),
            transactions: [tx],
          });
        }
      } else {
        const existing = expenseMap.get(key);
        const grossDelta = isReimb ? 0 : entry.amount;
        const reimbDelta = isReimb ? entry.amount : 0;
        if (existing) {
          existing.grossAmount = Number((existing.grossAmount + grossDelta).toFixed(2));
          existing.reimbursedAmount = Number((existing.reimbursedAmount + reimbDelta).toFixed(2));
          existing.actualAmount = Math.max(
            0,
            Number((existing.grossAmount - existing.reimbursedAmount).toFixed(2))
          );
          if (!existing.transactions.some((t) => t.id === tx.id)) {
            existing.transactions.push(tx);
          }
        } else {
          expenseMap.set(key, {
            category: displayCat,
            group: meta.group,
            icon: meta.icon,
            kind: 'expense',
            grossAmount: Number(grossDelta.toFixed(2)),
            reimbursedAmount: Number(reimbDelta.toFixed(2)),
            actualAmount: Math.max(0, Number((grossDelta - reimbDelta).toFixed(2))),
            transactions: [tx],
          });
        }
      }
    }
  }

  const unbudgetedExpenseCategories = Array.from(expenseMap.values()).sort(
    (a, b) => b.actualAmount - a.actualAmount
  );
  const unbudgetedIncomeCategories = Array.from(incomeMap.values()).sort(
    (a, b) => b.actualAmount - a.actualAmount
  );

  // Sum unbudgeted gross minus unbudgeted reimbursements cleanly
  let totalGross = 0;
  let totalReimb = 0;
  for (const c of unbudgetedExpenseCategories) {
    totalGross += c.grossAmount;
    totalReimb += c.reimbursedAmount;
  }
  const rawNetUnbudgetedExpenses = Number((totalGross - totalReimb).toFixed(2));
  const totalUnbudgetedExpenses = Math.max(0, rawNetUnbudgetedExpenses);
  const totalUnbudgetedCredits = Number(totalReimb.toFixed(2));
  const totalUnbudgetedIncome = Number(
    unbudgetedIncomeCategories.reduce((s, c) => s + c.actualAmount, 0).toFixed(2)
  );

  return {
    unbudgetedExpenseCategories,
    unbudgetedIncomeCategories,
    totalUnbudgetedExpenses,
    rawNetUnbudgetedExpenses,
    totalUnbudgetedCredits,
    totalUnbudgetedIncome,
  };
}

/**
 * Normalizes a BudgetCategory object so both legacy `negativeRolloverEnabled` and
 * canonical `allowNegativeRollover` / `allowPositiveRollover` flags stay in sync,
 * and cleans up legacy `lastMonthCarryover: 0` placeholders that previously blocked rollover math.
 */
export function normalizeBudgetCategory(b: BudgetCategory): BudgetCategory {
  const positiveEnabled = Boolean(b.allowPositiveRollover ?? b.rolloverEnabled);
  const negativeEnabled = Boolean(b.allowNegativeRollover ?? b.negativeRolloverEnabled);
  const explicitCarryover =
    typeof b.lastMonthCarryover === 'number' &&
    Number.isFinite(b.lastMonthCarryover) &&
    b.lastMonthCarryover !== 0
      ? Number(b.lastMonthCarryover.toFixed(2))
      : undefined;

  return {
    ...b,
    rolloverEnabled: positiveEnabled,
    allowPositiveRollover: positiveEnabled,
    negativeRolloverEnabled: negativeEnabled,
    allowNegativeRollover: negativeEnabled,
    lastMonthCarryover: explicitCarryover,
  };
}

export interface CategoryMonthRolloverResult {
  budgetId: string;
  category: string;
  targetMonth: string;
  baseLimit: number;
  incomingCarryover: number;
  grossSpent: number;
  credits: number;
  netSpent: number;
  rawNetSpent: number;
  netCredit: number;
  effectiveLimit: number;
  remaining: number;
  nextMonthCarryover: number;
  matchingTransactionCount: number;
  positiveRolloverEnabled: boolean;
  negativeRolloverEnabled: boolean;
  kind: 'income' | 'expense';
}

/**
 * Deterministic chronological rollover calculator for a single budget category up to `targetMonth`.
 * Walks month-by-month from the earliest matching transaction/budget month before `targetMonth`
 * up to `targetMonth`:
 * - `grossSpent` = sum of expense entries assigned to this category for month `m` (`budgetMonth || date.slice(0, 7)`)
 * - `credits` = sum of refund & reimbursement entries assigned to this category for month `m`
 * - `rawNetSpent = grossSpent - credits` (keeps over-reimbursement credit intact for carryover; `netSpent = Math.max(0, rawNetSpent)` for display)
 * - `effectiveLimit = baseLimit + incomingCarryover`
 * - `remaining = effectiveLimit - rawNetSpent`
 * - `nextMonthCarryover`:
 *   - if `remaining > 0`: carries `remaining` ONLY if positive rollover is enabled; else `0`
 *   - if `remaining < 0`: carries `remaining` (negative, never clamped to 0) ONLY if negative rollover is enabled; else `0`
 */
export function computeCategoryMonthRollover(
  categoryOrBudget: BudgetCategory | string,
  targetMonth: string,
  transactions: Transaction[],
  budgets: BudgetCategory[],
  dedicatedFunds: DedicatedFund[] = []
): CategoryMonthRolloverResult {
  const matchedBudget =
    typeof categoryOrBudget === 'string'
      ? budgets.find(
          (b) => normalizeCategoryKey(b.category) === normalizeCategoryKey(categoryOrBudget)
        )
      : categoryOrBudget;

  if (!matchedBudget) {
    return {
      budgetId: '',
      category: typeof categoryOrBudget === 'string' ? categoryOrBudget : '',
      targetMonth,
      baseLimit: 0,
      incomingCarryover: 0,
      grossSpent: 0,
      credits: 0,
      netSpent: 0,
      rawNetSpent: 0,
      netCredit: 0,
      effectiveLimit: 0,
      remaining: 0,
      nextMonthCarryover: 0,
      matchingTransactionCount: 0,
      positiveRolloverEnabled: false,
      negativeRolloverEnabled: false,
      kind: 'expense',
    };
  }

  const normalized = normalizeBudgetCategory(matchedBudget);
  const meta = getBudgetCategoryMeta(
    normalized.category,
    normalized.group,
    normalized.icon,
    normalized.kind
  );
  const baseLimit = Number.isFinite(normalized.monthlyLimit)
    ? Number(normalized.monthlyLimit.toFixed(2))
    : 0;
  const positiveRolloverEnabled =
    meta.kind === 'expense' &&
    Boolean(normalized.allowPositiveRollover ?? normalized.rolloverEnabled);
  const negativeRolloverEnabled =
    meta.kind === 'expense' &&
    Boolean(normalized.allowNegativeRollover ?? normalized.negativeRolloverEnabled);

  // Aggregate monthly grossSpent, credits, and matching tx count for this budget across all months <= targetMonth
  const monthlyStats = new Map<
    string,
    { grossSpent: number; credits: number; count: number }
  >();
  let earliestPriorTxMonth: string | null = null;

  for (const tx of transactions) {
    if (isTransactionNeutralTransferOrPayment(tx)) continue;
    if (isTransactionExcludedByDedicatedFund(tx, dedicatedFunds)) continue;
    const effMonth = getEffectiveBudgetMonth(tx);
    if (!/^\d{4}-\d{2}$/.test(effMonth) || effMonth > targetMonth) continue;

    const entries = getTransactionCategoryAmounts(tx);
    for (const entry of entries) {
      if (normalizeCategoryKey(entry.category) === 'transfer') continue;
      const resolvedBudget = findMatchingBudgetForTransactionEntry(entry, tx, budgets);
      if (!resolvedBudget || resolvedBudget.id !== normalized.id) continue;

      const isCredit = Boolean(entry.isReimbursement || tx.isReimbursement);
      const amt = Number.isFinite(entry.amount) ? entry.amount : 0;
      const bucket = monthlyStats.get(effMonth) || { grossSpent: 0, credits: 0, count: 0 };
      if (isCredit) {
        bucket.credits += amt;
      } else {
        bucket.grossSpent += amt;
      }
      bucket.count += 1;
      monthlyStats.set(effMonth, bucket);

      if (effMonth < targetMonth) {
        if (!earliestPriorTxMonth || effMonth < earliestPriorTxMonth) {
          earliestPriorTxMonth = effMonth;
        }
      }
    }
  }

  // Determine chronological start month before targetMonth:
  // - If prior transactions exist for this category, walk from the earliest prior transaction month.
  // - Else if createdAtMonth is strictly before targetMonth, walk from createdAtMonth.
  // - Otherwise (no prior history), never fabricate a phantom prior-month rollover.
  let startMonth: string | null = earliestPriorTxMonth;
  if (
    !startMonth &&
    normalized.createdAtMonth &&
    /^\d{4}-\d{2}$/.test(normalized.createdAtMonth) &&
    normalized.createdAtMonth < targetMonth
  ) {
    startMonth = normalized.createdAtMonth;
  }

  // Guard against corrupted historical dates (cap walk to 120 months / 10 years max)
  if (startMonth) {
    const earliestAllowed = shiftYearMonth(targetMonth, -120);
    if (startMonth < earliestAllowed) {
      startMonth = earliestAllowed;
    }
  }

  // Seed with explicit non-zero manual carryover override if set
  let incomingCarryover = 0;
  if (
    meta.kind === 'expense' &&
    typeof normalized.lastMonthCarryover === 'number' &&
    Number.isFinite(normalized.lastMonthCarryover) &&
    normalized.lastMonthCarryover !== 0
  ) {
    if (normalized.lastMonthCarryover > 0 && positiveRolloverEnabled) {
      incomingCarryover = Number(normalized.lastMonthCarryover.toFixed(2));
    } else if (normalized.lastMonthCarryover < 0 && negativeRolloverEnabled) {
      incomingCarryover = Number(normalized.lastMonthCarryover.toFixed(2));
    }
  }

  // Walk chronologically month-by-month up to (strictly before) targetMonth
  if (meta.kind === 'expense' && startMonth && (positiveRolloverEnabled || negativeRolloverEnabled)) {
    let cursor = startMonth;
    let safety = 0;
    while (cursor < targetMonth && safety < 125) {
      const mStats = monthlyStats.get(cursor);
      const mGross = Number((mStats?.grossSpent || 0).toFixed(2));
      const mCredits = Number((mStats?.credits || 0).toFixed(2));
      const mRawNet = Number((mGross - mCredits).toFixed(2));
      const mEffective = Number((baseLimit + incomingCarryover).toFixed(2));
      const mRemaining = Number((mEffective - mRawNet).toFixed(2));

      if (mRemaining > 0) {
        incomingCarryover = positiveRolloverEnabled ? mRemaining : 0;
      } else if (mRemaining < 0) {
        incomingCarryover = negativeRolloverEnabled ? mRemaining : 0;
      } else {
        incomingCarryover = 0;
      }

      const nextCursor = shiftYearMonth(cursor, 1);
      if (nextCursor === cursor) break;
      cursor = nextCursor;
      safety++;
    }
  } else if (meta.kind !== 'expense' || (!positiveRolloverEnabled && !negativeRolloverEnabled)) {
    incomingCarryover = 0;
  }

  const targetStats = monthlyStats.get(targetMonth);
  const grossSpent = Number((targetStats?.grossSpent || 0).toFixed(2));
  const credits = Number((targetStats?.credits || 0).toFixed(2));
  const rawNetSpent =
    meta.kind === 'income' ? grossSpent : Number((grossSpent - credits).toFixed(2));
  const netSpent = meta.kind === 'income' ? grossSpent : Math.max(0, rawNetSpent);
  const netCredit =
    meta.kind !== 'income' && rawNetSpent < 0
      ? Number(Math.abs(rawNetSpent).toFixed(2))
      : 0;

  incomingCarryover = Number(incomingCarryover.toFixed(2));
  const effectiveLimit = Number((baseLimit + incomingCarryover).toFixed(2));
  const remaining = Number((effectiveLimit - rawNetSpent).toFixed(2));

  let nextMonthCarryover = 0;
  if (meta.kind === 'expense') {
    if (remaining > 0) {
      nextMonthCarryover = positiveRolloverEnabled ? remaining : 0;
    } else if (remaining < 0) {
      nextMonthCarryover = negativeRolloverEnabled ? remaining : 0;
    }
  }

  return {
    budgetId: normalized.id,
    category: normalized.category,
    targetMonth,
    baseLimit,
    incomingCarryover,
    grossSpent,
    credits,
    netSpent,
    rawNetSpent,
    netCredit,
    effectiveLimit,
    remaining,
    nextMonthCarryover: Number(nextMonthCarryover.toFixed(2)),
    matchingTransactionCount: targetStats?.count || 0,
    positiveRolloverEnabled,
    negativeRolloverEnabled,
    kind: meta.kind,
  };
}

/**
 * Computes Rollover Budget status for each budgeted category.
 * - Delegates true month-to-month rollover math to `computeCategoryMonthRollover`.
 * - Groups transactions by `getEffectiveBudgetMonth(tx)` (`budgetMonth || date.slice(0, 7)`).
 * - Computes `grossSpent`, `reimbursedAmount`, and `spent = Math.max(0, grossSpent - reimbursedAmount)`.
 * - Supports positive rollover (`rolloverEnabled`) AND negative overspend rollover (`allowNegativeRollover` / `negativeRolloverEnabled`).
 * - Fixes the Phantom Rollover Bug: never fabricates a prior-month rollover if no prior-month history exists.
 * - Always produces finite, non-negative `percentUsed` values even when fully reimbursed or `effectiveLimit <= 0`.
 */
export function computeBudgetStatuses(
  budgets: BudgetCategory[],
  transactions: Transaction[],
  currentMonthPrefix: string, // e.g., "2026-12"
  _previousMonthPrefix?: string, // retained for API compatibility; chronological walk computes all prior months
  dedicatedFunds: DedicatedFund[] = []
): BudgetComputedStatus[] {
  return budgets.map((rawBudget) => {
    const b = normalizeBudgetCategory(rawBudget);
    const meta = getBudgetCategoryMeta(b.category, b.group, b.icon, b.kind);
    const calc = computeCategoryMonthRollover(
      b,
      currentMonthPrefix,
      transactions,
      budgets,
      dedicatedFunds
    );

    const spent = calc.netSpent;
    const rawNetSpent = calc.rawNetSpent;
    const rolloverAmount = calc.incomingCarryover;
    const effectiveLimit = calc.effectiveLimit;

    const rawPercent =
      effectiveLimit > 0
        ? (spent / effectiveLimit) * 100
        : spent > 0 || effectiveLimit < 0
        ? 100
        : 0;
    const percentUsed = Number(Math.max(0, rawPercent).toFixed(1));
    const signedRemaining = calc.remaining; // effectiveLimit - rawNetSpent (includes excess credits)
    const remaining = Math.max(0, signedRemaining);
    const overBy =
      rawNetSpent > effectiveLimit ? Number((rawNetSpent - effectiveLimit).toFixed(2)) : 0;

    let colorState: 'emerald' | 'amber' | 'crimson' = 'emerald';
    if (meta.kind === 'income') {
      colorState = 'emerald';
    } else if (effectiveLimit < 0 || rawPercent > 100) {
      colorState = 'crimson';
    } else if (rawPercent >= 80) {
      colorState = 'amber';
    } else {
      colorState = 'emerald';
    }

    return {
      id: b.id,
      category: b.category,
      baseLimit: calc.baseLimit,
      rolloverAmount,
      effectiveLimit,
      spent,
      rawNetSpent,
      grossSpent: calc.grossSpent,
      reimbursedAmount: calc.credits,
      netCredit: calc.netCredit,
      remaining,
      signedRemaining,
      nextMonthCarryover: calc.nextMonthCarryover,
      overBy,
      percentUsed,
      colorState,
      rolloverEnabled: calc.positiveRolloverEnabled,
      negativeRolloverEnabled: calc.negativeRolloverEnabled,
      allowNegativeRollover: calc.negativeRolloverEnabled,
      group: meta.group,
      icon: meta.icon,
      kind: meta.kind,
      matchingTransactionCount: calc.matchingTransactionCount,
    };
  });
}

/**
 * Calculates cumulative daily net spending curve for current month vs. previous month (days 1..30).
 * Respects `budgetMonth` overrides and subtracts reimbursements from daily spending.
 */
export function computeMonthlySpendingComparison(
  transactions: Transaction[],
  currentMonthPrefix: string,
  previousMonthPrefix: string,
  dedicatedFunds: DedicatedFund[] = []
): Array<{ day: string; dayNum: number; thisMonth: number; lastMonth: number }> {
  const thisMonthDaily = new Array(32).fill(0);
  const lastMonthDaily = new Array(32).fill(0);

  for (const tx of transactions) {
    if (isTransactionNeutralTransferOrPayment(tx)) continue;
    if (isTransactionExcludedByDedicatedFund(tx, dedicatedFunds)) continue;
    const isReimb = Boolean(tx.isReimbursement);
    if (tx.type !== 'expense' && !isReimb) continue;

    const effMonth = getEffectiveBudgetMonth(tx);
    if (effMonth !== currentMonthPrefix && effMonth !== previousMonthPrefix) continue;

    const dateMonth = (tx.date || '').slice(0, 7);
    const parsedDay = parseInt((tx.date || '').slice(8, 10), 10);
    // If rolled into a different budget month, anchor on Day 1 of the target budget month
    const dayNum =
      effMonth !== dateMonth ? 1 : !isNaN(parsedDay) && parsedDay >= 1 && parsedDay <= 31 ? parsedDay : 1;

    const signedAmt = isReimb ? -tx.amount : tx.amount;

    if (effMonth === currentMonthPrefix) {
      thisMonthDaily[dayNum] += signedAmt;
    } else if (effMonth === previousMonthPrefix) {
      lastMonthDaily[dayNum] += signedAmt;
    }
  }

  const result: Array<{ day: string; dayNum: number; thisMonth: number; lastMonth: number }> = [];
  let cumThis = 0;
  let cumLast = 0;

  for (let d = 1; d <= 30; d++) {
    cumThis += thisMonthDaily[d];
    cumLast += lastMonthDaily[d];
    result.push({
      day: `Day ${d}`,
      dayNum: d,
      thisMonth: Math.max(0, Number(cumThis.toFixed(2))),
      lastMonth: Math.max(0, Number(cumLast.toFixed(2))),
    });
  }

  return result;
}

/**
 * Calculates Savings Optimizer projections:
 * 1) Idle checking/savings cash vs top High-Yield Savings Accounts (e.g., 4.75% APY)
 * 2) Annualized credit card spend vs top no-fee 2%–3% cashback cards
 */
export function calculateSavingsOptimization(
  accounts: Account[],
  transactions: Transaction[],
  targetHysaApy = 4.75
): {
  cashAccounts: Array<{
    id: string;
    name: string;
    balance: number;
    currentApy: number;
    currentAnnualInterest: number;
    projectedAnnualInterest: number;
    extraAnnualInterest: number;
  }>;
  totalCashBalance: number;
  totalCurrentInterest: number;
  totalProjectedInterest: number;
  totalExtraInterest: number;
  annualizedCardSpend: number;
  annualizedDiningGrocerySpend: number;
  currentEstimatedCashback: number;
  flat2PercentCashback: number;
  smart3PercentCashback: number;
  extraCashback2Percent: number;
  extraCashback3Percent: number;
  totalCombinedAnnualGain: number;
} {
  const cashAccounts = accounts
    .filter((a) => a.type === 'cash')
    .map((acc) => {
      // Keep $2,500 working buffer in checking if desired, or calculate on full balance
      const currentApy = typeof acc.apy === 'number' ? acc.apy : acc.subtype === 'checking' ? 0.01 : 0.45;
      const currentAnnualInterest = Number(((acc.balance * currentApy) / 100).toFixed(2));
      const projectedAnnualInterest = Number(((acc.balance * targetHysaApy) / 100).toFixed(2));
      const extraAnnualInterest = Math.max(
        0,
        Number((projectedAnnualInterest - currentAnnualInterest).toFixed(2))
      );
      return {
        id: acc.id,
        name: acc.name,
        balance: acc.balance,
        currentApy,
        currentAnnualInterest,
        projectedAnnualInterest,
        extraAnnualInterest,
      };
    });

  const totalCashBalance = Number(
    cashAccounts.reduce((acc, item) => acc + item.balance, 0).toFixed(2)
  );
  const totalCurrentInterest = Number(
    cashAccounts.reduce((acc, item) => acc + item.currentAnnualInterest, 0).toFixed(2)
  );
  const totalProjectedInterest = Number(
    cashAccounts.reduce((acc, item) => acc + item.projectedAnnualInterest, 0).toFixed(2)
  );
  const totalExtraInterest = Number(
    cashAccounts.reduce((acc, item) => acc + item.extraAnnualInterest, 0).toFixed(2)
  );

  // Inspect credit card or non-housing expense spend across the 2 months in transactions and annualize (* 6)
  const nonHousingExpenses = transactions.filter(
    (t) =>
      t.type === 'expense' &&
      t.category !== 'Housing' &&
      t.category !== 'Utilities' &&
      t.category !== 'Transfer'
  );
  const twoMonthCardSpend = nonHousingExpenses.reduce((sum, t) => sum + t.amount, 0);
  const annualizedCardSpend = Number((twoMonthCardSpend * 6).toFixed(2));

  const diningGrocerySpend2M = nonHousingExpenses
    .filter((t) => ['Dining Out', 'Groceries', 'Entertainment'].includes(t.category))
    .reduce((sum, t) => sum + t.amount, 0);
  const annualizedDiningGrocerySpend = Number((diningGrocerySpend2M * 6).toFixed(2));
  const otherCardSpend = Math.max(0, annualizedCardSpend - annualizedDiningGrocerySpend);

  // Baseline average rewards rate (~1.0% across standard cards)
  const currentEstimatedCashback = Number((annualizedCardSpend * 0.01).toFixed(2));
  const flat2PercentCashback = Number((annualizedCardSpend * 0.02).toFixed(2));
  const smart3PercentCashback = Number(
    (annualizedDiningGrocerySpend * 0.03 + otherCardSpend * 0.02).toFixed(2)
  );

  const extraCashback2Percent = Math.max(
    0,
    Number((flat2PercentCashback - currentEstimatedCashback).toFixed(2))
  );
  const extraCashback3Percent = Math.max(
    0,
    Number((smart3PercentCashback - currentEstimatedCashback).toFixed(2))
  );

  const totalCombinedAnnualGain = Number((totalExtraInterest + extraCashback3Percent).toFixed(2));

  return {
    cashAccounts,
    totalCashBalance,
    totalCurrentInterest,
    totalProjectedInterest,
    totalExtraInterest,
    annualizedCardSpend,
    annualizedDiningGrocerySpend,
    currentEstimatedCashback,
    flat2PercentCashback,
    smart3PercentCashback,
    extraCashback2Percent,
    extraCashback3Percent,
    totalCombinedAnnualGain,
  };
}

/**
 * Full RFC-4180 CSV parser that handles quoted fields, escaped double-quotes (""),
 * commas inside quoted descriptions/amounts, CRLF/LF line endings, and blank lines.
 */
export function parseRfc4180CsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const text = (csvText || '').replace(/^\uFEFF/, ''); // strip UTF-8 BOM if present

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && i + 1 < text.length && text[i + 1] === '\n') {
          i++;
        }
        currentRow.push(currentField.trim());
        currentField = '';
        if (currentRow.some((cell) => cell.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

export interface CsvColumnMapping {
  hasHeader: boolean;
  headerRowIndex: number;
  accountIdx: number;
  dateIdx: number;
  descIdx: number;
  typeIdx: number;
  amountIdx: number;
  debitIdx: number;
  creditIdx: number;
  balanceIdx: number;
  categoryIdx: number;
  unrecognizedHeaderLine?: string;
}

/**
 * Detects column positions across flexible bank CSV header formats:
 * - 6-column bank format: Account Number, Transaction Description, Transaction Date, Transaction Type, Transaction Amount, Balance
 * - Standard 3-column format: Date, Description, Amount
 * - Split Debit/Credit format: Posted Date, Payee, Debit, Credit [, Balance]
 * - Chase / BofA / Wells Fargo / Capital One / Citi / Mint formats
 */
export function detectCsvColumnMap(rows: string[][]): CsvColumnMapping | null {
  const defaultMap: CsvColumnMapping = {
    hasHeader: false,
    headerRowIndex: -1,
    accountIdx: -1,
    dateIdx: -1,
    descIdx: -1,
    typeIdx: -1,
    amountIdx: -1,
    debitIdx: -1,
    creditIdx: -1,
    balanceIdx: -1,
    categoryIdx: -1,
  };

  if (rows.length === 0) return null;

  const maxScan = Math.min(rows.length, 10);
  let candidateUnexpectedHeader: string | undefined;

  for (let r = 0; r < maxScan; r++) {
    const row = rows[r];
    if (row.length < 2) continue;

    const norms = row.map((c) =>
      c
        .toLowerCase()
        .replace(/[^a-z0-9#$]+/g, ' ')
        .trim()
    );

    // Skip brokerage holding headers (Ticker, Shares, Cost Basis...)
    if (
      norms.some((n) => n === 'ticker' || n === 'symbol' || n === 'shares' || n === 'quantity')
    ) {
      return null;
    }

    let accountIdx = -1;
    let dateIdx = -1;
    let descIdx = -1;
    let typeIdx = -1;
    let amountIdx = -1;
    let debitIdx = -1;
    let creditIdx = -1;
    let balanceIdx = -1;
    let categoryIdx = -1;

    // Pass 1: high-specificity matches
    norms.forEach((n, idx) => {
      if (
        accountIdx === -1 &&
        (n === 'account number' ||
          n === 'account #' ||
          n === 'account num' ||
          n === 'acct number' ||
          n === 'acct #' ||
          n === 'account id' ||
          n === 'card number' ||
          n === 'card #' ||
          n === 'account' ||
          n === 'account name')
      ) {
        accountIdx = idx;
      } else if (
        dateIdx === -1 &&
        (n === 'transaction date' ||
          n === 'trans date' ||
          n === 'date' ||
          n === 'posted date' ||
          n === 'posting date' ||
          n === 'post date' ||
          n === 'effective date' ||
          n === 'settlement date' ||
          n === 'activity date' ||
          n.endsWith(' date'))
      ) {
        dateIdx = idx;
      } else if (
        descIdx === -1 &&
        (n === 'transaction description' ||
          n === 'trans description' ||
          n === 'description' ||
          n === 'payee' ||
          n === 'merchant' ||
          n === 'merchant name' ||
          n === 'original description' ||
          n === 'memo' ||
          n === 'narrative' ||
          n === 'name' ||
          n === 'vendor')
      ) {
        descIdx = idx;
      } else if (
        typeIdx === -1 &&
        (n === 'transaction type' ||
          n === 'trans type' ||
          n === 'type' ||
          n === 'debit credit' ||
          n === 'credit debit' ||
          n === 'dr cr' ||
          n === 'indicator' ||
          n === 'entry type')
      ) {
        typeIdx = idx;
      } else if (
        amountIdx === -1 &&
        (n === 'transaction amount' ||
          n === 'trans amount' ||
          n === 'amount' ||
          n === 'amt' ||
          n === 'amount $' ||
          n === 'amount usd' ||
          n === 'net amount' ||
          n === 'dollar amount' ||
          n === 'total amount' ||
          n.startsWith('amount '))
      ) {
        amountIdx = idx;
      } else if (
        debitIdx === -1 &&
        (n === 'debit' ||
          n === 'debits' ||
          n === 'debit amount' ||
          n === 'withdrawal' ||
          n === 'withdrawals' ||
          n === 'withdrawal amount' ||
          n === 'outflow' ||
          n === 'charge' ||
          n === 'charges' ||
          n === 'charge amount' ||
          n === 'purchase' ||
          n === 'purchases')
      ) {
        debitIdx = idx;
      } else if (
        creditIdx === -1 &&
        (n === 'credit' ||
          n === 'credits' ||
          n === 'credit amount' ||
          n === 'deposit' ||
          n === 'deposits' ||
          n === 'deposit amount' ||
          n === 'inflow' ||
          n === 'payment' ||
          n === 'payments' ||
          n === 'refund' ||
          n === 'refunds' ||
          n === 'payments and credits' ||
          n === 'payments credits')
      ) {
        creditIdx = idx;
      } else if (
        balanceIdx === -1 &&
        (n === 'balance' ||
          n === 'running balance' ||
          n === 'ending balance' ||
          n === 'available balance' ||
          n === 'ledger balance' ||
          n === 'current balance' ||
          n === 'closing balance' ||
          n === 'account balance')
      ) {
        balanceIdx = idx;
      } else if (
        categoryIdx === -1 &&
        (n === 'category' || n === 'transaction category' || n === 'spend category')
      ) {
        categoryIdx = idx;
      }
    });

    // Pass 2: Handle "details" column (Chase uses "Details" for DEBIT/CREDIT when "Description" is present, or "Details" as description if no Description column exists)
    norms.forEach((n, idx) => {
      if (n === 'details') {
        if (descIdx === -1) descIdx = idx;
        else if (typeIdx === -1) typeIdx = idx;
      }
    });

    const hasAmountOrSplit = amountIdx !== -1 || debitIdx !== -1 || creditIdx !== -1;
    if (dateIdx !== -1 && descIdx !== -1 && hasAmountOrSplit) {
      return {
        hasHeader: true,
        headerRowIndex: r,
        accountIdx,
        dateIdx,
        descIdx,
        typeIdx,
        amountIdx,
        debitIdx,
        creditIdx,
        balanceIdx,
        categoryIdx,
      };
    }

    // Track if row 0 looks like a CSV header row (all non-date text columns) that didn't match required columns
    const rowHasAnyDate = row.some((cell) => normalizeStatementDate(cell) !== null);
    if (r === 0 && !rowHasAnyDate && row.length >= 2) {
      candidateUnexpectedHeader = row.join(', ');
    }
  }

  // Fallback for headerless CSV rows: inspect the first row that contains a valid date cell
  for (let r = 0; r < maxScan; r++) {
    const row = rows[r];
    if (row.length < 3) continue;

    const foundDateIdx = row.findIndex((cell) => normalizeStatementDate(cell) !== null);
    if (foundDateIdx === -1) continue;

    // 3-column or 4-column standard headerless CSV starting with Date: Date, Description, [Category,] Amount
    if (foundDateIdx === 0) {
      return {
        ...defaultMap,
        dateIdx: 0,
        descIdx: 1,
        amountIdx: row.length - 1,
      };
    }

    // 6-column headerless CSV where Date is column 2: Account, Description, Date, Type, Amount, Balance
    if (foundDateIdx === 2 && row.length >= 5) {
      return {
        ...defaultMap,
        accountIdx: 0,
        descIdx: 1,
        dateIdx: 2,
        typeIdx: 3,
        amountIdx: 4,
        balanceIdx: row.length >= 6 ? 5 : -1,
      };
    }

    // General headerless row with a date column
    const typeCol = row.findIndex((cell, idx) =>
      idx !== foundDateIdx && /^(debit|credit|dr|cr|withdrawal|deposit)$/i.test(cell.trim())
    );
    const numericCols: number[] = [];
    row.forEach((cell, idx) => {
      if (idx === foundDateIdx || idx === typeCol) return;
      const cleaned = cell.replace(/[$,\s()+-]/g, '');
      if (/^\d+(\.\d{1,2})?$/.test(cleaned) && (cell.includes('.') || idx > foundDateIdx)) {
        numericCols.push(idx);
      }
    });
    const textCols = row
      .map((_, idx) => idx)
      .filter((idx) => idx !== foundDateIdx && idx !== typeCol && !numericCols.includes(idx));

    if (textCols.length > 0 && numericCols.length > 0) {
      return {
        ...defaultMap,
        accountIdx: textCols.length > 1 ? textCols[0] : -1,
        descIdx: textCols.length > 1 ? textCols[1] : textCols[0],
        dateIdx: foundDateIdx,
        typeIdx: typeCol,
        amountIdx: numericCols[0],
        balanceIdx: numericCols.length > 1 ? numericCols[1] : -1,
      };
    }
  }

  if (candidateUnexpectedHeader) {
    return {
      ...defaultMap,
      unrecognizedHeaderLine: candidateUnexpectedHeader,
    };
  }

  return null;
}

/**
 * Extracts the last 4 digits from an Account Number string or fallback filename.
 * Rejects calendar years (1990-2039) and date patterns (e.g., amex_2026.csv, 12-2026, 20261205)
 * so statements are never assigned fake ••2026 masks.
 */
export function extractAccountLast4(
  accountNumber?: string,
  fallbackFilename?: string
): string {
  for (const source of [accountNumber, fallbackFilename]) {
    if (!source) continue;

    // 1. Explicit masked account references take highest priority (e.g., "••••1234", "XXXX-5678", "Ending in 9012")
    const explicitMasked = source.match(
      /(?:[xX*•]{2,}[-\s]*|ending\s+(?:in\s+)?|acct\s*#?\s*|account\s*#?\s*)(\d{4})(?=$|[^0-9])/i
    );
    if (explicitMasked) {
      const yr = parseInt(explicitMasked[1], 10);
      if (!(yr >= 2020 && yr <= 2039 && !/[xX*•]/.test(explicitMasked[0]))) {
        return explicitMasked[1];
      }
    }

    // 2. Strip common date patterns (YYYY-MM-DD, MM-YYYY, YYYYMMDD, etc.) before scanning digit groups
    const withoutDates = source
      .replace(/(?:^|[^0-9])\d{4}[-_/.]\d{1,2}(?:[-_/.]\d{1,2})?(?=$|[^0-9])/g, ' ')
      .replace(/(?:^|[^0-9])\d{1,2}[-_/.]\d{4}(?=$|[^0-9])/g, ' ')
      .replace(/(?:^|[^0-9])20[2-3]\d(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])?(?=$|[^0-9])/g, ' ');

    const allDigitGroups = withoutDates.match(/\d{4,}/g);
    if (allDigitGroups && allDigitGroups.length > 0) {
      const nonYearGroups = allDigitGroups.filter((g) => {
        if (g.length === 4) {
          const yr = parseInt(g, 10);
          return !(yr >= 1990 && yr <= 2039);
        }
        return true;
      });
      if (nonYearGroups.length > 0) {
        return nonYearGroups[nonYearGroups.length - 1].slice(-4);
      }
    }
  }
  return '0000';
}

/**
 * Normalizes a date string (YYYY-MM-DD, YYYY/MM/DD, MM/DD/YYYY, MM/DD/YY, MM-DD-YYYY, MM-DD-YY, or MM/DD) into YYYY-MM-DD.
 */
export function normalizeStatementDate(rawDate: string): string | null {
  if (!rawDate) return null;
  const trimmed = rawDate
    .trim()
    .replace(/^["']|["']$/g, '')
    .split(/[T\s]/)[0]
    .trim();

  // YYYY-MM-DD or YYYY/MM/DD
  const ymdMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (ymdMatch) {
    const [, y, mStr, dStr] = ymdMatch;
    const m = parseInt(mStr, 10);
    const d = parseInt(dStr, 10);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    return null;
  }

  // MM/DD/YYYY, MM/DD/YY, MM-DD-YYYY, MM-DD-YY
  const mdyFull = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2}|\d{4})$/);
  if (mdyFull) {
    const [, mStr, dStr, yRaw] = mdyFull;
    const m = parseInt(mStr, 10);
    const d = parseInt(dStr, 10);
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    let year = yRaw;
    if (yRaw.length === 2) {
      const twoDigit = parseInt(yRaw, 10);
      year = twoDigit >= 80 ? `19${yRaw}` : `20${yRaw}`;
    }
    return `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  // MM/DD (defaults to 2026)
  const mdOnly = trimmed.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (mdOnly) {
    const [, mStr, dStr] = mdOnly;
    const m = parseInt(mStr, 10);
    const d = parseInt(dStr, 10);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  return null;
}

/**
 * Local CSV/Text statement line parser that checks saved Merchant Rules first at $0 cost.
 */
export function parseCSVStatementLinesLocally(
  csvText: string,
  rules: MerchantRule[],
  activeCategories: string[],
  existingTransactions: Transaction[]
): {
  parsedByRule: ParsedStatementItem[];
  unmatchedLines: Array<{ date: string; rawDescription: string; amount: number; type: 'expense' | 'income' }>;
} {
  const result = parseStatementTextDeterministically(csvText, rules, activeCategories);
  const parsedByRule: ParsedStatementItem[] = [];
  const unmatchedLines: Array<{
    date: string;
    rawDescription: string;
    amount: number;
    type: 'expense' | 'income';
  }> = [];

  result.transactions.forEach((tx, idx) => {
    if (tx.matchedByRule) {
      const isDup = isDuplicateTransaction(
        { date: tx.date, amount: tx.amount, cleanMerchant: tx.cleanMerchant },
        existingTransactions
      );
      parsedByRule.push({
        id: `stmt-rule-${idx}-${Date.now()}`,
        date: tx.date,
        rawDescription: tx.rawDescription,
        cleanMerchant: tx.cleanMerchant,
        amount: tx.amount,
        type: tx.type,
        category: tx.category,
        matchedByRule: true,
        isDuplicate: isDup,
        selected: !isDup,
      });
    } else {
      unmatchedLines.push({
        date: tx.date,
        rawDescription: tx.rawDescription,
        amount: tx.amount,
        type: tx.type,
      });
    }
  });

  return { parsedByRule, unmatchedLines };
}

/**
 * Detects credit card bill payment descriptions so payments are classified as neutral
 * `payment` / `Transfer` (neither spending nor earned income).
 */
export function isCreditCardPaymentDescription(
  rawDescription: string,
  cleanMerchant = '',
  includeGenericPatterns = true
): boolean {
  const combined = `${rawDescription || ''} ${cleanMerchant || ''}`.toUpperCase();
  const explicitCcPayment =
    /\bAMEX\s+E-?PAYMENT\b/.test(combined) ||
    /\bCHASE\s+CREDIT\s+CRD\b/.test(combined) ||
    /\bCAPITAL\s+ONE\s+(?:MOBILE\s+)?PMT\b/.test(combined) ||
    /\bCITI\s*(?:CARD\s+)?AUTOPAY\b/.test(combined) ||
    /\bDISCOVER\s+E-?PAYMENT\b/.test(combined) ||
    /\bCARD\s+(?:PAYMENT|PMT)\b/.test(combined) ||
    /\bPAYMENT\s*[-–—]?\s*THANK\s*YOU\b/.test(combined) ||
    /\bTHANK\s*YOU\s*[-–—]?\s*PAYMENT\b/.test(combined) ||
    /\bPMT\s*[-–—]?\s*THANK\s*YOU\b/.test(combined) ||
    /\bPAYMENT\s+RECEIVED\b/.test(combined) ||
    /\bCREDIT\s+CARD\s+PAYMENT\b/.test(combined);
  if (explicitCcPayment) return true;
  if (!includeGenericPatterns) return false;
  return (
    /\bONLINE\s+(?:ACH\s+)?PAYMENT\b/.test(combined) ||
    /\bAUTOMATIC\s+PAYMENT\b/.test(combined) ||
    /\bMOBILE\s+PAYMENT\b/.test(combined) ||
    /\bDIRECT\s*PAY\b/.test(combined) ||
    /\bAUTOPAY\b/.test(combined) ||
    /\bE-?PAYMENT\b/.test(combined) ||
    /\bWEB\s+PAYMENT\b/.test(combined) ||
    /\bELECTRONIC\s+PAYMENT\b/.test(combined)
  );
}

/**
 * Detects credit card accounts case-insensitively across stored type/subtype variants
 * (`credit`, `credit_card`, `credit card`, `cc`, `liability`, `card`).
 */
export function isCreditCardAccountLike(account?: {
  type?: string | null;
  subtype?: string | null;
} | null): boolean {
  if (!account) return false;
  const check = (val?: string | null) => {
    const norm = (val || '').trim().toLowerCase().replace(/[_-]+/g, ' ');
    return (
      norm === 'credit' ||
      norm === 'credit card' ||
      norm === 'cc' ||
      norm === 'liability' ||
      norm === 'card'
    );
  };
  return check(account.type) || check(account.subtype);
}

/**
 * Determines whether a statement import should use Credit Card sign & refund conventions.
 * Explicit `importMode` overrides account inference; explicit non-credit accountType ('cash' | 'investment')
 * otherwise defaults to false.
 */
export function isCreditCardStatementContext(options?: {
  importMode?: 'auto' | 'credit_card' | 'checking_savings';
  accountType?: string | null;
  accountSubtype?: string | null;
  fileName?: string;
  rawText?: string;
}): boolean {
  if (options?.importMode === 'credit_card') return true;
  if (options?.importMode === 'checking_savings') return false;
  if (isCreditCardAccountLike({ type: options?.accountType, subtype: options?.accountSubtype })) {
    return true;
  }
  const typeLower = (options?.accountType || '').trim().toLowerCase();
  if (typeLower === 'cash' || typeLower === 'checking' || typeLower === 'savings' || typeLower === 'investment') {
    return false;
  }
  const fileLower = (options?.fileName || '').toLowerCase();
  const textSample = (options?.rawText || '').slice(0, 2500).toLowerCase();
  if (
    /\b(credit\s*card|amex|american\s+express|sapphire|freedom|venture|double\s*cash|discover\s+card|mastercard|visa\s+signature)\b/.test(
      fileLower
    )
  ) {
    return true;
  }
  if (
    /\b(payments\s+and\s+other\s+credits|purchases\s+and\s+adjustments|minimum\s+payment\s+due|credit\s+limit|cardmember|payment\s*[-–—]?\s*thank\s*you|new\s+charges)\b/.test(
      textSample
    )
  ) {
    return true;
  }
  return false;
}

/**
 * Normalizes a raw CSV or PDF currency string BEFORE stripping symbols:
 * - Parentheses `(45.00)` or `($45.00)` or `$(45.00)` -> negative
 * - Trailing minus `45.00-` or `$45.00-` -> negative
 * - Leading minus `-45.00` or `-$45.00` or `$-45.00` -> negative
 * - `CR` / `CREDIT` suffix or prefix (`45.00 CR`, `$45.00CR`, `CR 45.00`) -> `isCrSuffix: true`
 * - `DR` / `DEBIT` suffix or prefix (`45.00 DR`, `DR 45.00`) -> `isDrSuffix: true`
 * - Leading plus `+45.00` or `+$45.00` -> `hasExplicitPlus: true`
 */
export function parseRawStatementAmount(rawStr: string): {
  amount: number;
  hasExplicitPlus: boolean;
  hasExplicitMinus: boolean;
  isCrSuffix: boolean;
  isDrSuffix: boolean;
} | null {
  const trimmed = (rawStr || '').trim();
  if (!trimmed) return null;

  const isCrPrefix = /^(?:CR|CREDIT)\s+(?=[$(\d+-])/i.test(trimmed);
  const isDrPrefix = /^(?:DR|DEBIT)\s+(?=[$(\d+-])/i.test(trimmed);
  const isCrSuffix = isCrPrefix || /\b(?:CR|CREDIT)\s*$/i.test(trimmed) || /\d\s*CR$/i.test(trimmed);
  const isDrSuffix = isDrPrefix || /\b(?:DR|DEBIT)\s*$/i.test(trimmed) || /\d\s*DR$/i.test(trimmed);

  const withoutAffix = trimmed
    .replace(/^(?:CR|CREDIT|DR|DEBIT)\s+/i, '')
    .replace(/\s*(?:CR|CREDIT|DR|DEBIT)\s*$/i, '')
    .trim();
  const isParenNeg = /^\(?\$?\s*\([^)]+\)\s*\)?$/.test(withoutAffix) ||
    (withoutAffix.startsWith('(') && withoutAffix.endsWith(')'));
  const isTrailingMinus = /-\s*$/.test(withoutAffix);
  const isLeadingMinus = /^-|^\$-/.test(withoutAffix);
  const hasExplicitMinus = isParenNeg || isTrailingMinus || isLeadingMinus;
  const hasExplicitPlus = !hasExplicitMinus && /^\+|^\$\+/.test(withoutAffix);

  const numericStr = withoutAffix.replace(/[$,\s()+-]/g, '');
  if (!/^\d+(?:\.\d+)?$/.test(numericStr)) return null;
  const parsed = parseFloat(numericStr);
  if (!Number.isFinite(parsed) || parsed === 0) return null;

  return {
    amount: Math.abs(Number(parsed.toFixed(2))),
    hasExplicitPlus,
    hasExplicitMinus,
    isCrSuffix,
    isDrSuffix,
  };
}

/**
 * Updates a single parsed statement preview row to a user-selected role (`expense`, `refund`, `payment`, `income`).
 */
export function setParsedImportItemRole(
  item: ParsedStatementItem,
  nextRole: ImportTransactionRole,
  activeCategories: string[] = DEFAULT_CATEGORIES
): ParsedStatementItem {
  const categories = activeCategories.length > 0 ? activeCategories : DEFAULT_CATEGORIES;
  const isIncomeOrTransferCat = (cat: string) =>
    normalizeCategoryKey(cat) === 'transfer' || getBudgetCategoryMeta(cat).kind === 'income';

  if (nextRole === 'payment' || nextRole === 'cc_payment') {
    return {
      ...item,
      type: item.type === 'expense' && item.transactionKind !== 'expense' ? 'expense' : 'income',
      transactionKind: 'cc_payment',
      category: 'Transfer',
      isReimbursement: undefined,
      reimbursementNote: undefined,
      importRole: nextRole,
    };
  }

  if (nextRole === 'transfer_in') {
    return {
      ...item,
      type: 'income',
      transactionKind: 'transfer_in',
      category: 'Transfer',
      isReimbursement: undefined,
      reimbursementNote: undefined,
      importRole: 'transfer_in',
    };
  }

  if (nextRole === 'transfer_out' || nextRole === 'transfer') {
    return {
      ...item,
      type: 'expense',
      transactionKind: 'transfer_out',
      category: 'Transfer',
      isReimbursement: undefined,
      reimbursementNote: undefined,
      importRole: nextRole === 'transfer' ? 'transfer' : 'transfer_out',
    };
  }

  if (nextRole === 'refund') {
    const resolvedCategory = isIncomeOrTransferCat(item.category)
      ? inferCategoryFromMerchant(item.rawDescription, item.cleanMerchant, 'expense', categories)
      : item.category;
    return {
      ...item,
      type: 'income',
      transactionKind: 'refund',
      category: resolvedCategory,
      isReimbursement: true,
      reimbursementNote: item.reimbursementNote || 'Credit card refund',
      importRole: 'refund',
    };
  }

  if (nextRole === 'income') {
    const resolvedCategory =
      !isIncomeOrTransferCat(item.category) || normalizeCategoryKey(item.category) === 'transfer'
        ? inferCategoryFromMerchant(item.rawDescription, item.cleanMerchant, 'income', categories)
        : item.category;
    return {
      ...item,
      type: 'income',
      transactionKind: 'income',
      category: resolvedCategory,
      isReimbursement: undefined,
      reimbursementNote: undefined,
      importRole: 'income',
    };
  }

  // expense
  const resolvedCategory = isIncomeOrTransferCat(item.category)
    ? inferCategoryFromMerchant(item.rawDescription, item.cleanMerchant, 'expense', categories)
    : item.category;
  return {
    ...item,
    type: 'expense',
    transactionKind: 'expense',
    category: resolvedCategory,
    isReimbursement: undefined,
    reimbursementNote: undefined,
    importRole: 'expense',
  };
}

/**
 * Inverts every non-payment/non-transfer row in a statement import preview between `expense` and `refund`
 * (keeping CC Payments / Transfers intact).
 */
export function flipParsedImportItemsChargesAndRefunds(
  items: ParsedStatementItem[],
  activeCategories: string[] = DEFAULT_CATEGORIES
): ParsedStatementItem[] {
  return items.map((item) => {
    const currentRole: ImportTransactionRole =
      item.importRole ||
      (normalizeCategoryKey(item.category) === 'transfer'
        ? 'payment'
        : item.isReimbursement
        ? 'refund'
        : item.type === 'income'
        ? 'refund'
        : 'expense');

    if (
      currentRole === 'payment' ||
      currentRole === 'cc_payment' ||
      currentRole === 'transfer' ||
      currentRole === 'transfer_in' ||
      currentRole === 'transfer_out'
    ) {
      return item;
    }

    const flippedRole: ImportTransactionRole =
      currentRole === 'expense' ? 'refund' : 'expense';
    return setParsedImportItemRole(item, flippedRole, activeCategories);
  });
}

/**
 * Deterministic Local Statement & CSV Parser:
 * Parses RFC-4180 CSV exports (6-column bank exports, split Debit/Credit or Charges/Credits,
 * Chase negative-charge CC exports, Amex/Capital One/Citi/Discover positive-charge CC exports)
 * as well as free-form / PDF statement lines (with section headers, parentheses, trailing minus,
 * and CR suffixes), cleanly distinguishing Expenses, Merchant Refunds, and CC Payments.
 */
export function parseStatementTextDeterministically(
  statementText: string,
  rules: MerchantRule[],
  activeCategories: string[] = DEFAULT_CATEGORIES,
  options?: {
    importMode?: 'auto' | 'credit_card' | 'checking_savings';
    accountType?: string | null;
    accountSubtype?: string | null;
    fileName?: string;
  }
): {
  metadata: ParsedStatementMetadata;
  transactions: Array<{
    date: string;
    rawDescription: string;
    cleanMerchant: string;
    amount: number;
    type: 'expense' | 'income';
    transactionKind?: DetailedTransactionKind;
    category: string;
    matchedByRule: boolean;
    knownMerchant: boolean;
    isReimbursement?: boolean;
    reimbursementNote?: string;
    importRole?: ImportTransactionRole;
  }>;
  holdings: InvestmentHolding[];
  ruleMatchedCount: number;
  unknownMerchantLines: string[];
  parseErrorReason?: string;
  isCreditCardImport?: boolean;
  detectedSignConvention?: 'positive_charges' | 'negative_charges' | 'split_columns' | 'bank_standard';
} {
  const categories = activeCategories.length > 0 ? activeCategories : DEFAULT_CATEGORIES;
  const text = (statementText || '').trim();

  // 1. Extract Free-Text Statement Header Metadata (if present)
  const metadata: ParsedStatementMetadata = {};

  const begMatch = text.match(
    /\b(?:Beginning|Previous|Opening)\s+Balance[:\s]*\$?([0-9,]+\.\d{2})/i
  );
  if (begMatch) {
    const val = parseFloat(begMatch[1].replace(/,/g, ''));
    if (Number.isFinite(val)) metadata.beginningBalance = Number(val.toFixed(2));
  }

  const endMatch = text.match(
    /\b(?:Ending|New|Closing)\s+Balance[:\s]*\$?([0-9,]+\.\d{2})/i
  );
  if (endMatch) {
    const val = parseFloat(endMatch[1].replace(/,/g, ''));
    if (Number.isFinite(val)) {
      metadata.endingBalance = Number(val.toFixed(2));
      metadata.mostRecentBalance = Number(val.toFixed(2));
    }
  }

  const periodMatch = text.match(
    /\b(?:Statement|Billing)\s+Period[:\s]*([^\r\n,;]+)/i
  );
  if (periodMatch) {
    metadata.statementPeriod = periodMatch[1].trim();
  }

  const acctMatch = text.match(
    /\b(?:Account(?:\s+Number|\s+#)?|Acct(?:\s+#)?)[:\s]+([*•X0-9-]{4,})/i
  );
  if (acctMatch && !/^transaction/i.test(acctMatch[1])) {
    metadata.accountNumber = acctMatch[1].trim();
    metadata.accountLast4 = extractAccountLast4(metadata.accountNumber);
  }

  interface IntermediateRow {
    normalizedDate: string;
    rawDescription: string;
    amount: number;
    hasExplicitPlus: boolean;
    hasExplicitMinus: boolean;
    isCrSuffix: boolean;
    isDrSuffix: boolean;
    explicitType: 'debit' | 'credit' | 'refund' | 'payment' | null;
    fromSplitColumn: boolean;
    pdfSection: 'charges' | 'credits' | 'payments' | null;
    explicitCategory?: string;
    sourceLine: string;
  }

  const rawParsedRows: IntermediateRow[] = [];

  // 2. First attempt structured RFC-4180 CSV parsing with flexible header detection
  const csvRows = parseRfc4180CsvRows(text);
  const csvMap = detectCsvColumnMap(csvRows);
  let parseErrorReason: string | undefined;
  let usedSplitColumns = false;

  if (csvMap && csvMap.unrecognizedHeaderLine) {
    parseErrorReason = `Unrecognized CSV headers: "${csvMap.unrecognizedHeaderLine}". Expected columns for Date, Description/Payee, and Amount (or Debit/Credit).`;
  } else if (csvMap && csvMap.dateIdx !== -1 && csvMap.descIdx !== -1) {
    const startRow = csvMap.hasHeader ? csvMap.headerRowIndex + 1 : 0;
    const rowBalances: Array<{ date: string; rowIndex: number; balance: number }> = [];
    const hasSplitColumns = csvMap.debitIdx !== -1 && csvMap.creditIdx !== -1;

    for (let r = startRow; r < csvRows.length; r++) {
      const row = csvRows[r];
      if (row.length <= Math.max(csvMap.dateIdx, csvMap.descIdx)) continue;

      const normalizedDate = normalizeStatementDate(row[csvMap.dateIdx] || '');
      if (!normalizedDate) continue;

      const rawDescription = (row[csvMap.descIdx] || '').trim();
      if (!rawDescription) continue;

      // Extract Account Number / Last 4 digits if Account Number column is present
      if (csvMap.accountIdx !== -1 && row[csvMap.accountIdx]) {
        const rawAcctCell = row[csvMap.accountIdx].trim();
        if (rawAcctCell) {
          if (!metadata.accountNumber) {
            metadata.accountNumber = rawAcctCell;
          }
          if (!metadata.accountLast4) {
            const l4 = extractAccountLast4(rawAcctCell);
            if (l4 !== '0000' || /\d{4}/.test(rawAcctCell)) {
              metadata.accountLast4 = l4;
            }
          }
        }
      }

      // Extract Balance column if present
      if (csvMap.balanceIdx !== -1 && row[csvMap.balanceIdx] !== undefined) {
        const rawBalStr = row[csvMap.balanceIdx].trim();
        if (rawBalStr) {
          const parsedBal = parseRawStatementAmount(rawBalStr);
          if (parsedBal) {
            rowBalances.push({
              date: normalizedDate,
              rowIndex: r,
              balance: Number(
                (parsedBal.hasExplicitMinus ? -parsedBal.amount : parsedBal.amount).toFixed(2)
              ),
            });
          }
        }
      }

      // Determine Transaction Type from explicit Type column
      let explicitType: 'debit' | 'credit' | 'refund' | 'payment' | null = null;
      if (csvMap.typeIdx !== -1 && row[csvMap.typeIdx]) {
        const rawType = row[csvMap.typeIdx].trim();
        if (/\b(payment|pmt|autopay)\b/i.test(rawType)) {
          explicitType = 'payment';
        } else if (
          /\b(return|refund|adjustment|rebate|cashback|cash\s*back|reward)\b/i.test(rawType)
        ) {
          explicitType = 'refund';
        } else if (
          /\b(debit|dr|withdrawal|outflow|purchase|sale|check|fee|charge|pos)\b/i.test(rawType)
        ) {
          explicitType = 'debit';
        } else if (
          /\b(credit|cr|deposit|inflow|dividend|interest|payroll)\b/i.test(rawType)
        ) {
          explicitType = 'credit';
        }
      }

      // Check separate Debit/Charges & Credit/Credits columns FIRST when present
      let rawAmtStr = '';
      let fromSplitColumn = false;
      if (hasSplitColumns || (csvMap.amountIdx === -1 && (csvMap.debitIdx !== -1 || csvMap.creditIdx !== -1))) {
        const debitCell =
          csvMap.debitIdx !== -1 && row[csvMap.debitIdx] ? row[csvMap.debitIdx].trim() : '';
        const creditCell =
          csvMap.creditIdx !== -1 && row[csvMap.creditIdx] ? row[csvMap.creditIdx].trim() : '';
        const debitParsed = parseRawStatementAmount(debitCell);
        const creditParsed = parseRawStatementAmount(creditCell);
        if (debitParsed) {
          rawAmtStr = debitCell;
          explicitType = explicitType || 'debit';
          fromSplitColumn = true;
          usedSplitColumns = true;
        } else if (creditParsed) {
          rawAmtStr = creditCell;
          explicitType = explicitType || 'credit';
          fromSplitColumn = true;
          usedSplitColumns = true;
        }
      }

      if (!rawAmtStr && csvMap.amountIdx !== -1 && row[csvMap.amountIdx] !== undefined) {
        rawAmtStr = row[csvMap.amountIdx].trim();
      }

      if (!rawAmtStr) continue;

      const parsedAmt = parseRawStatementAmount(rawAmtStr);
      if (!parsedAmt) continue;

      const explicitCategory =
        csvMap.categoryIdx !== -1 && row[csvMap.categoryIdx]
          ? row[csvMap.categoryIdx].trim()
          : undefined;

      rawParsedRows.push({
        normalizedDate,
        rawDescription,
        amount: parsedAmt.amount,
        hasExplicitPlus: parsedAmt.hasExplicitPlus,
        hasExplicitMinus: parsedAmt.hasExplicitMinus,
        isCrSuffix: parsedAmt.isCrSuffix,
        isDrSuffix: parsedAmt.isDrSuffix,
        explicitType,
        fromSplitColumn,
        pdfSection: null,
        explicitCategory,
        sourceLine: row.join(','),
      });
    }

    // Populate mostRecentBalance & endingBalance/beginningBalance from CSV Balance column
    if (rowBalances.length > 0) {
      const firstDate = rowBalances[0].date;
      const lastDate = rowBalances[rowBalances.length - 1].date;
      const isDescendingOrder = firstDate >= lastDate;

      const sortedByRecency = [...rowBalances].sort((a, b) => {
        if (a.date !== b.date) {
          return b.date.localeCompare(a.date);
        }
        return isDescendingOrder ? a.rowIndex - b.rowIndex : b.rowIndex - a.rowIndex;
      });

      const mostRecent = sortedByRecency[0].balance;
      const earliest = sortedByRecency[sortedByRecency.length - 1].balance;
      metadata.mostRecentBalance = mostRecent;
      if (metadata.endingBalance === undefined) {
        metadata.endingBalance = mostRecent;
      }
      if (metadata.beginningBalance === undefined && sortedByRecency.length > 1) {
        metadata.beginningBalance = earliest;
      }
    }

    if (rawParsedRows.length === 0 && csvMap.hasHeader) {
      parseErrorReason = `No valid transaction rows could be parsed under headers (${csvRows[csvMap.headerRowIndex].join(', ')}). Check that your Date column uses MM/DD/YY, MM/DD/YYYY, or YYYY-MM-DD and Transaction Amount is non-zero.`;
    }
  }

  // 3. If not a structured CSV (or 0 rows found), scan free-form / PDF statement lines with section tracking
  if (rawParsedRows.length === 0) {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    let activePdfSection: 'charges' | 'credits' | 'payments' | null = null;

    for (const line of lines) {
      // Detect PDF credit card statement section headers
      if (
        /^(?:payments\s+(?:and|&)\s+other\s+credits|payments\s+(?:and|&)\s+credits|account\s+payments|payments)\b[:\s]*$/i.test(
          line
        )
      ) {
        activePdfSection = 'payments';
        continue;
      }
      if (
        /^(?:other\s+credits|credits|refunds|returns|credits\s+(?:and|&)\s+refunds|merchandise\s+credits|adjustments|credits\s+(?:and|&)\s+adjustments)\b[:\s]*$/i.test(
          line
        )
      ) {
        activePdfSection = 'credits';
        continue;
      }
      if (
        /^(?:purchases|new\s+charges|charges|purchase\s+activity|standard\s+purchases|debits|purchases\s+(?:and|&)\s+adjustments|account\s+activity|transactions)\b[:\s]*$/i.test(
          line
        )
      ) {
        activePdfSection = 'charges';
        continue;
      }

      if (
        /^(date|trans(action)?\s*date|posted|beginning\s+balance|ending\s+balance|statement\s+period|account\s+number|chase\s+|summary|total|ticker\s*,|page\s+\d+(?:\s+of\s+\d+)?|.*\(continued\)$)/i.test(
          line
        )
      ) {
        continue;
      }

      // Match leading date, description, and trailing amount supporting -$45.00, +$45.00, ($45.00), $(45.00), 45.00-, CR 45.00, and 45.00 CR/DR
      const stmtRowMatch = line.match(
        /^(\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\s+(.+?)\s+((?:(?:CR|DR)\s+)?[+-]?\$?\(?[+-]?\$?[0-9,]+(?:\.\d{1,2})?\)?-?(?:\s*(?:CR|DR|CREDIT|DEBIT))?)$/i
      );
      if (!stmtRowMatch) continue;

      const normalizedDate = normalizeStatementDate(stmtRowMatch[1]);
      const rawDescription = stmtRowMatch[2].trim();
      const amountStr = stmtRowMatch[3].trim();
      if (!normalizedDate || !rawDescription || !amountStr) continue;

      const parsedAmt = parseRawStatementAmount(amountStr);
      if (!parsedAmt) continue;

      rawParsedRows.push({
        normalizedDate,
        rawDescription,
        amount: parsedAmt.amount,
        hasExplicitPlus: parsedAmt.hasExplicitPlus,
        hasExplicitMinus: parsedAmt.hasExplicitMinus,
        isCrSuffix: parsedAmt.isCrSuffix,
        isDrSuffix: parsedAmt.isDrSuffix,
        explicitType: null,
        fromSplitColumn: false,
        pdfSection: activePdfSection,
        sourceLine: line,
      });
    }
  }

  // 4. Determine Credit Card context & auto-detect single-column sign convention
  const isCreditCardImport = isCreditCardStatementContext({
    importMode: options?.importMode,
    accountType: options?.accountType,
    accountSubtype: options?.accountSubtype,
    fileName: options?.fileName,
    rawText: text,
  });

  let detectedSignConvention:
    | 'positive_charges'
    | 'negative_charges'
    | 'split_columns'
    | 'bank_standard' = usedSplitColumns
    ? 'split_columns'
    : 'bank_standard';

  if (isCreditCardImport && !usedSplitColumns) {
    // Inspect non-payment, non-explicit-refund merchant rows to infer Chase (majority negative charges)
    // vs Amex / Capital One / Citi / Discover (majority positive charges)
    let negMerchantCount = 0;
    let posMerchantCount = 0;
    let paymentHasMinus = false;
    let paymentHasPositive = false;
    const hasPdfSections = rawParsedRows.some((r) => r.pdfSection !== null);

    for (const r of rawParsedRows) {
      const clean = cleanRawMerchantName(r.rawDescription);
      const isPmt =
        r.explicitType === 'payment' || isCreditCardPaymentDescription(r.rawDescription, clean);
      if (isPmt) {
        if (r.hasExplicitMinus) paymentHasMinus = true;
        else if (!r.isCrSuffix) paymentHasPositive = true;
        continue;
      }
      if (
        r.isCrSuffix ||
        r.isDrSuffix ||
        r.explicitType === 'refund' ||
        r.explicitType === 'credit' ||
        r.pdfSection === 'credits' ||
        r.pdfSection === 'payments'
      ) {
        continue;
      }
      // Exclude obvious merchant return/refund lines from voting as charges
      if (/\b(return|refund|credit|rebate|cashback|credit\s+adj)\b/i.test(r.rawDescription)) {
        continue;
      }
      if (r.hasExplicitMinus) negMerchantCount++;
      else posMerchantCount++;
    }

    const totalMerchantSignRows = negMerchantCount + posMerchantCount;
    if (totalMerchantSignRows > 0) {
      const negRatio = negMerchantCount / totalMerchantSignRows;
      const posRatio = posMerchantCount / totalMerchantSignRows;
      if (negRatio > 0.6 && !hasPdfSections) {
        detectedSignConvention = 'negative_charges';
      } else if (posRatio > 0.6 || hasPdfSections) {
        detectedSignConvention = 'positive_charges';
      } else if (paymentHasPositive && !paymentHasMinus) {
        detectedSignConvention = 'negative_charges';
      } else {
        detectedSignConvention = 'positive_charges';
      }
    } else {
      detectedSignConvention = 'positive_charges';
    }
  }

  // 5. Materialize finalized transactions with Expense / Refund / CC Payment / Income roles
  const transactions: Array<{
    date: string;
    rawDescription: string;
    cleanMerchant: string;
    amount: number;
    type: 'expense' | 'income';
    transactionKind?: DetailedTransactionKind;
    category: string;
    matchedByRule: boolean;
    knownMerchant: boolean;
    isReimbursement?: boolean;
    reimbursementNote?: string;
    importRole?: ImportTransactionRole;
  }> = [];
  const unknownMerchantLines: string[] = [];

  for (const row of rawParsedRows) {
    const {
      normalizedDate,
      rawDescription,
      amount,
      hasExplicitPlus,
      hasExplicitMinus,
      isCrSuffix,
      isDrSuffix,
      explicitType,
      fromSplitColumn,
      pdfSection,
      explicitCategory,
      sourceLine,
    } = row;

    const fallbackClean = cleanRawMerchantName(rawDescription);
    const ruleHit = matchMerchantRule(rawDescription, fallbackClean, rules);
    const isCcPaymentKeyword = isCreditCardPaymentDescription(
      rawDescription,
      fallbackClean,
      isCreditCardImport
    );
    const isCcPayment =
      isCcPaymentKeyword || (isCreditCardImport && explicitType === 'payment');
    const isBankTransfer =
      !isCcPayment &&
      (isBankTransferDescription(rawDescription, fallbackClean) || ruleHit?.category === 'Transfer');
    const isInternalTransfer = isCcPayment || isBankTransfer;
    const isRefundCue =
      /\b(merchant\s+credit|statement\s+credit|refund|return|cashback|rebate|reversal|credit\s+adj)\b/i.test(
        rawDescription
      );

    const hasIncomeKeyword =
      !isInternalTransfer &&
      /\b(workada|paycheck|payroll|direct\s+dep|ach\s+deposit|ach\s+credit|salary|dividend|refund|interest\s+payment)\b/i.test(
        rawDescription
      );

    let type: 'expense' | 'income' = 'expense';
    let isReimbursement = false;
    let reimbursementNote: string | undefined;
    let importRole: ImportTransactionRole = 'expense';
    let transactionKind: DetailedTransactionKind = 'expense';

    if (isCcPayment) {
      // Credit Card bill payment: neutral Transfer, reduces CC balance on card or cash on checking
      if (isCreditCardImport) {
        type = 'income';
      } else if (explicitType === 'credit' || isCrSuffix || (hasExplicitPlus && !hasExplicitMinus)) {
        type = 'income';
      } else {
        type = 'expense';
      }
      importRole = 'payment';
      transactionKind = 'cc_payment';
      isReimbursement = false;
    } else if (isBankTransfer) {
      const isInflow =
        explicitType === 'credit' ||
        isCrSuffix ||
        (hasExplicitPlus && !hasExplicitMinus) ||
        (!hasExplicitMinus && /\b(cashout|from\s+savings)\b/i.test(rawDescription));
      type = isInflow ? 'income' : 'expense';
      importRole = isInflow ? 'transfer_in' : 'transfer_out';
      transactionKind = isInflow ? 'transfer_in' : 'transfer_out';
      isReimbursement = false;
    } else if (isCreditCardImport) {
      // Credit Card row (non-payment): classify as Expense vs Merchant Refund/Credit
      let isRefund = false;
      if (explicitType === 'refund' || explicitType === 'credit') {
        isRefund = true;
      } else if (explicitType === 'debit') {
        isRefund = false;
      } else if (isCrSuffix) {
        isRefund = true;
      } else if (isDrSuffix) {
        isRefund = false;
      } else if (pdfSection === 'credits' || pdfSection === 'payments') {
        isRefund = true;
      } else if (pdfSection === 'charges') {
        isRefund =
          detectedSignConvention === 'positive_charges'
            ? hasExplicitMinus
            : !hasExplicitMinus && (hasExplicitPlus || isRefundCue);
      } else if (!fromSplitColumn) {
        if (detectedSignConvention === 'negative_charges') {
          // Chase credit card convention: negative = expense, positive = refund
          isRefund = !hasExplicitMinus;
        } else {
          // Amex / Capital One / Citi / Discover convention: positive = expense, negative = refund
          isRefund = hasExplicitMinus;
        }
      }

      if (isRefund) {
        type = 'income';
        isReimbursement = true;
        reimbursementNote = 'Credit card refund';
        importRole = 'refund';
        transactionKind = 'refund';
      } else {
        type = 'expense';
        isReimbursement = false;
        importRole = 'expense';
        transactionKind = 'expense';
      }
    } else {
      // Standard Bank / Checking / Savings / Brokerage account
      if (explicitType === 'refund') {
        type = 'income';
        isReimbursement = true;
        reimbursementNote = 'Refund / Credit';
        importRole = 'refund';
        transactionKind = 'refund';
      } else if (explicitType === 'debit' || isDrSuffix) {
        type = 'expense';
        importRole = 'expense';
        transactionKind = 'expense';
      } else if (explicitType === 'credit' || isCrSuffix) {
        type = 'income';
        importRole = 'income';
        transactionKind = 'income';
      } else if (pdfSection === 'credits') {
        type = 'income';
        isReimbursement = true;
        reimbursementNote = 'Refund / Credit';
        importRole = 'refund';
        transactionKind = 'refund';
      } else if (hasExplicitMinus) {
        type = 'expense';
        importRole = 'expense';
        transactionKind = 'expense';
      } else if (hasExplicitPlus || hasIncomeKeyword || ruleHit?.category === 'Income') {
        type = 'income';
        importRole = 'income';
        transactionKind = 'income';
      } else {
        type = 'expense';
        importRole = 'expense';
        transactionKind = 'expense';
      }
    }

    const cleanMerchant = ruleHit ? ruleHit.cleanMerchant : fallbackClean;
    const matchedExplicitCategory =
      explicitCategory &&
      categories.find((c) => c.toLowerCase() === explicitCategory.trim().toLowerCase());

    // For merchant refunds/credits, infer the merchant's EXPENSE category (so refunds offset spending, not Income!)
    const categoryInferenceType: 'expense' | 'income' = isReimbursement ? 'expense' : type;

    const category =
      isInternalTransfer
        ? 'Transfer'
        : ruleHit
        ? ruleHit.category
        : matchedExplicitCategory &&
            !(isReimbursement && getBudgetCategoryMeta(matchedExplicitCategory).kind === 'income')
        ? matchedExplicitCategory
        : inferCategoryFromMerchant(rawDescription, cleanMerchant, categoryInferenceType, categories);

    const knownMerchant =
      Boolean(ruleHit) ||
      isInternalTransfer ||
      hasIncomeKeyword ||
      Boolean(matchedExplicitCategory) ||
      hasKnownMerchantKeyword(rawDescription, cleanMerchant);

    if (!knownMerchant) {
      unknownMerchantLines.push(sourceLine);
    }

    transactions.push({
      date: normalizedDate,
      rawDescription,
      cleanMerchant,
      amount,
      type,
      transactionKind,
      category,
      matchedByRule: Boolean(ruleHit),
      knownMerchant,
      ...(isReimbursement ? { isReimbursement: true, reimbursementNote } : {}),
      importRole,
    });
  }

  if (!metadata.statementPeriod && transactions.length > 0) {
    const sortedDates = transactions.map((t) => t.date).sort();
    const minD = sortedDates[0];
    const maxD = sortedDates[sortedDates.length - 1];
    metadata.statementPeriod = minD === maxD ? minD : `${minD} to ${maxD}`;
  }

  const ruleMatchedCount = transactions.filter((t) => t.matchedByRule).length;
  const holdings = extractBrokerageHoldingsDeterministically(text);

  if (transactions.length > 0 || holdings.length > 0) {
    parseErrorReason = undefined;
  } else if (!parseErrorReason && text.length > 0) {
    parseErrorReason =
      'No recognizable transactions or holdings found. Ensure CSV headers include Date, Description, and Amount (or Debit/Credit).';
  }

  return {
    metadata,
    transactions,
    holdings,
    ruleMatchedCount,
    unknownMerchantLines,
    parseErrorReason,
    isCreditCardImport,
    detectedSignConvention,
  };
}

/**
 * Computes the 3 Gridiron Mogul Circular Health Gauges for the Overview tab:
 * 1) Budget Health % (categories under or at limit)
 * 2) Monthly Savings Rate % ((Income minus Expenses) / Income)
 * 3) Cash-to-Debt Ratio (Cash / Debt ratio and normalized gauge percentage)
 */
export function computeCircularHealthMetrics(
  accounts: Account[],
  transactions: Transaction[],
  budgetStatuses: BudgetComputedStatus[],
  currentMonthPrefix: string,
  dedicatedFunds: DedicatedFund[] = []
): CircularHealthMetrics {
  const totalBudgetCategories = budgetStatuses.length;
  const categoriesUnderLimit = budgetStatuses.filter((b) => b.percentUsed <= 100).length;
  const budgetHealthPercent =
    totalBudgetCategories > 0
      ? Number(((categoriesUnderLimit / totalBudgetCategories) * 100).toFixed(1))
      : 100;

  let monthlyIncome = 0;
  let grossMonthlyExpenses = 0;
  let monthlyReimbursements = 0;
  for (const tx of transactions) {
    if (getEffectiveBudgetMonth(tx) !== currentMonthPrefix) continue;
    if (isTransactionNeutralTransferOrPayment(tx, accounts)) continue;
    if (isTransactionExcludedByDedicatedFund(tx, dedicatedFunds)) continue;
    const amt = Number.isFinite(tx.amount) ? tx.amount : 0;
    const kind = resolveTransactionKind(tx, accounts);
    if (kind === 'refund' || tx.isReimbursement) {
      monthlyReimbursements += amt;
    } else if (kind === 'income') {
      monthlyIncome += amt;
    } else {
      grossMonthlyExpenses += amt;
    }
  }
  const monthlyExpenses = Math.max(0, Number((grossMonthlyExpenses - monthlyReimbursements).toFixed(2)));

  const monthlyNetSavings = Number((monthlyIncome - monthlyExpenses).toFixed(2));
  const rawSavingsRate =
    monthlyIncome > 0 ? ((monthlyIncome - monthlyExpenses) / monthlyIncome) * 100 : 0;
  const monthlySavingsRatePercent = Number(Math.max(0, Math.min(100, rawSavingsRate)).toFixed(1));

  const nw = calculateNetWorth(accounts);
  const cashToDebtRatio =
    nw.creditDebtTotal > 0
      ? Number((nw.cashTotal / nw.creditDebtTotal).toFixed(1))
      : nw.cashTotal > 0
      ? 99.9
      : 0;
  // Normalize gauge: a 10x+ cash-to-debt ratio is 95-100% healthy
  const cashToDebtGaugePercent =
    nw.creditDebtTotal > 0
      ? Number(
          Math.min(100, Math.max(5, (nw.cashTotal / (nw.cashTotal + nw.creditDebtTotal)) * 100)).toFixed(
            1
          )
        )
      : 100;

  return {
    budgetHealthPercent,
    categoriesUnderLimit,
    totalBudgetCategories,
    monthlySavingsRatePercent,
    monthlyIncome: Number(monthlyIncome.toFixed(2)),
    monthlyExpenses: Number(monthlyExpenses.toFixed(2)),
    monthlyNetSavings,
    cashToDebtRatio,
    cashToDebtGaugePercent,
  };
}

export const TWELVE_MONTH_SCHEDULE: Array<{ yearMonth: string; month: string }> = [
  { yearMonth: '2026-01', month: 'Jan 26' },
  { yearMonth: '2026-02', month: 'Feb 26' },
  { yearMonth: '2026-03', month: 'Mar 26' },
  { yearMonth: '2026-04', month: 'Apr 26' },
  { yearMonth: '2026-05', month: 'May 26' },
  { yearMonth: '2026-06', month: 'Jun 26' },
  { yearMonth: '2026-07', month: 'Jul 26' },
  { yearMonth: '2026-08', month: 'Aug 26' },
  { yearMonth: '2026-09', month: 'Sep 26' },
  { yearMonth: '2026-10', month: 'Oct 26' },
  { yearMonth: '2026-11', month: 'Nov 26' },
  { yearMonth: '2026-12', month: 'Dec 26' },
];

/**
 * Builds the 12-Month Net Worth History array (2026-01 through 2026-12),
 * tagging each month as 'Official Snapshot', 'Interpolated' (missing-month gap between snapshots),
 * or 'Back-Calculated' (months prior to the earliest imported statement), with zero NaN/null values.
 */
export function compute12MonthNetWorthTimeline(
  accounts: Account[],
  transactions: Transaction[],
  properties: PropertyAsset[] = []
): NetWorthHistoryBucket[] {
  const live = calculateNetWorth(accounts, properties);

  // Count transactions and net surplus per YYYY-MM (Transfer transactions are neutral to income/expenses)
  const monthStats = TWELVE_MONTH_SCHEDULE.map(({ yearMonth, month }) => {
    let income = 0;
    let expenses = 0;
    let txCount = 0;
    for (const tx of transactions) {
      if (tx.date && tx.date.startsWith(yearMonth)) {
        txCount++;
        if (tx.category === 'Transfer') continue;
        const amt = Number.isFinite(tx.amount) ? tx.amount : 0;
        if (tx.type === 'income') income += amt;
        else expenses += amt;
      }
    }
    return {
      yearMonth,
      month,
      txCount,
      netSurplus: Number((income - expenses).toFixed(2)),
    };
  });

  // Determine earliest month index with transactions (2026-12 at index 11 is always anchored to live balances)
  let earliestOfficialIdx = 11;
  for (let i = 0; i < 12; i++) {
    if (monthStats[i].txCount > 0) {
      earliestOfficialIdx = i;
      break;
    }
  }

  // Classify each month's origin
  const origins: NetWorthBucketOrigin[] = monthStats.map((stat, idx) => {
    if (idx === 11 || stat.txCount > 0) {
      return 'Official Snapshot';
    }
    if (idx > earliestOfficialIdx) {
      return 'Interpolated';
    }
    return 'Back-Calculated';
  });

  // Initial backward pass from index 11 (live Dec 26) down to index 0 (Jan 26)
  const rawAssets = new Array<number>(12).fill(0);
  const rawDebt = new Array<number>(12).fill(0);

  rawAssets[11] = Number.isFinite(live.totalAssets) ? live.totalAssets : 0;
  rawDebt[11] = Number.isFinite(live.totalDebt) ? live.totalDebt : 0;

  const isZeroStateLedger =
    accounts.length === 0 &&
    transactions.length === 0 &&
    rawAssets[11] === 0 &&
    rawDebt[11] === 0;

  if (!isZeroStateLedger) {
    for (let i = 10; i >= 0; i--) {
      const nextMonthStat = monthStats[i + 1];
      // Use actual net surplus if transactions exist in (i + 1) and positive, otherwise baseline ~$1,650 monthly step
      const assetDelta =
        nextMonthStat.txCount > 0 && nextMonthStat.netSurplus !== 0
          ? Math.max(600, Math.min(4200, nextMonthStat.netSurplus))
          : 1650;
      const debtWave = i % 2 === 0 ? 85 : -65;

      rawAssets[i] = Number(Math.max(1000, rawAssets[i + 1] - assetDelta).toFixed(2));
      rawDebt[i] = Number(Math.max(250, rawDebt[i + 1] + debtWave).toFixed(2));
    }
  }

  // Second pass: linearly interpolate any 'Interpolated' gap months between surrounding 'Official Snapshot' anchors
  for (let i = 0; i < 12; i++) {
    if (origins[i] !== 'Interpolated') continue;

    let prevIdx = i - 1;
    while (prevIdx >= 0 && origins[prevIdx] !== 'Official Snapshot') {
      prevIdx--;
    }
    let nextIdx = i + 1;
    while (nextIdx < 12 && origins[nextIdx] !== 'Official Snapshot') {
      nextIdx++;
    }

    if (prevIdx >= 0 && nextIdx < 12 && nextIdx > prevIdx) {
      const ratio = (i - prevIdx) / (nextIdx - prevIdx);
      rawAssets[i] = Number(
        (rawAssets[prevIdx] + (rawAssets[nextIdx] - rawAssets[prevIdx]) * ratio).toFixed(2)
      );
      rawDebt[i] = Number(
        (rawDebt[prevIdx] + (rawDebt[nextIdx] - rawDebt[prevIdx]) * ratio).toFixed(2)
      );
    }
  }

  return TWELVE_MONTH_SCHEDULE.map((sched, i) => {
    const assets = Number(rawAssets[i].toFixed(2));
    const debt = Number(rawDebt[i].toFixed(2));
    const netWorth = Number((assets - debt).toFixed(2));
    return {
      yearMonth: sched.yearMonth,
      month: sched.month,
      assets,
      debt,
      netWorth,
      origin: origins[i],
      txCount: monthStats[i].txCount,
    };
  });
}

export const ALL_ASSET_CLASSES: AssetClass[] = [
  'U.S. Equities',
  'International',
  'Bonds/Treasuries',
  'Crypto/Digital Assets',
  'Cash',
];

export function inferAssetClassFromTicker(ticker: string, rawClass?: string): AssetClass {
  if (rawClass) {
    const norm = rawClass.trim().toLowerCase();
    if (norm.includes('international') || norm.includes('foreign') || norm.includes('intl')) {
      return 'International';
    }
    if (norm.includes('bond') || norm.includes('treasur') || norm.includes('fixed')) {
      return 'Bonds/Treasuries';
    }
    if (norm.includes('crypto') || norm.includes('digital') || norm.includes('bitcoin')) {
      return 'Crypto/Digital Assets';
    }
    if (norm === 'cash' || norm.includes('money market') || norm.includes('sweep')) {
      return 'Cash';
    }
    if (norm.includes('equit') || norm.includes('stock')) {
      return 'U.S. Equities';
    }
  }
  const t = ticker.trim().toUpperCase();
  if (['VXUS', 'IXUS', 'VEA', 'VWO', 'EFA'].includes(t)) return 'International';
  if (['SGOV', 'BND', 'TLT', 'AGG', 'BIL', 'SHV'].includes(t)) return 'Bonds/Treasuries';
  if (['BTC', 'ETH', 'SOL', 'IBIT', 'FBTC'].includes(t)) return 'Crypto/Digital Assets';
  if (['VMFXX', 'SPAXX', 'SWVXX', 'FDRXX', 'CASH', 'USD'].includes(t)) return 'Cash';
  return 'U.S. Equities';
}

/**
 * Deterministic Brokerage PDF/CSV Holding Extractor:
 * Parses brokerage CSV or statement lines (Fidelity, Vanguard, Schwab, Robinhood, Coinbase/Kraken)
 * with format: Ticker,Asset Name,Shares,Cost Basis,Current Price[,Asset Class]
 * or whitespace-delimited ticker rows.
 */
export function extractBrokerageHoldingsDeterministically(
  statementText: string,
  defaultAccountId = 'acc-invest-vanguard',
  defaultAccountName = 'Vanguard S&P 500 Index Brokerage'
): InvestmentHolding[] {
  const text = (statementText || '').trim();
  if (!text) return [];

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const holdings: InvestmentHolding[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^(ticker|symbol|holding|asset\s+name|date|beginning|ending|statement|account)/i.test(line)) {
      continue;
    }

    // Skip lines that begin with a date (those are transactions)
    const firstToken = line.split(/[,\s]+/)[0] || '';
    if (normalizeStatementDate(firstToken)) {
      continue;
    }

    if (line.includes(',')) {
      const parts = line
        .split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/)
        .map((p) => p.replace(/^"|"$/g, '').trim());

      if (parts.length >= 5) {
        const ticker = parts[0].toUpperCase();
        if (!/^[A-Z0-9.-]{1,8}$/.test(ticker)) continue;
        const name = parts[1] || ticker;
        const shares = parseFloat(parts[2].replace(/[$,\s]/g, ''));
        const costBasis = parseFloat(parts[3].replace(/[$,\s]/g, ''));
        const currentPrice = parseFloat(parts[4].replace(/[$,\s]/g, ''));
        if (
          !Number.isFinite(shares) ||
          !Number.isFinite(costBasis) ||
          !Number.isFinite(currentPrice) ||
          shares <= 0 ||
          currentPrice <= 0
        ) {
          continue;
        }
        const assetClass = inferAssetClassFromTicker(ticker, parts[5]);
        holdings.push({
          id: `hold-parsed-${ticker.toLowerCase()}-${i}`,
          ticker,
          name,
          accountId: defaultAccountId,
          accountName: defaultAccountName,
          shares: Number(shares.toFixed(4)),
          costBasis: Number(costBasis.toFixed(2)),
          currentPrice: Number(currentPrice.toFixed(2)),
          assetClass,
          dayChangePercent: assetClass === 'Cash' ? 0 : 0.85,
        });
      }
    }
  }

  return holdings;
}

/**
 * Computes Portfolio Summary KPIs, Asset Allocation Donut breakdown, and 12-Month Benchmark History
 * (Portfolio Value vs. Total Cost Basis vs. S&P 500 Benchmark).
 */
export function computePortfolioSummary(
  holdings: InvestmentHolding[],
  accounts: Account[] = []
): {
  totalPortfolioValue: number;
  totalCostBasis: number;
  totalGainLossDollar: number;
  totalGainLossPercent: number;
  todaysChangeDollar: number;
  todaysChangePercent: number;
  uninvestedCashBalance: number;
  investmentAccountTotal: number;
  allocationBreakdown: Array<{
    assetClass: AssetClass;
    value: number;
    sharePct: number;
  }>;
  benchmarkHistory: Array<{
    month: string;
    portfolioValue: number;
    costBasis: number;
    sp500Benchmark: number;
  }>;
} {
  let totalPortfolioValue = 0;
  let totalCostBasis = 0;
  let todaysChangeDollar = 0;
  let uninvestedCashBalance = 0;

  const classTotals: Record<AssetClass, number> = {
    'U.S. Equities': 0,
    International: 0,
    'Bonds/Treasuries': 0,
    'Crypto/Digital Assets': 0,
    Cash: 0,
  };

  for (const h of holdings) {
    const marketValue = Number((h.shares * h.currentPrice).toFixed(2));
    const basis = Number(h.costBasis.toFixed(2));
    const dayPct = typeof h.dayChangePercent === 'number' ? h.dayChangePercent : 0.65;
    const dayDelta = Number(((marketValue * dayPct) / 100).toFixed(2));

    totalPortfolioValue += marketValue;
    totalCostBasis += basis;
    todaysChangeDollar += dayDelta;
    classTotals[h.assetClass] = (classTotals[h.assetClass] || 0) + marketValue;

    if (h.assetClass === 'Cash') {
      uninvestedCashBalance += marketValue;
    }
  }

  totalPortfolioValue = Number(totalPortfolioValue.toFixed(2));
  totalCostBasis = Number(totalCostBasis.toFixed(2));
  todaysChangeDollar = Number(todaysChangeDollar.toFixed(2));
  uninvestedCashBalance = Number(uninvestedCashBalance.toFixed(2));

  const totalGainLossDollar = Number((totalPortfolioValue - totalCostBasis).toFixed(2));
  const totalGainLossPercent =
    totalCostBasis > 0 ? Number(((totalGainLossDollar / totalCostBasis) * 100).toFixed(2)) : 0;

  const priorValue = totalPortfolioValue - todaysChangeDollar;
  const todaysChangePercent =
    priorValue > 0 ? Number(((todaysChangeDollar / priorValue) * 100).toFixed(2)) : 0;

  const investmentAccountTotal = Number(
    accounts
      .filter((a) => a.type === 'investment')
      .reduce((sum, a) => sum + a.balance, 0)
      .toFixed(2)
  );

  const allocationBreakdown = ALL_ASSET_CLASSES.map((assetClass) => {
    const value = Number((classTotals[assetClass] || 0).toFixed(2));
    const sharePct =
      totalPortfolioValue > 0 ? Number(((value / totalPortfolioValue) * 100).toFixed(1)) : 0;
    return {
      assetClass,
      value,
      sharePct,
    };
  });

  // 12-Month Portfolio Value vs Cost Basis vs S&P 500 Benchmark curve anchored at Dec 26
  const isEmptyPortfolio =
    holdings.length === 0 && totalPortfolioValue === 0 && totalCostBasis === 0;
  const benchmarkHistory = TWELVE_MONTH_SCHEDULE.map((sched, idx) => {
    if (isEmptyPortfolio) {
      return {
        month: sched.month,
        portfolioValue: 0,
        costBasis: 0,
        sp500Benchmark: 0,
      };
    }
    const progress = (idx + 1) / 12;
    const baseCost = Number((totalCostBasis * (0.76 + 0.24 * progress)).toFixed(2));
    const seasonalWave = Math.sin(idx * 0.65) * 420;
    const portVal =
      idx === 11
        ? totalPortfolioValue
        : Number(
            (
              baseCost +
              totalGainLossDollar * Math.pow(progress, 1.18) +
              seasonalWave
            ).toFixed(2)
          );
    const sp500Val = Number(
      (baseCost * (1 + (totalGainLossPercent * 0.91 * progress) / 100)).toFixed(2)
    );
    return {
      month: sched.month,
      portfolioValue: Math.max(0, portVal),
      costBasis: Math.max(0, idx === 11 ? totalCostBasis : baseCost),
      sp500Benchmark: Math.max(0, sp500Val),
    };
  });

  return {
    totalPortfolioValue,
    totalCostBasis,
    totalGainLossDollar,
    totalGainLossPercent,
    todaysChangeDollar,
    todaysChangePercent,
    uninvestedCashBalance,
    investmentAccountTotal,
    allocationBreakdown,
    benchmarkHistory,
  };
}

/**
 * Brokerage Transfer Bridge:
 * Detects checking transactions containing VANGUARD, FIDELITY, SCHWAB, ROBINHOOD, or KRAKEN
 * as investment contributions and suggests crediting them to the linked brokerage balance.
 */
export function detectInvestmentTransferTransactions(
  transactions: Transaction[],
  accounts: Account[]
): InvestmentTransferSuggestion[] {
  const brokerageKeywords = [
    { keyword: 'VANGUARD', label: 'Vanguard' },
    { keyword: 'FIDELITY', label: 'Fidelity' },
    { keyword: 'SCHWAB', label: 'Charles Schwab' },
    { keyword: 'ROBINHOOD', label: 'Robinhood' },
    { keyword: 'KRAKEN', label: 'Kraken' },
    { keyword: 'COINBASE', label: 'Coinbase' },
  ];

  const primaryInvestmentAccount =
    accounts.find((a) => a.type === 'investment') || {
      id: 'acc-invest-vanguard',
      name: 'Vanguard S&P 500 Index Brokerage',
    };

  const suggestions: InvestmentTransferSuggestion[] = [];

  for (const tx of transactions) {
    const combined = `${tx.rawDescription || ''} ${tx.cleanMerchant || ''}`.toUpperCase();
    const matchedBroker = brokerageKeywords.find((b) => combined.includes(b.keyword));
    if (!matchedBroker) continue;

    suggestions.push({
      transactionId: tx.id,
      date: tx.date,
      rawDescription: tx.rawDescription,
      brokerageName: matchedBroker.label,
      amount: tx.amount,
      targetAccountId: primaryInvestmentAccount.id,
      targetAccountName: primaryInvestmentAccount.name,
    });
  }

  return suggestions;
}

const ACCOUNT_ID_ALIASES: Record<string, string[]> = {
  'acc-hysa-savings': ['acc-hysa-savings', 'acc-savings'],
  'acc-savings': ['acc-hysa-savings', 'acc-savings'],
  'acc-chase-checking': ['acc-chase-checking', 'acc-checking-chase'],
  'acc-checking-chase': ['acc-chase-checking', 'acc-checking-chase'],
  'acc-amex-gold': ['acc-amex-gold', 'acc-credit-amex'],
  'acc-credit-amex': ['acc-amex-gold', 'acc-credit-amex'],
  'acc-visa-sig': ['acc-visa-sig', 'acc-credit-visa'],
  'acc-credit-visa': ['acc-visa-sig', 'acc-credit-visa'],
};

/**
 * Resolves the live Account objects linked to a FinancialGoal, supporting both
 * `linkedAccountIds` and `linkedAccountId`, alias IDs across seeded and 12-month
 * stress-test datasets, and automatic binding for seeded Emergency Fund and Debt goals.
 */
export function resolveGoalLinkedAccounts(goal: FinancialGoal, accounts: Account[]): Account[] {
  const requestedIds = new Set<string>(
    Array.isArray(goal.linkedAccountIds) ? goal.linkedAccountIds : []
  );
  if (goal.linkedAccountId) {
    requestedIds.add(goal.linkedAccountId);
  }

  // Expand aliases so stress-test IDs ('acc-savings', 'acc-credit-amex', 'acc-credit-visa')
  // and seeded IDs ('acc-hysa-savings', 'acc-amex-gold', 'acc-visa-sig') always resolve.
  for (const id of Array.from(requestedIds)) {
    const aliases = ACCOUNT_ID_ALIASES[id];
    if (aliases) {
      aliases.forEach((alias) => requestedIds.add(alias));
    }
  }

  let matched = accounts.filter((a) => requestedIds.has(a.id));

  // If seeded Emergency Fund or Debt Payoff goal had empty or legacy unlinked IDs, bind to live accounts
  if (matched.length === 0) {
    const isDebtGoal =
      goal.categoryType === 'Pay Off Debt' ||
      goal.goalType === 'debt_payoff' ||
      goal.id === 'goal-crush-credit-debt';
    const isEmergencyGoal =
      goal.id === 'goal-emergency-fund' ||
      (goal.categoryType === 'Emergency Fund' && requestedIds.size > 0);

    if (isEmergencyGoal) {
      const hysa =
        accounts.find((a) => a.name.toLowerCase().includes('marcus') || a.subtype === 'savings') ||
        accounts.find((a) => a.type === 'cash');
      if (hysa) matched = [hysa];
    } else if (isDebtGoal) {
      matched = accounts.filter((a) => a.type === 'credit');
    }
  }

  return matched;
}

/**
 * Computes live progress for every FinancialGoal linked to live Cash, Credit, or Investment accounts.
 */
export function computeGoalProgressList(
  goals: FinancialGoal[],
  accounts: Account[],
  transactions: Transaction[] = []
): ComputedGoalProgress[] {
  const MONTH_NAMES = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];

  return goals.map((goal) => {
    const linkedAccounts = resolveGoalLinkedAccounts(goal, accounts);
    const linkedAccountNames = linkedAccounts.map((a) => a.name);
    const resolvedLinkedIds = linkedAccounts.map((a) => a.id);

    const isDebtPayoff =
      goal.categoryType === 'Pay Off Debt' ||
      goal.goalType === 'debt_payoff' ||
      goal.id === 'goal-crush-credit-debt';

    if (isDebtPayoff) {
      // For debt payoff goals, remaining debt is the sum of linked credit account balances
      const currentLiveDebt =
        linkedAccounts.length > 0
          ? Number(linkedAccounts.reduce((sum, a) => sum + Math.abs(a.balance), 0).toFixed(2))
          : Math.max(
              0,
              Number((goal.startingDebt ?? goal.startingDebtAmount ?? 3475.5).toFixed(2))
            );
      const rawBaseline = Number(
        (goal.startingDebt ?? goal.startingDebtAmount ?? 6000).toFixed(2)
      );
      const startingDebt =
        rawBaseline > currentLiveDebt
          ? rawBaseline
          : currentLiveDebt <= 6000
          ? 6000
          : Number((currentLiveDebt * 1.4).toFixed(2));
      const paidOffSoFar = Math.max(0, Number((startingDebt - currentLiveDebt).toFixed(2)));
      const percentComplete =
        startingDebt > 0
          ? Number(Math.min(100, ((startingDebt - currentLiveDebt) / startingDebt) * 100).toFixed(1))
          : currentLiveDebt === 0
          ? 100
          : 0;

      const monthsToZero =
        currentLiveDebt <= 0
          ? 0
          : goal.monthlyContribution > 0
          ? Math.ceil(currentLiveDebt / goal.monthlyContribution)
          : 12;

      const baseDate = new Date(2026, 11, 1); // Dec 2026
      baseDate.setMonth(baseDate.getMonth() + monthsToZero);
      const projectedCompletionDate =
        currentLiveDebt <= 0
          ? 'Completed'
          : `${MONTH_NAMES[baseDate.getMonth()]} ${baseDate.getFullYear()}`;

      return {
        goal: {
          ...goal,
          categoryType: 'Pay Off Debt',
          goalType: 'debt_payoff',
          startingDebt,
          startingDebtAmount: startingDebt,
          linkedAccountId: resolvedLinkedIds[0] || goal.linkedAccountId,
          linkedAccountIds:
            resolvedLinkedIds.length > 0 ? resolvedLinkedIds : goal.linkedAccountIds,
        },
        linkedAccountNames,
        currentAmount: paidOffSoFar,
        remainingAmount: currentLiveDebt,
        percentComplete,
        statusLabel:
          currentLiveDebt <= 0
            ? 'Completed'
            : monthsToZero <= 6
            ? 'On Track'
            : 'In Progress',
        projectedCompletionDate,
        monthsRemaining: monthsToZero,
      };
    }

    // Asset / Savings goal: if linked to accounts, live current amount equals sum of linked account balances
    const baseBalanceSum =
      linkedAccounts.length > 0
        ? Number(linkedAccounts.reduce((sum, a) => sum + a.balance, 0).toFixed(2))
        : Number((goal.savedAmountManual || 0).toFixed(2));

    let linkedTransfersCents = 0;
    let externalLinkedTransfersCents = 0;
    let linkedCount = 0;
    for (const tx of transactions) {
      if (tx.contributionTargetType !== 'goal' || tx.contributionTargetId !== goal.id) continue;
      linkedCount += 1;
      const txAcc = accounts.find((a) => a.id === tx.accountId);
      const dir =
        tx.contributionDirection ||
        resolveDefaultContributionDirection(txAcc, resolveTransactionKind(tx, accounts));
      const amtCents = Math.round((Number.isFinite(tx.amount) ? tx.amount : 0) * 100);
      const signedCents = dir === 'withdrawal' ? -amtCents : amtCents;
      linkedTransfersCents += signedCents;
      if (!resolvedLinkedIds.includes(tx.accountId)) {
        externalLinkedTransfersCents += signedCents;
      }
    }
    const linkedTransfersNet = Number((linkedTransfersCents / 100).toFixed(2));
    const includeTransfers =
      goal.includeLinkedTransfersInProgress !== undefined
        ? goal.includeLinkedTransfersInProgress
        : linkedCount > 0;
    const effectiveAddition = includeTransfers
      ? Number((externalLinkedTransfersCents / 100).toFixed(2))
      : 0;
    const liveBalanceSum = Math.max(
      0,
      Number((baseBalanceSum + effectiveAddition).toFixed(2))
    );

    const target = Math.max(1, goal.targetAmount);
    const remainingAmount = Math.max(0, Number((target - liveBalanceSum).toFixed(2)));
    const percentComplete = Number(Math.min(100, (liveBalanceSum / target) * 100).toFixed(1));

    const monthsRemaining =
      remainingAmount <= 0
        ? 0
        : goal.monthlyContribution > 0
        ? Math.ceil(remainingAmount / goal.monthlyContribution)
        : 12;

    const baseDate = new Date(2026, 11, 1); // Dec 2026
    baseDate.setMonth(baseDate.getMonth() + monthsRemaining);
    const projectedCompletionDate =
      remainingAmount <= 0
        ? 'Completed'
        : `${MONTH_NAMES[baseDate.getMonth()]} ${baseDate.getFullYear()}`;

    let statusLabel: 'On Track' | 'In Progress' | 'Completed' | 'Needs Attention' = 'On Track';
    if (percentComplete >= 100) {
      statusLabel = 'Completed';
    } else if (percentComplete >= 50 || monthsRemaining <= 12) {
      statusLabel = 'On Track';
    } else {
      statusLabel = 'In Progress';
    }

    return {
      goal: {
        ...goal,
        linkedAccountId: resolvedLinkedIds[0] || goal.linkedAccountId,
        linkedAccountIds:
          resolvedLinkedIds.length > 0 ? resolvedLinkedIds : goal.linkedAccountIds,
      },
      linkedAccountNames,
      currentAmount: liveBalanceSum,
      remainingAmount,
      percentComplete,
      statusLabel,
      projectedCompletionDate,
      monthsRemaining,
      linkedTransfersNet,
    };
  });
}

// ============================================================================
// STRIPE CHECKOUT ENTITLEMENT & 3-BANK MARGIN GUARDRAIL ENGINE
// ============================================================================

export const MAX_LIVE_BANK_INSTITUTIONS = 3;

export const DEFAULT_USER_ENTITLEMENT: UserEntitlement = {
  planTier: 'free',
  maxLiveBanks: 0,
};

export function buildEntitlementForTier(
  tier: PlanTier,
  overrides?: {
    stripeCustomerId?: string;
    stripeSubscriptionId?: string;
    updatedAt?: string;
  }
): UserEntitlement {
  const validTier: PlanTier =
    tier === 'live_sync_pass'
      ? 'live_sync_pass'
      : tier === 'classic_pro'
      ? 'classic_pro'
      : 'free';

  return {
    planTier: validTier,
    stripeCustomerId: overrides?.stripeCustomerId || undefined,
    stripeSubscriptionId:
      validTier === 'live_sync_pass' ? overrides?.stripeSubscriptionId || undefined : undefined,
    maxLiveBanks: validTier === 'live_sync_pass' ? MAX_LIVE_BANK_INSTITUTIONS : 0,
    updatedAt: overrides?.updatedAt || new Date().toISOString(),
  };
}

export function getPlanTierBadgeLabel(tier: PlanTier): 'Free Tier' | 'Classic Pro ✓' | 'Live Sync Pass ⚡' {
  if (tier === 'live_sync_pass') return 'Live Sync Pass ⚡';
  if (tier === 'classic_pro') return 'Classic Pro ✓';
  return 'Free Tier';
}

/**
 * Returns the distinct institution names of accounts connected via live bank feeds (Stripe Financial Connections or Plaid).
 * Sub-accounts at the same institution count as 1 institution toward the 3-institution limit.
 */
export function getConnectedLiveInstitutions(accounts: Account[]): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const acc of accounts) {
    if (acc.source === 'stripe' || acc.source === 'plaid') {
      const inst = (acc.institution || '').trim();
      const key = inst.toLowerCase();
      if (inst && !seen.has(key)) {
        seen.add(key);
        ordered.push(inst);
      }
    }
  }
  return ordered;
}

/**
 * Evaluates the 3-Bank Margin Guardrail for linking a bank institution:
 * - Free or Classic Pro ($4.99): requires upgrading to Live Sync Pass ($19.99/yr) for live bank sync.
 * - Live Sync Pass ($19.99/yr): allows up to 3 distinct institutions (unlimited sub-accounts at an already-connected institution).
 */
export function evaluateLiveBankMarginGuardrail(params: {
  entitlement: UserEntitlement;
  accounts: Account[];
  candidateInstitutionName?: string;
}): {
  hasLiveSyncEntitlement: boolean;
  usedInstitutionsCount: number;
  maxInstitutions: number;
  connectedInstitutions: string[];
  canConnectInstitution: boolean;
  reason?: 'upgrade_required' | 'max_institutions_reached';
  counterLabel: string;
} {
  const { entitlement, accounts, candidateInstitutionName } = params;
  const connectedInstitutions = getConnectedLiveInstitutions(accounts);
  const usedInstitutionsCount = connectedInstitutions.length;
  const hasLiveSyncEntitlement = entitlement.planTier === 'live_sync_pass';
  const maxInstitutions = hasLiveSyncEntitlement
    ? Math.min(MAX_LIVE_BANK_INSTITUTIONS, Math.max(1, entitlement.maxLiveBanks || MAX_LIVE_BANK_INSTITUTIONS))
    : 0;

  const counterLabel = `Live Bank Connections: ${Math.min(
    usedInstitutionsCount,
    MAX_LIVE_BANK_INSTITUTIONS
  )} of ${MAX_LIVE_BANK_INSTITUTIONS} Institutions Used`;

  if (!hasLiveSyncEntitlement) {
    return {
      hasLiveSyncEntitlement: false,
      usedInstitutionsCount,
      maxInstitutions: 0,
      connectedInstitutions,
      canConnectInstitution: false,
      reason: 'upgrade_required',
      counterLabel,
    };
  }

  const normalizedCandidate = (candidateInstitutionName || '').trim().toLowerCase();
  const isExistingInstitution =
    Boolean(normalizedCandidate) &&
    connectedInstitutions.some((inst) => inst.toLowerCase() === normalizedCandidate);

  if (usedInstitutionsCount >= maxInstitutions && !isExistingInstitution) {
    return {
      hasLiveSyncEntitlement: true,
      usedInstitutionsCount,
      maxInstitutions,
      connectedInstitutions,
      canConnectInstitution: false,
      reason: 'max_institutions_reached',
      counterLabel,
    };
  }

  return {
    hasLiveSyncEntitlement: true,
    usedInstitutionsCount,
    maxInstitutions,
    connectedInstitutions,
    canConnectInstitution: true,
    counterLabel,
  };
}

export const STRIPE_PAYMENT_LINKS = {
  classic_pro: 'https://buy.stripe.com/bJe9AU5Vb9Mz29qgHE7kc00',
  live_sync_pass: 'https://buy.stripe.com/bJefZi3N3cYL6pG8b87kc01',
} as const;

export type StripeCheckoutPlanInput =
  | 'classic_pro'
  | 'live_sync_pass'
  | 'pdf_drops'
  | 'one_time'
  | 'pro_annual'
  | '4.99'
  | '19.99';

export interface StripeCheckoutUserInput {
  id?: string | null;
  email?: string | null;
}

/**
 * Builds the live Stripe Payment Link URL for the selected GreenBar plan,
 * appending `client_reference_id` (logged-in Supabase user.id) and
 * `prefilled_email` (user.email) as URL query parameters when present.
 */
export function buildStripePaymentLinkUrl(
  plan: StripeCheckoutPlanInput,
  user?: StripeCheckoutUserInput | null
): string {
  const isAnnual =
    plan === 'live_sync_pass' || plan === 'pro_annual' || plan === '19.99';
  const baseUrl = isAnnual
    ? STRIPE_PAYMENT_LINKS.live_sync_pass
    : STRIPE_PAYMENT_LINKS.classic_pro;

  const url = new URL(baseUrl);
  const cleanUserId = user?.id?.trim();
  const cleanEmail = user?.email?.trim();

  if (cleanUserId) {
    url.searchParams.set('client_reference_id', cleanUserId);
  }
  if (cleanEmail) {
    url.searchParams.set('prefilled_email', cleanEmail);
  }

  return url.toString();
}

/**
 * Redirects the browser to the live Stripe Payment Link for the chosen plan
 * ($4.99 One-Time Unlimited PDF Drops or $19.99/yr GreenBar Pro Annual)
 * with `client_reference_id` and `prefilled_email` query parameters appended
 * via `window.location.href`.
 */
export function launchStripeCheckout(
  plan: StripeCheckoutPlanInput,
  user?: StripeCheckoutUserInput | null
): string {
  if (isMobileStoreApp()) {
    return '';
  }
  const checkoutUrl = buildStripePaymentLinkUrl(plan, user);
  if (typeof window !== 'undefined') {
    window.location.href = checkoutUrl;
  }
  return checkoutUrl;
}

/**
 * Formats Y-axis ticks and chart currency values cleanly so negative numbers
 * always place the minus sign before the dollar sign with comma separators
 * (e.g. `-$412`, `-$1,957`, `-$12k`) instead of `$-412`.
 */
export function formatTrendsAxisCurrency(
  value: number,
  compactLargeThousands = false
): string {
  const num = Number.isFinite(value) ? value : 0;
  const isNeg = num < 0;
  const abs = Math.abs(num);
  const sign = isNeg ? '-' : '';

  if (compactLargeThousands && abs >= 10000 && abs % 1000 === 0) {
    return `${sign}$${(abs / 1000).toLocaleString('en-US', {
      maximumFractionDigits: 0,
    })}k`;
  }

  return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
}

/**
 * Computes Equity and Monthly Net Cash Flow (tagged Rental Income minus tagged Property Expenses)
 * for a single real estate property in the given YYYY-MM month.
 */
export function computePropertyMonthlyMetrics(
  property: PropertyAsset,
  transactions: Transaction[],
  monthPrefix: string
): {
  marketValue: number;
  mortgageBalance: number;
  equity: number;
  monthlyRentalIncome: number;
  monthlyPropertyExpenses: number;
  monthlyNetCashFlow: number;
  taggedTransactionCount: number;
} {
  const marketValue = Number((Number.isFinite(property.estimatedValue) ? property.estimatedValue : 0).toFixed(2));
  const mortgageBalance = Number((Number.isFinite(property.mortgageBalance) ? property.mortgageBalance : 0).toFixed(2));
  const equity = Number((marketValue - mortgageBalance).toFixed(2));

  let monthlyRentalIncome = 0;
  let grossPropertyExpenses = 0;
  let propertyReimbursements = 0;
  let taggedTransactionCount = 0;

  for (const tx of transactions) {
    if (tx.propertyId !== property.id) continue;
    taggedTransactionCount++;
    if (!tx.date || getEffectiveBudgetMonth(tx) !== monthPrefix) continue;
    if (normalizeCategoryKey(tx.category) === 'transfer') continue;

    const isReimb = Boolean(tx.isReimbursement);
    if (tx.isSplit && tx.splits && tx.splits.length > 0) {
      for (const s of tx.splits) {
        if (normalizeCategoryKey(s.category) === 'transfer') continue;
        const amt = Number.isFinite(s.amount) ? s.amount : 0;
        if (isReimb) propertyReimbursements += amt;
        else if (tx.type === 'income') monthlyRentalIncome += amt;
        else grossPropertyExpenses += amt;
      }
    } else {
      const amt = Number.isFinite(tx.amount) ? tx.amount : 0;
      if (isReimb) propertyReimbursements += amt;
      else if (tx.type === 'income') monthlyRentalIncome += amt;
      else grossPropertyExpenses += amt;
    }
  }

  monthlyRentalIncome = Number(monthlyRentalIncome.toFixed(2));
  const monthlyPropertyExpenses = Math.max(
    0,
    Number((grossPropertyExpenses - propertyReimbursements).toFixed(2))
  );
  const monthlyNetCashFlow = Number((monthlyRentalIncome - monthlyPropertyExpenses).toFixed(2));

  return {
    marketValue,
    mortgageBalance,
    equity,
    monthlyRentalIncome,
    monthlyPropertyExpenses,
    monthlyNetCashFlow,
    taggedTransactionCount,
  };
}

/**
 * Returns default reminder window in days: 7 for annual, 3 for monthly/quarterly.
 */
export function getDefaultReminderDaysForCycle(cycle: SubscriptionBillingCycle): number {
  return cycle === 'annual' ? 7 : 3;
}

/**
 * Returns today's date in local YYYY-MM-DD format without UTC midnight drift.
 */
export function getLocalTodayIsoDate(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Advances an ISO YYYY-MM-DD renewal date by 1 month, 3 months, or 1 year,
 * clamping end-of-month days cleanly (e.g., Jan 31 + 1 month -> Feb 28/29).
 */
export function advanceRenewalDate(
  currentIsoDate: string,
  cycle: SubscriptionBillingCycle
): string {
  const clean = (currentIsoDate || '').slice(0, 10);
  const parts = clean.split('-').map((p) => parseInt(p, 10));
  const baseDate =
    parts.length === 3 && parts.every((n) => Number.isFinite(n))
      ? { year: parts[0], month: parts[1], day: parts[2] }
      : (() => {
          const today = getLocalTodayIsoDate();
          const [y, m, d] = today.split('-').map((p) => parseInt(p, 10));
          return { year: y, month: m, day: d };
        })();

  const monthsToAdd = cycle === 'annual' ? 12 : cycle === 'quarterly' ? 3 : 1;
  const zeroBasedTargetMonth = baseDate.month - 1 + monthsToAdd;
  const targetYear = baseDate.year + Math.floor(zeroBasedTargetMonth / 12);
  const targetMonthIndex = ((zeroBasedTargetMonth % 12) + 12) % 12; // 0..11
  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonthIndex + 1, 0)).getUTCDate();
  const targetDay = Math.min(baseDate.day, daysInTargetMonth);

  return `${targetYear}-${String(targetMonthIndex + 1).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
}

/**
 * Normalizes a merchant / subscription name for duplicate-safe matching.
 */
export function normalizeSubscriptionMerchantKey(name: string): string {
  return (name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Finds the active (or linked) MembershipSubscription corresponding to a Transaction.
 * Respects explicit `tx.isSubscription === false` opt-out.
 */
export function findMatchingSubscriptionForTransaction(
  tx: Transaction,
  subscriptions: MembershipSubscription[]
): MembershipSubscription | undefined {
  if (tx.isSubscription === false) return undefined;

  if (tx.subscriptionId) {
    const byId = subscriptions.find((s) => s.id === tx.subscriptionId);
    if (byId && (byId.status === 'active' || tx.isSubscription)) {
      return byId;
    }
  }

  const txKey = normalizeSubscriptionMerchantKey(tx.cleanMerchant);
  if (!txKey) return undefined;

  return subscriptions.find(
    (s) => s.status === 'active' && normalizeSubscriptionMerchantKey(s.name) === txKey
  );
}

/**
 * Upserts a MembershipSubscription from a transaction without creating duplicates.
 * Matches existing entry by `tx.subscriptionId` or normalized merchant name.
 */
export function upsertSubscriptionFromTransaction(args: {
  tx: Transaction;
  subscriptions: MembershipSubscription[];
  billingCycle?: SubscriptionBillingCycle;
  nextRenewalDate?: string;
}): {
  subscriptions: MembershipSubscription[];
  subscription: MembershipSubscription;
  created: boolean;
} {
  const { tx, subscriptions } = args;
  const txKey = normalizeSubscriptionMerchantKey(tx.cleanMerchant);
  const existingIdx = subscriptions.findIndex(
    (s) =>
      (tx.subscriptionId && s.id === tx.subscriptionId) ||
      (txKey && normalizeSubscriptionMerchantKey(s.name) === txKey)
  );

  const nowIso = new Date().toISOString();
  const cleanAmount = Number(
    (Number.isFinite(tx.amount) && tx.amount > 0 ? tx.amount : 0).toFixed(2)
  );

  if (existingIdx >= 0) {
    const existing = subscriptions[existingIdx];
    const resolvedCycle = args.billingCycle || existing.billingCycle || 'monthly';
    const resolvedNextDate =
      args.nextRenewalDate ||
      existing.nextRenewalDate ||
      advanceRenewalDate(tx.date, resolvedCycle);

    const updatedSub: MembershipSubscription = {
      ...existing,
      name: tx.cleanMerchant.trim() || existing.name,
      amount: cleanAmount > 0 ? cleanAmount : existing.amount,
      billingCycle: resolvedCycle,
      nextRenewalDate: resolvedNextDate,
      reminderDaysBefore:
        existing.reminderDaysBefore ?? getDefaultReminderDaysForCycle(resolvedCycle),
      autoRenew: true,
      status: 'active',
      category:
        tx.category && normalizeCategoryKey(tx.category) !== 'transfer'
          ? tx.category
          : existing.category || 'Subscriptions',
      updatedAt: nowIso,
    };
    const nextList = subscriptions.map((s, idx) => (idx === existingIdx ? updatedSub : s));
    return {
      subscriptions: nextList,
      subscription: updatedSub,
      created: false,
    };
  }

  const cycle: SubscriptionBillingCycle = args.billingCycle || 'monthly';
  const nextRenewal = args.nextRenewalDate || advanceRenewalDate(tx.date, cycle);
  const createdSub: MembershipSubscription = {
    id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: tx.cleanMerchant.trim() || 'Subscription',
    amount: cleanAmount,
    billingCycle: cycle,
    nextRenewalDate: nextRenewal,
    reminderDaysBefore: getDefaultReminderDaysForCycle(cycle),
    autoRenew: true,
    status: 'active',
    category:
      tx.category && normalizeCategoryKey(tx.category) !== 'transfer'
        ? tx.category
        : 'Subscriptions',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    subscriptions: [createdSub, ...subscriptions],
    subscription: createdSub,
    created: true,
  };
}

/**
 * Computes total Monthly Equivalent Subscription Cost for active subscriptions
 * (monthly * 1, quarterly / 3, annual / 12).
 */
export function computeMonthlyEquivalentSubscriptionCost(
  subscriptions: MembershipSubscription[]
): number {
  let total = 0;
  for (const sub of subscriptions) {
    if (sub.status !== 'active') continue;
    const amt = Number.isFinite(sub.amount) ? sub.amount : 0;
    if (sub.billingCycle === 'annual') {
      total += amt / 12;
    } else if (sub.billingCycle === 'quarterly') {
      total += amt / 3;
    } else {
      total += amt;
    }
  }
  return Number(total.toFixed(2));
}

export interface UpcomingRenewalAlert {
  subscription: MembershipSubscription;
  daysUntilRenewal: number;
  isOverdue: boolean;
}

/**
 * Surfaces active subscriptions whose nextRenewalDate is within their reminderDaysBefore
 * window (or overdue relative to referenceDateIso).
 */
export function getUpcomingRenewalAlerts(
  subscriptions: MembershipSubscription[],
  referenceDateIso: string = getLocalTodayIsoDate()
): UpcomingRenewalAlert[] {
  const refMs = Date.parse(`${referenceDateIso.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(refMs)) return [];

  const alerts: UpcomingRenewalAlert[] = [];
  for (const sub of subscriptions) {
    if (sub.status !== 'active') continue;
    const renewMs = Date.parse(`${(sub.nextRenewalDate || '').slice(0, 10)}T00:00:00Z`);
    if (!Number.isFinite(renewMs)) continue;

    const daysUntilRenewal = Math.round((renewMs - refMs) / (1000 * 60 * 60 * 24));
    const windowDays = Math.max(0, Number.isFinite(sub.reminderDaysBefore) ? sub.reminderDaysBefore : 3);
    if (daysUntilRenewal <= windowDays) {
      alerts.push({
        subscription: sub,
        daysUntilRenewal,
        isOverdue: daysUntilRenewal < 0,
      });
    }
  }

  return alerts.sort((a, b) => a.daysUntilRenewal - b.daysUntilRenewal);
}

function escapeIcsText(value: string): string {
  return (value || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/**
 * Generates a valid RFC 5545 .ics calendar reminder file client-side with a VALARM alert.
 */
export function generateSubscriptionIcsContent(sub: MembershipSubscription): string {
  const cleanDate = (sub.nextRenewalDate || getLocalTodayIsoDate()).slice(0, 10);
  const dtStart = cleanDate.replace(/-/g, '');
  const startMs = Date.parse(`${cleanDate}T00:00:00Z`);
  const endDate = Number.isFinite(startMs)
    ? new Date(startMs + 24 * 60 * 60 * 1000).toISOString().slice(0, 10).replace(/-/g, '')
    : dtStart;

  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const amountText = `$${(Number.isFinite(sub.amount) ? sub.amount : 0).toFixed(2)}`;
  const reminderDays = Math.max(0, Math.round(sub.reminderDaysBefore ?? 3));
  const trigger = reminderDays > 0 ? `-P${reminderDays}D` : '-PT0M';
  const cycleLabel =
    sub.billingCycle === 'annual'
      ? 'Annual'
      : sub.billingCycle === 'quarterly'
        ? 'Quarterly'
        : 'Monthly';

  const summary = escapeIcsText(`Renewal: ${sub.name} (${amountText})`);
  const description = escapeIcsText(
    `${cycleLabel} subscription renewal for ${sub.name} (${amountText}). Auto-Renew: ${
      sub.autoRenew ? 'On' : 'Off'
    }.${sub.notes ? ` Notes: ${sub.notes}` : ''}`
  );
  const alarmDesc = escapeIcsText(`Reminder: ${sub.name} renews for ${amountText}`);
  const safeUid = (sub.id || 'sub').replace(/[^a-zA-Z0-9_-]/g, '');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//GreenBar//Subscription Renewal Reminder//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:greenbar-sub-${safeUid}-${dtStart}@greenbar.app`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;VALUE=DATE:${dtStart}`,
    `DTEND;VALUE=DATE:${endDate}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${alarmDesc}`,
    `TRIGGER:${trigger}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}

/**
 * Formats an ISO "YYYY-MM-DD" date string using local numeric (year, month - 1, day)
 * components so US timezones never shift the date by -1 day via UTC parsing.
 */
export function formatTransactionDateGroupLabel(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!match) return isoDate;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const localDt = new Date(year, monthIdx, day);
  return localDt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Returns the signed balance contribution of a transaction on its linked Account:
 * - Cash/Investment accounts: income +amount, expense -amount
 * - Credit card accounts (balance = debt owed): expense +amount, income/refund -amount
 */
export function getSignedAccountBalanceEffect(
  tx: Pick<Transaction, 'type' | 'amount'>,
  accountType: Account['type']
): number {
  const amt = Number.isFinite(tx.amount) ? tx.amount : 0;
  if (accountType === 'credit') {
    return tx.type === 'expense' ? amt : -amt;
  }
  return tx.type === 'income' ? amt : -amt;
}

/**
 * Adjusts account balances when an existing transaction is edited (amount, type, or accountId).
 * Returns the original `accounts` array reference if none of those fields changed.
 */
export function applyAccountBalanceForTransactionUpdate(
  accounts: Account[],
  previousTx: Pick<Transaction, 'accountId' | 'type' | 'amount'>,
  nextTx: Pick<Transaction, 'accountId' | 'type' | 'amount'>
): Account[] {
  const prevAmt = Number.isFinite(previousTx.amount) ? previousTx.amount : 0;
  const nextAmt = Number.isFinite(nextTx.amount) ? nextTx.amount : 0;
  if (
    previousTx.accountId === nextTx.accountId &&
    previousTx.type === nextTx.type &&
    Math.abs(prevAmt - nextAmt) < 0.001
  ) {
    return accounts;
  }

  return accounts.map((acc) => {
    let delta = 0;
    if (acc.id === previousTx.accountId) {
      delta -= getSignedAccountBalanceEffect(previousTx, acc.type);
    }
    if (acc.id === nextTx.accountId) {
      delta += getSignedAccountBalanceEffect(nextTx, acc.type);
    }
    if (Math.abs(delta) < 0.0001) return acc;
    return {
      ...acc,
      balance: Number((acc.balance + delta).toFixed(2)),
    };
  });
}

/**
 * Reverts a deleted transaction's signed balance effect from its linked Account.
 */
export function revertAccountBalanceForDeletedTransaction(
  accounts: Account[],
  deletedTx: Pick<Transaction, 'accountId' | 'type' | 'amount'>
): Account[] {
  return accounts.map((acc) => {
    if (acc.id !== deletedTx.accountId) return acc;
    const effect = getSignedAccountBalanceEffect(deletedTx, acc.type);
    return {
      ...acc,
      balance: Number((acc.balance - effect).toFixed(2)),
    };
  });
}

/**
 * Applies a newly added manual transaction's signed balance effect to its linked Account.
 */
export function applyAccountBalanceForAddedTransaction(
  accounts: Account[],
  addedTx: Pick<Transaction, 'accountId' | 'type' | 'amount'>
): Account[] {
  return accounts.map((acc) => {
    if (acc.id !== addedTx.accountId) return acc;
    const effect = getSignedAccountBalanceEffect(addedTx, acc.type);
    return {
      ...acc,
      balance: Number((acc.balance + effect).toFixed(2)),
    };
  });
}

/**
 * Removes any canonical (`idA:idB`) or legacy (`idA::idB`) dismissed duplicate pair keys
 * referencing a deleted transaction ID.
 */
export function removeTransactionReferencesFromDismissedPairs(
  dismissedPairs: string[],
  deletedTxId: string
): string[] {
  if (!deletedTxId) return dismissedPairs;
  return dismissedPairs.filter((pairKey) => {
    const parts = pairKey.includes('::') ? pairKey.split('::') : pairKey.split(':');
    return !parts.includes(deletedTxId);
  });
}

/**
 * Computes monthly Transactions tab summary strip totals:
 * - Transfers are neutral to Inflow/Outflow
 * - Reimbursements (`isReimbursement: true`) reduce Outflow rather than inflating earned Inflow.
 */
export function computeTransactionsMonthlySummary(transactions: Transaction[]): {
  count: number;
  totalInflow: number;
  grossOutflow: number;
  reimbursements: number;
  totalOutflow: number;
  netChange: number;
} {
  let totalInflow = 0;
  let grossOutflow = 0;
  let reimbursements = 0;

  for (const tx of transactions) {
    if (isTransactionNeutralTransferOrPayment(tx)) continue;
    const amt = Number.isFinite(tx.amount) ? tx.amount : 0;
    const kind = resolveTransactionKind(tx);
    if (kind === 'refund' || tx.isReimbursement) {
      reimbursements += amt;
    } else if (kind === 'income') {
      totalInflow += amt;
    } else {
      grossOutflow += amt;
    }
  }

  const cleanInflow = Number(totalInflow.toFixed(2));
  const cleanGrossOutflow = Number(grossOutflow.toFixed(2));
  const cleanReimbursements = Number(reimbursements.toFixed(2));
  const totalOutflow = Math.max(0, Number((cleanGrossOutflow - cleanReimbursements).toFixed(2)));
  const netChange = Number((cleanInflow - totalOutflow).toFixed(2));

  return {
    count: transactions.length,
    totalInflow: cleanInflow,
    grossOutflow: cleanGrossOutflow,
    reimbursements: cleanReimbursements,
    totalOutflow,
    netChange,
  };
}

/**
 * Atomically renames a budget category (with case-insensitive duplicate validation)
 * and cascades the rename across transactions (including split items), merchant rules,
 * and subscriptions so historical & current spend stays attached.
 */
export function renameBudgetCategoryCascade(params: {
  budgets: BudgetCategory[];
  transactions: Transaction[];
  rules: MerchantRule[];
  subscriptions: MembershipSubscription[];
  budgetId: string;
  nextCategory: string;
  nextMonthlyLimit: number;
  rolloverEnabled: boolean;
  negativeRolloverEnabled: boolean;
  nextGroup?: string;
}): {
  ok: boolean;
  error?: string;
  oldCategory?: string;
  renameEntry?: { oldKey: string; nextCategory: string };
  budgets: BudgetCategory[];
  transactions: Transaction[];
  rules: MerchantRule[];
  subscriptions: MembershipSubscription[];
} {
  const target = params.budgets.find((b) => b.id === params.budgetId);
  if (!target) {
    return {
      ok: false,
      error: 'Budget category not found.',
      budgets: params.budgets,
      transactions: params.transactions,
      rules: params.rules,
      subscriptions: params.subscriptions,
    };
  }

  const trimmedName = params.nextCategory.trim();
  if (!trimmedName) {
    return {
      ok: false,
      error: 'Category name cannot be empty.',
      budgets: params.budgets,
      transactions: params.transactions,
      rules: params.rules,
      subscriptions: params.subscriptions,
    };
  }

  const nextNorm = normalizeCategoryKey(trimmedName);
  const oldNorm = normalizeCategoryKey(target.category);
  const hasDuplicate = params.budgets.some(
    (b) => b.id !== params.budgetId && normalizeCategoryKey(b.category) === nextNorm
  );
  if (hasDuplicate) {
    return {
      ok: false,
      error: `A budget category named "${trimmedName}" already exists.`,
      budgets: params.budgets,
      transactions: params.transactions,
      rules: params.rules,
      subscriptions: params.subscriptions,
    };
  }

  const cleanLimit =
    Number.isFinite(params.nextMonthlyLimit) && params.nextMonthlyLimit >= 0
      ? Number(params.nextMonthlyLimit.toFixed(2))
      : target.monthlyLimit;
  const trimmedGroup = params.nextGroup?.trim();
  const oldMeta = getBudgetCategoryMeta(target.category, target.group, target.icon, target.kind);
  const nextKind: 'income' | 'expense' = trimmedGroup
    ? normalizeCategoryKey(trimmedGroup) === 'income'
      ? 'income'
      : 'expense'
    : target.kind || oldMeta.kind;

  const updatedBudgets = params.budgets.map((b) =>
    b.id === params.budgetId
      ? {
          ...b,
          category: trimmedName,
          monthlyLimit: cleanLimit,
          rolloverEnabled: params.rolloverEnabled,
          negativeRolloverEnabled: params.negativeRolloverEnabled,
          allowNegativeRollover: params.negativeRolloverEnabled,
          icon: b.icon || oldMeta.icon,
          kind: nextKind,
          group: trimmedGroup || b.group || oldMeta.group,
        }
      : b
  );

  const nameChanged = target.category !== trimmedName;
  if (!nameChanged) {
    return {
      ok: true,
      oldCategory: target.category,
      budgets: updatedBudgets,
      transactions: params.transactions,
      rules: params.rules,
      subscriptions: params.subscriptions,
    };
  }

  const matchesOld = (cat: string | undefined) => normalizeCategoryKey(cat || '') === oldNorm;

  const updatedTransactions = params.transactions.map((tx) => {
    const nextSplits =
      tx.isSplit && tx.splits
        ? tx.splits.map((s) => (matchesOld(s.category) ? { ...s, category: trimmedName } : s))
        : tx.splits;
    const splitSummaryChanged =
      tx.isSplit &&
      nextSplits &&
      nextSplits.length > 0 &&
      (matchesOld(tx.category) || nextSplits.some((s, i) => s.category !== tx.splits?.[i]?.category));

    if (!matchesOld(tx.category) && !splitSummaryChanged) {
      return tx;
    }

    return {
      ...tx,
      category: splitSummaryChanged && nextSplits && nextSplits.length >= 2
        ? `${nextSplits[0].category} + ${nextSplits.length - 1} split`
        : matchesOld(tx.category)
        ? trimmedName
        : tx.category,
      splits: nextSplits,
    };
  });

  const updatedRules = params.rules.map((r) =>
    matchesOld(r.category) ? { ...r, category: trimmedName } : r
  );

  const updatedSubscriptions = params.subscriptions.map((s) =>
    matchesOld(s.category) ? { ...s, category: trimmedName } : s
  );

  return {
    ok: true,
    oldCategory: target.category,
    renameEntry: { oldKey: oldNorm, nextCategory: trimmedName },
    budgets: updatedBudgets,
    transactions: updatedTransactions,
    rules: updatedRules,
    subscriptions: updatedSubscriptions,
  };
}

/**
 * Removes or hides a budget category.
 * - When `transactionAction` is `'keep'`, removes the category from active budgets while keeping
 *   all historical transactions tagged with the old category intact.
 * - When `transactionAction` is `'reassign'` (default), safely reassigns affected transactions
 *   (including splits), merchant rules, and subscriptions to `reassignToCategory` (defaults to `"Uncategorized"`).
 * Never deletes user transactions.
 */
export function deleteBudgetCategoryCascade(params: {
  budgets: BudgetCategory[];
  transactions: Transaction[];
  rules: MerchantRule[];
  subscriptions: MembershipSubscription[];
  budgetId: string;
  reassignToCategory?: string;
  transactionAction?: 'keep' | 'reassign';
}): {
  deletedBudget?: BudgetCategory;
  matchedCount: number;
  reassignedCount: number;
  reassignToCategory: string;
  transactionAction: 'keep' | 'reassign';
  hiddenCategoryKey?: string;
  budgets: BudgetCategory[];
  transactions: Transaction[];
  rules: MerchantRule[];
  subscriptions: MembershipSubscription[];
} {
  const target = params.budgets.find((b) => b.id === params.budgetId);
  const action: 'keep' | 'reassign' = params.transactionAction === 'keep' ? 'keep' : 'reassign';
  const replacement = (params.reassignToCategory || '').trim() || 'Uncategorized';
  if (!target) {
    return {
      matchedCount: 0,
      reassignedCount: 0,
      reassignToCategory: replacement,
      transactionAction: action,
      budgets: params.budgets,
      transactions: params.transactions,
      rules: params.rules,
      subscriptions: params.subscriptions,
    };
  }

  const oldNorm = normalizeCategoryKey(target.category);
  const matchesOld = (cat: string | undefined) => normalizeCategoryKey(cat || '') === oldNorm;
  const updatedBudgets = params.budgets.filter((b) => b.id !== params.budgetId);

  let matchedCount = 0;
  for (const tx of params.transactions) {
    const splitMatch = Boolean(tx.isSplit && tx.splits?.some((s) => matchesOld(s.category)));
    if (matchesOld(tx.category) || splitMatch) {
      matchedCount++;
    }
  }

  if (action === 'keep') {
    return {
      deletedBudget: target,
      matchedCount,
      reassignedCount: 0,
      reassignToCategory: target.category,
      transactionAction: 'keep',
      hiddenCategoryKey: oldNorm,
      budgets: updatedBudgets,
      transactions: params.transactions,
      rules: params.rules,
      subscriptions: params.subscriptions,
    };
  }

  let reassignedCount = 0;

  const updatedTransactions = params.transactions.map((tx) => {
    const nextSplits =
      tx.isSplit && tx.splits
        ? tx.splits.map((s) => (matchesOld(s.category) ? { ...s, category: replacement } : s))
        : tx.splits;
    const splitTouched =
      tx.isSplit &&
      nextSplits &&
      nextSplits.length > 0 &&
      nextSplits.some((s, i) => s.category !== tx.splits?.[i]?.category);

    if (!matchesOld(tx.category) && !splitTouched) {
      return tx;
    }

    reassignedCount++;
    return {
      ...tx,
      category: splitTouched && nextSplits && nextSplits.length >= 2
        ? `${nextSplits[0].category} + ${nextSplits.length - 1} split`
        : matchesOld(tx.category)
        ? replacement
        : tx.category,
      splits: nextSplits,
    };
  });

  const updatedRules = params.rules.map((r) =>
    matchesOld(r.category) ? { ...r, category: replacement } : r
  );

  const updatedSubscriptions = params.subscriptions.map((s) =>
    matchesOld(s.category) ? { ...s, category: replacement } : s
  );

  return {
    deletedBudget: target,
    matchedCount,
    reassignedCount,
    reassignToCategory: replacement,
    transactionAction: 'reassign',
    hiddenCategoryKey: oldNorm,
    budgets: updatedBudgets,
    transactions: updatedTransactions,
    rules: updatedRules,
    subscriptions: updatedSubscriptions,
  };
}

/**
 * Returns true if the category belongs to GreenBar's built-in defaults or pre-installed catalog.
 */
export function isBuiltinBudgetCategory(categoryName: string): boolean {
  const norm = normalizeCategoryKey(categoryName);
  if (!norm) return false;
  return ALL_STANDARD_CATEGORY_NAMES.some((c) => normalizeCategoryKey(c) === norm);
}

/**
 * Applies saved `hiddenBudgetCategories` and `renamedBudgetCategories` preferences to a budget list
 * so explicitly removed or renamed built-in categories (e.g., "Rent") never reappear on reload or cloud sync.
 */
export function reconcileBudgetsWithPreferences(
  budgets: BudgetCategory[],
  hiddenCategories: string[] = [],
  renamedCategories: Record<string, string> = {}
): BudgetCategory[] {
  const hiddenSet = new Set(hiddenCategories.map((c) => normalizeCategoryKey(c)).filter(Boolean));
  const renameMap = new Map<string, string>();
  for (const [oldK, nextName] of Object.entries(renamedCategories || {})) {
    const cleanOld = normalizeCategoryKey(oldK);
    const cleanNext = (nextName || '').trim();
    if (cleanOld && cleanNext) {
      renameMap.set(cleanOld, cleanNext);
    }
  }

  const seenKeys = new Set<string>();
  const out: BudgetCategory[] = [];
  for (const raw of budgets) {
    const normCat = normalizeCategoryKey(raw.category);
    if (!normCat || hiddenSet.has(normCat)) continue;

    let finalCategory = raw.category;
    const mappedName = renameMap.get(normCat);
    if (mappedName && !hiddenSet.has(normalizeCategoryKey(mappedName))) {
      finalCategory = mappedName;
    }

    const finalNorm = normalizeCategoryKey(finalCategory);
    if (seenKeys.has(finalNorm) || hiddenSet.has(finalNorm)) continue;
    seenKeys.add(finalNorm);
    out.push(
      finalCategory === raw.category
        ? normalizeBudgetCategory(raw)
        : normalizeBudgetCategory({ ...raw, category: finalCategory })
    );
  }
  return out;
}

/**
 * Builds the active selectable category list for dropdowns, excluding removed/hidden default categories
 * and stale renamed source keys while preserving all active budget categories.
 */
export function getActiveSelectableCategories(
  budgets: BudgetCategory[],
  hiddenCategories: string[] = [],
  renamedCategories: Record<string, string> = {}
): string[] {
  const hiddenSet = new Set(hiddenCategories.map((c) => normalizeCategoryKey(c)).filter(Boolean));
  const renamedOldKeys = new Set(
    Object.keys(renamedCategories || {}).map((k) => normalizeCategoryKey(k)).filter(Boolean)
  );
  const activeBudgetKeys = new Set(budgets.map((b) => normalizeCategoryKey(b.category)));

  const result: string[] = [];
  const addedKeys = new Set<string>();

  const tryAdd = (name: string) => {
    const trimmed = (name || '').trim();
    const key = normalizeCategoryKey(trimmed);
    if (!key || addedKeys.has(key)) return;
    addedKeys.add(key);
    result.push(trimmed);
  };

  for (const b of budgets) {
    const key = normalizeCategoryKey(b.category);
    if (!hiddenSet.has(key)) {
      tryAdd(b.category);
    }
  }

  for (const std of ALL_STANDARD_CATEGORY_NAMES) {
    const key = normalizeCategoryKey(std);
    if (hiddenSet.has(key)) continue;
    if (renamedOldKeys.has(key) && !activeBudgetKeys.has(key)) continue;
    tryAdd(std);
  }

  return result;
}

export interface CreditCardImportDetectionHint {
  isCreditCard: boolean;
  isInvestment: boolean;
  isSavings: boolean;
  suggestedInstitutionId?: string;
  suggestedInstitutionName: string;
  suggestedAccountType: Account['type'];
  suggestedSubtype: Account['subtype'];
  suggestedAccountName: string;
  detectedLast4: string;
}

const CREDIT_CARD_KEYWORDS_RE =
  /\b(amex|american express|chase\s*(?:sapphire|freedom|ink|slate|united|southwest)?|capital\s*one|venture|quicksilver|savor|citi|citibank|double cash|custom cash|discover|apple card|synchrony|barclays|barclaycard|credit\s*card|card\s*member|cardmember|visa|mastercard)\b/i;

/**
 * Inspects uploaded filename, raw statement CSV/PDF text, and metadata to suggest
 * the destination institution, Account Type (Credit Card vs Checking/Savings vs Investment),
 * clean account name, and real last-4 digits (never calendar years).
 */
export function detectCreditCardImportHint(params: {
  fileName?: string;
  rawText?: string;
  accountNumber?: string;
  hasHoldings?: boolean;
  isCreditCardParsed?: boolean;
}): CreditCardImportDetectionHint {
  const fileName = params.fileName || '';
  const rawSample = (params.rawText || '').slice(0, 2500);
  const accountNum = params.accountNumber || '';

  const matchedInstId = matchInstitutionFromText(fileName, accountNum, rawSample);
  const matchedInst = matchedInstId ? INSTITUTIONS[matchedInstId] : undefined;

  // CSV headers specific to credit cards (Amex "Card Member", Chase "Type" containing Sale/Return, etc.)
  const firstLine = (params.rawText || '').split(/\r?\n/)[0] || '';
  const hasCreditCsvSignals =
    /\b(card\s*member|cardmember|extended details|appears on your statement)\b/i.test(rawSample) ||
    (/\btype\b/i.test(firstLine) && /\b(sale|return|adjustment|purchase)\b/i.test(rawSample));

  const isInvestment = Boolean(
    params.hasHoldings ||
      matchedInst?.defaultAccountType === 'investment' ||
      /\b(brokerage|roth\s*ira|401\s*\(?k\)?|holdings|ticker|shares)\b/i.test(
        `${fileName} ${accountNum}`
      )
  );

  const isCreditCard =
    !isInvestment &&
    Boolean(
      params.isCreditCardParsed ||
        hasCreditCsvSignals ||
        matchedInst?.defaultAccountType === 'credit' ||
        CREDIT_CARD_KEYWORDS_RE.test(`${fileName} ${accountNum}`) ||
        /\b(credit card|card\s*statement|cardmember|minimum payment due|credit limit)\b/i.test(
          rawSample
        )
    );

  const isSavings =
    !isInvestment &&
    !isCreditCard &&
    Boolean(
      matchedInst?.defaultSubtype === 'savings' ||
        /\b(savings|hysa|high[- ]yield|money market)\b/i.test(`${fileName} ${accountNum}`)
    );

  const suggestedAccountType: Account['type'] = isInvestment
    ? 'investment'
    : isCreditCard
      ? 'credit'
      : 'cash';

  const suggestedSubtype: Account['subtype'] = isInvestment
    ? 'brokerage'
    : isCreditCard
      ? 'credit_card'
      : isSavings
        ? 'savings'
        : 'checking';

  const detectedLast4 = extractAccountLast4(accountNum, fileName);
  const hasRealMask = detectedLast4 !== '0000' && /^\d{4}$/.test(detectedLast4);

  const suggestedInstitutionId =
    matchedInstId ||
    (suggestedAccountType === 'investment'
      ? 'generic_investment'
      : suggestedAccountType === 'credit'
        ? 'generic_credit'
        : isSavings
          ? 'generic_savings'
          : 'generic_checking');

  const suggestedInstitutionName =
    matchedInst?.name || 'Imported Statement';

  const typeSuffix = isInvestment
    ? 'Brokerage'
    : isCreditCard
      ? 'Credit Card'
      : isSavings
        ? 'Savings'
        : 'Checking';

  const baseTitle =
    matchedInst && matchedInst.category !== 'generic'
      ? `${matchedInst.shortName} ${typeSuffix}`
      : `Imported ${typeSuffix}`;

  const suggestedAccountName = hasRealMask ? `${baseTitle} ••${detectedLast4}` : baseTitle;

  return {
    isCreditCard,
    isInvestment,
    isSavings,
    suggestedInstitutionId,
    suggestedInstitutionName,
    suggestedAccountType,
    suggestedSubtype,
    suggestedAccountName,
    detectedLast4: hasRealMask ? detectedLast4 : '',
  };
}

function normalizeAccountMatchToken(value: string): string {
  return (value || '')
    .toLowerCase()
    .replace(/[•*x#]+/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Prevents spawning duplicate accounts during import by matching an existing account
 * with the same normalized name + type (and mask if a real mask is present), or matching
 * institutionId + type + real last-4 mask.
 */
export function findMatchingExistingAccount(
  accounts: Account[],
  candidate: {
    name: string;
    type: Account['type'];
    mask?: string;
    institutionId?: string;
    importFingerprints?: string[];
  }
): Account | undefined {
  const candidateFps = new Set(
    (candidate.importFingerprints || []).map((f) => f.trim().toLowerCase()).filter(Boolean)
  );
  if (candidateFps.size > 0) {
    const fpMatch = accounts.find((acc) => {
      if (acc.type !== candidate.type) return false;
      const existingFps = acc.importFingerprints || [];
      return existingFps.some((fp) => candidateFps.has(fp.trim().toLowerCase()));
    });
    if (fpMatch) return fpMatch;
  }

  const normName = normalizeAccountMatchToken(candidate.name);
  const cleanMask = (candidate.mask || '').replace(/\D/g, '').slice(-4);
  const hasRealMask = cleanMask.length === 4 && cleanMask !== '0000';

  return accounts.find((acc) => {
    if (acc.type !== candidate.type) return false;
    const accNormName = normalizeAccountMatchToken(acc.name);
    const accMask = (acc.mask || '').replace(/\D/g, '').slice(-4);

    if (normName && accNormName === normName) {
      if (!hasRealMask || !accMask || accMask === '0000' || accMask === cleanMask) {
        return true;
      }
    }

    if (hasRealMask && accMask === cleanMask) {
      const accInstId = resolveInstitutionIdForAccount(acc);
      if (
        candidate.institutionId &&
        accInstId === candidate.institutionId &&
        !candidate.institutionId.startsWith('generic_')
      ) {
        return true;
      }
    }

    return false;
  });
}

/**
 * Atomically deletes an account and optionally deletes all linked transactions, holdings,
 * and cleans up batch records & dismissed duplicate references.
 */
export function deleteAccountWithOptions(params: {
  accounts: Account[];
  transactions: Transaction[];
  holdings: InvestmentHolding[];
  importBatches: ImportBatchRecord[];
  dismissedDuplicatePairs: string[];
  accountId: string;
  deleteLinkedTransactions: boolean;
}): {
  accounts: Account[];
  transactions: Transaction[];
  holdings: InvestmentHolding[];
  importBatches: ImportBatchRecord[];
  dismissedDuplicatePairs: string[];
  removedTransactionCount: number;
} {
  const {
    accounts,
    transactions,
    holdings,
    importBatches,
    dismissedDuplicatePairs,
    accountId,
    deleteLinkedTransactions,
  } = params;

  const nextAccounts = accounts.filter((a) => a.id !== accountId);
  const nextHoldings = holdings.filter((h) => h.accountId !== accountId);

  if (!deleteLinkedTransactions) {
    return {
      accounts: nextAccounts,
      transactions,
      holdings: nextHoldings,
      importBatches,
      dismissedDuplicatePairs,
      removedTransactionCount: 0,
    };
  }

  const removedIds = new Set<string>();
  const nextTransactions = transactions.filter((tx) => {
    if (tx.accountId === accountId) {
      removedIds.add(tx.id);
      return false;
    }
    return true;
  });

  let nextDismissed = dismissedDuplicatePairs;
  for (const id of removedIds) {
    nextDismissed = removeTransactionReferencesFromDismissedPairs(nextDismissed, id);
  }

  const nextBatches = importBatches.filter((b) => b.accountId !== accountId);

  return {
    accounts: nextAccounts,
    transactions: nextTransactions,
    holdings: nextHoldings,
    importBatches: nextBatches,
    dismissedDuplicatePairs: nextDismissed,
    removedTransactionCount: removedIds.size,
  };
}

/**
 * Deletes every transaction created by a specific `importBatchId`, reverts account balances,
 * updates `importBatches`, and optionally deletes the linked account if it now has 0 transactions.
 */
export function deleteImportBatchFromState(params: {
  accounts: Account[];
  transactions: Transaction[];
  importBatches: ImportBatchRecord[];
  dismissedDuplicatePairs: string[];
  batchId: string;
  removeEmptyAccount?: boolean;
}): {
  accounts: Account[];
  transactions: Transaction[];
  importBatches: ImportBatchRecord[];
  dismissedDuplicatePairs: string[];
  removedTransactionCount: number;
  removedAccountName?: string;
} {
  const {
    accounts,
    transactions,
    importBatches,
    dismissedDuplicatePairs,
    batchId,
    removeEmptyAccount = false,
  } = params;

  const targetBatch = importBatches.find((b) => b.id === batchId);
  const removedTxs = transactions.filter((tx) => tx.importBatchId === batchId);
  const nextTransactions = transactions.filter((tx) => tx.importBatchId !== batchId);

  let nextAccounts = accounts;
  for (const tx of removedTxs) {
    nextAccounts = revertAccountBalanceForDeletedTransaction(nextAccounts, tx);
  }

  let removedAccountName: string | undefined;
  const candidateAccountId = targetBatch?.accountId || removedTxs[0]?.accountId;
  if (removeEmptyAccount && candidateAccountId) {
    const remainingForAcc = nextTransactions.filter((t) => t.accountId === candidateAccountId);
    if (remainingForAcc.length === 0) {
      const removedAcc = nextAccounts.find((a) => a.id === candidateAccountId);
      if (removedAcc) {
        removedAccountName = removedAcc.name;
        nextAccounts = nextAccounts.filter((a) => a.id !== candidateAccountId);
      }
    }
  }

  let nextDismissed = dismissedDuplicatePairs;
  for (const tx of removedTxs) {
    nextDismissed = removeTransactionReferencesFromDismissedPairs(nextDismissed, tx.id);
  }

  const nextBatches = importBatches.filter((b) => b.id !== batchId);

  return {
    accounts: nextAccounts,
    transactions: nextTransactions,
    importBatches: nextBatches,
    dismissedDuplicatePairs: nextDismissed,
    removedTransactionCount: removedTxs.length,
    removedAccountName,
  };
}

/**
 * Bulk-deletes a set of selected transaction IDs atomically, reverting account balances,
 * updating import batch counts, and cleaning up duplicate pair references.
 */
export function bulkDeleteTransactionsFromState(params: {
  accounts: Account[];
  transactions: Transaction[];
  importBatches: ImportBatchRecord[];
  dismissedDuplicatePairs: string[];
  txIds: string[];
}): {
  accounts: Account[];
  transactions: Transaction[];
  importBatches: ImportBatchRecord[];
  dismissedDuplicatePairs: string[];
  removedIds: string[];
} {
  const idSet = new Set(params.txIds);
  const removedTxs = params.transactions.filter((tx) => idSet.has(tx.id));
  const nextTransactions = params.transactions.filter((tx) => !idSet.has(tx.id));

  let nextAccounts = params.accounts;
  for (const tx of removedTxs) {
    nextAccounts = revertAccountBalanceForDeletedTransaction(nextAccounts, tx);
  }

  let nextDismissed = params.dismissedDuplicatePairs;
  for (const tx of removedTxs) {
    nextDismissed = removeTransactionReferencesFromDismissedPairs(nextDismissed, tx.id);
  }

  // Reconcile batch transaction counts
  const remainingCountByBatch = new Map<string, number>();
  for (const tx of nextTransactions) {
    if (tx.importBatchId) {
      remainingCountByBatch.set(
        tx.importBatchId,
        (remainingCountByBatch.get(tx.importBatchId) || 0) + 1
      );
    }
  }
  const removedBatchIds = new Set(
    removedTxs.map((t) => t.importBatchId).filter((v): v is string => Boolean(v))
  );
  const nextBatches = params.importBatches
    .map((b) =>
      removedBatchIds.has(b.id)
        ? { ...b, transactionCount: remainingCountByBatch.get(b.id) || 0 }
        : b
    )
    .filter((b) => b.transactionCount > 0);

  return {
    accounts: nextAccounts,
    transactions: nextTransactions,
    importBatches: nextBatches,
    dismissedDuplicatePairs: nextDismissed,
    removedIds: removedTxs.map((t) => t.id),
  };
}

/**
 * Moves selected transactions to a destination account, reverting their balance effect
 * on the old account and applying their effect on the new account cleanly.
 */
export function moveTransactionsToAccountInState(params: {
  accounts: Account[];
  transactions: Transaction[];
  txIds: string[];
  targetAccountId: string;
}): {
  accounts: Account[];
  transactions: Transaction[];
  movedCount: number;
} {
  const targetAcc = params.accounts.find((a) => a.id === params.targetAccountId);
  if (!targetAcc) {
    return {
      accounts: params.accounts,
      transactions: params.transactions,
      movedCount: 0,
    };
  }

  const idSet = new Set(params.txIds);
  let nextAccounts = params.accounts;
  let movedCount = 0;

  const nextTransactions = params.transactions.map((tx) => {
    if (!idSet.has(tx.id) || tx.accountId === targetAcc.id) return tx;
    movedCount += 1;
    nextAccounts = revertAccountBalanceForDeletedTransaction(nextAccounts, tx);
    const updatedTx: Transaction = {
      ...tx,
      accountId: targetAcc.id,
      accountName: targetAcc.name,
    };
    nextAccounts = applyAccountBalanceForAddedTransaction(nextAccounts, updatedTx);
    return updatedTx;
  });

  return {
    accounts: nextAccounts,
    transactions: nextTransactions,
    movedCount,
  };
}

/**
 * Generates stable normalized fingerprint tokens for an imported CSV/PDF source so
 * renaming an imported account preserves matching for subsequent statement imports.
 */
export function buildAccountImportFingerprints(params: {
  accountName?: string;
  fileName?: string;
  institutionId?: string;
  accountType?: Account['type'];
  mask?: string;
}): string[] {
  const tokens = new Set<string>();
  const acctType = params.accountType || 'checking';
  const cleanMask = (params.mask || '').replace(/\D/g, '').slice(-4);
  const hasRealMask = cleanMask.length === 4 && cleanMask !== '0000';
  const inst = (params.institutionId || '').trim().toLowerCase();

  if (inst && !inst.startsWith('generic_') && hasRealMask) {
    tokens.add(`inst:${inst}|type:${acctType}|last4:${cleanMask}`);
  }
  if (inst && !inst.startsWith('generic_')) {
    tokens.add(`inst:${inst}|type:${acctType}`);
  }
  const normAccountName = normalizeAccountMatchToken(params.accountName || '');
  if (normAccountName) {
    tokens.add(`name:${normAccountName}|type:${acctType}`);
  }
  if (params.fileName) {
    const cleanedFileStem = params.fileName
      .replace(/\.(csv|pdf|txt|ofx|qfx)$/i, '')
      .replace(/\b(20\d{2}|19\d{2}|\d{1,2}[-_/]\d{1,2}(?:[-_/]\d{2,4})?)\b/g, ' ')
      .replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b/gi, ' ');
    const normStem = normalizeAccountMatchToken(cleanedFileStem);
    if (normStem && normStem.length >= 3) {
      tokens.add(`file:${normStem}|type:${acctType}`);
    }
  }
  return Array.from(tokens);
}

/**
 * Computes positive-framed Income category variance (`actual - planned`):
 * - Earning above planned is an Income Overage (+$X extra), NOT a negative deficit.
 * - Earning below planned shows remaining expected income ($X expected).
 */
export function computeIncomeCategoryVariance(
  planned: number,
  actual: number
): IncomeCategoryVarianceSummary {
  const plannedClean = Number((Number.isFinite(planned) ? planned : 0).toFixed(2));
  const actualClean = Number((Number.isFinite(actual) ? actual : 0).toFixed(2));
  const variance = Number((actualClean - plannedClean).toFixed(2));
  const isOverage = variance > 0;
  const extraAmount = isOverage ? variance : 0;
  const expectedRemaining = variance < 0 ? Number(Math.abs(variance).toFixed(2)) : 0;
  const rawProgress =
    plannedClean > 0 ? (actualClean / plannedClean) * 100 : actualClean > 0 ? 100 : 0;
  const progressPercent = Number(Math.max(0, Math.min(100, rawProgress)).toFixed(1));

  return {
    planned: plannedClean,
    actual: actualClean,
    variance,
    isOverage,
    extraAmount,
    expectedRemaining,
    progressPercent,
  };
}

function toCents(val: number): number {
  return Math.round((Number.isFinite(val) ? val : 0) * 100);
}

function fromCents(cents: number): number {
  const n = Number((cents / 100).toFixed(2));
  return Object.is(n, -0) ? 0 : n;
}

/**
 * Single Source of Truth for Budget -> Income rows, Other/Uncategorized catch-all,
 * Total Income footer, Left to Budget, and Monthly Summary -> Income.
 * Uses integer-cent arithmetic so every displayed number reconciles to the exact penny.
 */
export function computeMonthlyIncomeBudget(params: {
  transactions: Transaction[];
  budgets: BudgetCategory[];
  budgetStatuses?: BudgetComputedStatus[];
  dedicatedFunds?: DedicatedFund[];
  monthKey: string;
  isolateRentals?: boolean;
  properties?: PropertyAsset[];
  accounts?: Account[];
  goals?: FinancialGoal[];
  contributionTargets?: ContributionTargetConfig[];
}): MonthlyIncomeBudgetResult {
  const {
    transactions,
    budgets,
    budgetStatuses,
    dedicatedFunds = [],
    monthKey,
    isolateRentals = false,
    properties = [],
    accounts = [],
    goals = [],
    contributionTargets = [],
  } = params;

  const isIncomeBudget = (b: BudgetCategory) =>
    getBudgetCategoryMeta(b.category, b.group, b.icon, b.kind).kind === 'income';

  const incomeBudgets = budgets.filter(isIncomeBudget);
  const expenseBudgets = budgets.filter((b) => !isIncomeBudget(b));

  const matchedCentsByBudgetId = new Map<string, number>();
  const txsByBudgetId = new Map<string, Transaction[]>();
  let catchAllCents = 0;
  const catchAllTxs: Transaction[] = [];
  let excludedDedicatedFundCents = 0;
  let excludedRentalCents = 0;

  const pushUniqueTx = (list: Transaction[], tx: Transaction) => {
    if (!list.some((item) => item.id === tx.id)) {
      list.push(tx);
    }
  };

  for (const tx of transactions) {
    if (getEffectiveBudgetMonth(tx) !== monthKey) continue;
    const kind = resolveTransactionKind(tx, accounts);
    if (kind !== 'income') continue;

    // Exclude rental property income when Isolate Rental P&L is enabled
    const catKey = normalizeCategoryKey(tx.category || '');
    const isRentalTx =
      Boolean(tx.propertyId) ||
      (properties.length > 0 && (catKey === 'rental income' || catKey === 'property expenses'));
    if (isolateRentals && isRentalTx) {
      excludedRentalCents += toCents(tx.amount);
      continue;
    }

    // Exclude Dedicated Fund income if fund is excluded from general budget
    if (isTransactionExcludedByDedicatedFund(tx, dedicatedFunds)) {
      excludedDedicatedFundCents += toCents(tx.amount);
      continue;
    }

    const entries = getTransactionCategoryAmounts(tx);
    for (const entry of entries) {
      if (
        entry.isReimbursement ||
        tx.isReimbursement ||
        normalizeCategoryKey(entry.category) === 'transfer' ||
        entry.type !== 'income'
      ) {
        continue;
      }

      const amtCents = toCents(entry.amount);
      if (amtCents <= 0) continue;

      const matched = findMatchingBudgetForTransactionEntry(entry, tx, incomeBudgets);
      if (matched) {
        matchedCentsByBudgetId.set(
          matched.id,
          (matchedCentsByBudgetId.get(matched.id) || 0) + amtCents
        );
        const list = txsByBudgetId.get(matched.id) || [];
        pushUniqueTx(list, tx);
        txsByBudgetId.set(matched.id, list);
      } else {
        catchAllCents += amtCents;
        pushUniqueTx(catchAllTxs, tx);
      }
    }
  }

  const rows: MonthlyIncomeBudgetRow[] = incomeBudgets.map((b) => {
    const meta = getBudgetCategoryMeta(b.category, b.group, b.icon, b.kind);
    const matchingStatus = budgetStatuses?.find((s) => s.id === b.id);
    const plannedCents = toCents(matchingStatus ? matchingStatus.baseLimit : b.monthlyLimit);
    const actualCents = matchedCentsByBudgetId.get(b.id) || 0;
    const planned = fromCents(plannedCents);
    const actual = fromCents(actualCents);
    const varianceSummary = computeIncomeCategoryVariance(planned, actual);
    const txs = txsByBudgetId.get(b.id) || [];

    return {
      id: b.id,
      category: b.category,
      group: meta.group,
      icon: meta.icon,
      isCatchAll: false,
      planned: varianceSummary.planned,
      actual: varianceSummary.actual,
      variance: varianceSummary.variance,
      isOverage: varianceSummary.isOverage,
      extraAmount: varianceSummary.extraAmount,
      expectedRemaining: varianceSummary.expectedRemaining,
      progressPercent: varianceSummary.progressPercent,
      matchingTransactionCount: txs.length,
      transactions: txs,
      budgetStatus: matchingStatus
        ? {
            ...matchingStatus,
            baseLimit: varianceSummary.planned,
            effectiveLimit: varianceSummary.planned,
            spent: varianceSummary.actual,
            matchingTransactionCount: txs.length,
          }
        : undefined,
    };
  });

  if (catchAllCents > 0) {
    const catchAllActual = fromCents(catchAllCents);
    const catchAllVar = computeIncomeCategoryVariance(0, catchAllActual);
    rows.push({
      id: 'other-uncategorized-income',
      category: 'Other / Uncategorized Income',
      group: 'Income',
      icon: 'wallet',
      isCatchAll: true,
      planned: 0,
      actual: catchAllVar.actual,
      variance: catchAllVar.variance,
      isOverage: catchAllVar.isOverage,
      extraAmount: catchAllVar.extraAmount,
      expectedRemaining: catchAllVar.expectedRemaining,
      progressPercent: catchAllVar.progressPercent,
      matchingTransactionCount: catchAllTxs.length,
      transactions: catchAllTxs,
    });
  }

  const totalPlannedCents = rows.reduce((sum, r) => sum + toCents(r.planned), 0);
  const totalActualCents = rows.reduce((sum, r) => sum + toCents(r.actual), 0);
  const totalVarianceCents = totalActualCents - totalPlannedCents;
  const extraIncomeCents = Math.max(0, totalVarianceCents);
  const effectiveIncomeCents = Math.max(totalPlannedCents, totalActualCents);

  const totalPlannedExpensesCents = (
    budgetStatuses
      ? budgetStatuses.filter((b) => b.kind !== 'income').map((b) => toCents(b.baseLimit))
      : expenseBudgets.map((b) => toCents(b.monthlyLimit))
  ).reduce((sum, c) => sum + c, 0);

  const goalConfigMap = new Map<string, ContributionTargetConfig>();
  for (const cfg of contributionTargets) {
    goalConfigMap.set(`${cfg.targetType}:${cfg.targetId}`, cfg);
  }
  const goalsCents = goals.reduce((sum, g) => {
    const cfg = goalConfigMap.get(`goal:${g.id}`);
    const val = cfg ? cfg.monthlyTarget : g.monthlyContribution;
    return sum + toCents(val);
  }, 0);
  const investmentTargetCents = contributionTargets
    .filter((cfg) => cfg.targetType === 'investment' && cfg.monthlyTarget > 0)
    .reduce((sum, cfg) => sum + toCents(cfg.monthlyTarget), 0);
  const goalContributionsCents = goalsCents + investmentTargetCents;

  const leftToBudgetCents = effectiveIncomeCents - totalPlannedExpensesCents;
  const leftToBudgetAfterGoalsCents = leftToBudgetCents - goalContributionsCents;

  return {
    monthKey,
    rows,
    totalPlanned: fromCents(totalPlannedCents),
    totalActual: fromCents(totalActualCents),
    totalVariance: fromCents(totalVarianceCents),
    extraIncome: fromCents(extraIncomeCents),
    effectiveIncome: fromCents(effectiveIncomeCents),
    totalPlannedExpenses: fromCents(totalPlannedExpensesCents),
    goalContributions: fromCents(goalContributionsCents),
    leftToBudget: fromCents(leftToBudgetCents),
    leftToBudgetAfterGoals: fromCents(leftToBudgetAfterGoalsCents),
    excludedDedicatedFundIncome: fromCents(excludedDedicatedFundCents),
    excludedRentalIncome: fromCents(excludedRentalCents),
  };
}

/**
 * Computes Budget tab `Left to Budget` summary:
 * - `extraIncome = Math.max(0, actualGeneralIncome - plannedIncome)`
 * - `effectiveBudgetIncome = Math.max(plannedIncome, actualGeneralIncome)`
 * - `leftToBudget = effectiveBudgetIncome - totalPlannedExpenses`
 * Excludes neutral CC payments/transfers and transactions assigned to general-budget-excluded Dedicated Funds.
 */
export function computeLeftToBudgetSummary(params: {
  budgets: BudgetCategory[];
  budgetStatuses?: BudgetComputedStatus[];
  transactions: Transaction[];
  monthPrefix: string;
  goals?: FinancialGoal[];
  dedicatedFunds?: DedicatedFund[];
  accounts?: Account[];
  isolateRentals?: boolean;
  properties?: PropertyAsset[];
  contributionTargets?: ContributionTargetConfig[];
}): LeftToBudgetSummary {
  const res = computeMonthlyIncomeBudget({
    transactions: params.transactions,
    budgets: params.budgets,
    budgetStatuses: params.budgetStatuses,
    dedicatedFunds: params.dedicatedFunds,
    monthKey: params.monthPrefix,
    isolateRentals: params.isolateRentals,
    properties: params.properties,
    accounts: params.accounts,
    goals: params.goals,
    contributionTargets: params.contributionTargets,
  });

  return {
    plannedIncome: res.totalPlanned,
    actualGeneralIncome: res.totalActual,
    extraIncome: res.extraIncome,
    effectiveBudgetIncome: res.effectiveIncome,
    totalPlannedExpenses: res.totalPlannedExpenses,
    goalContributions: res.goalContributions,
    leftToBudget: res.leftToBudget,
    leftToBudgetAfterGoals: res.leftToBudgetAfterGoals,
  };
}

/**
 * Computes all-time cumulative balances and chronological activity ledgers for all Dedicated Funds.
 * Never resets at month or calendar-year boundaries.
 */
export function computeDedicatedFundLedgers(
  funds: DedicatedFund[],
  transactions: Transaction[],
  accounts: Account[] = []
): DedicatedFundComputedLedger[] {
  return funds.map((fund) => {
    let totalFunded = 0;
    let totalSpent = 0;
    let totalRefunded = 0;
    const activity: DedicatedFundActivityEntry[] = [];

    for (const tx of transactions) {
      if (tx.dedicatedFundId !== fund.id) continue;
      const amt = Number.isFinite(tx.amount) ? Math.abs(tx.amount) : 0;
      const kind = resolveTransactionKind(tx, accounts);

      let role: DedicatedFundActivityEntry['role'];
      let signedDelta = 0;

      if (kind === 'refund' || tx.isReimbursement) {
        role = 'refund';
        signedDelta = amt;
        totalRefunded += amt;
      } else if (kind === 'income' || kind === 'transfer_in') {
        role = 'deposit';
        signedDelta = amt;
        totalFunded += amt;
      } else if (kind === 'expense' || kind === 'transfer_out') {
        role = 'expense';
        signedDelta = -amt;
        totalSpent += amt;
      } else {
        // Fallback for any custom/cc_payment link
        if (tx.type === 'income') {
          role = 'deposit';
          signedDelta = amt;
          totalFunded += amt;
        } else {
          role = 'expense';
          signedDelta = -amt;
          totalSpent += amt;
        }
      }

      activity.push({
        transaction: tx,
        role,
        signedDelta: Number(signedDelta.toFixed(2)),
      });
    }

    activity.sort((a, b) => b.transaction.date.localeCompare(a.transaction.date));

    const cleanFunded = Number(totalFunded.toFixed(2));
    const cleanSpent = Number(totalSpent.toFixed(2));
    const cleanRefunded = Number(totalRefunded.toFixed(2));
    const availableBalance = Number((cleanFunded - cleanSpent + cleanRefunded).toFixed(2));
    const targetAmount =
      typeof fund.targetAmount === 'number' && Number.isFinite(fund.targetAmount) && fund.targetAmount > 0
        ? fund.targetAmount
        : null;
    const targetProgressPercent = targetAmount
      ? Number(Math.max(0, Math.min(100, (availableBalance / targetAmount) * 100)).toFixed(1))
      : null;

    return {
      fund,
      totalFunded: cleanFunded,
      totalSpent: cleanSpent,
      totalRefunded: cleanRefunded,
      availableBalance,
      targetProgressPercent,
      linkedTransactionCount: activity.length,
      activity,
    };
  });
}

/**
 * Computes Total Cash vs. Reserved in Dedicated Funds vs. Available for General Spending.
 */
export function computeCashAvailabilityBreakdown(
  accounts: Account[],
  dedicatedFunds: DedicatedFund[],
  transactions: Transaction[]
): CashAvailabilityBreakdown {
  const { cashTotal } = calculateNetWorth(accounts);
  const ledgers = computeDedicatedFundLedgers(dedicatedFunds, transactions, accounts);
  const reservedRaw = ledgers
    .filter((l) => !l.fund.isArchived && l.fund.excludeFromGeneralBudget !== false)
    .reduce((sum, l) => sum + Math.max(0, l.availableBalance), 0);

  const totalCash = Number(cashTotal.toFixed(2));
  const totalReservedFunds = Number(reservedRaw.toFixed(2));
  const availableForGeneralSpending = Number((totalCash - totalReservedFunds).toFixed(2));

  return {
    totalCash,
    totalReservedFunds,
    availableForGeneralSpending,
  };
}

/**
 * Safely unlinks all transactions referencing a deleted Dedicated Fund without deleting the transactions.
 */
export function unlinkTransactionsFromFund(
  transactions: Transaction[],
  fundId: string
): Transaction[] {
  if (!fundId) return transactions;
  return transactions.map((tx) =>
    tx.dedicatedFundId === fundId ? { ...tx, dedicatedFundId: undefined } : tx
  );
}

/**
 * Anchors an account's current balance to a manually specified `desiredBalance`.
 * For credit cards, normalizes any typed negative value (`-1450` -> `1450` owed) so
 * debt is never inverted into an asset. Computes `startingBalance` relative to all
 * existing transactions on the account so `startingBalance + txEffects === desiredBalance`,
 * and subsequent new charges/refunds/payments adjust `balance` accurately from there.
 */
export function applyManualBalanceAnchor(
  account: Account,
  desiredBalance: number,
  accountTransactions: Transaction[] = []
): Account {
  const rawNum = Number.isFinite(desiredBalance) ? desiredBalance : 0;
  const normalizedDesired =
    account.type === 'credit'
      ? fromCents(Math.abs(toCents(rawNum)))
      : fromCents(toCents(rawNum));

  const txEffectsCents = accountTransactions
    .filter((tx) => tx.accountId === account.id)
    .reduce((sum, tx) => sum + toCents(getSignedAccountBalanceEffect(tx, account.type)), 0);

  const startingBalance = fromCents(toCents(normalizedDesired) - txEffectsCents);

  return {
    ...account,
    balance: normalizedDesired,
    startingBalance,
    manualBalanceOverride: normalizedDesired,
    balanceAnchoredAt: new Date().toISOString(),
  };
}

/**
 * Smart default direction when linking a transfer transaction to a Goal or Investment Account:
 * - On Checking/Cash/Credit accounts: `transfer_out` -> 'contribution', `transfer_in` -> 'withdrawal'
 * - On Investment/Savings accounts: `transfer_in` -> 'contribution', `transfer_out` -> 'withdrawal'
 */
export function resolveDefaultContributionDirection(
  account: Pick<Account, 'type' | 'subtype'> | undefined,
  txKind: DetailedTransactionKind | 'expense' | 'income'
): 'contribution' | 'withdrawal' {
  const isDestinationAccount =
    Boolean(account) && (account!.type === 'investment' || account!.subtype === 'savings');
  if (isDestinationAccount) {
    return txKind === 'transfer_in' || txKind === 'income' || txKind === 'refund'
      ? 'contribution'
      : 'withdrawal';
  }
  return txKind === 'transfer_out' || txKind === 'expense'
    ? 'contribution'
    : 'withdrawal';
}

/**
 * Computes per-target Monthly, YTD, and All-Time contribution metrics across all
 * Savings Goals and Investment Accounts from linked transfer transactions.
 */
export function computeContributionTrackerSummaries(params: {
  transactions: Transaction[];
  accounts: Account[];
  goals: FinancialGoal[];
  contributionTargets?: ContributionTargetConfig[];
  monthKey: string;
  yearKey?: string;
}): ContributionTrackerTotals {
  const {
    transactions,
    accounts,
    goals,
    contributionTargets = [],
    monthKey,
    yearKey = monthKey.slice(0, 4),
  } = params;

  const configMap = new Map<string, ContributionTargetConfig>();
  for (const cfg of contributionTargets) {
    configMap.set(`${cfg.targetType}:${cfg.targetId}`, cfg);
  }

  type TargetAccumulator = {
    key: string;
    targetType: 'goal' | 'investment';
    targetId: string;
    name: string;
    subtitle: string;
    institutionId?: string;
    accountType?: Account['type'];
    accountSubtype?: Account['subtype'];
    monthlyTargetCents: number;
    annualLimitCents: number;
    monthlyContributedCents: number;
    monthlyWithdrawnCents: number;
    ytdContributedCents: number;
    ytdWithdrawnCents: number;
    allTimeContributedCents: number;
    allTimeWithdrawnCents: number;
    linkedTransactions: Transaction[];
  };

  const accumulators = new Map<string, TargetAccumulator>();

  for (const g of goals) {
    const key = `goal:${g.id}`;
    const cfg = configMap.get(key);
    const monthlyTargetVal = cfg ? cfg.monthlyTarget : g.monthlyContribution;
    const annualLimitVal = cfg ? cfg.annualLimit : Math.max(0, monthlyTargetVal * 12);
    accumulators.set(key, {
      key,
      targetType: 'goal',
      targetId: g.id,
      name: g.name,
      subtitle: g.categoryType,
      monthlyTargetCents: toCents(monthlyTargetVal),
      annualLimitCents: toCents(annualLimitVal),
      monthlyContributedCents: 0,
      monthlyWithdrawnCents: 0,
      ytdContributedCents: 0,
      ytdWithdrawnCents: 0,
      allTimeContributedCents: 0,
      allTimeWithdrawnCents: 0,
      linkedTransactions: [],
    });
  }

  for (const acc of accounts) {
    if (acc.type !== 'investment') continue;
    const key = `investment:${acc.id}`;
    const cfg = configMap.get(key);
    accumulators.set(key, {
      key,
      targetType: 'investment',
      targetId: acc.id,
      name: acc.name,
      subtitle: acc.institution || 'Investment Account',
      institutionId: acc.institutionId,
      accountType: acc.type,
      accountSubtype: acc.subtype,
      monthlyTargetCents: toCents(cfg?.monthlyTarget ?? 0),
      annualLimitCents: toCents(cfg?.annualLimit ?? 0),
      monthlyContributedCents: 0,
      monthlyWithdrawnCents: 0,
      ytdContributedCents: 0,
      ytdWithdrawnCents: 0,
      allTimeContributedCents: 0,
      allTimeWithdrawnCents: 0,
      linkedTransactions: [],
    });
  }

  for (const tx of transactions) {
    if (!tx.contributionTargetType || !tx.contributionTargetId) continue;
    const key = `${tx.contributionTargetType}:${tx.contributionTargetId}`;
    const bucket = accumulators.get(key);
    if (!bucket) continue;

    const txAcc = accounts.find((a) => a.id === tx.accountId);
    const dir =
      tx.contributionDirection ||
      resolveDefaultContributionDirection(txAcc, resolveTransactionKind(tx, accounts));
    const amtCents = Math.max(0, toCents(tx.amount));
    const txMonth = getEffectiveBudgetMonth(tx);
    const txYear = (tx.date || '').slice(0, 4);

    if (dir === 'withdrawal') {
      bucket.allTimeWithdrawnCents += amtCents;
      if (txYear === yearKey) bucket.ytdWithdrawnCents += amtCents;
      if (txMonth === monthKey) bucket.monthlyWithdrawnCents += amtCents;
    } else {
      bucket.allTimeContributedCents += amtCents;
      if (txYear === yearKey) bucket.ytdContributedCents += amtCents;
      if (txMonth === monthKey) bucket.monthlyContributedCents += amtCents;
    }

    bucket.linkedTransactions.push(tx);
  }

  let totalMonthlyPlannedCents = 0;
  let totalMonthlyNetCents = 0;
  let totalYtdNetCents = 0;
  let totalAllTimeNetCents = 0;
  let totalLinkedTransactions = 0;

  const summaries: ContributionTargetSummary[] = Array.from(accumulators.values()).map((b) => {
    b.linkedTransactions.sort((a, c) => c.date.localeCompare(a.date));
    const monthlyNetCents = b.monthlyContributedCents - b.monthlyWithdrawnCents;
    const ytdNetCents = b.ytdContributedCents - b.ytdWithdrawnCents;
    const allTimeNetCents = b.allTimeContributedCents - b.allTimeWithdrawnCents;

    totalMonthlyPlannedCents += b.monthlyTargetCents;
    totalMonthlyNetCents += monthlyNetCents;
    totalYtdNetCents += ytdNetCents;
    totalAllTimeNetCents += allTimeNetCents;
    totalLinkedTransactions += b.linkedTransactions.length;

    const monthlyTarget = fromCents(b.monthlyTargetCents);
    const annualLimit = fromCents(b.annualLimitCents);
    const monthlyNet = fromCents(monthlyNetCents);
    const ytdNet = fromCents(ytdNetCents);

    const monthlyProgressPercent =
      b.monthlyTargetCents > 0
        ? Number(
            Math.max(0, Math.min(100, (monthlyNetCents / b.monthlyTargetCents) * 100)).toFixed(1)
          )
        : null;
    const annualProgressPercent =
      b.annualLimitCents > 0
        ? Number(
            Math.max(0, Math.min(100, (ytdNetCents / b.annualLimitCents) * 100)).toFixed(1)
          )
        : null;

    let budgetStatusLabel: ContributionTargetSummary['budgetStatusLabel'] = 'Active';
    if (monthlyNetCents < 0) {
      budgetStatusLabel = 'Net Withdrawal';
    } else if (b.monthlyTargetCents > 0) {
      if (monthlyNetCents >= b.monthlyTargetCents) {
        budgetStatusLabel = 'Target Met';
      } else if (monthlyNetCents > 0) {
        budgetStatusLabel = 'On Track';
      } else {
        budgetStatusLabel = 'Behind';
      }
    }

    return {
      key: b.key,
      targetType: b.targetType,
      targetId: b.targetId,
      name: b.name,
      subtitle: b.subtitle,
      institutionId: b.institutionId,
      accountType: b.accountType,
      accountSubtype: b.accountSubtype,
      monthlyTarget,
      annualLimit,
      monthlyContributed: fromCents(b.monthlyContributedCents),
      monthlyWithdrawn: fromCents(b.monthlyWithdrawnCents),
      monthlyNet,
      monthlyProgressPercent,
      ytdContributed: fromCents(b.ytdContributedCents),
      ytdWithdrawn: fromCents(b.ytdWithdrawnCents),
      ytdNet,
      annualProgressPercent,
      allTimeContributed: fromCents(b.allTimeContributedCents),
      allTimeWithdrawn: fromCents(b.allTimeWithdrawnCents),
      allTimeNet: fromCents(allTimeNetCents),
      linkedTransactionCount: b.linkedTransactions.length,
      linkedTransactions: b.linkedTransactions,
      budgetStatusLabel,
    };
  });

  return {
    summaries,
    totalMonthlyPlanned: fromCents(totalMonthlyPlannedCents),
    totalMonthlyNet: fromCents(totalMonthlyNetCents),
    totalYtdNet: fromCents(totalYtdNetCents),
    totalAllTimeNet: fromCents(totalAllTimeNetCents),
    totalLinkedTransactions,
  };
}

/**
 * Safely clears contribution target links from transactions when a Savings Goal
 * or Investment Account is deleted without deleting the transactions themselves.
 */
export function unlinkContributionTargetFromTransactions(
  transactions: Transaction[],
  targetType: 'goal' | 'investment',
  targetId: string
): Transaction[] {
  if (!targetId) return transactions;
  return transactions.map((tx) =>
    tx.contributionTargetType === targetType && tx.contributionTargetId === targetId
      ? {
          ...tx,
          contributionTargetType: undefined,
          contributionTargetId: undefined,
          contributionDirection: undefined,
        }
      : tx
  );
}


