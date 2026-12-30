import React, { useState, useMemo } from 'react';
import {
  Search,
  ArrowRight,
  Landmark,
  TrendingUp,
  Home,
  FileSpreadsheet,
  Plus,
  X,
  ArrowLeft,
  Shield,
  Building2,
} from 'lucide-react';
import { Account, InvestmentHolding } from '../types/finance';
import { InstitutionLogo } from './InstitutionLogo';
import { InstitutionPickerDropdown } from './AccountAndImportModals';
import { matchInstitutionFromText, resolveInstitutionDefinition } from '../utils/institutions';

interface AddAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  accounts: Account[];
  holdings: InvestmentHolding[];
  onLaunchBankSync: (preselectedCategory?: 'banks' | 'investments', institutionQuery?: string) => void;
  onLaunchStatementImport: () => void;
  onAddManualAccount: (newAccount: Account, optionalHolding?: InvestmentHolding) => void;
}

const POPULAR_INSTITUTIONS = [
  { id: 'chase', name: 'Chase', category: 'banks' as const, badge: 'CH', color: 'bg-blue-600', subtitle: 'Checking, Savings & Credit Cards' },
  { id: 'bofa', name: 'Bank of America', category: 'banks' as const, badge: 'BA', color: 'bg-red-600', subtitle: 'Checking, Savings & Merrill' },
  { id: 'amex', name: 'American Express', category: 'banks' as const, badge: 'AX', color: 'bg-sky-700', subtitle: 'Gold, Platinum & Everyday Cards' },
  { id: 'wellsfargo', name: 'Wells Fargo', category: 'banks' as const, badge: 'WF', color: 'bg-amber-600', subtitle: 'Checking, Loans & Credit Cards' },
  { id: 'marcus', name: 'Marcus by Goldman Sachs', category: 'banks' as const, badge: 'GS', color: 'bg-indigo-700', subtitle: 'High-Yield Online Savings' },
  { id: 'capitalone', name: 'Capital One', category: 'banks' as const, badge: 'C1', color: 'bg-blue-800', subtitle: '360 Checking, Savings & Venture' },
  { id: 'citi', name: 'Citibank', category: 'banks' as const, badge: 'CT', color: 'bg-cyan-700', subtitle: 'Double Cash & Custom Cash Cards' },
  { id: 'vanguard', name: 'Vanguard', category: 'investments' as const, badge: 'VG', color: 'bg-rose-800', subtitle: 'Brokerage, IRA & 401(k) Rollovers' },
  { id: 'fidelity', name: 'Fidelity Investments', category: 'investments' as const, badge: 'FD', color: 'bg-emerald-700', subtitle: 'Brokerage, 401(k), Roth IRA & HSA' },
  { id: 'schwab', name: 'Charles Schwab', category: 'investments' as const, badge: 'CS', color: 'bg-sky-600', subtitle: 'Investor Checking & Brokerage' },
  { id: 'wealthfront', name: 'Wealthfront', category: 'investments' as const, badge: 'WF', color: 'bg-purple-700', subtitle: 'Cash Account & Automated Indexing' },
  { id: 'coinbase', name: 'Coinbase', category: 'crypto' as const, badge: 'CB', color: 'bg-blue-600', subtitle: 'Bitcoin, Ethereum & Digital Assets' },
  { id: 'zillow', name: 'Real Estate & Property', category: 'crypto' as const, badge: 'RE', color: 'bg-teal-700', subtitle: 'Home Equity & Residence Valuation' },
];

type SubViewMode = 'hub' | 'manual_account' | 'real_estate_crypto';

export const AddAccountModal: React.FC<AddAccountModalProps> = ({
  isOpen,
  onClose,
  accounts,
  holdings,
  onLaunchBankSync,
  onLaunchStatementImport,
  onAddManualAccount,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [subView, setSubView] = useState<SubViewMode>('hub');

  // Manual account form state
  const [manualName, setManualName] = useState('');
  const [manualInstitutionId, setManualInstitutionId] = useState('generic_checking');
  const [manualInstitution, setManualInstitution] = useState('');
  const [manualType, setManualType] = useState<'cash' | 'credit' | 'investment'>('cash');
  const [manualSubtype, setManualSubtype] = useState<Account['subtype']>('checking');
  const [manualMask, setManualMask] = useState('');
  const [manualBalance, setManualBalance] = useState('');
  const [manualApy, setManualApy] = useState('');

  // Real estate, crypto & alternative asset form state
  const [assetCategory, setAssetCategory] = useState<'Real Estate' | 'Crypto' | 'Vehicle' | 'Valuables'>('Real Estate');
  const [assetName, setAssetName] = useState('');
  const [assetTickerOrAddress, setAssetTickerOrAddress] = useState('');
  const [assetValue, setAssetValue] = useState('');
  const [assetCostBasis, setAssetCostBasis] = useState('');

  const counts = useMemo(() => {
    const banksAndCards = accounts.filter(
      (a) => a.type === 'cash' || a.type === 'credit'
    ).length;
    const investmentsAndLoans = accounts.filter(
      (a) => a.type === 'investment'
    ).length;
    const cryptoAndProperty =
      holdings.filter((h) => h.assetClass === 'Crypto/Digital Assets').length +
      accounts.filter((a) =>
        /property|real estate|residence|home|crypto|coinbase|vehicle/i.test(
          `${a.name} ${a.institution}`
        )
      ).length;

    return {
      banksAndCards,
      investmentsAndLoans,
      cryptoAndProperty,
    };
  }, [accounts, holdings]);

  if (!isOpen) return null;

  const filteredInstitutions = searchQuery.trim()
    ? POPULAR_INSTITUTIONS.filter((inst) =>
        `${inst.name} ${inst.subtitle}`
          .toLowerCase()
          .includes(searchQuery.trim().toLowerCase())
      )
    : [];

  const handleCloseModal = () => {
    setSubView('hub');
    setSearchQuery('');
    onClose();
  };

  const handleCreateManualAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const numericBalance = Math.abs(parseFloat(manualBalance) || 0);
    const numericApy = parseFloat(manualApy);
    const cleanName = manualName.trim() || 'Custom Account';
    const pickedDef = resolveInstitutionDefinition(manualInstitutionId);
    const cleanInst =
      manualInstitution.trim() ||
      (pickedDef.category !== 'generic' ? pickedDef.name : 'Manual Ledger');
    const resolvedInstId =
      pickedDef.category !== 'generic'
        ? pickedDef.id
        : matchInstitutionFromText(cleanInst, cleanName) || manualInstitutionId;
    const cleanMask =
      manualMask.trim().replace(/\D/g, '').slice(-4) ||
      String(Math.floor(1000 + Math.random() * 9000));

    const newAccId = `acc-manual-${Date.now()}`;
    const roundedBal = Number(numericBalance.toFixed(2));
    const newAccount: Account = {
      id: newAccId,
      name: cleanName,
      institution: cleanInst,
      institutionId: resolvedInstId,
      type: manualType,
      subtype:
        manualType === 'credit'
          ? 'credit_card'
          : manualType === 'investment'
          ? 'brokerage'
          : manualSubtype,
      mask: cleanMask,
      balance: roundedBal,
      startingBalance: roundedBal,
      manualBalanceOverride: roundedBal,
      balanceAnchoredAt: new Date().toISOString(),
      apy:
        manualType === 'cash' && Number.isFinite(numericApy)
          ? numericApy
          : undefined,
      lastSynced: 'Added manually',
      source: 'manual',
    };

    const optionalHolding: InvestmentHolding | undefined =
      manualType === 'investment' && numericBalance > 0
        ? {
            id: `hold-manual-${Date.now()}`,
            ticker: 'PORTFOLIO',
            name: `${cleanName} Core Balance`,
            accountId: newAccId,
            accountName: cleanName,
            shares: 1,
            costBasis: Number(numericBalance.toFixed(2)),
            currentPrice: Number(numericBalance.toFixed(2)),
            assetClass: 'U.S. Equities',
            dayChangePercent: 0,
          }
        : undefined;

    onAddManualAccount(newAccount, optionalHolding);
    setManualName('');
    setManualInstitutionId('generic_checking');
    setManualInstitution('');
    setManualBalance('');
    setManualMask('');
    setManualApy('');
    handleCloseModal();
  };

  const handleCreateAlternativeAsset = (e: React.FormEvent) => {
    e.preventDefault();
    const numericValue = Math.abs(parseFloat(assetValue) || 0);
    const numericCost = Math.abs(parseFloat(assetCostBasis) || numericValue);
    const cleanTitle =
      assetName.trim() ||
      (assetCategory === 'Real Estate'
        ? 'Primary Residence'
        : assetCategory === 'Crypto'
        ? 'Digital Asset Wallet'
        : 'Tracked Asset');

    const newAccId = `acc-asset-${Date.now()}`;
    const isInvestmentType = assetCategory === 'Crypto';

    const newAccount: Account = {
      id: newAccId,
      name: cleanTitle,
      institution:
        assetCategory === 'Real Estate'
          ? 'Real Estate Property'
          : assetCategory === 'Crypto'
          ? 'Crypto Custody'
          : assetCategory,
      type: isInvestmentType ? 'investment' : 'cash',
      subtype: isInvestmentType ? 'brokerage' : 'savings',
      mask:
        assetTickerOrAddress.trim().slice(0, 4).toUpperCase() ||
        (assetCategory === 'Real Estate' ? 'PROP' : 'ASSET'),
      balance: Number(numericValue.toFixed(2)),
      lastSynced: 'Updated today',
      source: 'manual',
    };

    const optionalHolding: InvestmentHolding | undefined = isInvestmentType
      ? {
          id: `hold-crypto-${Date.now()}`,
          ticker:
            assetTickerOrAddress.trim().toUpperCase() || 'BTC',
          name: cleanTitle,
          accountId: newAccId,
          accountName: cleanTitle,
          shares: 1,
          costBasis: Number(numericCost.toFixed(2)),
          currentPrice: Number(numericValue.toFixed(2)),
          assetClass: 'Crypto/Digital Assets',
          dayChangePercent: 1.2,
        }
      : undefined;

    onAddManualAccount(newAccount, optionalHolding);
    setAssetName('');
    setAssetTickerOrAddress('');
    setAssetValue('');
    setAssetCostBasis('');
    handleCloseModal();
  };

  return (
    <div
      className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-account-modal-title"
      data-testid="unified-add-account-modal"
    >
      <div className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] mogul-card rounded-2xl max-w-xl w-full p-6 space-y-5 my-8 shadow-2xl">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            {subView !== 'hub' && (
              <button
                type="button"
                onClick={() => setSubView('hub')}
                className="p-1.5 rounded-lg text-slate-500 hover:text-[#0F172A] dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
                aria-label="Back to Add an account categories"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <h2
                id="add-account-modal-title"
                className="text-lg font-bold text-[#0F172A] dark:text-slate-100"
              >
                {subView === 'hub'
                  ? 'Add an account'
                  : subView === 'manual_account'
                  ? 'Add manual account'
                  : 'Track real estate, crypto & assets'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {subView === 'hub'
                  ? 'Connect live bank feeds via Stripe Financial Connections or import PDF/CSV statements'
                  : subView === 'manual_account'
                  ? 'Track custom cash, savings, credit card, or brokerage balances locally'
                  : 'Add property equity, crypto wallets, vehicles, or custom holdings to your Net Worth'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCloseModal}
            aria-label="Close add account modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {subView === 'hub' && (
          <>
            {/* Top Search Input: "Search 10,000+ institutions..." */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                data-testid="add-account-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search 10,000+ institutions..."
                className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#00A86B] dark:focus:border-[#10B981]"
              />
            </div>

            {/* Instant Search Results if query is active */}
            {searchQuery.trim() !== '' && (
              <div className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl divide-y divide-[#E2E8F0] dark:divide-[#1E293B] overflow-hidden max-h-56 overflow-y-auto">
                {filteredInstitutions.length > 0 ? (
                  filteredInstitutions.map((inst) => (
                    <button
                      key={inst.id}
                      type="button"
                      onClick={() => {
                        handleCloseModal();
                        if (inst.category === 'crypto' && inst.id === 'zillow') {
                          setSubView('real_estate_crypto');
                        } else {
                          onLaunchBankSync(
                            inst.category === 'investments' ? 'investments' : 'banks',
                            inst.name
                          );
                        }
                      }}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left bg-white dark:bg-[#0B111E] hover:bg-emerald-50/50 dark:hover:bg-[#1E293B]/60 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <InstitutionLogo
                          institutionId={inst.id}
                          institutionName={inst.name}
                          size={32}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#0F172A] dark:text-slate-100 truncate">
                            {inst.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {inst.subtitle}
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-[#00A86B] dark:text-[#10B981] shrink-0" />
                    </button>
                  ))
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      const q = searchQuery.trim();
                      handleCloseModal();
                      onLaunchBankSync('banks', q);
                    }}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left bg-white dark:bg-[#0B111E] hover:bg-emerald-50/50 dark:hover:bg-[#1E293B]/60 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <Building2 className="w-5 h-5 text-[#00A86B] dark:text-[#10B981]" />
                      <div>
                        <div className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                          Connect &ldquo;{searchQuery.trim()}&rdquo; via Stripe Financial Connections
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Search across 10,000+ live banks &amp; credit unions
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#00A86B] dark:text-[#10B981] shrink-0" />
                  </button>
                )}
              </div>
            )}

            {/* 4 Clean Interactive Category Rows with Institution Logo Badges and Right Arrows (→) */}
            <div className="space-y-2.5">
              {/* Row 1: Banks & credit cards */}
              <button
                type="button"
                data-testid="add-account-row-banks"
                onClick={() => {
                  handleCloseModal();
                  onLaunchBankSync('banks');
                }}
                className="w-full p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#0B111E] hover:border-[#00A86B] dark:hover:border-[#10B981] hover:bg-emerald-50/20 dark:hover:bg-[#1E293B]/40 transition-all flex items-center justify-between gap-4 text-left group cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-[#00A86B]/20 flex items-center justify-center shrink-0">
                    <Landmark className="w-5 h-5 text-[#00A86B] dark:text-[#10B981]" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                        Banks &amp; credit cards
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                        · {counts.banksAndCards} added
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      1-click Stripe Financial Connections primary sync (with Plaid fallback)
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {/* Mini Institution Logo Badges */}
                  <div className="hidden sm:flex items-center -space-x-1">
                    <InstitutionLogo institutionId="chase" size={24} className="ring-2 ring-white dark:ring-[#0B111E] rounded-md" />
                    <InstitutionLogo institutionId="amex" size={24} className="ring-2 ring-white dark:ring-[#0B111E] rounded-md" />
                    <InstitutionLogo institutionId="capital_one" size={24} className="ring-2 ring-white dark:ring-[#0B111E] rounded-md" />
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#00A86B] dark:group-hover:text-[#10B981] group-hover:translate-x-0.5 transition-all" />
                </div>
              </button>

              {/* Row 2: Investments & loans */}
              <button
                type="button"
                data-testid="add-account-row-investments"
                onClick={() => {
                  handleCloseModal();
                  onLaunchBankSync('investments');
                }}
                className="w-full p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#0B111E] hover:border-[#00A86B] dark:hover:border-[#10B981] hover:bg-emerald-50/20 dark:hover:bg-[#1E293B]/40 transition-all flex items-center justify-between gap-4 text-left group cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-500/20 flex items-center justify-center shrink-0">
                    <TrendingUp className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                        Investments &amp; loans
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                        · {counts.investmentsAndLoans} added
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      Brokerage, 401(k), Roth IRA, and loan accounts
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="hidden sm:flex items-center -space-x-1">
                    <InstitutionLogo institutionId="vanguard" size={24} className="ring-2 ring-white dark:ring-[#0B111E] rounded-md" />
                    <InstitutionLogo institutionId="fidelity" size={24} className="ring-2 ring-white dark:ring-[#0B111E] rounded-md" />
                    <InstitutionLogo institutionId="schwab" size={24} className="ring-2 ring-white dark:ring-[#0B111E] rounded-md" />
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#00A86B] dark:group-hover:text-[#10B981] group-hover:translate-x-0.5 transition-all" />
                </div>
              </button>

              {/* Row 3: Real estate, crypto, and more */}
              <button
                type="button"
                data-testid="add-account-row-realestate-crypto"
                onClick={() => setSubView('real_estate_crypto')}
                className="w-full p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#0B111E] hover:border-[#00A86B] dark:hover:border-[#10B981] hover:bg-emerald-50/20 dark:hover:bg-[#1E293B]/40 transition-all flex items-center justify-between gap-4 text-left group cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-500/20 flex items-center justify-center shrink-0">
                    <Home className="w-5 h-5 text-[#F59E0B]" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                        Real estate, crypto, and more
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                        · {counts.cryptoAndProperty} added
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      Track property equity, vehicles, or Bitcoin &amp; digital asset holdings
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="hidden sm:flex items-center -space-x-1">
                    <InstitutionLogo institutionId="coinbase" size={24} className="ring-2 ring-white dark:ring-[#0B111E] rounded-md" />
                    <InstitutionLogo institutionId="generic_property" size={24} className="ring-2 ring-white dark:ring-[#0B111E] rounded-md" />
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#00A86B] dark:group-hover:text-[#10B981] group-hover:translate-x-0.5 transition-all" />
                </div>
              </button>

              {/* Row 4: Import transaction & balance history */}
              <button
                type="button"
                data-testid="add-account-row-import-statement"
                onClick={() => {
                  handleCloseModal();
                  onLaunchStatementImport();
                }}
                className="w-full p-4 rounded-xl border border-[#E2E8F0] dark:border-[#1E293B] bg-white dark:bg-[#0B111E] hover:border-[#00A86B] dark:hover:border-[#10B981] hover:bg-emerald-50/20 dark:hover:bg-[#1E293B]/40 transition-all flex items-center justify-between gap-4 text-left group cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-purple-50 dark:bg-purple-950/50 border border-purple-500/20 flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                        Import transaction &amp; balance history
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      Import from PDF or CSV statement · Instant $0 rule engine &amp; AI extraction
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="hidden sm:inline text-[11px] font-mono font-semibold text-[#00A86B] dark:text-[#10B981]">
                    PDF / CSV
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#00A86B] dark:group-hover:text-[#10B981] group-hover:translate-x-0.5 transition-all" />
                </div>
              </button>
            </div>

            {/* Bottom Centered Button: "Add manual account" */}
            <div className="pt-3 border-t border-[#E2E8F0] dark:border-[#1E293B] flex flex-col items-center gap-2">
              <button
                type="button"
                data-testid="add-manual-account-btn"
                onClick={() => setSubView('manual_account')}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold text-[#0F172A] dark:text-slate-100 bg-slate-100 dark:bg-[#0B111E] hover:bg-slate-200 dark:hover:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[#00A86B] dark:text-[#10B981]" />
                <span>Add manual account</span>
              </button>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Shield className="w-3.5 h-3.5 text-[#00A86B] dark:text-[#10B981]" />
                <span>256-bit read-only encryption · Local-first &amp; encrypted cross-device sync</span>
              </div>
            </div>
          </>
        )}

        {subView === 'manual_account' && (
          <form onSubmit={handleCreateManualAccount} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Institution Logo &amp; Bank
              </label>
              <InstitutionPickerDropdown
                value={manualInstitutionId}
                onChange={(instId) => {
                  setManualInstitutionId(instId);
                  const def = resolveInstitutionDefinition(instId);
                  if (def.category !== 'generic') {
                    setManualInstitution(def.name);
                  }
                  if (def.defaultAccountType === 'credit') {
                    setManualType('credit');
                    setManualSubtype('credit_card');
                  } else if (def.defaultAccountType === 'investment') {
                    setManualType('investment');
                    setManualSubtype('brokerage');
                  } else if (def.defaultSubtype === 'savings') {
                    setManualType('cash');
                    setManualSubtype('savings');
                  }
                }}
                accountTypeHint={manualType}
                accountSubtypeHint={manualSubtype}
                testId="manual-account-institution-picker"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Account Name
                </label>
                <input
                  type="text"
                  required
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="e.g. Ally High-Yield Savings"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Custom Institution Name (optional)
                </label>
                <input
                  type="text"
                  value={manualInstitution}
                  onChange={(e) => setManualInstitution(e.target.value)}
                  placeholder="e.g. Ally Bank"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Account Category
                </label>
                <select
                  value={manualType}
                  onChange={(e) =>
                    setManualType(e.target.value as 'cash' | 'credit' | 'investment')
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100"
                >
                  <option value="cash">Cash / Checking / Savings</option>
                  <option value="credit">Credit Card / Line of Credit</option>
                  <option value="investment">Brokerage / Retirement (401k / IRA)</option>
                </select>
              </div>

              {manualType === 'cash' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Account Subtype
                  </label>
                  <select
                    value={manualSubtype}
                    onChange={(e) =>
                      setManualSubtype(e.target.value as Account['subtype'])
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100"
                  >
                    <option value="checking">Checking</option>
                    <option value="savings">High-Yield Savings</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Last 4 Digits (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={manualMask}
                    onChange={(e) => setManualMask(e.target.value)}
                    placeholder="4821"
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {manualType === 'credit' ? 'Current Balance Owed ($)' : 'Current Balance ($)'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  data-testid="add-account-balance-input"
                  value={manualBalance}
                  onChange={(e) => setManualBalance(e.target.value)}
                  placeholder={manualType === 'credit' ? 'e.g., 1450.00' : '12500.00'}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100"
                />
                {manualType === 'credit' && (
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Enter the amount you currently owe on this card
                  </p>
                )}
              </div>

              {manualType === 'cash' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Current APY % (Optional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={manualApy}
                    onChange={(e) => setManualApy(e.target.value)}
                    placeholder="4.25"
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0] dark:border-[#1E293B]">
              <button
                type="button"
                onClick={() => setSubView('hub')}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E293B] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="submit-manual-account-btn"
                className="px-5 py-2 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg cursor-pointer"
              >
                Save Manual Account
              </button>
            </div>
          </form>
        )}

        {subView === 'real_estate_crypto' && (
          <form onSubmit={handleCreateAlternativeAsset} className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {(['Real Estate', 'Crypto', 'Vehicle', 'Valuables'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setAssetCategory(cat)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-colors cursor-pointer ${
                    assetCategory === cat
                      ? 'bg-[#00A86B] text-white border-[#00A86B]'
                      : 'bg-slate-50 dark:bg-[#0B111E] text-slate-700 dark:text-slate-300 border-[#E2E8F0] dark:border-[#1E293B]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {assetCategory === 'Real Estate'
                    ? 'Property Name / Residence'
                    : assetCategory === 'Crypto'
                    ? 'Wallet or Exchange Name'
                    : 'Asset Description'}
                </label>
                <input
                  type="text"
                  required
                  value={assetName}
                  onChange={(e) => setAssetName(e.target.value)}
                  placeholder={
                    assetCategory === 'Real Estate'
                      ? 'e.g. San Francisco Townhome Equity'
                      : assetCategory === 'Crypto'
                      ? 'e.g. Ledger Cold Storage (BTC)'
                      : 'e.g. 2024 Rivian R1S'
                  }
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {assetCategory === 'Crypto' ? 'Ticker Symbol' : 'Identifier / Zip Code'}
                </label>
                <input
                  type="text"
                  value={assetTickerOrAddress}
                  onChange={(e) => setAssetTickerOrAddress(e.target.value)}
                  placeholder={assetCategory === 'Crypto' ? 'BTC or ETH' : '94107'}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Current Market Value / Net Equity ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={assetValue}
                  onChange={(e) => setAssetValue(e.target.value)}
                  placeholder="250000.00"
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Original Cost Basis ($) (Optional)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={assetCostBasis}
                  onChange={(e) => setAssetCostBasis(e.target.value)}
                  placeholder="200000.00"
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-[#E2E8F0] dark:border-[#1E293B] bg-slate-50 dark:bg-[#0B111E] text-[#0F172A] dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0] dark:border-[#1E293B]">
              <button
                type="button"
                onClick={() => setSubView('hub')}
                className="px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E293B] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-xs font-bold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-lg cursor-pointer"
              >
                Add to Net Worth
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
