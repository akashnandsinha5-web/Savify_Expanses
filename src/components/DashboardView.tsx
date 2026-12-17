import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  PiggyBank,
  Plus,
  Receipt,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { DashboardData, NavPage } from '../types.ts';
import { formatMoney, formatMonthLabel } from '../lib/format.ts';
import { ChartCanvas } from './ChartCanvas.tsx';

interface DashboardViewProps {
  data: DashboardData | null;
  loading: boolean;
  currency: string;
  isDark: boolean;
  onNavigate: (page: NavPage) => void;
  onOpenAddExpense: () => void;
}

export function DashboardView({
  data,
  loading,
  currency,
  isDark,
  onNavigate,
  onOpenAddExpense,
}: DashboardViewProps) {
  const barChartData = useMemo(() => {
    const series = data?.monthlySeries ?? [];
    return {
      labels: series.map((s) => formatMonthLabel(s.month)),
      datasets: [
        {
          label: 'Monthly Spending',
          data: series.map((s) => s.total),
          backgroundColor: '#16A34A',
          borderRadius: 6,
          maxBarThickness: 38,
        },
      ],
    };
  }, [data?.monthlySeries]);

  const doughnutData = useMemo(() => {
    const cats = data?.categoryBreakdown ?? [];
    if (cats.length === 0) {
      return {
        labels: ['No expenses'],
        datasets: [
          {
            data: [1],
            backgroundColor: [isDark ? '#1E293B' : '#E2E8F0'],
            borderWidth: 0,
          },
        ],
      };
    }
    return {
      labels: cats.map((c) => c.name),
      datasets: [
        {
          data: cats.map((c) => c.total),
          backgroundColor: cats.map((c) => c.color || '#16A34A'),
          borderWidth: 0,
        },
      ],
    };
  }, [data?.categoryBreakdown, isDark]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
          <div className="h-80 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { kpis } = data;
  const budgetPct = data.budgetProgress.overall.utilizationPct;
  const budgetLimit = data.budgetProgress.overall.limitAmount;

  return (
    <div className="space-y-6">
      {data.overdueCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-5 py-3.5 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
          <div className="flex items-center gap-3">
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
            <span>
              You have <strong className="tabular-nums">{data.overdueCount}</strong> overdue repayment reminder{data.overdueCount > 1 ? 's' : ''} requiring attention.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('reminders')}
            className="font-medium text-red-700 underline underline-offset-4 hover:text-red-900 dark:text-red-300 dark:hover:text-red-100 whitespace-nowrap"
          >
            Review reminders
          </button>
        </div>
      )}

      {/* 6 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-sm text-slate-500 dark:text-slate-400">
            <span>Expenses ({formatMonthLabel(data.monthKey)})</span>
            <Receipt className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {formatMoney(kpis.totalExpensesThisMonth, currency)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Today: <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">{formatMoney(kpis.todaySpending, currency)}</span>
            {kpis.highestCategory && (
              <>
                {' · '}Top: <span className="text-slate-700 dark:text-slate-200">{kpis.highestCategory.name}</span>
              </>
            )}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-sm text-slate-500 dark:text-slate-400">
            <span>Remaining Monthly Budget</span>
            <Wallet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              kpis.remainingMonthlyBudget !== null && kpis.remainingMonthlyBudget < 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {kpis.remainingMonthlyBudget !== null
              ? formatMoney(kpis.remainingMonthlyBudget, currency)
              : 'Not Set'}
          </p>
          <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>
              {budgetLimit > 0
                ? `${budgetPct.toFixed(0)}% of ${formatMoney(budgetLimit, currency)}`
                : 'Configure a monthly cap'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('budgets')}
              className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
            >
              Manage
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-sm text-slate-500 dark:text-slate-400">
            <span>Total Money Borrowed</span>
            <ArrowDownLeft className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {formatMoney(kpis.totalBorrowedOutstanding, currency)}
          </p>
          <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Outstanding to repay</span>
            <button
              type="button"
              onClick={() => onNavigate('borrowed')}
              className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
            >
              View ledger
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-sm text-slate-500 dark:text-slate-400">
            <span>Total Money Lent</span>
            <ArrowUpRight className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {formatMoney(kpis.totalLentOutstanding, currency)}
          </p>
          <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Pending collections</span>
            <button
              type="button"
              onClick={() => onNavigate('lent')}
              className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
            >
              View ledger
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-sm text-slate-500 dark:text-slate-400">
            <span>Pending Repayments</span>
            <CalendarClock className="h-4 w-4 text-slate-500 dark:text-slate-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {formatMoney(kpis.totalPendingRepaymentsAmount, currency)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">{kpis.pendingRepaymentsCount}</span> active borrowed &amp; lent records
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-sm text-slate-500 dark:text-slate-400">
            <span>Total Savings</span>
            <PiggyBank className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
            {formatMoney(kpis.totalSavings, currency)}
          </p>
          <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Across active goals</span>
            <button
              type="button"
              onClick={() => onNavigate('goals')}
              className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
            >
              View goals
            </button>
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Monthly Spending Trend
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Last 6 months of actual expenses
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
            >
              <TrendingUp className="h-3.5 w-3.5" />
              <span>Full reports</span>
            </button>
          </div>
          <ChartCanvas type="bar" data={barChartData} height={260} isDark={isDark} />
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Category Breakdown
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {formatMonthLabel(data.monthKey)} distribution
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('categories')}
              className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
            >
              Categories
            </button>
          </div>
          <ChartCanvas type="doughnut" data={doughnutData} height={260} isDark={isDark} />
        </section>
      </div>

      {/* Bottom Grid: Recent Transactions + Budget Progress & Reminders */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-800">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Recent Transactions
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Latest recorded expenses
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
            >
              View all
            </button>
          </div>

          {data.recentTransactions.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No expenses recorded yet. Start by logging your first transaction.
              </p>
              <button
                type="button"
                onClick={onOpenAddExpense}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" />
                <span>Add Expense</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.recentTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-4 px-6 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {tx.description}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {tx.categoryName} · {tx.transactionDate} · {tx.paymentMethod}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-white shrink-0">
                    {formatMoney(tx.amount, currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Budget Progress
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('budgets')}
                className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
              >
                Configure
              </button>
            </div>
            {data.budgetProgress.categories.filter((c) => c.limitAmount > 0).length === 0 &&
            budgetLimit <= 0 ? (
              <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
                No monthly budgets set for {formatMonthLabel(data.monthKey)}. Set an overall or category limit to track progress.
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                {budgetLimit > 0 && (
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Overall Monthly Budget
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {formatMoney(kpis.totalExpensesThisMonth, currency)} / {formatMoney(budgetLimit, currency)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full ${
                          budgetPct >= 100
                            ? 'bg-red-600'
                            : budgetPct >= data.budgetProgress.thresholds.highPct
                              ? 'bg-amber-600'
                              : budgetPct >= data.budgetProgress.thresholds.warnPct
                                ? 'bg-amber-500'
                                : 'bg-emerald-600'
                        }`}
                        style={{ width: `${Math.min(100, budgetPct)}%` }}
                      />
                    </div>
                  </div>
                )}
                {data.budgetProgress.categories
                  .filter((c) => c.limitAmount > 0)
                  .slice(0, 4)
                  .map((c) => (
                    <div key={c.categoryId}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {c.categoryName}
                        </span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {c.utilizationPct.toFixed(0)}% ({formatMoney(c.spentAmount, currency)})
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            c.alertLevel === 'EXCEEDED'
                              ? 'bg-red-600'
                              : c.alertLevel === 'HIGH' || c.alertLevel === 'WARNING'
                                ? 'bg-amber-500'
                                : 'bg-emerald-600'
                          }`}
                          style={{ width: `${Math.min(100, c.utilizationPct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Upcoming Reminders
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('reminders')}
                className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
              >
                All reminders
              </button>
            </div>
            {data.upcomingReminders.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
                You have no pending payment or budget reminders.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
                {data.upcomingReminders.slice(0, 4).map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {r.title}
                      </p>
                      <p
                        className={`text-xs ${
                          r.isOverdue
                            ? 'font-medium text-red-600 dark:text-red-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {r.isOverdue ? 'Overdue' : 'Due'} · {r.dueDate}
                      </p>
                    </div>
                    {r.amount !== null && (
                      <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-white shrink-0">
                        {formatMoney(r.amount, currency)}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
