import { useState } from 'react';
import {
  ArrowRight,
  Moon,
  PiggyBank,
  Receipt,
  ShieldCheck,
  Sun,
  Users,
} from 'lucide-react';
import { SavifyLogo } from './SavifyLogo.tsx';
import { signInWithGoogle } from '../lib/firebase.ts';

interface AuthScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
}

export function AuthScreen({ isDark, onToggleTheme }: AuthScreenProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      sessionStorage.setItem('savify_pending_login', '1');
      await signInWithGoogle();
    } catch (err: unknown) {
      sessionStorage.removeItem('savify_pending_login');
      const msg =
        err instanceof Error
          ? err.message
          : 'Sign-in failed. Please allow popups and try again.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-5">
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <SavifyLogo size={34} />
          <span className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Savify
          </span>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          aria-label="Toggle color theme"
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
        </button>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 items-stretch gap-10 px-6 py-10 lg:grid-cols-12 lg:py-16">
        <div className="flex flex-col justify-center lg:col-span-7">
          <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
            Student Personal Expense &amp; Money Management
          </p>
          <h1 className="mt-3 max-w-2xl font-display text-4xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-5xl [text-wrap:balance]">
            Track every rupee, settle friend splits, and stay ahead of your semester budget.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
            Built for college and hostel students. Log daily expenses, monitor money borrowed and lent with partial repayments, configure monthly budgets, and reach savings goals with clear financial reports.
          </p>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <Receipt className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <h2 className="mt-3 font-display text-sm font-semibold text-slate-900 dark:text-white">
                Daily Expense &amp; Budget Control
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Categorize mess, travel, and study expenses with 70% and 90% spending alerts.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <Users className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <h2 className="mt-3 font-display text-sm font-semibold text-slate-900 dark:text-white">
                Borrowed &amp; Lent Ledger
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Record partial repayments, track overdue dates, and prepare friendly reminders.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <PiggyBank className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <h2 className="mt-3 font-display text-sm font-semibold text-slate-900 dark:text-white">
                Savings Goals &amp; Analytics
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Save toward laptops, trips, or fees and export monthly PDF or CSV reports.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <h2 className="mt-3 font-display text-sm font-semibold text-slate-900 dark:text-white">
                Private &amp; Isolated Records
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Every user account is strictly isolated in PostgreSQL with verified authentication.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center lg:col-span-5">
          <div className="w-full rounded-xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-3">
              <SavifyLogo size={38} />
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Sign in to Savify
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Access your personal student ledger
                </p>
              </div>
            </div>

            <div className="mt-6 border-t border-slate-200 pt-6 dark:border-slate-800">
              {error && (
                <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
                  {error}
                </div>
              )}

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="flex w-full items-center justify-center gap-3 rounded-lg bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1H12v2.98h5.35c-.23 1.47-1.74 4.31-5.35 4.31-3.22 0-5.85-2.66-5.85-5.94s2.63-5.94 5.85-5.94c1.83 0 3.06.78 3.76 1.45l2.56-2.47C16.69 3.97 14.55 3 12 3 7.03 3 3 7.03 3 12s4.03 9 9 9c5.2 0 8.65-3.65 8.65-8.79 0-.59-.06-1.04-.15-1.11z"
                  />
                </svg>
                <span>{loading ? 'Signing in...' : 'Continue with Google'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <p className="mt-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Your 10 default student expense categories are automatically prepared when you sign in for the first time. All data persists across sessions.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
