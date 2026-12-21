import { resolveApiUrl } from '../lib/supabase';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Play,
  FlaskConical,
  RotateCcw,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  X,
  Database,
  Cpu,
  ShieldCheck,
} from 'lucide-react';
import {
  Account,
  BillReminder,
  BudgetCategory,
  BudgetComputedStatus,
  CloudVaultModeLabel,
  FinancialGoal,
  InvestmentHolding,
  MembershipSubscription,
  MerchantRule,
  PropertyAsset,
  QAApiConfigProbe,
  QASmokeAuditReport,
  Transaction,
  UserEntitlement,
} from '../types/finance';
import { DEFAULT_USER_ENTITLEMENT } from '../utils/financeEngine';
import {
  estimateLocalStorageKB,
  QAThemeLayoutEnvironment,
  runFullQASmokeAudit,
} from '../utils/qaSmokeAuditor';

interface QASmokeDetectorProps {
  visible: boolean;
  accounts: Account[];
  transactions: Transaction[];
  budgets: BudgetCategory[];
  budgetStatuses: BudgetComputedStatus[];
  rules: MerchantRule[];
  bills: BillReminder[];
  holdings: InvestmentHolding[];
  goals: FinancialGoal[];
  properties?: PropertyAsset[];
  subscriptions?: MembershipSubscription[];
  dismissedDuplicatePairs?: string[];
  activeCategories: string[];
  retroDark: boolean;
  hasBackupSnapshot: boolean;
  stressTestActive: boolean;
  auditTriggerVersion: number;
  entitlement?: UserEntitlement;
  cloudVaultMode?: CloudVaultModeLabel;
  cloudVaultUserEmail?: string;
  ledgerPayloadSerializable?: boolean;
  onSimulate12MonthDrop: () => void;
  onRestorePriorLedger: () => void;
}

export const QASmokeDetector: React.FC<QASmokeDetectorProps> = ({
  visible,
  accounts,
  transactions,
  budgets,
  budgetStatuses,
  rules,
  bills,
  holdings,
  goals,
  properties = [],
  subscriptions = [],
  dismissedDuplicatePairs = [],
  activeCategories,
  retroDark,
  hasBackupSnapshot,
  stressTestActive,
  auditTriggerVersion,
  entitlement = DEFAULT_USER_ENTITLEMENT,
  cloudVaultMode = 'Local-Only Mode',
  cloudVaultUserEmail,
  ledgerPayloadSerializable = true,
  onSimulate12MonthDrop,
  onRestorePriorLedger,
}) => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [report, setReport] = useState<QASmokeAuditReport | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [expandedCheckId, setExpandedCheckId] = useState<string | null>(
    'net-worth-reconciliation'
  );

  // Store latest ledger props and API probe in refs so executeAudit never triggers re-render loops
  const latestPropsRef = useRef({
    accounts,
    transactions,
    budgets,
    budgetStatuses,
    rules,
    bills,
    holdings,
    goals,
    properties,
    subscriptions,
    dismissedDuplicatePairs,
    activeCategories,
    retroDark,
    stressTestActive,
    entitlement,
    cloudVaultMode,
    cloudVaultUserEmail,
    ledgerPayloadSerializable,
  });
  latestPropsRef.current = {
    accounts,
    transactions,
    budgets,
    budgetStatuses,
    rules,
    bills,
    holdings,
    goals,
    properties,
    subscriptions,
    dismissedDuplicatePairs,
    activeCategories,
    retroDark,
    stressTestActive,
    entitlement,
    cloudVaultMode,
    cloudVaultUserEmail,
    ledgerPayloadSerializable,
  };

  const apiProbeRef = useRef<Partial<QAApiConfigProbe>>({
    reachable: true,
    stripeConfigured: false,
    plaidConfigured: false,
    defaultBankProvider: 'stripe',
    hasGeminiKey: false,
    billingEndpointsReady: true,
  });

  const hasMountedRef = useRef(false);

  const inspectDomThemeAndCharts = useCallback((): QAThemeLayoutEnvironment => {
    const isDark = latestPropsRef.current.retroDark;
    if (typeof document === 'undefined') {
      return {
        activeTheme: isDark ? 'Noir Mogul Dark' : 'Classic Light',
        htmlHasDarkClass: isDark,
        rechartsContainerCount: 1,
        rechartsPositiveDimensionCount: 1,
      };
    }

    const htmlHasDarkClass = document.documentElement.classList.contains('dark');
    const containers = Array.from(
      document.querySelectorAll('.recharts-responsive-container')
    );
    let positiveCount = 0;
    for (const el of containers) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        positiveCount++;
      }
    }

    return {
      activeTheme: htmlHasDarkClass || isDark ? 'Noir Mogul Dark' : 'Classic Light',
      htmlHasDarkClass,
      rechartsContainerCount: containers.length,
      rechartsPositiveDimensionCount:
        containers.length > 0 ? positiveCount : 1,
    };
  }, []);

  const executeAudit = useCallback(
    async (explicitUserClick = false) => {
      if (explicitUserClick) {
        setIsAuditing(true);
      }

      try {
        try {
          const res = await fetch(resolveApiUrl('/api/config'));
          if (res.ok) {
            const data = await res.json();
            apiProbeRef.current = {
              reachable: true,
              stripeConfigured: Boolean(data.stripeConfigured),
              plaidConfigured: Boolean(data.plaidConfigured),
              defaultBankProvider: data.defaultBankProvider === 'plaid' ? 'plaid' : 'stripe',
              hasGeminiKey: Boolean(data.hasGeminiKey),
              billingEndpointsReady: Boolean(data.billingEndpointsReady ?? true),
              localStorageKB: estimateLocalStorageKB(),
            };
          }
        } catch {
          apiProbeRef.current = {
            ...apiProbeRef.current,
            reachable: false,
            localStorageKB: estimateLocalStorageKB(),
          };
        }

        const current = latestPropsRef.current;
        const themeEnv = inspectDomThemeAndCharts();
        const nextReport = runFullQASmokeAudit({
          accounts: current.accounts,
          transactions: current.transactions,
          budgets: current.budgets,
          budgetStatuses: current.budgetStatuses,
          rules: current.rules,
          bills: current.bills,
          holdings: current.holdings,
          goals: current.goals,
          properties: current.properties,
          subscriptions: current.subscriptions,
          dismissedDuplicatePairs: current.dismissedDuplicatePairs,
          activeCategories: current.activeCategories,
          stressTestActive: current.stressTestActive,
          entitlement: current.entitlement,
          apiProbe: {
            ...apiProbeRef.current,
            localStorageKB: estimateLocalStorageKB(),
            cloudVaultMode: current.cloudVaultMode,
            cloudVaultUserEmail: current.cloudVaultUserEmail,
            ledgerPayloadSerializable: current.ledgerPayloadSerializable,
          },
          themeEnv,
        });

        setReport(nextReport);
      } finally {
        setIsAuditing(false);
      }
    },
    [inspectDomThemeAndCharts]
  );

  // Run once when visible, or debounced (300ms) when accounts.length / transactions.length / holdings.length / goals.length / cloudVaultMode / entitlement / auditTriggerVersion changes
  useEffect(() => {
    if (!visible) return;
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      void executeAudit(false);
      return;
    }

    const timer = setTimeout(() => {
      void executeAudit(false);
    }, 300);
    return () => clearTimeout(timer);
  }, [
    visible,
    accounts.length,
    transactions.length,
    holdings.length,
    goals.length,
    retroDark,
    stressTestActive,
    cloudVaultMode,
    entitlement.planTier,
    entitlement.maxLiveBanks,
    auditTriggerVersion,
    executeAudit,
  ]);

  if (!visible) return null;

  const currentReport =
    report ||
    runFullQASmokeAudit({
      accounts,
      transactions,
      budgets,
      budgetStatuses,
      rules,
      bills,
      holdings,
      goals,
      activeCategories,
      stressTestActive,
      entitlement,
      apiProbe: {
        ...apiProbeRef.current,
        localStorageKB: estimateLocalStorageKB(),
        cloudVaultMode,
        cloudVaultUserEmail,
        ledgerPayloadSerializable,
      },
    });

  const statusColorConfig =
    currentReport.overallStatus === 'ALL CHECKS PASS'
      ? {
          dotBg: 'bg-[#10B981]',
          dotShadow: 'shadow-[0_0_8px_#10B981]',
          text: 'text-[#00A86B] dark:text-[#10B981]',
          border: 'border-[#00A86B]/40 dark:border-[#10B981]/40',
        }
      : currentReport.overallStatus === 'WARNINGS'
      ? {
          dotBg: 'bg-[#F59E0B]',
          dotShadow: 'shadow-[0_0_8px_#F59E0B]',
          text: 'text-amber-600 dark:text-[#F59E0B]',
          border: 'border-amber-500/40 dark:border-[#F59E0B]/40',
        }
      : {
          dotBg: 'bg-[#EF4444]',
          dotShadow: 'shadow-[0_0_8px_#EF4444]',
          text: 'text-red-600 dark:text-[#EF4444]',
          border: 'border-red-500/50 dark:border-[#EF4444]/50',
        };

  const handleCopyJsonReport = async () => {
    const jsonText = JSON.stringify(currentReport, null, 2);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(jsonText);
      }
    } catch {
      // Fallback textarea copy if clipboard permission blocked in iframe
      const ta = document.createElement('textarea');
      ta.value = jsonText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 3000);
  };

  return (
    <>
      {/* 1. BOTTOM-LEFT FLOATING STATUS PILL (z-50) */}
      <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setIsDrawerOpen((prev) => !prev)}
          aria-expanded={isDrawerOpen}
          aria-label="Open QA Smoke Detector v1.0 Diagnostic Drawer"
          className={`inline-flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-white dark:bg-[#0B111E] border ${statusColorConfig.border} shadow-lg hover:border-[#00A86B] dark:hover:border-[#10B981] transition-colors cursor-pointer`}
        >
          {/* Glowing Status Dot for Live QA Prober Telemetry */}
          <span
            className={`w-2.5 h-2.5 rounded-full ${statusColorConfig.dotBg} ${statusColorConfig.dotShadow} shrink-0`}
            aria-hidden="true"
          />

          <span className="text-xs font-bold tracking-tight text-[#0F172A] dark:text-slate-100 whitespace-nowrap">
            QA Smoke Detector v1.0
          </span>

          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
            |
          </span>

          <span
            className={`text-xs font-mono font-bold tabular-nums whitespace-nowrap ${statusColorConfig.text}`}
          >
            {currentReport.passedAssertions}/{currentReport.totalAssertions} PASS
          </span>

          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 hidden sm:inline whitespace-nowrap">
            · {currentReport.overallStatus}
          </span>

          {isDrawerOpen ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          ) : (
            <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          )}
        </button>
      </div>

      {/* 2. SLIDE-UP DIAGNOSTIC & AUDIT CONSOLE DRAWER */}
      {isDrawerOpen && (
        <section
          aria-label="QA Smoke Detector & Ledger Auditor Console"
          className="fixed bottom-16 left-4 right-4 lg:right-auto lg:w-[880px] max-h-[80vh] z-50 bg-white dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Drawer Header */}
          <div className="px-5 py-3.5 bg-slate-50 dark:bg-[#111A2E] border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Activity className="w-4 h-4 text-[#00A86B] dark:text-[#10B981] shrink-0" />
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-[#0F172A] dark:text-slate-100">
                    QA Smoke Detector &amp; Ledger Auditor Console
                  </h2>
                  <span
                    className={`text-xs font-mono font-bold tabular-nums ${statusColorConfig.text}`}
                  >
                    [{currentReport.overallStatus} · {currentReport.passedAssertions}/
                    {currentReport.totalAssertions} PASS]
                  </span>
                </div>
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  TERMINAL SOFTWARE // 6-Point Financial Reconciliation &amp; 12-Month Timeline
                  Integrity Suite (Ctrl+Shift+D)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void executeAudit(true)}
                disabled={isAuditing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#00A86B] hover:bg-[#008f5a] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{isAuditing ? 'Auditing...' : 'Run Full Smoke Audit'}</span>
              </button>

              <button
                type="button"
                onClick={handleCopyJsonReport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0B111E] border border-[#E2E8F0] dark:border-[#1E293B] hover:border-[#00A86B] dark:hover:border-[#10B981] rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                {copiedJson ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#00A86B] dark:text-[#10B981]" />
                    <span className="text-[#00A86B] dark:text-[#10B981]">
                      JSON Audit Log Copied
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy JSON Audit Log</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                aria-label="Close QA Diagnostic Drawer"
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Non-Destructive Stress Test Action Bar */}
          <div className="px-5 py-3 bg-amber-50/70 dark:bg-[#111A2E]/80 border-b border-[#E2E8F0] dark:border-[#1E293B] flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-700 dark:text-slate-300">
              <span className="font-bold text-[#0F172A] dark:text-[#F59E0B]">
                Non-Destructive Stress Harness:
              </span>{' '}
              {stressTestActive
                ? '12-Month Multi-PDF Dataset active (Missing 2026-02 gap interpolated · Dining Out over budget).'
                : 'Snapshots your current ledger into a safe backup slot before injecting the 12-month test dataset.'}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onSimulate12MonthDrop();
                  setExpandedCheckId('timeline-interpolation-check');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0F172A] bg-[#F59E0B] hover:bg-[#d97706] rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                <span>Simulate 12-Month Multi-PDF Drop (With Missing-Month Gap)</span>
              </button>

              {hasBackupSnapshot && (
                <button
                  type="button"
                  onClick={onRestorePriorLedger}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restore Prior Ledger</span>
                </button>
              )}
            </div>
          </div>

          {/* Live Telemetry Summary Strip (Reconciliation + API Probe) */}
          <div className="px-5 py-2.5 bg-slate-100/70 dark:bg-[#0B111E] border-b border-[#E2E8F0] dark:border-[#1E293B] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <ShieldCheck className="w-3.5 h-3.5 text-[#00A86B] dark:text-[#10B981] shrink-0" />
              <span className="truncate">
                Net Worth:{' '}
                <strong className="text-[#0F172A] dark:text-slate-100">
                  ${currentReport.reconciliationMath.displayedNetWorth.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                  })}
                </strong>{' '}
                (Δ ${currentReport.reconciliationMath.delta.toFixed(2)})
              </span>
            </div>

            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <Database className="w-3.5 h-3.5 text-[#00A86B] dark:text-[#10B981] shrink-0" />
              <span className="truncate">
                Local Ledger: <strong>{currentReport.apiProbe.localStorageKB} KB</strong> (
                {currentReport.apiProbe.recordCounts.accounts} acc /{' '}
                {currentReport.apiProbe.recordCounts.transactions} tx)
              </span>
            </div>

            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <Cpu className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
              <span className="truncate">
                Gemini:{' '}
                <strong>{currentReport.apiProbe.hasGeminiKey ? 'LIVE' : 'Fallback'}</strong> ·
                Bank Sync: <strong>Stripe (Frontrunner) + Plaid</strong>
              </span>
            </div>
          </div>

          {/* 6-Point Financial & UI Smoke Suite Accordion List */}
          <div className="p-5 overflow-y-auto space-y-2.5 max-h-[52vh]">
            {currentReport.checks.map((check) => {
              const isExpanded = expandedCheckId === check.id;
              const passedSubCount = check.assertions.filter((a) => a.passed).length;

              return (
                <div
                  key={check.id}
                  className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg bg-white dark:bg-[#111A2E] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedCheckId((prev) => (prev === check.id ? null : check.id))
                    }
                    aria-expanded={isExpanded}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#1E293B]/40 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {check.status === 'PASS' ? (
                        <CheckCircle2 className="w-4 h-4 text-[#00A86B] dark:text-[#10B981] shrink-0" />
                      ) : check.status === 'WARNING' ? (
                        <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-[#EF4444] shrink-0" />
                      )}

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono font-bold text-slate-400">
                            0{check.checkNumber}.
                          </span>
                          <span className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                            {check.title}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 font-mono">
                          {check.summary}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span
                        className={`text-xs font-mono font-bold tabular-nums ${
                          check.status === 'PASS'
                            ? 'text-[#00A86B] dark:text-[#10B981]'
                            : check.status === 'WARNING'
                            ? 'text-[#F59E0B]'
                            : 'text-[#EF4444]'
                        }`}
                      >
                        {passedSubCount}/{check.assertions.length} PASS
                      </span>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="px-4 py-3 bg-slate-50 dark:bg-[#0B111E] border-t border-[#E2E8F0] dark:border-[#1E293B] space-y-2">
                      {check.assertions.map((assertion) => (
                        <div
                          key={assertion.id}
                          className="flex items-start justify-between gap-3 text-xs py-1 border-b last:border-b-0 border-slate-200/60 dark:border-[#1E293B]"
                        >
                          <div className="space-y-0.5">
                            <div className="font-semibold text-[#0F172A] dark:text-slate-200">
                              <span className="font-mono text-slate-400 mr-1.5">
                                [{assertion.id}]
                              </span>
                              {assertion.label}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {assertion.detail}
                            </div>
                          </div>

                          <span
                            className={`font-mono font-bold text-[11px] shrink-0 ${
                              assertion.passed
                                ? 'text-[#00A86B] dark:text-[#10B981]'
                                : assertion.severity === 'warning'
                                ? 'text-[#F59E0B]'
                                : 'text-[#EF4444]'
                            }`}
                          >
                            {assertion.passed ? 'PASS' : assertion.severity.toUpperCase()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
};
