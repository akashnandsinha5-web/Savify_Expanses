import { useEffect, useState, useCallback } from 'react';
import { AlertTriangle, CheckCircle2, Info, Pencil, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatMoney, formatMonthLabel } from '../lib/format.ts';
import type { BudgetsOverview } from '../types.ts';
import { Modal } from './Modal.tsx';

interface BudgetsViewProps {
  monthKey: string;
  onChangeMonth: (m: string) => void;
  currency: string;
  onDataChanged: () => void;
}

export function BudgetsView({
  monthKey,
  onChangeMonth,
  currency,
  onDataChanged,
}: BudgetsViewProps) {
  const [data, setData] = useState<BudgetsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [targetCategoryId, setTargetCategoryId] = useState<number | null>(null);
  const [targetLabel, setTargetLabel] = useState('Overall Monthly Budget');
  const [limitInput, setLimitInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadBudgets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(`/api/budgets?month=${encodeURIComponent(monthKey)}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load budgets');
      setData(json);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load budgets');
    } finally {
      setLoading(false);
    }
  }, [monthKey]);

  useEffect(() => {
    loadBudgets();
  }, [loadBudgets]);

  const openSetBudget = (
    categoryId: number | null,
    label: string,
    currentLimit: number,
  ) => {
    setTargetCategoryId(categoryId);
    setTargetLabel(label);
    setLimitInput(currentLimit > 0 ? String(currentLimit) : '');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const lim = Number(limitInput);
    if (!Number.isFinite(lim) || lim <= 0) {
      setFormError('Budget limit must be greater than zero.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await authFetch('/api/budgets', {
        method: 'POST',
        body: JSON.stringify({
          monthKey,
          categoryId: targetCategoryId,
          limitAmount: lim,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save budget');
      setModalOpen(false);
      await loadBudgets();
      onDataChanged();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to save budget');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApplySuggestion = async (categoryId: number, amount: number) => {
    try {
      const res = await authFetch('/api/budgets', {
        method: 'POST',
        body: JSON.stringify({ monthKey, categoryId, limitAmount: amount }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to apply budget');
      await loadBudgets();
      onDataChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to apply suggestion');
    }
  };

  const handleDeleteBudget = async (budgetId: number) => {
    try {
      const res = await authFetch(`/api/budgets/${budgetId}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to remove budget');
      await loadBudgets();
      onDataChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to remove budget');
    }
  };

  const renderAlertBadge = (level: string) => {
    if (level === 'EXCEEDED') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400">
          <AlertTriangle className="h-3.5 w-3.5" />
          Limit Reached (100%+)
        </span>
      );
    }
    if (level === 'HIGH') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
          <AlertTriangle className="h-3.5 w-3.5" />
          High Spending ({data?.thresholds.highPct}%+)
        </span>
      );
    }
    if (level === 'WARNING') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
          <Info className="h-3.5 w-3.5" />
          Warning ({data?.thresholds.warnPct}%+)
        </span>
      );
    }
    if (level === 'NORMAL') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5" />
          On Track
        </span>
      );
    }
    return <span className="text-xs text-slate-400">No Limit Set</span>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Monthly Budget Planner ({formatMonthLabel(monthKey)})
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track overall and category spending caps. Borrowed and lent money are excluded.
          </p>
        </div>

        <input
          type="month"
          value={monthKey}
          onChange={(e) => onChangeMonth(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="space-y-4">
          <div className="h-36 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
          <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
        </div>
      ) : (
        <>
          {/* Overall Monthly Budget Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Total Monthly Budget
                </p>
                <div className="mt-1 flex flex-wrap items-baseline gap-3">
                  <span className="font-mono text-3xl font-semibold text-slate-900 tabular-nums dark:text-white">
                    {data.overall.limitAmount > 0
                      ? formatMoney(data.overall.limitAmount, currency)
                      : 'Not Set'}
                  </span>
                  {renderAlertBadge(data.overall.alertLevel)}
                </div>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  Spent:{' '}
                  <span className="font-mono font-semibold tabular-nums">
                    {formatMoney(data.overall.spentAmount, currency)}
                  </span>
                  {data.overall.limitAmount > 0 && (
                    <>
                      {' · '}Remaining:{' '}
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          data.overall.remainingAmount < 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {formatMoney(data.overall.remainingAmount, currency)}
                      </span>
                    </>
                  )}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    openSetBudget(
                      null,
                      'Overall Monthly Budget',
                      data.overall.limitAmount,
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
                >
                  <Pencil className="h-4 w-4" />
                  <span>
                    {data.overall.limitAmount > 0 ? 'Edit Monthly Cap' : 'Set Monthly Cap'}
                  </span>
                </button>
                {data.overall.budgetId && (
                  <button
                    type="button"
                    onClick={() => handleDeleteBudget(data.overall.budgetId!)}
                    className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                    aria-label="Delete overall budget"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {data.overall.limitAmount > 0 && (
              <div className="mt-4">
                <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full ${
                      data.overall.alertLevel === 'EXCEEDED'
                        ? 'bg-red-600'
                        : data.overall.alertLevel === 'HIGH' ||
                            data.overall.alertLevel === 'WARNING'
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                    }`}
                    style={{
                      width: `${Math.min(100, data.overall.utilizationPct)}%`,
                    }}
                  />
                </div>
                <p className="mt-1.5 text-right font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                  {data.overall.utilizationPct.toFixed(1)}% utilized
                </p>
              </div>
            )}
          </div>

          {/* Category-wise Budgets */}
          <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Category-wise Budgets
              </h3>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.categories.map((cat) => (
                <div key={cat.categoryId} className="px-6 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3 w-3 rounded-sm shrink-0"
                        style={{ backgroundColor: cat.categoryColor || '#16A34A' }}
                      />
                      <span className="font-medium text-slate-900 dark:text-white">
                        {cat.categoryName}
                      </span>
                      {renderAlertBadge(cat.alertLevel)}
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right font-mono text-xs tabular-nums">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {formatMoney(cat.spentAmount, currency)}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {cat.limitAmount > 0
                            ? ` / ${formatMoney(cat.limitAmount, currency)}`
                            : ' spent (no limit)'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            openSetBudget(
                              cat.categoryId,
                              `${cat.categoryName} Budget`,
                              cat.limitAmount,
                            )
                          }
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          {cat.limitAmount > 0 ? 'Edit' : 'Set Limit'}
                        </button>
                        {cat.budgetId && (
                          <button
                            type="button"
                            onClick={() => handleDeleteBudget(cat.budgetId!)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                            aria-label="Delete category budget"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {cat.limitAmount > 0 && (
                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full ${
                          cat.alertLevel === 'EXCEEDED'
                            ? 'bg-red-600'
                            : cat.alertLevel === 'HIGH' || cat.alertLevel === 'WARNING'
                              ? 'bg-amber-500'
                              : 'bg-emerald-600'
                        }`}
                        style={{ width: `${Math.min(100, cat.utilizationPct)}%` }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Rule-based Budget Suggestions */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Rule-Based Budget Recommendations
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Calculated deterministically from your previous 3 months of actual expense averages
            </p>

            {data.suggestions.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
                Add expenses across categories to generate 3-month spending averages and recommendations.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
                {data.suggestions.map((s) => (
                  <div
                    key={s.categoryId}
                    className="flex flex-wrap items-center justify-between gap-4 py-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        {s.categoryName} · 3-mo avg:{' '}
                        <span className="font-mono tabular-nums">
                          {formatMoney(s.threeMonthAvg, currency)}
                        </span>
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                        {s.message}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleApplySuggestion(s.categoryId, s.suggestedBudget)
                      }
                      className="rounded-lg border border-emerald-600 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500 dark:text-emerald-400 dark:hover:bg-emerald-950/40 whitespace-nowrap"
                    >
                      Apply {formatMoney(s.suggestedBudget, currency)}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`Set ${targetLabel}`}
        subtitle={`For ${formatMonthLabel(monthKey)}`}
      >
        <form onSubmit={handleSaveBudget} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {formError}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Monthly Limit ({currency}) *
            </label>
            <input
              type="number"
              step="1"
              min="1"
              required
              value={limitInput}
              onChange={(e) => setLimitInput(e.target.value)}
              placeholder="5000"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {submitting ? 'Saving...' : 'Save Budget'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
