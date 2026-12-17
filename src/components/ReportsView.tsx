import { useEffect, useMemo, useState, useCallback } from 'react';
import { Download, FileText, Printer } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { authFetch } from '../lib/firebase.ts';
import { escapeCsvCell, formatMoney, formatMonthLabel } from '../lib/format.ts';
import type { ReportsData } from '../types.ts';
import { ChartCanvas } from './ChartCanvas.tsx';

interface ReportsViewProps {
  monthKey: string;
  onChangeMonth: (m: string) => void;
  currency: string;
  isDark: boolean;
}

export function ReportsView({
  monthKey,
  onChangeMonth,
  currency,
  isDark,
}: ReportsViewProps) {
  const [year, setYear] = useState(monthKey.slice(0, 4));
  const [data, setData] = useState<ReportsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(
        `/api/reports?month=${encodeURIComponent(monthKey)}&year=${encodeURIComponent(year)}`,
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load reports');
      setData(json);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load reports');
    } finally {
      setLoading(false);
    }
  }, [monthKey, year]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const pieData = useMemo(() => {
    const cats = data?.monthly.categories ?? [];
    if (cats.length === 0) {
      return {
        labels: ['No data'],
        datasets: [{ data: [1], backgroundColor: [isDark ? '#1E293B' : '#E2E8F0'], borderWidth: 0 }],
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
  }, [data?.monthly.categories, isDark]);

  const barData = useMemo(() => {
    const months = data?.yearly.monthByMonth ?? [];
    return {
      labels: months.map((m) => formatMonthLabel(m.month).split(' ')[0]),
      datasets: [
        {
          label: `${year} Monthly Spending`,
          data: months.map((m) => m.total),
          backgroundColor: '#16A34A',
          borderRadius: 6,
        },
      ],
    };
  }, [data?.yearly.monthByMonth, year]);

  const lineData = useMemo(() => {
    const daily = data?.monthly.dailySeries ?? [];
    return {
      labels: daily.map((d) => d.date.slice(5)),
      datasets: [
        {
          label: 'Daily Spending Trend',
          data: daily.map((d) => d.total),
          borderColor: '#16A34A',
          backgroundColor: 'rgba(22, 163, 74, 0.12)',
          fill: true,
          tension: 0.3,
        },
      ],
    };
  }, [data?.monthly.dailySeries]);

  const budgetDoughnutData = useMemo(() => {
    const limit = data?.monthly.budgetLimit ?? 0;
    const spent = data?.monthly.totalExpenses ?? 0;
    if (limit <= 0) {
      return {
        labels: ['Spent (No budget set)'],
        datasets: [{ data: [Math.max(1, spent)], backgroundColor: ['#64748B'], borderWidth: 0 }],
      };
    }
    const remaining = Math.max(0, limit - spent);
    return {
      labels: ['Spent', 'Remaining Budget'],
      datasets: [
        {
          data: [spent, remaining],
          backgroundColor: [spent > limit ? '#DC2626' : '#16A34A', isDark ? '#1E293B' : '#E2E8F0'],
          borderWidth: 0,
        },
      ],
    };
  }, [data?.monthly.budgetLimit, data?.monthly.totalExpenses, isDark]);

  const exportCsv = () => {
    if (!data) return;
    const headers = ['Date', 'Description', 'Category', 'Payment Method', 'Amount'];
    const rows = data.monthly.transactions.map((t) =>
      [
        escapeCsvCell(t.transactionDate),
        escapeCsvCell(t.description),
        escapeCsvCell(t.categoryName),
        escapeCsvCell(t.paymentMethod),
        escapeCsvCell(t.amount.toFixed(2)),
      ].join(','),
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `savify-expenses-${monthKey}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportPdf = () => {
    if (!data) return;
    const doc = new jsPDF();
    const safeMoney = (n: number) =>
      `${currency === '₹' ? 'Rs. ' : currency}${n.toFixed(2)}`;

    doc.setFontSize(18);
    doc.text('Savify — Monthly Financial Report', 14, 18);
    doc.setFontSize(11);
    doc.text(`Month: ${formatMonthLabel(monthKey)}`, 14, 26);

    let y = 36;
    doc.setFontSize(12);
    doc.text('Monthly Summary', 14, y);
    y += 7;
    doc.setFontSize(10);
    doc.text(`Total Monthly Expenses: ${safeMoney(data.monthly.totalExpenses)}`, 14, y);
    y += 6;
    doc.text(`Daily Average Expense: ${safeMoney(data.monthly.dailyAverage)}`, 14, y);
    y += 6;
    doc.text(
      `Highest Category: ${data.monthly.highestCategory ? `${data.monthly.highestCategory.name} (${safeMoney(data.monthly.highestCategory.total)})` : 'N/A'}`,
      14,
      y,
    );
    y += 6;
    doc.text(
      `Outstanding Borrowed: ${safeMoney(data.monthly.totalBorrowedOutstanding)} | Outstanding Lent: ${safeMoney(data.monthly.totalLentOutstanding)}`,
      14,
      y,
    );
    y += 10;

    doc.setFontSize(12);
    doc.text('Category Breakdown', 14, y);
    y += 7;
    doc.setFontSize(10);
    for (const c of data.monthly.categories) {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }
      doc.text(`${c.name}: ${safeMoney(c.total)} (${c.count} tx)`, 14, y);
      y += 6;
    }

    y += 6;
    if (y > 250) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(12);
    doc.text('Transactions', 14, y);
    y += 7;
    doc.setFontSize(9);
    for (const tx of data.monthly.transactions.slice(0, 60)) {
      if (y > 280) {
        doc.addPage();
        y = 20;
      }
      doc.text(
        `${tx.transactionDate}  ${tx.categoryName}  ${tx.description.slice(0, 32)}  ${safeMoney(tx.amount)}`,
        14,
        y,
      );
      y += 5.5;
    }

    doc.save(`savify-report-${monthKey}.pdf`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="month"
            value={monthKey}
            onChange={(e) => onChangeMonth(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            {[2024, 2025, 2026, 2027].map((yr) => (
              <option key={yr} value={String(yr)}>
                {yr} Annual
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportPdf}
            disabled={!data}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <FileText className="h-4 w-4" />
            <span>Export PDF</span>
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={!data}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Download className="h-4 w-4" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Printer className="h-4 w-4" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : (
        <>
          {/* Summary KPIs */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Monthly Total ({formatMonthLabel(monthKey)})
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
                {formatMoney(data.monthly.totalExpenses, currency)}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Daily avg: <span className="font-mono tabular-nums">{formatMoney(data.monthly.dailyAverage, currency)}</span>
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Highest / Lowest Category
              </p>
              <p className="mt-1 truncate text-sm font-semibold text-slate-900 dark:text-white">
                High: {data.monthly.highestCategory?.name ?? 'N/A'}
              </p>
              <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                Low: {data.monthly.lowestCategory?.name ?? 'N/A'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Annual Total ({data.yearly.year})
              </p>
              <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                {formatMoney(data.yearly.totalExpenses, currency)}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Monthly avg: <span className="font-mono tabular-nums">{formatMoney(data.yearly.monthlyAverage, currency)}</span>
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Outstanding Debt Summary
              </p>
              <p className="mt-1 font-mono text-sm font-semibold text-amber-600 tabular-nums dark:text-amber-400">
                Borrowed: {formatMoney(data.monthly.totalBorrowedOutstanding, currency)}
              </p>
              <p className="mt-1 font-mono text-sm font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                Lent: {formatMoney(data.monthly.totalLentOutstanding, currency)}
              </p>
            </div>
          </div>

          {/* 4 Charts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-4 font-display text-base font-semibold text-slate-900 dark:text-white">
                Category-Wise Expenses ({formatMonthLabel(monthKey)})
              </h3>
              <ChartCanvas type="pie" data={pieData} height={260} isDark={isDark} />
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-4 font-display text-base font-semibold text-slate-900 dark:text-white">
                Month-by-Month Spending ({year})
              </h3>
              <ChartCanvas type="bar" data={barData} height={260} isDark={isDark} />
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-4 font-display text-base font-semibold text-slate-900 dark:text-white">
                Daily Spending Trend ({formatMonthLabel(monthKey)})
              </h3>
              <ChartCanvas type="line" data={lineData} height={260} isDark={isDark} />
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-4 font-display text-base font-semibold text-slate-900 dark:text-white">
                Budget Utilization ({data.monthly.budgetUtilizationPct.toFixed(0)}%)
              </h3>
              <ChartCanvas
                type="doughnut"
                data={budgetDoughnutData}
                height={260}
                isDark={isDark}
              />
            </section>
          </div>
        </>
      )}
    </div>
  );
}
