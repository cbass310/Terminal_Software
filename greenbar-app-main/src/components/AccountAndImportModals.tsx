import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  FileSpreadsheet,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { Account, ImportBatchRecord, Transaction } from '../types/finance';
import {
  INSTITUTION_OPTIONS,
  INSTITUTIONS,
  resolveInstitutionDefinition,
  resolveInstitutionIdForAccount,
} from '../utils/institutions';
import { InstitutionLogo } from './InstitutionLogo';

interface InstitutionPickerDropdownProps {
  value: string;
  onChange: (institutionId: string) => void;
  accountTypeHint?: Account['type'];
  accountSubtypeHint?: Account['subtype'];
  testId?: string;
  compact?: boolean;
}

export const InstitutionPickerDropdown: React.FC<InstitutionPickerDropdownProps> = ({
  value,
  onChange,
  accountTypeHint,
  accountSubtypeHint,
  testId = 'institution-picker-btn',
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const resolvedDef = resolveInstitutionDefinition(value);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = INSTITUTION_OPTIONS;
    if (!q) return list;
    return list.filter(
      (inst) =>
        inst.name.toLowerCase().includes(q) ||
        inst.shortName.toLowerCase().includes(q) ||
        inst.keywords.some((k) => k.includes(q)) ||
        inst.subtitle.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <div className="relative">
      <button
        type="button"
        data-testid={testId}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2 bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-[#1E293B] hover:border-[#00A86B] rounded-md text-left transition-colors cursor-pointer ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3 py-2 text-sm'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <InstitutionLogo
            institutionId={resolvedDef.id}
            accountType={accountTypeHint}
            accountSubtype={accountSubtypeHint}
            size={compact ? 20 : 24}
          />
          <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
            {resolvedDef.name}
          </span>
        </div>
        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 right-0 mt-1 z-50 bg-white dark:bg-[#111A2E] border border-slate-200 dark:border-[#1E293B] rounded-lg shadow-xl overflow-hidden">
          <div className="p-2 border-b border-slate-100 dark:border-[#1E293B]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Chase, Amex, SoFi, Fidelity..."
                autoFocus
                className="w-full pl-8 pr-2 py-1.5 text-xs bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-[#1E293B] rounded text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#00A86B]"
              />
            </div>
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-[#1E293B]/60">
            {filtered.length === 0 ? (
              <div className="px-3 py-3 text-xs text-slate-500 text-center">
                No matching institution — select &ldquo;Other Checking / Cash&rdquo; or another generic type below.
              </div>
            ) : (
              filtered.map((inst) => {
                const isSelected = inst.id === resolvedDef.id;
                return (
                  <button
                    key={inst.id}
                    type="button"
                    onClick={() => {
                      onChange(inst.id);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-[#1E293B]/50 transition-colors cursor-pointer ${
                      isSelected ? 'bg-emerald-50/70 dark:bg-emerald-950/30' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <InstitutionLogo institutionId={inst.id} size={22} />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {inst.name}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {inst.subtitle}
                        </div>
                      </div>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#00A86B] shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

interface EditBankAccountModalProps {
  isOpen: boolean;
  account: Account | null;
  focusField?: 'balance' | 'name';
  onClose: () => void;
  onSave: (updated: Account) => void;
}

export const EditBankAccountModal: React.FC<EditBankAccountModalProps> = ({
  isOpen,
  account,
  focusField = 'name',
  onClose,
  onSave,
}) => {
  const balanceInputRef = React.useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState(account?.name || '');
  const [institutionId, setInstitutionId] = useState(
    account ? resolveInstitutionIdForAccount(account) : 'generic_checking'
  );
  const [accountCategory, setAccountCategory] = useState<
    'checking' | 'savings' | 'credit_card' | 'investment'
  >(() => {
    if (!account) return 'checking';
    if (account.type === 'credit') return 'credit_card';
    if (account.type === 'investment') return 'investment';
    return account.subtype === 'savings' ? 'savings' : 'checking';
  });
  const [mask, setMask] = useState(account?.mask || '');
  const [balance, setBalance] = useState(
    account ? String(account.balance ?? 0) : '0'
  );
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (!isOpen || !account) return;
    setName(account.name);
    setInstitutionId(resolveInstitutionIdForAccount(account));
    if (account.type === 'credit') setAccountCategory('credit_card');
    else if (account.type === 'investment') setAccountCategory('investment');
    else setAccountCategory(account.subtype === 'savings' ? 'savings' : 'checking');
    setMask(account.mask === '0000' ? '' : account.mask || '');
    setBalance(String(account.balance ?? 0));
    setError('');
    if (focusField === 'balance') {
      setTimeout(() => {
        balanceInputRef.current?.focus();
        balanceInputRef.current?.select();
      }, 40);
    }
  }, [isOpen, account, focusField]);

  if (!isOpen || !account) return null;

  const derivedType: Account['type'] =
    accountCategory === 'credit_card'
      ? 'credit'
      : accountCategory === 'investment'
        ? 'investment'
        : 'cash';
  const derivedSubtype: Account['subtype'] =
    accountCategory === 'credit_card'
      ? 'credit_card'
      : accountCategory === 'investment'
        ? account.subtype === 'retirement'
          ? 'retirement'
          : 'brokerage'
        : accountCategory === 'savings'
          ? 'savings'
          : 'checking';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Account name is required.');
      return;
    }
    const parsedBal = parseFloat(balance);
    if (!Number.isFinite(parsedBal)) {
      setError('Enter a valid balance amount.');
      return;
    }
    const normalizedBal =
      derivedType === 'credit'
        ? Number(Math.abs(parsedBal).toFixed(2))
        : Number(parsedBal.toFixed(2));
    const instDef = INSTITUTIONS[institutionId] || resolveInstitutionDefinition(institutionId);
    const cleanMask = mask.replace(/\D/g, '').slice(-4) || '0000';

    onSave({
      ...account,
      name: cleanName,
      institutionId: instDef.id,
      institution:
        instDef.category === 'generic'
          ? account.institution || instDef.name
          : instDef.name,
      type: derivedType,
      subtype: derivedSubtype,
      mask: cleanMask,
      balance: normalizedBal,
      manualBalanceOverride: normalizedBal,
      balanceAnchoredAt: new Date().toISOString(),
    });
    onClose();
  };

  return (
    <div
      className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-bank-account-title"
      data-testid="edit-bank-account-modal"
    >
      <div className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <InstitutionLogo
              institutionId={institutionId}
              accountType={derivedType}
              accountSubtype={derivedSubtype}
              size={28}
            />
            <h3
              id="edit-bank-account-title"
              className="text-base font-bold text-[#0F172A] dark:text-slate-100 truncate"
            >
              Edit Account
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit account modal"
            className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Institution Logo
            </label>
            <InstitutionPickerDropdown
              value={institutionId}
              onChange={setInstitutionId}
              accountTypeHint={derivedType}
              accountSubtypeHint={derivedSubtype}
              testId="edit-account-institution-picker"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Account Name
            </label>
            <input
              type="text"
              data-testid="edit-account-name-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-[#1E293B] rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Account Type
            </label>
            <select
              data-testid="edit-account-type-select"
              value={accountCategory}
              onChange={(e) =>
                setAccountCategory(
                  e.target.value as 'checking' | 'savings' | 'credit_card' | 'investment'
                )
              }
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-[#1E293B] rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
            >
              <option value="checking">Checking (Cash Asset)</option>
              <option value="savings">Savings / HYSA (Cash Asset)</option>
              <option value="credit_card">Credit Card (Debt / Liability)</option>
              <option value="investment">Investment / Brokerage</option>
            </select>
            {account.type !== 'credit' && accountCategory === 'credit_card' && (
              <p className="mt-1 text-[11px] text-[#00A86B] dark:text-[#10B981] font-medium">
                Moving this account to Credit Cards &amp; Total Debt immediately upon save.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Last 4 Digits
              </label>
              <input
                type="text"
                maxLength={4}
                placeholder="Optional"
                value={mask}
                onChange={(e) => setMask(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-[#1E293B] rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {accountCategory === 'credit_card' ? 'Current Balance Owed ($)' : 'Current Balance ($)'}
              </label>
              <input
                ref={balanceInputRef}
                type="number"
                step="0.01"
                data-testid="edit-account-balance-input"
                placeholder={accountCategory === 'credit_card' ? 'e.g., 1450.00' : '0.00'}
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-[#1E293B] rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00A86B]"
              />
              {accountCategory === 'credit_card' && (
                <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                  Enter the amount you currently owe on this card
                </p>
              )}
            </div>
          </div>

          {error && (
            <div className="text-xs text-red-600 dark:text-red-400 font-medium">{error}</div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="save-edit-account-btn"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] rounded-md cursor-pointer"
            >
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface DeleteBankAccountModalProps {
  isOpen: boolean;
  account: Account | null;
  linkedTransactionCount: number;
  onClose: () => void;
  onConfirm: (accountId: string, deleteLinkedTransactions: boolean) => void;
}

export const DeleteBankAccountModal: React.FC<DeleteBankAccountModalProps> = ({
  isOpen,
  account,
  linkedTransactionCount,
  onClose,
  onConfirm,
}) => {
  const [deleteTxs, setDeleteTxs] = useState(true);

  React.useEffect(() => {
    if (isOpen) setDeleteTxs(true);
  }, [isOpen, account?.id]);

  if (!isOpen || !account) return null;

  return (
    <div
      className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-bank-account-title"
      data-testid="delete-bank-account-modal"
    >
      <div className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-red-200 dark:border-red-900/60 rounded-xl max-w-md w-full p-5 sm:p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <InstitutionLogo
              institutionId={account.institutionId}
              institutionName={account.institution}
              accountName={account.name}
              accountType={account.type}
              accountSubtype={account.subtype}
              size={32}
            />
            <div className="min-w-0">
              <h3
                id="delete-bank-account-title"
                className="text-base font-bold text-[#0F172A] dark:text-slate-100 truncate"
              >
                Delete {account.name}?
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {account.institution}
                {account.mask && account.mask !== '0000' ? ` · ••${account.mask}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close delete account modal"
            className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 rounded-lg bg-red-50/70 dark:bg-red-950/25 border border-red-200 dark:border-red-900/50 text-xs text-red-800 dark:text-red-200 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <span>
            This removes <strong>{account.name}</strong> from your accounts and immediately recalculates Net Worth, Total Debt, Assets, and Budget totals.
          </span>
        </div>

        {linkedTransactionCount > 0 && (
          <label className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-50 dark:bg-[#0B111E] border border-slate-200 dark:border-[#1E293B] cursor-pointer">
            <input
              type="checkbox"
              data-testid="delete-account-linked-txs-checkbox"
              checked={deleteTxs}
              onChange={(e) => setDeleteTxs(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-red-600 focus:ring-red-500"
            />
            <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
              Also delete all <strong>{linkedTransactionCount}</strong>{' '}
              {linkedTransactionCount === 1 ? 'transaction' : 'transactions'} from this account
            </span>
          </label>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="confirm-delete-bank-account-btn"
            onClick={() => {
              onConfirm(account.id, deleteTxs);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Delete Account</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface ManageImportsModalProps {
  isOpen: boolean;
  batches: ImportBatchRecord[];
  accounts: Account[];
  transactions: Transaction[];
  onClose: () => void;
  onDeleteBatch: (batchId: string, removeEmptyAccount: boolean) => void;
}

export const ManageImportsModal: React.FC<ManageImportsModalProps> = ({
  isOpen,
  batches,
  accounts,
  transactions,
  onClose,
  onDeleteBatch,
}) => {
  const [confirmBatchId, setConfirmBatchId] = useState<string | null>(null);
  const [removeEmptyAccount, setRemoveEmptyAccount] = useState(true);

  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop-enter fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manage-imports-title"
      data-testid="manage-imports-modal"
    >
      <div className="modal-scale-fade-enter bg-white dark:bg-[#111A2E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl max-w-2xl w-full p-5 sm:p-6 space-y-4 shadow-2xl max-h-[85vh] flex flex-col">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3
              id="manage-imports-title"
              className="text-base font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-2"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#00A86B]" />
              <span>Imported Statements ({batches.length})</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Undo an entire CSV or PDF statement upload in one click.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close manage imports modal"
            className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-[#1E293B] border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg">
          {batches.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No imported statement batches recorded yet. Future CSV &amp; PDF imports will appear here so you can undo an entire upload cleanly.
            </div>
          ) : (
            batches.map((batch) => {
              const linkedAcc = accounts.find((a) => a.id === batch.accountId);
              const liveBatchTxs = transactions.filter((t) => t.importBatchId === batch.id);
              const count = liveBatchTxs.length;
              const accountTotalTxs = transactions.filter((t) => t.accountId === batch.accountId).length;
              const wouldEmptyAccount = Boolean(linkedAcc && accountTotalTxs > 0 && accountTotalTxs === count);
              const isConfirming = confirmBatchId === batch.id;

              return (
                <div key={batch.id} className="p-3.5 space-y-2.5 bg-white dark:bg-[#111A2E]">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <InstitutionLogo
                        institutionId={linkedAcc?.institutionId || batch.institutionId}
                        institutionName={linkedAcc?.institution || batch.accountName}
                        accountName={linkedAcc?.name || batch.accountName}
                        accountType={linkedAcc?.type || batch.accountType}
                        accountSubtype={linkedAcc?.subtype}
                        size={28}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {batch.fileName || 'Pasted Statement Import'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span>{linkedAcc?.name || batch.accountName}</span>
                          <span>·</span>
                          <span>{count} {count === 1 ? 'transaction' : 'transactions'}</span>
                          <span>·</span>
                          <span>{new Date(batch.importedAt).toLocaleDateString()}</span>
                        </div>
                      </div>
                    </div>

                    {!isConfirming && (
                      <button
                        type="button"
                        data-testid={`delete-batch-btn-${batch.id}`}
                        onClick={() => {
                          setConfirmBatchId(batch.id);
                          setRemoveEmptyAccount(true);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 hover:bg-red-100 dark:hover:bg-red-900/50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete Entire Statement</span>
                      </button>
                    )}
                  </div>

                  {isConfirming && (
                    <div className="p-3 rounded-lg bg-red-50/80 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 space-y-2.5">
                      <div className="text-xs font-semibold text-red-800 dark:text-red-200">
                        Delete all {count} {count === 1 ? 'transaction' : 'transactions'} from &ldquo;{batch.fileName || 'Statement Import'}&rdquo;?
                      </div>
                      {wouldEmptyAccount && linkedAcc && (
                        <label className="flex items-center gap-2 text-xs text-red-800 dark:text-red-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={removeEmptyAccount}
                            onChange={(e) => setRemoveEmptyAccount(e.target.checked)}
                            className="rounded border-red-300 text-red-600"
                          />
                          <span>
                            Also remove <strong>{linkedAcc.name}</strong> (0 transactions remaining)
                          </span>
                        </label>
                      )}
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmBatchId(null)}
                          className="px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          data-testid={`confirm-delete-batch-btn-${batch.id}`}
                          onClick={() => {
                            onDeleteBatch(batch.id, wouldEmptyAccount && removeEmptyAccount);
                            setConfirmBatchId(null);
                          }}
                          className="px-3 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded cursor-pointer"
                        >
                          Confirm Delete ({count})
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#1E293B] hover:bg-slate-200 rounded-md cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
