import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import https from 'node:https';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';
import {
  cleanRawMerchantName,
  DEFAULT_CATEGORIES,
  getBudgetCategoryMeta,
  inferCategoryFromMerchant,
  isCreditCardPaymentDescription,
  isCreditCardStatementContext,
  isInternalTransferDescription,
  matchMerchantRule,
  normalizeStatementDate,
  parseStatementTextDeterministically,
} from './src/utils/financeEngine.ts';
import type {
  Account,
  ImportTransactionRole,
  MerchantRule,
  Transaction,
} from './src/types/finance.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const ALLOWED_CORS_ORIGINS = new Set([
  'https://terminalsoftware.online',
  'https://www.terminalsoftware.online',
  'http://localhost:3000',
  'http://localhost:5173',
]);

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (
    origin &&
    (ALLOWED_CORS_ORIGINS.has(origin) ||
      origin.endsWith('.terminalsoftware.online') ||
      origin.endsWith('.run.app'))
  ) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json({ limit: '15mb' }));

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

/**
 * Automatic multi-model retry chain:
 * Primary: gemini-2.5-flash
 * Fallback on 503 / 429 / 500 / 404: gemini-2.5-flash-lite -> gemini-2.0-flash -> gemini-4-hydrogen -> gemini-3.1-flash-lite
 */
async function generateWithModelFallback(
  ai: GoogleGenAI,
  contents: Parameters<typeof ai.models.generateContent>[0]['contents'],
  config: Parameters<typeof ai.models.generateContent>[0]['config']
) {
  const modelsToTry = [
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-2.0-flash',
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
  ];
  let lastError: unknown = null;
  for (const modelName of modelsToTry) {
    try {
      const modelConfig =
        modelName === 'gemini-2.0-flash' && config && 'thinkingConfig' in config
          ? (() => {
              const { thinkingConfig: _omit, ...rest } = config;
              return rest;
            })()
          : config;
      const response = await ai.models.generateContent({
        model: modelName,
        contents,
        config: modelConfig,
      });
      return { response, modelUsed: modelName };
    } catch (err: unknown) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryable =
        msg.includes('503') ||
        msg.includes('429') ||
        msg.includes('500') ||
        msg.includes('404') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('NOT_FOUND') ||
        msg.includes('high demand') ||
        msg.includes('overloaded') ||
        msg.includes('not found');
      if (isRetryable) {
        continue;
      }
      continue;
    }
  }
  throw lastError;
}

/**
 * In-memory server-side runtime bank configuration (never persisted in plaintext files or client storage;
 * environment secrets in process.env always take precedence).
 */
const runtimeBankConfig: {
  defaultProvider: 'stripe' | 'plaid';
  stripePublishableKey: string;
  stripeSecretKey: string;
  plaidClientId: string;
  plaidSecret: string;
  plaidEnv: 'sandbox' | 'development' | 'production';
  stripeCustomerId: string;
  plaidAccessTokens: Record<string, string>;
  activeFinancialConnectionsAccountIds: Set<string>;
} = {
  defaultProvider: 'stripe',
  stripePublishableKey: '',
  stripeSecretKey: '',
  plaidClientId: '',
  plaidSecret: '',
  plaidEnv: 'production',
  stripeCustomerId: '',
  plaidAccessTokens: {},
  activeFinancialConnectionsAccountIds: new Set<string>(),
};

function sanitizeKeyVal(val: string | undefined, placeholder: string): string {
  const trimmed = (val || '').trim();
  if (!trimmed || trimmed === placeholder) return '';
  return trimmed;
}

function getActiveBankConfig() {
  const stripePublishableKey =
    sanitizeKeyVal(process.env.STRIPE_PUBLISHABLE_KEY, 'MY_STRIPE_PUBLISHABLE_KEY') ||
    runtimeBankConfig.stripePublishableKey;
  const stripeSecretKey =
    sanitizeKeyVal(process.env.STRIPE_SECRET_KEY, 'MY_STRIPE_SECRET_KEY') ||
    runtimeBankConfig.stripeSecretKey;
  const plaidClientId =
    sanitizeKeyVal(process.env.PLAID_CLIENT_ID, 'MY_PLAID_CLIENT_ID') ||
    runtimeBankConfig.plaidClientId;
  const plaidSecret =
    sanitizeKeyVal(process.env.PLAID_SECRET, 'MY_PLAID_SECRET') ||
    runtimeBankConfig.plaidSecret;
  const rawPlaidEnv = (process.env.PLAID_ENV || runtimeBankConfig.plaidEnv || 'production')
    .trim()
    .toLowerCase();
  const plaidEnv: 'sandbox' | 'development' | 'production' =
    rawPlaidEnv === 'sandbox'
      ? 'sandbox'
      : rawPlaidEnv === 'development'
      ? 'development'
      : 'production';

  return {
    defaultProvider: runtimeBankConfig.defaultProvider,
    stripePublishableKey,
    stripeSecretKey,
    stripeConfigured: Boolean(stripePublishableKey && stripeSecretKey),
    hasStripeSecretKey: Boolean(stripeSecretKey),
    plaidClientId,
    plaidSecret,
    plaidEnv,
    plaidConfigured: Boolean(plaidClientId && plaidSecret),
  };
}

/**
 * Resolves a safe origin URL from the incoming request for Stripe Checkout & Billing Portal redirects.
 */
function resolveSafeRequestOrigin(req: Request): string {
  const originHeader = (req.headers.origin || '').trim();
  if (originHeader) {
    try {
      const parsed = new URL(originHeader);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.origin;
      }
    } catch {
      // fall through to host header
    }
  }
  const forwardedProto = ((req.headers['x-forwarded-proto'] as string) || '')
    .split(',')[0]
    .trim();
  const proto =
    forwardedProto === 'https' || forwardedProto === 'http'
      ? forwardedProto
      : req.protocol || 'http';
  const host =
    ((req.headers['x-forwarded-host'] as string) || '').split(',')[0].trim() ||
    req.get('host') ||
    'localhost:3000';
  return `${proto}://${host}`;
}

/**
 * Native Node.js HTTPS helper for Stripe API (strictly https://api.stripe.com)
 */
function stripeApiRequest<T>(
  method: 'GET' | 'POST',
  pathWithQuery: string,
  secretKey: string,
  formParams?: URLSearchParams
): Promise<T> {
  return new Promise((resolve, reject) => {
    const bodyStr = formParams ? formParams.toString() : '';
    const headers: Record<string, string> = {
      Authorization: `Bearer ${secretKey}`,
      Accept: 'application/json',
      'Stripe-Version': '2024-06-20',
      'User-Agent': 'GreenBar-Personal-Finance/1.0',
    };
    if (method === 'POST') {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      headers['Content-Length'] = String(Buffer.byteLength(bodyStr));
    }

    const req = https.request(
      {
        hostname: 'api.stripe.com',
        path: pathWithQuery,
        method,
        headers,
      },
      (res) => {
        let rawData = '';
        res.on('data', (chunk) => {
          rawData += chunk;
        });
        res.on('end', () => {
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
            try {
              resolve(JSON.parse(rawData) as T);
            } catch (err) {
              reject(new Error(`Invalid JSON from Stripe API: ${String(err)}`));
            }
          } else {
            reject(
              new Error(`Stripe API returned status ${res.statusCode}: ${rawData.slice(0, 300)}`)
            );
          }
        });
      }
    );

    req.on('error', (err) => reject(err));
    if (method === 'POST' && bodyStr) {
      req.write(bodyStr);
    }
    req.end();
  });
}

/**
 * Native Node.js HTTPS helper for Plaid API (strictly allowlisted to sandbox/development/production.plaid.com)
 */
function plaidApiRequest<T>(
  plaidEnv: 'sandbox' | 'development' | 'production',
  endpointPath: string,
  payload: Record<string, unknown>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const allowedHosts: Record<'sandbox' | 'development' | 'production', string> = {
      sandbox: 'sandbox.plaid.com',
      development: 'development.plaid.com',
      production: 'production.plaid.com',
    };
    const hostname = allowedHosts[plaidEnv] || 'production.plaid.com';
    const bodyStr = JSON.stringify(payload);

    const req = https.request(
      {
        hostname,
        path: endpointPath,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'Content-Length': String(Buffer.byteLength(bodyStr)),
          'User-Agent': 'GreenBar-Personal-Finance/1.0',
        },
      },
      (res) => {
        let rawData = '';
        res.on('data', (chunk) => {
          rawData += chunk;
        });
        res.on('end', () => {
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
            try {
              resolve(JSON.parse(rawData) as T);
            } catch (err) {
              reject(new Error(`Invalid JSON from Plaid API: ${String(err)}`));
            }
          } else {
            reject(
              new Error(`Plaid API returned status ${res.statusCode}: ${rawData.slice(0, 300)}`)
            );
          }
        });
      }
    );

    req.on('error', (err) => reject(err));
    req.write(bodyStr);
    req.end();
  });
}

/**
 * GET /api/config
 * Returns Dual-Engine Bank Sync (Stripe Financial Connections Frontrunner + Plaid Fallback)
 * and Supabase Cloud Vault status without exposing private secret keys.
 */
app.get('/api/config', (_req: Request, res: Response) => {
  const bankCfg = getActiveBankConfig();
  const hasGeminiKey = Boolean(
    process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
  );

  const rawSupabaseUrl = (
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ''
  ).trim();
  const rawSupabaseAnonKey = (
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();

  const isPlaceholderUrl =
    !rawSupabaseUrl ||
    rawSupabaseUrl === 'MY_SUPABASE_URL' ||
    !rawSupabaseUrl.startsWith('http');
  const isPlaceholderKey =
    !rawSupabaseAnonKey || rawSupabaseAnonKey === 'MY_SUPABASE_ANON_KEY';

  const hasSupabaseConfig = !isPlaceholderUrl && !isPlaceholderKey;

  res.json({
    defaultBankProvider: bankCfg.defaultProvider,
    stripeConfigured: bankCfg.stripeConfigured,
    stripePublishableKey: bankCfg.stripePublishableKey,
    billingEndpointsReady: true,
    sharedStripeCustomerId: runtimeBankConfig.stripeCustomerId || '',
    plaidConfigured: bankCfg.plaidConfigured,
    plaidClientId: bankCfg.plaidClientId,
    plaidEnv: bankCfg.plaidEnv,
    hasGeminiKey,
    supabaseUrl: hasSupabaseConfig ? rawSupabaseUrl : '',
    supabaseAnonKey: hasSupabaseConfig ? rawSupabaseAnonKey : '',
    hasSupabaseConfig,
  });
});

/**
 * POST /api/bank/configure
 * Updates the active bank sync provider preference and in-memory API keys on the server.
 */
app.post('/api/bank/configure', (req: Request, res: Response) => {
  const {
    defaultProvider,
    stripePublishableKey,
    stripeSecretKey,
    plaidClientId,
    plaidSecret,
    plaidEnv,
    reset,
  } = (req.body || {}) as {
    defaultProvider?: 'stripe' | 'plaid';
    stripePublishableKey?: string;
    stripeSecretKey?: string;
    plaidClientId?: string;
    plaidSecret?: string;
    plaidEnv?: 'sandbox' | 'development' | 'production';
    reset?: boolean;
  };

  if (reset) {
    runtimeBankConfig.defaultProvider = 'stripe';
    runtimeBankConfig.stripePublishableKey = '';
    runtimeBankConfig.stripeSecretKey = '';
    runtimeBankConfig.plaidClientId = '';
    runtimeBankConfig.plaidSecret = '';
    runtimeBankConfig.plaidEnv = 'production';
    runtimeBankConfig.stripeCustomerId = '';
  } else {
    if (defaultProvider === 'stripe' || defaultProvider === 'plaid') {
      runtimeBankConfig.defaultProvider = defaultProvider;
    }
    if (typeof stripePublishableKey === 'string') {
      runtimeBankConfig.stripePublishableKey = stripePublishableKey.trim();
    }
    if (typeof stripeSecretKey === 'string' && stripeSecretKey.trim()) {
      runtimeBankConfig.stripeSecretKey = stripeSecretKey.trim();
      runtimeBankConfig.stripeCustomerId = '';
    }
    if (typeof plaidClientId === 'string') {
      runtimeBankConfig.plaidClientId = plaidClientId.trim();
    }
    if (typeof plaidSecret === 'string' && plaidSecret.trim()) {
      runtimeBankConfig.plaidSecret = plaidSecret.trim();
    }
    if (plaidEnv === 'sandbox' || plaidEnv === 'development' || plaidEnv === 'production') {
      runtimeBankConfig.plaidEnv = plaidEnv;
    }
  }

  const active = getActiveBankConfig();
  return res.json({
    ok: true,
    defaultBankProvider: active.defaultProvider,
    stripeConfigured: active.stripeConfigured,
    stripePublishableKey: active.stripePublishableKey,
    plaidConfigured: active.plaidConfigured,
    plaidClientId: active.plaidClientId,
    plaidEnv: active.plaidEnv,
  });
});

/**
 * Pre-configured institution data for seamless 1-click bank connection when live API secrets are not yet configured
 */
const INSTITUTION_PRESETS: Record<
  string,
  {
    institution: string;
    accounts: Account[];
    rawTransactions: Array<{
      id: string;
      date: string;
      description: string;
      amount: number;
      type: 'expense' | 'income';
      accountId: string;
      accountName: string;
    }>;
  }
> = {
  chase: {
    institution: 'Chase',
    accounts: [
      {
        id: 'bank-chase-premier',
        name: 'Chase Premier Plus Checking',
        institution: 'Chase',
        type: 'cash',
        subtype: 'checking',
        mask: '8841',
        balance: 9420.5,
        apy: 0.01,
        lastSynced: 'Just now',
        source: 'stripe',
      },
      {
        id: 'bank-chase-freedom',
        name: 'Chase Freedom Unlimited',
        institution: 'Chase',
        type: 'credit',
        subtype: 'credit_card',
        mask: '3319',
        balance: 645.2,
        cashbackRate: 1.5,
        lastSynced: 'Just now',
        source: 'stripe',
      },
    ],
    rawTransactions: [
      {
        id: 'bank-tx-chase-1',
        date: '2026-12-06',
        description: 'POS DEBIT SQ *BLUE BOTTLE 0088 SAN FRANCISCO',
        amount: 12.5,
        type: 'expense',
        accountId: 'bank-chase-freedom',
        accountName: 'Chase Freedom Unlimited',
      },
      {
        id: 'bank-tx-chase-2',
        date: '2026-12-05',
        description: "TRADER JOE'S #109 QPS SAN FRANCISCO",
        amount: 84.3,
        type: 'expense',
        accountId: 'bank-chase-freedom',
        accountName: 'Chase Freedom Unlimited',
      },
      {
        id: 'bank-tx-chase-3',
        date: '2026-12-04',
        description: 'TST* PHILZ COFFEE FERRY BLDG',
        amount: 16.4,
        type: 'expense',
        accountId: 'bank-chase-freedom',
        accountName: 'Chase Freedom Unlimited',
      },
      {
        id: 'bank-tx-chase-4',
        date: '2026-12-03',
        description: 'LYFT *RIDE TUE 9AM SAN FRANCISCO',
        amount: 24.9,
        type: 'expense',
        accountId: 'bank-chase-freedom',
        accountName: 'Chase Freedom Unlimited',
      },
    ],
  },
  bofa: {
    institution: 'Bank of America',
    accounts: [
      {
        id: 'bank-bofa-adv',
        name: 'BofA Advantage SafeBalance',
        institution: 'Bank of America',
        type: 'cash',
        subtype: 'checking',
        mask: '5512',
        balance: 11840.0,
        apy: 0.02,
        lastSynced: 'Just now',
        source: 'stripe',
      },
      {
        id: 'bank-bofa-merrill',
        name: 'Merrill Edge Index Portfolio',
        institution: 'Bank of America',
        type: 'investment',
        subtype: 'brokerage',
        mask: '9920',
        balance: 42600.0,
        lastSynced: 'Just now',
        source: 'stripe',
      },
    ],
    rawTransactions: [
      {
        id: 'bank-tx-bofa-1',
        date: '2026-12-06',
        description: 'WHOLEFDS MKT #10248 SOMA CA',
        amount: 112.45,
        type: 'expense',
        accountId: 'bank-bofa-adv',
        accountName: 'BofA Advantage SafeBalance',
      },
      {
        id: 'bank-tx-bofa-2',
        date: '2026-12-04',
        description: 'SHELL OIL 574429108 SAN MATEO CA',
        amount: 52.8,
        type: 'expense',
        accountId: 'bank-bofa-adv',
        accountName: 'BofA Advantage SafeBalance',
      },
      {
        id: 'bank-tx-bofa-3',
        date: '2026-12-02',
        description: 'ACH CREDIT VANGUARD DIVIDEND DIST',
        amount: 340.0,
        type: 'income',
        accountId: 'bank-bofa-merrill',
        accountName: 'Merrill Edge Index Portfolio',
      },
    ],
  },
  wellsfargo: {
    institution: 'Wells Fargo',
    accounts: [
      {
        id: 'bank-wf-everyday',
        name: 'Wells Fargo Everyday Checking',
        institution: 'Wells Fargo',
        type: 'cash',
        subtype: 'checking',
        mask: '6104',
        balance: 7650.25,
        apy: 0.01,
        lastSynced: 'Just now',
        source: 'stripe',
      },
      {
        id: 'bank-wf-activecash',
        name: 'Wells Fargo Active Cash Visa',
        institution: 'Wells Fargo',
        type: 'credit',
        subtype: 'credit_card',
        mask: '4190',
        balance: 489.5,
        cashbackRate: 2.0,
        lastSynced: 'Just now',
        source: 'stripe',
      },
    ],
    rawTransactions: [
      {
        id: 'bank-tx-wf-1',
        date: '2026-12-05',
        description: 'AMZN MKTP US*991K2L104 AMZN.COM/BILL',
        amount: 78.9,
        type: 'expense',
        accountId: 'bank-wf-activecash',
        accountName: 'Wells Fargo Active Cash Visa',
      },
      {
        id: 'bank-tx-wf-2',
        date: '2026-12-03',
        description: 'TST* CHIPOTLE MEXICAN GRILL #1402',
        amount: 19.85,
        type: 'expense',
        accountId: 'bank-wf-activecash',
        accountName: 'Wells Fargo Active Cash Visa',
      },
    ],
  },
  citi: {
    institution: 'Citibank',
    accounts: [
      {
        id: 'bank-citi-savings',
        name: 'Citi Accelerate Savings',
        institution: 'Citibank',
        type: 'cash',
        subtype: 'savings',
        mask: '2208',
        balance: 19500.0,
        apy: 3.25,
        lastSynced: 'Just now',
        source: 'stripe',
      },
      {
        id: 'bank-citi-double',
        name: 'Citi Double Cash Mastercard',
        institution: 'Citibank',
        type: 'credit',
        subtype: 'credit_card',
        mask: '7741',
        balance: 812.0,
        cashbackRate: 2.0,
        lastSynced: 'Just now',
        source: 'stripe',
      },
    ],
    rawTransactions: [
      {
        id: 'bank-tx-citi-1',
        date: '2026-12-06',
        description: 'POS DEBIT SQ *BLUE BOTTLE 0042',
        amount: 9.75,
        type: 'expense',
        accountId: 'bank-citi-double',
        accountName: 'Citi Double Cash Mastercard',
      },
      {
        id: 'bank-tx-citi-2',
        date: '2026-12-04',
        description: 'TARGET T-2768 GEARY BLVD SF CA',
        amount: 96.4,
        type: 'expense',
        accountId: 'bank-citi-double',
        accountName: 'Citi Double Cash Mastercard',
      },
    ],
  },
  amex: {
    institution: 'American Express',
    accounts: [
      {
        id: 'bank-amex-platinum',
        name: 'Amex Platinum Card',
        institution: 'American Express',
        type: 'credit',
        subtype: 'credit_card',
        mask: '4009',
        balance: 940.0,
        cashbackRate: 2.0,
        lastSynced: 'Just now',
        source: 'stripe',
      },
    ],
    rawTransactions: [
      {
        id: 'bank-tx-amex-1',
        date: '2026-12-06',
        description: 'EQUINOX FITNESS CLUBS SAN FRANCISCO',
        amount: 245.0,
        type: 'expense',
        accountId: 'bank-amex-platinum',
        accountName: 'Amex Platinum Card',
      },
    ],
  },
  capitalone: {
    institution: 'Capital One',
    accounts: [
      {
        id: 'bank-cap1-360',
        name: 'Capital One 360 Performance Savings',
        institution: 'Capital One',
        type: 'cash',
        subtype: 'savings',
        mask: '5190',
        balance: 12500.0,
        apy: 4.25,
        lastSynced: 'Just now',
        source: 'stripe',
      },
    ],
    rawTransactions: [
      {
        id: 'bank-tx-cap1-1',
        date: '2026-12-05',
        description: 'ACH TRANSFER VANGUARD BROKERAGE CONTRIBUTION',
        amount: 500.0,
        type: 'expense',
        accountId: 'bank-cap1-360',
        accountName: 'Capital One 360 Performance Savings',
      },
    ],
  },
};

/**
 * Normalizes raw incoming transactions using local Merchant Rules first ($0 cost),
 * then batch-normalizes any unrecognized merchants with Gemini if available.
 */
async function normalizeTransactionsWithRulesAndGemini(
  rawItems: Array<{
    id: string;
    date: string;
    description: string;
    amount: number;
    type: 'expense' | 'income';
    accountId: string;
    accountName: string;
  }>,
  rules: MerchantRule[],
  activeCategories: string[]
): Promise<Transaction[]> {
  const categories = activeCategories.length > 0 ? activeCategories : DEFAULT_CATEGORIES;
  const resolved: Transaction[] = [];
  const needsEnrichment: Array<{ index: number; rawDescription: string; type: 'expense' | 'income' }> = [];

  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i];
    const fallbackClean = cleanRawMerchantName(item.description);
    const ruleHit = matchMerchantRule(item.description, fallbackClean, rules);

    if (ruleHit) {
      resolved.push({
        id: item.id,
        date: item.date,
        rawDescription: item.description,
        cleanMerchant: ruleHit.cleanMerchant,
        amount: Number(Math.abs(item.amount).toFixed(2)),
        type: item.type,
        category: ruleHit.category,
        accountId: item.accountId,
        accountName: item.accountName,
        ruleApplied: true,
      });
    } else {
      const heuristicCat = inferCategoryFromMerchant(
        item.description,
        fallbackClean,
        item.type,
        categories
      );
      resolved.push({
        id: item.id,
        date: item.date,
        rawDescription: item.description,
        cleanMerchant: fallbackClean,
        amount: Number(Math.abs(item.amount).toFixed(2)),
        type: item.type,
        category: heuristicCat,
        accountId: item.accountId,
        accountName: item.accountName,
        ruleApplied: false,
      });
      needsEnrichment.push({
        index: i,
        rawDescription: item.description,
        type: item.type,
      });
    }
  }

  // Batch fallback to Gemini for unrecognized merchants if GEMINI_API_KEY is configured
  const ai = getGeminiClient();
  if (ai && needsEnrichment.length > 0) {
    try {
      const prompt = `Normalize these raw bank merchant strings into human-readable merchant names and map each strictly to one of these budget categories: ${JSON.stringify(
        categories
      )}.\nInput rows:\n${JSON.stringify(needsEnrichment)}`;

      const { response } = await generateWithModelFallback(ai, prompt, {
        thinkingConfig: { thinkingBudget: 0 },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              index: { type: Type.INTEGER },
              cleanMerchant: { type: Type.STRING },
              category: { type: Type.STRING },
            },
            required: ['index', 'cleanMerchant', 'category'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '[]').trim()) as Array<{
        index: number;
        cleanMerchant: string;
        category: string;
      }>;

      for (const enriched of parsed) {
        const target = resolved[enriched.index];
        if (target) {
          if (enriched.cleanMerchant?.trim()) {
            target.cleanMerchant = enriched.cleanMerchant.trim();
          }
          if (categories.includes(enriched.category)) {
            target.category = enriched.category;
          }
        }
      }
    } catch {
      // Keep clean deterministic heuristic result if Gemini batch call fails
    }
  }

  return resolved;
}

async function resolvePresetInstitutionSync(params: {
  institutionId?: string;
  provider: 'stripe' | 'plaid';
  rules: MerchantRule[];
  activeCategories: string[];
  existingTransactionIds: string[];
}) {
  const bankKey = (params.institutionId || 'chase').toLowerCase();
  const preset = INSTITUTION_PRESETS[bankKey] || INSTITUTION_PRESETS.chase;
  const existingIdSet = new Set(params.existingTransactionIds);
  const deduplicatedRaw = preset.rawTransactions.filter((tx) => !existingIdSet.has(tx.id));
  const normalizedTransactions = await normalizeTransactionsWithRulesAndGemini(
    deduplicatedRaw,
    params.rules,
    params.activeCategories
  );
  const accounts: Account[] = preset.accounts.map((acc) => ({
    ...acc,
    source: params.provider,
    lastSynced: 'Just now',
  }));
  return {
    provider: params.provider,
    institution: preset.institution,
    accounts,
    transactions: normalizedTransactions,
    skippedDuplicates: preset.rawTransactions.length - deduplicatedRaw.length,
  };
}

// ============================================================================
// A. STRIPE FINANCIAL CONNECTIONS ENGINE (PRIMARY FRONTRUNNER — /api/bank/stripe/*)
// ============================================================================

/**
 * Shared Stripe Customer resolver: ensures the exact same cus_... ID is shared
 * between Stripe Checkout (/api/billing/create-checkout) and Stripe Financial Connections (/api/bank/stripe/create-session).
 */
async function ensureSharedStripeCustomer(params: {
  secretKey: string;
  requestedCustomerId?: string;
  email?: string;
  userId?: string;
}): Promise<string> {
  const { secretKey, requestedCustomerId, email, userId } = params;
  const candidate = (requestedCustomerId || '').trim();
  if (/^cus_[A-Za-z0-9_]+$/.test(candidate) && !candidate.startsWith('cus_greenbar_preview')) {
    runtimeBankConfig.stripeCustomerId = candidate;
    return candidate;
  }

  if (
    runtimeBankConfig.stripeCustomerId &&
    /^cus_[A-Za-z0-9_]+$/.test(runtimeBankConfig.stripeCustomerId) &&
    !runtimeBankConfig.stripeCustomerId.startsWith('cus_greenbar_preview')
  ) {
    return runtimeBankConfig.stripeCustomerId;
  }

  const custParams = new URLSearchParams();
  custParams.append('description', 'GreenBar Financial Connections & Pro Vault User');
  if (email && email.includes('@')) {
    custParams.append('email', email.trim());
  }
  if (userId) {
    custParams.append('metadata[userId]', userId.trim());
  }
  const cust = await stripeApiRequest<{ id: string }>(
    'POST',
    '/v1/customers',
    secretKey,
    custParams
  );
  runtimeBankConfig.stripeCustomerId = cust.id;
  return cust.id;
}

/**
 * POST /api/bank/stripe/create-session
 * Creates or retrieves a Stripe Customer and initializes a Financial Connections Session
 * strictly with permissions: ['balances', 'transactions'] and prefetch: ['balances', 'transactions']
 * (NEVER 'payment_method' or 'ownership' to avoid the $1.50 ACH fee).
 */
app.post('/api/bank/stripe/create-session', async (req: Request, res: Response) => {
  try {
    const { stripeCustomerId, email, userId } = (req.body || {}) as {
      stripeCustomerId?: string;
      email?: string;
      userId?: string;
    };
    const cfg = getActiveBankConfig();
    if (!cfg.stripeConfigured) {
      return res.json({
        configured: false,
        publishableKey: cfg.stripePublishableKey || '',
        stripeCustomerId:
          stripeCustomerId || runtimeBankConfig.stripeCustomerId || 'cus_greenbar_preview_shared',
      });
    }

    const customerId = await ensureSharedStripeCustomer({
      secretKey: cfg.stripeSecretKey,
      requestedCustomerId: stripeCustomerId,
      email,
      userId,
    });

    const sessionParams = new URLSearchParams();
    sessionParams.append('account_holder[type]', 'customer');
    sessionParams.append('account_holder[customer]', customerId);
    sessionParams.append('permissions[0]', 'balances');
    sessionParams.append('permissions[1]', 'transactions');
    sessionParams.append('prefetch[0]', 'balances');
    sessionParams.append('prefetch[1]', 'transactions');

    const session = await stripeApiRequest<{
      id: string;
      client_secret: string;
    }>(
      'POST',
      '/v1/financial_connections/sessions',
      cfg.stripeSecretKey,
      sessionParams
    );

    return res.json({
      configured: true,
      sessionId: session.id,
      clientSecret: session.client_secret,
      publishableKey: cfg.stripePublishableKey,
      stripeCustomerId: customerId,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Unable to create Stripe Financial Connections session';
    return res.status(500).json({ error: message });
  }
});

/**
 * POST /api/bank/stripe/sync
 * Subscribes linked Financial Connections accounts to transaction refreshes (features: ['transactions']),
 * fetches balances and transactions (GET /v1/financial_connections/transactions),
 * and runs every row through the Merchant Rule Engine.
 */
app.post('/api/bank/stripe/sync', async (req: Request, res: Response) => {
  try {
    const {
      accountIds = [],
      institutionId,
      rules = [],
      activeCategories = DEFAULT_CATEGORIES,
      existingTransactionIds = [],
    } = (req.body || {}) as {
      accountIds?: string[];
      institutionId?: string;
      rules?: MerchantRule[];
      activeCategories?: string[];
      existingTransactionIds?: string[];
    };

    const cfg = getActiveBankConfig();
    const validFcaIds = Array.isArray(accountIds)
      ? accountIds.filter((id) => typeof id === 'string' && /^fca_[A-Za-z0-9_]+$/.test(id))
      : [];

    if (!cfg.stripeConfigured || validFcaIds.length === 0) {
      const result = await resolvePresetInstitutionSync({
        institutionId,
        provider: 'stripe',
        rules,
        activeCategories,
        existingTransactionIds,
      });
      return res.json(result);
    }

    const existingIdSet = new Set(existingTransactionIds);
    const normalizedAccounts: Account[] = [];
    const incomingRawTransactions: Array<{
      id: string;
      date: string;
      description: string;
      amount: number;
      type: 'expense' | 'income';
      accountId: string;
      accountName: string;
    }> = [];

    interface StripeFcAccountResponse {
      id: string;
      display_name?: string;
      institution_name?: string;
      category?: 'cash' | 'credit' | 'investment' | 'other';
      subcategory?: string;
      last4?: string;
      balance?: {
        current?: Record<string, number>;
        cash?: { available?: Record<string, number> };
        credit?: { used?: Record<string, number> };
      };
    }

    interface StripeFcTransactionListResponse {
      data?: Array<{
        id: string;
        account: string;
        amount: number;
        description: string;
        transacted_at: number;
      }>;
    }

    for (const fcaId of validFcaIds) {
      runtimeBankConfig.activeFinancialConnectionsAccountIds.add(fcaId);
      // 1. Subscribe account to transaction refreshes
      try {
        const subParams = new URLSearchParams();
        subParams.append('features[0]', 'transactions');
        await stripeApiRequest(
          'POST',
          `/v1/financial_connections/accounts/${encodeURIComponent(fcaId)}/subscribe`,
          cfg.stripeSecretKey,
          subParams
        );
      } catch {
        // Ignore if already subscribed
      }

      // 2. Retrieve Financial Connections account & balance
      const fcAcc = await stripeApiRequest<StripeFcAccountResponse>(
        'GET',
        `/v1/financial_connections/accounts/${encodeURIComponent(fcaId)}?expand[0]=balance`,
        cfg.stripeSecretKey
      );

      const usdCents =
        fcAcc.balance?.current?.usd ??
        fcAcc.balance?.cash?.available?.usd ??
        fcAcc.balance?.credit?.used?.usd ??
        0;
      const balanceDollars = Number((Math.abs(usdCents) / 100).toFixed(2));

      const isCredit = fcAcc.category === 'credit' || fcAcc.subcategory === 'credit_card';
      const isInvest = fcAcc.category === 'investment';
      const isSavings = fcAcc.subcategory === 'savings';

      const accName =
        fcAcc.display_name || `${fcAcc.institution_name || 'Connected'} Account`;
      const instName = fcAcc.institution_name || 'Connected Bank';

      normalizedAccounts.push({
        id: fcAcc.id,
        externalAccountId: fcAcc.id,
        name: accName,
        institution: instName,
        type: isCredit ? 'credit' : isInvest ? 'investment' : 'cash',
        subtype: isCredit
          ? 'credit_card'
          : isInvest
          ? 'brokerage'
          : isSavings
          ? 'savings'
          : 'checking',
        mask: fcAcc.last4 || '0000',
        balance: balanceDollars,
        apy: isCredit || isInvest ? undefined : isSavings ? 4.0 : 0.01,
        cashbackRate: isCredit ? 2.0 : undefined,
        lastSynced: 'Just now',
        source: 'stripe',
      });

      // 3. Retrieve Financial Connections transactions
      try {
        const txResp = await stripeApiRequest<StripeFcTransactionListResponse>(
          'GET',
          `/v1/financial_connections/transactions?account=${encodeURIComponent(fcaId)}&limit=40`,
          cfg.stripeSecretKey
        );

        for (const tx of txResp.data || []) {
          if (existingIdSet.has(tx.id)) continue;
          const amountDollars = Number((Math.abs(tx.amount) / 100).toFixed(2));
          if (amountDollars === 0) continue;
          const dateStr = new Date((tx.transacted_at || Date.now() / 1000) * 1000)
            .toISOString()
            .slice(0, 10);
          // Stripe Financial Connections uses negative cents for outflows/debits and positive for inflows/credits
          const isIncome = tx.amount > 0;
          incomingRawTransactions.push({
            id: tx.id,
            date: dateStr,
            description: tx.description || 'Bank Transaction',
            amount: amountDollars,
            type: isIncome ? 'income' : 'expense',
            accountId: fcAcc.id,
            accountName: accName,
          });
        }
      } catch {
        // Continue if transactions are still refreshing
      }
    }

    const normalizedTransactions = await normalizeTransactionsWithRulesAndGemini(
      incomingRawTransactions,
      rules,
      activeCategories
    );

    return res.json({
      provider: 'stripe',
      institution: normalizedAccounts[0]?.institution || 'Connected Bank',
      accounts: normalizedAccounts,
      transactions: normalizedTransactions,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Failed to sync Stripe Financial Connections accounts';
    return res.status(500).json({ error: message });
  }
});

/**
 * POST /api/bank/stripe/disconnect
 * Calls POST /v1/financial_connections/accounts/:id/disconnect when an account is unlinked or wiped
 * so Stripe stops billing the $0.30/mo feed fee immediately.
 */
app.post('/api/bank/stripe/disconnect', async (req: Request, res: Response) => {
  try {
    const { accountId, accountIds = [] } = (req.body || {}) as {
      accountId?: string;
      accountIds?: string[];
    };
    const cfg = getActiveBankConfig();
    const targets = [
      ...(accountId ? [accountId] : []),
      ...(Array.isArray(accountIds) ? accountIds : []),
    ].filter((id) => typeof id === 'string' && /^fca_[A-Za-z0-9_]+$/.test(id));

    const disconnectedIds: string[] = [];
    if (cfg.stripeConfigured && targets.length > 0) {
      for (const fcaId of targets) {
        try {
          await stripeApiRequest(
            'POST',
            `/v1/financial_connections/accounts/${encodeURIComponent(fcaId)}/disconnect`,
            cfg.stripeSecretKey
          );
          runtimeBankConfig.activeFinancialConnectionsAccountIds.delete(fcaId);
          disconnectedIds.push(fcaId);
        } catch {
          // Ignore already disconnected accounts
        }
      }
    }

    return res.json({
      ok: true,
      provider: 'stripe',
      disconnectedIds,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Failed to disconnect Stripe Financial Connections account';
    return res.status(500).json({ error: message });
  }
});

// ============================================================================
// B. PLAID PAY-AS-YOU-GO ENGINE (SECONDARY FALLBACK — /api/bank/plaid/*)
// ============================================================================

/**
 * POST /api/bank/plaid/create-link-token
 * Creates a Plaid Link token configured strictly with products: ['transactions'] (never 'auth').
 */
app.post('/api/bank/plaid/create-link-token', async (_req: Request, res: Response) => {
  try {
    const cfg = getActiveBankConfig();
    if (!cfg.plaidConfigured) {
      return res.json({
        configured: false,
      });
    }

    const linkResp = await plaidApiRequest<{ link_token: string }>(
      cfg.plaidEnv,
      '/link/token/create',
      {
        client_id: cfg.plaidClientId,
        secret: cfg.plaidSecret,
        user: { client_user_id: 'greenbar-vault-user' },
        client_name: 'GreenBar',
        products: ['transactions'],
        country_codes: ['US'],
        language: 'en',
      }
    );

    return res.json({
      configured: true,
      linkToken: linkResp.link_token,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to create Plaid Link token';
    return res.status(500).json({ error: message });
  }
});

/**
 * POST /api/bank/plaid/exchange-and-sync
 * Exchanges public_token, calls /transactions/sync (reading balances directly from the included accounts payload),
 * and runs rows through the Merchant Rule Engine.
 */
app.post('/api/bank/plaid/exchange-and-sync', async (req: Request, res: Response) => {
  try {
    const {
      publicToken,
      institutionId,
      institutionName,
      rules = [],
      activeCategories = DEFAULT_CATEGORIES,
      existingTransactionIds = [],
    } = (req.body || {}) as {
      publicToken?: string;
      institutionId?: string;
      institutionName?: string;
      rules?: MerchantRule[];
      activeCategories?: string[];
      existingTransactionIds?: string[];
    };

    const cfg = getActiveBankConfig();
    if (!cfg.plaidConfigured || !publicToken) {
      const result = await resolvePresetInstitutionSync({
        institutionId,
        provider: 'plaid',
        rules,
        activeCategories,
        existingTransactionIds,
      });
      return res.json(result);
    }

    const exchangeResp = await plaidApiRequest<{
      access_token: string;
      item_id: string;
    }>(cfg.plaidEnv, '/item/public_token/exchange', {
      client_id: cfg.plaidClientId,
      secret: cfg.plaidSecret,
      public_token: publicToken,
    });

    runtimeBankConfig.plaidAccessTokens[exchangeResp.item_id] = exchangeResp.access_token;

    interface PlaidSyncResponse {
      accounts?: Array<{
        account_id: string;
        name: string;
        mask?: string;
        type: 'depository' | 'credit' | 'investment' | 'loan' | 'other';
        subtype?: string;
        balances?: {
          current?: number | null;
          available?: number | null;
        };
      }>;
      added?: Array<{
        transaction_id: string;
        account_id: string;
        date: string;
        name: string;
        merchant_name?: string | null;
        amount: number;
      }>;
    }

    const syncResp = await plaidApiRequest<PlaidSyncResponse>(
      cfg.plaidEnv,
      '/transactions/sync',
      {
        client_id: cfg.plaidClientId,
        secret: cfg.plaidSecret,
        access_token: exchangeResp.access_token,
        count: 50,
      }
    );

    const instLabel = institutionName || 'Connected Bank';
    const accountNameById: Record<string, string> = {};
    const normalizedAccounts: Account[] = (syncResp.accounts || []).map((pAcc) => {
      const isCredit = pAcc.type === 'credit' || pAcc.type === 'loan';
      const isInvest = pAcc.type === 'investment';
      const isSavings = pAcc.subtype === 'savings' || pAcc.subtype === 'money market';
      const rawBal = pAcc.balances?.current ?? pAcc.balances?.available ?? 0;
      accountNameById[pAcc.account_id] = pAcc.name;

      return {
        id: pAcc.account_id,
        externalAccountId: exchangeResp.item_id,
        name: pAcc.name,
        institution: instLabel,
        type: isCredit ? 'credit' : isInvest ? 'investment' : 'cash',
        subtype: isCredit
          ? 'credit_card'
          : isInvest
          ? 'brokerage'
          : isSavings
          ? 'savings'
          : 'checking',
        mask: pAcc.mask || '0000',
        balance: Number(Math.abs(rawBal || 0).toFixed(2)),
        apy: isCredit || isInvest ? undefined : isSavings ? 4.0 : 0.01,
        cashbackRate: isCredit ? 2.0 : undefined,
        lastSynced: 'Just now',
        source: 'plaid',
      };
    });

    const existingIdSet = new Set(existingTransactionIds);
    const incomingRawTransactions = (syncResp.added || [])
      .filter((tx) => !existingIdSet.has(tx.transaction_id) && tx.amount !== 0)
      .map((tx) => ({
        id: tx.transaction_id,
        date: tx.date,
        description: tx.name || tx.merchant_name || 'Bank Transaction',
        amount: Number(Math.abs(tx.amount).toFixed(2)),
        // Plaid uses positive amounts for outflows/expenses and negative amounts for inflows/income
        type: (tx.amount < 0 ? 'income' : 'expense') as 'expense' | 'income',
        accountId: tx.account_id,
        accountName: accountNameById[tx.account_id] || instLabel,
      }));

    const normalizedTransactions = await normalizeTransactionsWithRulesAndGemini(
      incomingRawTransactions,
      rules,
      activeCategories
    );

    return res.json({
      provider: 'plaid',
      itemId: exchangeResp.item_id,
      institution: instLabel,
      accounts: normalizedAccounts,
      transactions: normalizedTransactions,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to exchange and sync Plaid item';
    return res.status(500).json({ error: message });
  }
});

/**
 * POST /api/bank/plaid/disconnect
 * Calls /item/remove on Plaid when an account is unlinked or wiped.
 */
app.post('/api/bank/plaid/disconnect', async (req: Request, res: Response) => {
  try {
    const { itemId, itemIds = [] } = (req.body || {}) as {
      itemId?: string;
      itemIds?: string[];
    };
    const cfg = getActiveBankConfig();
    const targets = [
      ...(itemId ? [itemId] : []),
      ...(Array.isArray(itemIds) ? itemIds : []),
    ];

    const removedItems: string[] = [];
    if (cfg.plaidConfigured) {
      const tokenEntries =
        targets.length > 0
          ? targets
              .map((id) => [id, runtimeBankConfig.plaidAccessTokens[id]] as const)
              .filter(([, tok]) => Boolean(tok))
          : Object.entries(runtimeBankConfig.plaidAccessTokens);

      for (const [id, accessToken] of tokenEntries) {
        try {
          await plaidApiRequest(cfg.plaidEnv, '/item/remove', {
            client_id: cfg.plaidClientId,
            secret: cfg.plaidSecret,
            access_token: accessToken,
          });
          delete runtimeBankConfig.plaidAccessTokens[id];
          removedItems.push(id);
        } catch {
          // Ignore if already removed
        }
      }
    }

    return res.json({
      ok: true,
      provider: 'plaid',
      removedItems,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to remove Plaid item';
    return res.status(500).json({ error: message });
  }
});

// ============================================================================
// C. STRIPE CHECKOUT, ENTITLEMENT VERIFICATION & BILLING PORTAL (/api/billing/*)
// ============================================================================

/**
 * POST /api/billing/create-checkout
 * Creates a Stripe Checkout Session for 'classic_pro' ($4.99 one-time) or 'live_sync_pass' ($19.99/yr),
 * sharing the exact same Stripe Customer ID (cus_...) used by Stripe Financial Connections.
 * If STRIPE_SECRET_KEY is not yet configured in Secrets, provides a clean 1-click Instant Dev Preview Unlock fallback.
 */
app.post('/api/billing/create-checkout', async (req: Request, res: Response) => {
  try {
    const {
      tier,
      email,
      userId,
      stripeCustomerId,
    } = (req.body || {}) as {
      tier?: 'classic_pro' | 'live_sync_pass';
      email?: string;
      userId?: string;
      stripeCustomerId?: string;
    };

    if (tier !== 'classic_pro' && tier !== 'live_sync_pass') {
      return res.status(400).json({
        error: "Invalid tier. Must be 'classic_pro' or 'live_sync_pass'.",
      });
    }

    const origin = resolveSafeRequestOrigin(req);
    const cfg = getActiveBankConfig();

    if (!cfg.hasStripeSecretKey) {
      const sharedPreviewCustomerId =
        (stripeCustomerId && /^cus_[A-Za-z0-9_]+$/.test(stripeCustomerId)
          ? stripeCustomerId
          : runtimeBankConfig.stripeCustomerId) || 'cus_greenbar_preview_shared';
      runtimeBankConfig.stripeCustomerId = sharedPreviewCustomerId;

      const previewSessionId = `cs_preview_${tier}_${Date.now()}`;
      return res.json({
        configured: false,
        previewMode: true,
        tier,
        sessionId: previewSessionId,
        checkoutUrl: `${origin}/?checkout=success&tier=${tier}&session_id=${previewSessionId}`,
        stripeCustomerId: sharedPreviewCustomerId,
        stripeSubscriptionId:
          tier === 'live_sync_pass' ? 'sub_greenbar_live_sync_annual' : undefined,
        maxLiveBanks: tier === 'live_sync_pass' ? 3 : 0,
      });
    }

    const customerId = await ensureSharedStripeCustomer({
      secretKey: cfg.stripeSecretKey,
      requestedCustomerId: stripeCustomerId,
      email,
      userId,
    });

    const checkoutParams = new URLSearchParams();
    checkoutParams.append('customer', customerId);
    checkoutParams.append('line_items[0][quantity]', '1');
    checkoutParams.append('line_items[0][price_data][currency]', 'usd');

    if (tier === 'classic_pro') {
      checkoutParams.append('mode', 'payment');
      checkoutParams.append('line_items[0][price_data][unit_amount]', '499');
      checkoutParams.append(
        'line_items[0][price_data][product_data][name]',
        'GreenBar Classic Pro — Lifetime Unlock'
      );
      checkoutParams.append(
        'line_items[0][price_data][product_data][description]',
        'Pay once, own forever. Unlimited PDF/CSV statement imports, 12-month net worth stitching, rollover budgets, investments, goals & cloud sync.'
      );
    } else {
      checkoutParams.append('mode', 'subscription');
      checkoutParams.append('line_items[0][price_data][unit_amount]', '1999');
      checkoutParams.append('line_items[0][price_data][recurring][interval]', 'year');
      checkoutParams.append(
        'line_items[0][price_data][product_data][name]',
        'GreenBar Live Bank Sync Pass (Annual)'
      );
      checkoutParams.append(
        'line_items[0][price_data][product_data][description]',
        'Includes Classic Pro Lifetime Unlock + automated 1-click live bank syncing for up to 3 financial institutions.'
      );
    }

    checkoutParams.append('metadata[tier]', tier);
    if (userId) {
      checkoutParams.append('metadata[userId]', userId.trim());
    }
    checkoutParams.append(
      'success_url',
      `${origin}/?checkout=success&tier=${tier}&session_id={CHECKOUT_SESSION_ID}`
    );
    checkoutParams.append('cancel_url', `${origin}/?checkout=cancelled`);

    const session = await stripeApiRequest<{
      id: string;
      url?: string;
      customer?: string;
      subscription?: string;
    }>('POST', '/v1/checkout/sessions', cfg.stripeSecretKey, checkoutParams);

    return res.json({
      configured: true,
      previewMode: false,
      tier,
      sessionId: session.id,
      checkoutUrl: session.url || '',
      stripeCustomerId: customerId,
      maxLiveBanks: tier === 'live_sync_pass' ? 3 : 0,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Unable to initialize Stripe Checkout session';
    return res.status(500).json({ error: message });
  }
});

/**
 * GET /api/billing/verify-session?session_id=...
 * Retrieves the Checkout Session from Stripe, confirms payment_status === 'paid',
 * and returns { verified: true, tier, stripeCustomerId, stripeSubscriptionId, maxLiveBanks }.
 */
app.get('/api/billing/verify-session', async (req: Request, res: Response) => {
  try {
    const rawSessionId = String(req.query.session_id || '').trim();
    const fallbackTierParam = String(req.query.tier || '').trim();

    if (!rawSessionId) {
      return res.status(400).json({ error: 'Missing session_id parameter' });
    }

    if (rawSessionId.startsWith('cs_preview_')) {
      const inferredTier: 'classic_pro' | 'live_sync_pass' =
        rawSessionId.includes('live_sync_pass') || fallbackTierParam === 'live_sync_pass'
          ? 'live_sync_pass'
          : 'classic_pro';
      const customerId =
        runtimeBankConfig.stripeCustomerId || 'cus_greenbar_preview_shared';
      runtimeBankConfig.stripeCustomerId = customerId;

      return res.json({
        verified: true,
        previewMode: true,
        tier: inferredTier,
        stripeCustomerId: customerId,
        stripeSubscriptionId:
          inferredTier === 'live_sync_pass' ? 'sub_greenbar_live_sync_annual' : undefined,
        maxLiveBanks: inferredTier === 'live_sync_pass' ? 3 : 0,
      });
    }

    if (!/^cs_[A-Za-z0-9_]+$/.test(rawSessionId)) {
      return res.status(400).json({ error: 'Invalid Stripe Checkout session_id format' });
    }

    const cfg = getActiveBankConfig();
    if (!cfg.hasStripeSecretKey) {
      return res.status(400).json({
        error: 'STRIPE_SECRET_KEY is not configured to verify live session',
      });
    }

    interface StripeCheckoutSessionResponse {
      id: string;
      payment_status?: string;
      mode?: 'payment' | 'subscription';
      customer?: string;
      subscription?: string;
      metadata?: {
        tier?: string;
      };
    }

    const session = await stripeApiRequest<StripeCheckoutSessionResponse>(
      'GET',
      `/v1/checkout/sessions/${encodeURIComponent(rawSessionId)}`,
      cfg.stripeSecretKey
    );

    const isPaid = session.payment_status === 'paid';
    const resolvedTier: 'classic_pro' | 'live_sync_pass' =
      session.metadata?.tier === 'live_sync_pass' || session.mode === 'subscription'
        ? 'live_sync_pass'
        : 'classic_pro';
    const customerId =
      typeof session.customer === 'string' && session.customer
        ? session.customer
        : runtimeBankConfig.stripeCustomerId;

    if (customerId) {
      runtimeBankConfig.stripeCustomerId = customerId;
    }

    return res.json({
      verified: isPaid,
      tier: resolvedTier,
      stripeCustomerId: customerId,
      stripeSubscriptionId:
        typeof session.subscription === 'string' ? session.subscription : undefined,
      maxLiveBanks: isPaid && resolvedTier === 'live_sync_pass' ? 3 : 0,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Unable to verify Stripe Checkout session';
    return res.status(500).json({ error: message });
  }
});

/**
 * POST /api/billing/customer-portal
 * Creates a Stripe Billing Portal session (POST /v1/billing_portal/sessions) for stripeCustomerId,
 * and implements the Cancellation Kill-Switch: when a user cancels their Live Sync Pass,
 * automatically calls POST /v1/financial_connections/accounts/:id/disconnect on all active live bank feeds
 * so we are never billed $0.30/mo for inactive connections while keeping synced transactions in the user's ledger.
 */
app.post('/api/billing/customer-portal', async (req: Request, res: Response) => {
  try {
    const {
      stripeCustomerId,
      stripeSubscriptionId,
      cancelLiveSyncPass = false,
      accountIds = [],
    } = (req.body || {}) as {
      stripeCustomerId?: string;
      stripeSubscriptionId?: string;
      cancelLiveSyncPass?: boolean;
      accountIds?: string[];
    };

    const cfg = getActiveBankConfig();
    const origin = resolveSafeRequestOrigin(req);
    const resolvedCustomerId =
      (stripeCustomerId && /^cus_[A-Za-z0-9_]+$/.test(stripeCustomerId)
        ? stripeCustomerId
        : runtimeBankConfig.stripeCustomerId) || 'cus_greenbar_preview_shared';

    // Cancellation Kill-Switch: disconnect active Financial Connections feeds immediately
    if (cancelLiveSyncPass) {
      const fcaTargets = new Set<string>([
        ...Array.from(runtimeBankConfig.activeFinancialConnectionsAccountIds),
        ...(Array.isArray(accountIds)
          ? accountIds.filter((id) => typeof id === 'string' && /^fca_[A-Za-z0-9_]+$/.test(id))
          : []),
      ]);

      const disconnectedFeedIds: string[] = [];
      if (cfg.hasStripeSecretKey && fcaTargets.size > 0) {
        for (const fcaId of fcaTargets) {
          try {
            await stripeApiRequest(
              'POST',
              `/v1/financial_connections/accounts/${encodeURIComponent(fcaId)}/disconnect`,
              cfg.stripeSecretKey
            );
            disconnectedFeedIds.push(fcaId);
          } catch {
            // ignore already-disconnected accounts
          }
          runtimeBankConfig.activeFinancialConnectionsAccountIds.delete(fcaId);
        }
      } else {
        for (const fcaId of fcaTargets) {
          disconnectedFeedIds.push(fcaId);
          runtimeBankConfig.activeFinancialConnectionsAccountIds.delete(fcaId);
        }
      }

      // Also cancel the live Stripe subscription if present and live secret key is configured
      if (
        cfg.hasStripeSecretKey &&
        stripeSubscriptionId &&
        /^sub_[A-Za-z0-9_]+$/.test(stripeSubscriptionId) &&
        !stripeSubscriptionId.startsWith('sub_greenbar_')
      ) {
        try {
          const cancelParams = new URLSearchParams();
          cancelParams.append('cancel_at_period_end', 'false');
          await stripeApiRequest(
            'POST',
            `/v1/subscriptions/${encodeURIComponent(stripeSubscriptionId)}`,
            cfg.stripeSecretKey,
            cancelParams
          );
        } catch {
          // ignore if subscription already cancelled
        }
      }

      return res.json({
        ok: true,
        cancelled: true,
        killSwitchExecuted: true,
        disconnectedFeedIds,
        downgradedTier: 'classic_pro',
        stripeCustomerId: resolvedCustomerId,
        maxLiveBanks: 0,
      });
    }

    if (
      !cfg.hasStripeSecretKey ||
      resolvedCustomerId.startsWith('cus_greenbar_preview')
    ) {
      return res.json({
        configured: false,
        previewMode: true,
        stripeCustomerId: resolvedCustomerId,
      });
    }

    const portalParams = new URLSearchParams();
    portalParams.append('customer', resolvedCustomerId);
    portalParams.append('return_url', origin);

    const portalSession = await stripeApiRequest<{ id: string; url: string }>(
      'POST',
      '/v1/billing_portal/sessions',
      cfg.stripeSecretKey,
      portalParams
    );

    return res.json({
      configured: true,
      portalUrl: portalSession.url,
      stripeCustomerId: resolvedCustomerId,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Unable to open Stripe Billing Portal session';
    return res.status(500).json({ error: message });
  }
});

/**
 * Extracts readable ASCII/UTF-8 text runs from a PDF base64 buffer when Gemini is unavailable (503).
 */
function extractReadableTextFromPdfBase64(fileBase64: string): string {
  try {
    const raw = Buffer.from(fileBase64, 'base64').toString('latin1');
    const chunks: string[] = [];
    // Extract PDF text literals inside parentheses (...) or printable lines
    const literalRegex = /\(([^()]{3,200})\)/g;
    let m: RegExpExecArray | null;
    while ((m = literalRegex.exec(raw)) !== null) {
      const cleaned = m[1].replace(/\\([()\\])/g, '$1').trim();
      if (/[A-Za-z0-9]/.test(cleaned)) {
        chunks.push(cleaned);
      }
    }
    const printableLines = raw
      .replace(/[^\x20-\x7E\r\n]/g, ' ')
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter((l) => /\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{2,4}|Balance/i.test(l));
    return [...chunks, ...printableLines].join('\n');
  } catch {
    return '';
  }
}

/**
 * POST /api/parse-statement
 * Parses uploaded PDF/CSV or pasted statement text.
 * 1) Checks saved Merchant Rules first at $0 cost.
 * 2) Calls Gemini with automatic multi-model retry chain (gemini-2.5-flash -> gemini-2.5-flash-lite -> gemini-2.0-flash).
 * 3) If all Gemini endpoints return 503 / 429 / 500 or time out, automatically falls back to
 *    parseStatementTextDeterministically so the user NEVER sees a raw 503 JSON error.
 */
app.post('/api/parse-statement', async (req: Request, res: Response) => {
  const {
    rawText,
    fileBase64,
    mimeType,
    rules = [],
    activeCategories = DEFAULT_CATEGORIES,
    forceLocalFallback = false,
    accountType,
    accountSubtype,
    importMode = 'auto',
    fileName,
  } = (req.body || {}) as {
    rawText?: string;
    fileBase64?: string;
    mimeType?: string;
    rules?: MerchantRule[];
    activeCategories?: string[];
    forceLocalFallback?: boolean;
    accountType?: string | null;
    accountSubtype?: string | null;
    importMode?: 'auto' | 'credit_card' | 'checking_savings';
    fileName?: string;
  };

  const categories = activeCategories.length > 0 ? activeCategories : DEFAULT_CATEGORIES;

  // Decode CSV/text if uploaded as base64
  let statementText = (rawText || '').trim();
  if (
    !statementText &&
    fileBase64 &&
    (!mimeType || mimeType.includes('csv') || mimeType.includes('text'))
  ) {
    try {
      statementText = Buffer.from(fileBase64, 'base64').toString('utf-8').trim();
    } catch {
      statementText = '';
    }
  }

  // Always run deterministic extraction first to capture statement metadata (Beginning/Ending Balance, Period, Account #),
  // brokerage holdings, and pre-match known merchants, saved Merchant Rules, and internal transfers at $0 cost (0.02s latency)
  const initialLocalParse = parseStatementTextDeterministically(
    statementText,
    rules,
    categories,
    { importMode, accountType, accountSubtype, fileName }
  );

  const isPdfBinary = Boolean(fileBase64 && mimeType === 'application/pdf');
  const isCreditCardContext =
    importMode === 'credit_card'
      ? true
      : importMode === 'checking_savings'
      ? false
      : Boolean(initialLocalParse.isCreditCardImport) ||
        isCreditCardStatementContext({ accountType, accountSubtype, fileName, rawText: statementText });
  const knownLocalResults = initialLocalParse.transactions.filter((t) => t.knownMerchant);
  const unmatchedLocalTransactions = initialLocalParse.transactions.filter(
    (t) => !t.knownMerchant
  );
  const remainingLinesForGemini = initialLocalParse.unknownMerchantLines;

  // Fast-path: For pasted text or .csv files that match standard date/description/amount rows or brokerage holdings
  // with known merchants/rules/transfers, return the instant local parse immediately without Gemini latency
  if (
    !isPdfBinary &&
    (initialLocalParse.transactions.length > 0 || initialLocalParse.holdings.length > 0) &&
    remainingLinesForGemini.length === 0
  ) {
    return res.json({
      transactions: initialLocalParse.transactions,
      holdings: initialLocalParse.holdings,
      usedGemini: false,
      parserEngine: 'Local Instant Engine (Zero-Latency Fallback)',
      modelUsed: 'local-instant-engine',
      ruleMatchedCount: initialLocalParse.ruleMatchedCount,
      metadata: initialLocalParse.metadata,
      isCreditCardImport: isCreditCardContext,
    });
  }

  const ai = forceLocalFallback ? null : getGeminiClient();

  if (ai && (isPdfBinary || remainingLinesForGemini.length > 0)) {
    try {
      const systemPrompt = `You are a financial statement parser for GreenBar.
Extract every bank or credit card transaction from the provided statement.
Account hint: ${accountType || (isCreditCardContext ? 'credit' : 'auto-detect')}.
For each transaction:
- date: Format as YYYY-MM-DD (if only MM/DD is shown, use year 2026).
- rawDescription: Exact original bank description string.
- cleanMerchant: Human-readable merchant name (e.g., turning "POS DEBIT SQ *BLUE BOTTLE 0042" into "Blue Bottle Coffee").
- amount: Positive dollar number (e.g., 14.75).
- role: Strictly one of "expense", "refund", "payment", or "income":
  * On credit cards: purchases/charges are "expense"; merchant returns/refunds/credits/rebates (including rows with CR suffix, parentheses (45.00), trailing minus 45.00-, or under PDF sections "Payments and Other Credits" / "Credits" / "Refunds") are "refund"; credit card bill payments (e.g. PAYMENT THANK YOU, ONLINE PAYMENT, AUTOPAY, AUTOMATIC PAYMENT, MOBILE PAYMENT, DIRECTPAY) are "payment".
  * On checking/savings accounts: withdrawals/purchases are "expense"; paychecks/deposits are "income"; internal transfers/card autopays are "payment".
- type: "expense" when role is "expense"; "income" when role is "refund", "income", or credit card "payment".
- category: If role is "payment" (or internal transfer), use "Transfer". If role is "refund", map to the merchant's EXPENSE category (never "Income") from: ${JSON.stringify(categories)}. Otherwise map strictly to one of: ${JSON.stringify(categories)}.`;

      const parts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [];

      if (isPdfBinary && fileBase64) {
        parts.push({
          inlineData: {
            mimeType: 'application/pdf',
            data: fileBase64,
          },
        });
      }

      if (remainingLinesForGemini.length > 0) {
        parts.push({
          text: `Parse the following statement lines into JSON transactions:\n${remainingLinesForGemini.join('\n')}`,
        });
      } else {
        parts.push({
          text: 'Extract all transactions from this statement document.',
        });
      }

      const { response, modelUsed } = await generateWithModelFallback(
        ai,
        { parts },
        {
          thinkingConfig: { thinkingBudget: 0 },
          systemInstruction: systemPrompt,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                date: {
                  type: Type.STRING,
                  description: 'Transaction date in YYYY-MM-DD format',
                },
                rawDescription: {
                  type: Type.STRING,
                  description: 'Original bank text',
                },
                cleanMerchant: {
                  type: Type.STRING,
                  description: 'Human-readable clean merchant name',
                },
                amount: {
                  type: Type.NUMBER,
                  description: 'Positive dollar amount',
                },
                type: {
                  type: Type.STRING,
                  description: 'Either "expense" or "income"',
                },
                role: {
                  type: Type.STRING,
                  description: 'One of "expense", "refund", "payment", or "income"',
                },
                category: {
                  type: Type.STRING,
                  description: `Must be one of: ${categories.join(', ')}`,
                },
              },
              required: [
                'date',
                'rawDescription',
                'cleanMerchant',
                'amount',
                'type',
                'category',
              ],
            },
          },
        }
      );

      const parsedJson = JSON.parse((response.text ?? '[]').trim()) as Array<{
        date: string;
        rawDescription: string;
        cleanMerchant: string;
        amount: number;
        type: string;
        role?: string;
        category: string;
      }>;

      const geminiItems = parsedJson.map((item) => {
        const normalizedDate = normalizeStatementDate(item.date) || item.date;
        const ruleHit = matchMerchantRule(
          item.rawDescription,
          item.cleanMerchant,
          rules
        );
        const isCcPayment =
          (isCreditCardContext || item.role === 'payment') &&
          isCreditCardPaymentDescription(item.rawDescription, item.cleanMerchant);
        const isTransfer =
          isCcPayment ||
          item.role === 'payment' ||
          isInternalTransferDescription(item.rawDescription, item.cleanMerchant) ||
          item.category === 'Transfer' ||
          ruleHit?.category === 'Transfer';
        const isRefund =
          !isTransfer &&
          (item.role === 'refund' ||
            (isCreditCardContext && item.type === 'income'));

        let importRole: ImportTransactionRole;
        let validType: 'expense' | 'income';

        if (isTransfer) {
          importRole = 'payment';
          validType = isCcPayment ? 'income' : item.type === 'income' ? 'income' : 'expense';
        } else if (isRefund) {
          importRole = 'refund';
          validType = 'income';
        } else if (item.type === 'income' && !isCreditCardContext) {
          importRole = 'income';
          validType = 'income';
        } else {
          importRole = 'expense';
          validType = 'expense';
        }

        const inferDirection: 'expense' | 'income' = isRefund ? 'expense' : validType;
        const validCat = isTransfer
          ? 'Transfer'
          : ruleHit
          ? ruleHit.category
          : categories.includes(item.category) &&
              !(isRefund && getBudgetCategoryMeta(item.category).kind === 'income')
          ? item.category
          : inferCategoryFromMerchant(
              item.rawDescription,
              item.cleanMerchant,
              inferDirection,
              categories
            );

        return {
          date: normalizedDate,
          rawDescription: item.rawDescription,
          cleanMerchant: ruleHit
            ? ruleHit.cleanMerchant
            : cleanRawMerchantName(item.cleanMerchant || item.rawDescription),
          amount: Math.abs(Number(Number(item.amount || 0).toFixed(2))),
          type: validType,
          category: validCat,
          matchedByRule: Boolean(ruleHit),
          ...(isRefund
            ? { isReimbursement: true, reimbursementNote: 'Credit card refund' }
            : {}),
          importRole,
        };
      });

      const merged = isPdfBinary
        ? geminiItems
        : [...knownLocalResults, ...geminiItems];
      if (merged.length > 0) {
        return res.json({
          transactions: merged,
          holdings: initialLocalParse.holdings,
          usedGemini: true,
          parserEngine: 'Gemini Flash',
          modelUsed,
          ruleMatchedCount: merged.filter((i) => i.matchedByRule).length,
          metadata: initialLocalParse.metadata,
          isCreditCardImport: isCreditCardContext,
        });
      }
    } catch {
      // Fall through automatically to the Deterministic Local Statement & CSV Parser Fallback below
      // so the user never sees a 503 HIGH DEMAND / UNAVAILABLE JSON error!
    }
  }

  // 3. DETERMINISTIC LOCAL STATEMENT & CSV PARSER FALLBACK
  let fallbackTransactions = [
    ...knownLocalResults,
    ...unmatchedLocalTransactions,
  ];
  let fallbackHoldings = initialLocalParse.holdings;
  let fallbackMetadata = initialLocalParse.metadata;
  let fallbackIsCreditCard = isCreditCardContext;

  // If a binary PDF was uploaded and Gemini returned 503, attempt readable text extraction from the PDF buffer
  if (fallbackTransactions.length === 0 && fallbackHoldings.length === 0 && fileBase64) {
    const pdfExtractedText = extractReadableTextFromPdfBase64(fileBase64);
    if (pdfExtractedText) {
      const pdfLocalParse = parseStatementTextDeterministically(
        pdfExtractedText,
        rules,
        categories,
        { importMode, accountType, accountSubtype, fileName }
      );
      fallbackTransactions = pdfLocalParse.transactions;
      fallbackHoldings = pdfLocalParse.holdings;
      fallbackMetadata = { ...fallbackMetadata, ...pdfLocalParse.metadata };
      fallbackIsCreditCard = Boolean(pdfLocalParse.isCreditCardImport || fallbackIsCreditCard);
    }
  }

  const totalRuleMatched = fallbackTransactions.filter(
    (t) => t.matchedByRule
  ).length;

  return res.json({
    transactions: fallbackTransactions,
    holdings: fallbackHoldings,
    usedGemini: false,
    parserEngine: 'Local Instant Engine (Zero-Latency Fallback)',
    modelUsed: 'local-deterministic-engine',
    ruleMatchedCount: totalRuleMatched,
    metadata: fallbackMetadata,
    isCreditCardImport: fallbackIsCreditCard,
  });
});

app.post('/api/support/bug-report', async (req: Request, res: Response) => {
  try {
    const payload = req.body || {};
    const supabaseUrl = sanitizeKeyVal(
      process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
      'MY_SUPABASE_URL'
    );
    const supabaseAnonKey = sanitizeKeyVal(
      process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY,
      'MY_SUPABASE_ANON_KEY'
    );

    let savedToSupabase = false;
    if (supabaseUrl && supabaseAnonKey) {
      try {
        const restUrl = `${supabaseUrl.replace(/\/$/, '')}/rest/v1/greenbar_bug_reports`;
        const response = await fetch(restUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: supabaseAnonKey,
            Authorization: `Bearer ${supabaseAnonKey}`,
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({
            issue_type: payload.issue_type || 'UI / Visual Bug',
            description: payload.description || '',
            steps_to_reproduce: payload.steps_to_reproduce || null,
            contact_email: payload.contact_email || null,
            include_diagnostics: Boolean(payload.include_diagnostics),
            diagnostics_payload: payload.diagnostics_payload || null,
            user_id: payload.user_id || null,
            created_at: payload.created_at || new Date().toISOString(),
          }),
        });
        if (response.ok) {
          savedToSupabase = true;
        }
      } catch {
        // graceful fallback if remote table is not migrated yet
      }
    }

    return res.json({
      ok: true,
      savedToSupabase,
    });
  } catch {
    return res.json({
      ok: true,
      savedToSupabase: false,
    });
  }
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const distPath = path.join(__dirname, 'dist');
  const isProduction =
    process.env.NODE_ENV === 'production' &&
    fs.existsSync(path.join(distPath, 'index.html'));

  if (isProduction) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GreenBar server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
