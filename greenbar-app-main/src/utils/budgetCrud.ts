import type {
  BudgetCategory,
  MembershipSubscription,
  MerchantRule,
  Transaction,
} from '../types/finance';
import { INITIAL_BUDGETS } from './demoData';
import {
  ALL_STANDARD_CATEGORY_NAMES,
  DEFAULT_CATEGORIES,
  getBudgetCategoryMeta,
  normalizeBudgetCategory,
  normalizeCategoryKey,
} from './financeEngine';

export const HIDDEN_BUDGET_CATEGORIES_STORAGE_KEY = 'greenbar_hidden_budget_categories';

const BUILT_IN_KEYS_SET = new Set<string>([
  ...INITIAL_BUDGETS.map((b) => normalizeCategoryKey(b.category)),
  ...ALL_STANDARD_CATEGORY_NAMES.map((n) => normalizeCategoryKey(n)),
  ...DEFAULT_CATEGORIES.map((n) => normalizeCategoryKey(n)),
  'paychecks',
  'income',
  'other income',
  'rent',
  'mortgage',
  'rental income',
  'property expenses',
]);

export function isBuiltInBudgetCategory(category: string, budgetId?: string): boolean {
  if (budgetId && INITIAL_BUDGETS.some((b) => b.id === budgetId)) return true;
  return BUILT_IN_KEYS_SET.has(normalizeCategoryKey(category));
}

export function filterHiddenBudgets(
  budgets: BudgetCategory[],
  hiddenCategories: string[]
): BudgetCategory[] {
  if (!hiddenCategories || hiddenCategories.length === 0) return budgets;
  const hiddenSet = new Set(hiddenCategories.map((c) => normalizeCategoryKey(c)));
  return budgets.filter((b) => !hiddenSet.has(normalizeCategoryKey(b.category)));
}

export interface RenameBudgetResult {
  error?: string;
  budgets: BudgetCategory[];
  transactions: Transaction[];
  rules: MerchantRule[];
  subscriptions: MembershipSubscription[];
  hiddenCategories: string[];
  oldCategoryName: string;
  newCategoryName: string;
}

export function renameBudgetCategoryCascade(args: {
  budgets: BudgetCategory[];
  transactions: Transaction[];
  rules: MerchantRule[];
  subscriptions: MembershipSubscription[];
  hiddenCategories: string[];
  budgetId: string;
  newName: string;
  newLimit: number;
  newGroup?: string;
  newKind?: 'income' | 'expense';
  rolloverEnabled?: boolean;
  allowNegativeRollover?: boolean;
}): RenameBudgetResult {
  const target = args.budgets.find((b) => b.id === args.budgetId);
  if (!target) {
    return {
      error: 'Budget category not found.',
      budgets: args.budgets,
      transactions: args.transactions,
      rules: args.rules,
      subscriptions: args.subscriptions,
      hiddenCategories: args.hiddenCategories,
      oldCategoryName: '',
      newCategoryName: '',
    };
  }

  const trimmedName = args.newName.trim();
  if (!trimmedName) {
    return {
      error: 'Category name cannot be empty.',
      budgets: args.budgets,
      transactions: args.transactions,
      rules: args.rules,
      subscriptions: args.subscriptions,
      hiddenCategories: args.hiddenCategories,
      oldCategoryName: target.category,
      newCategoryName: trimmedName,
    };
  }

  const oldKey = normalizeCategoryKey(target.category);
  const newKey = normalizeCategoryKey(trimmedName);

  const duplicate = args.budgets.find(
    (b) => b.id !== args.budgetId && normalizeCategoryKey(b.category) === newKey
  );
  if (duplicate) {
    return {
      error: `A category named "${duplicate.category}" already exists.`,
      budgets: args.budgets,
      transactions: args.transactions,
      rules: args.rules,
      subscriptions: args.subscriptions,
      hiddenCategories: args.hiddenCategories,
      oldCategoryName: target.category,
      newCategoryName: trimmedName,
    };
  }

  const safeLimit = Number.isFinite(args.newLimit) && args.newLimit >= 0
    ? Number(args.newLimit.toFixed(2))
    : target.monthlyLimit;

  const updatedBudgets = args.budgets.map((b) => {
    if (b.id !== args.budgetId) return b;
    const pos = args.rolloverEnabled ?? b.allowPositiveRollover ?? b.rolloverEnabled;
    const neg =
      args.allowNegativeRollover ?? b.allowNegativeRollover ?? b.negativeRolloverEnabled ?? false;
    return normalizeBudgetCategory({
      ...b,
      category: trimmedName,
      monthlyLimit: safeLimit,
      group: args.newGroup ?? b.group,
      kind: args.newKind ?? b.kind,
      rolloverEnabled: Boolean(pos),
      allowPositiveRollover: Boolean(pos),
      negativeRolloverEnabled: Boolean(neg),
      allowNegativeRollover: Boolean(neg),
    });
  });

  const nameChanged = oldKey !== newKey;

  // Record old built-in key as hidden so it never resurrects on refresh; unhide new name if previously hidden
  let nextHidden = args.hiddenCategories.filter((k) => normalizeCategoryKey(k) !== newKey);
  if (nameChanged && isBuiltInBudgetCategory(target.category, target.id)) {
    if (!nextHidden.some((k) => normalizeCategoryKey(k) === oldKey)) {
      nextHidden = [...nextHidden, oldKey];
    }
  }

  const updatedTransactions = nameChanged
    ? args.transactions.map((tx) => {
        const txMatches = normalizeCategoryKey(tx.category) === oldKey;
        const splitsMatch =
          tx.isSplit &&
          Array.isArray(tx.splits) &&
          tx.splits.some((s) => normalizeCategoryKey(s.category) === oldKey);
        if (!txMatches && !splitsMatch) return tx;
        return {
          ...tx,
          category: txMatches ? trimmedName : tx.category,
          splits: splitsMatch
            ? tx.splits!.map((s) =>
                normalizeCategoryKey(s.category) === oldKey ? { ...s, category: trimmedName } : s
              )
            : tx.splits,
        };
      })
    : args.transactions;

  const updatedRules = nameChanged
    ? args.rules.map((r) =>
        normalizeCategoryKey(r.category) === oldKey ? { ...r, category: trimmedName } : r
      )
    : args.rules;

  const updatedSubscriptions = nameChanged
    ? args.subscriptions.map((s) =>
        normalizeCategoryKey(s.category || '') === oldKey ? { ...s, category: trimmedName } : s
      )
    : args.subscriptions;

  return {
    budgets: updatedBudgets,
    transactions: updatedTransactions,
    rules: updatedRules,
    subscriptions: updatedSubscriptions,
    hiddenCategories: nextHidden,
    oldCategoryName: target.category,
    newCategoryName: trimmedName,
  };
}

export interface DeleteBudgetResult {
  budgets: BudgetCategory[];
  transactions: Transaction[];
  hiddenCategories: string[];
  deletedCategoryName: string;
}

export function deleteBudgetCategoryCascade(args: {
  budgets: BudgetCategory[];
  transactions: Transaction[];
  hiddenCategories: string[];
  budgetId: string;
  reassignToCategory?: string; // undefined or '' keeps transactions untouched
}): DeleteBudgetResult {
  const target = args.budgets.find((b) => b.id === args.budgetId);
  if (!target) {
    return {
      budgets: args.budgets,
      transactions: args.transactions,
      hiddenCategories: args.hiddenCategories,
      deletedCategoryName: '',
    };
  }

  const targetKey = normalizeCategoryKey(target.category);
  const nextBudgets = args.budgets.filter((b) => b.id !== args.budgetId);

  let nextHidden = args.hiddenCategories;
  if (
    isBuiltInBudgetCategory(target.category, target.id) &&
    !nextHidden.some((k) => normalizeCategoryKey(k) === targetKey)
  ) {
    nextHidden = [...nextHidden, targetKey];
  }

  const reassignTarget = args.reassignToCategory?.trim();
  const nextTransactions = reassignTarget
    ? args.transactions.map((tx) => {
        const txMatches = normalizeCategoryKey(tx.category) === targetKey;
        const splitsMatch =
          tx.isSplit &&
          Array.isArray(tx.splits) &&
          tx.splits.some((s) => normalizeCategoryKey(s.category) === targetKey);
        if (!txMatches && !splitsMatch) return tx;
        return {
          ...tx,
          category: txMatches ? reassignTarget : tx.category,
          splits: splitsMatch
            ? tx.splits!.map((s) =>
                normalizeCategoryKey(s.category) === targetKey
                  ? { ...s, category: reassignTarget }
                  : s
              )
            : tx.splits,
        };
      })
    : args.transactions;

  return {
    budgets: nextBudgets,
    transactions: nextTransactions,
    hiddenCategories: nextHidden,
    deletedCategoryName: target.category,
  };
}

export function restoreHiddenDefaultBudget(args: {
  budgets: BudgetCategory[];
  hiddenCategories: string[];
  categoryKey: string;
}): {
  budgets: BudgetCategory[];
  hiddenCategories: string[];
  restoredName: string;
} {
  const targetKey = normalizeCategoryKey(args.categoryKey);
  const nextHidden = args.hiddenCategories.filter((k) => normalizeCategoryKey(k) !== targetKey);
  const alreadyExists = args.budgets.some((b) => normalizeCategoryKey(b.category) === targetKey);
  if (alreadyExists) {
    const existing = args.budgets.find((b) => normalizeCategoryKey(b.category) === targetKey)!;
    return {
      budgets: args.budgets,
      hiddenCategories: nextHidden,
      restoredName: existing.category,
    };
  }

  const template = INITIAL_BUDGETS.find((b) => normalizeCategoryKey(b.category) === targetKey);
  const displayName =
    template?.category ||
    ALL_STANDARD_CATEGORY_NAMES.find((n) => normalizeCategoryKey(n) === targetKey) ||
    args.categoryKey;
  const meta = getBudgetCategoryMeta(displayName);
  const restored: BudgetCategory = template
    ? normalizeBudgetCategory({ ...template })
    : normalizeBudgetCategory({
        id: `b-restored-${targetKey.replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
        category: displayName,
        monthlyLimit: 0,
        rolloverEnabled: false,
        group: meta.group,
        icon: meta.icon,
        kind: meta.kind,
      });

  return {
    budgets: [...args.budgets, restored],
    hiddenCategories: nextHidden,
    restoredName: restored.category,
  };
}
