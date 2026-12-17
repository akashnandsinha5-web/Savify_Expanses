import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  BarChart3,
  Bell,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PiggyBank,
  Plus,
  Receipt,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { auth, authFetch, logOut } from './lib/firebase.ts';
import { currentMonthKey } from './lib/format.ts';
import type {
  CategoryItem,
  DashboardData,
  FriendItem,
  NavPage,
  UserProfile,
} from './types.ts';
import { SavifyLogo } from './components/SavifyLogo.tsx';
import { AuthScreen } from './components/AuthScreen.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { ExpensesView } from './components/ExpensesView.tsx';
import { CategoriesView } from './components/CategoriesView.tsx';
import { DebtView } from './components/DebtView.tsx';
import { FriendsView } from './components/FriendsView.tsx';
import { BudgetsView } from './components/BudgetsView.tsx';
import { RemindersView } from './components/RemindersView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { GoalsView } from './components/GoalsView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { AdminView } from './components/AdminView.tsx';

const NAV_ITEMS: Array<{
  id: NavPage;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'expenses', label: 'My Expenses', icon: Receipt },
  { id: 'categories', label: 'Categories', icon: FolderKanban },
  { id: 'borrowed', label: 'Borrowed Money', icon: ArrowDownLeft },
  { id: 'lent', label: 'Lent Money', icon: ArrowUpRight },
  { id: 'friends', label: 'Friends & Contacts', icon: Users },
  { id: 'budgets', label: 'Budget Planner', icon: Wallet },
  { id: 'reminders', label: 'Reminders', icon: Bell },
  { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
  { id: 'goals', label: 'Savings Goals', icon: PiggyBank },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('savify_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [monthKey, setMonthKey] = useState<string>(currentMonthKey());

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [accountDisabled, setAccountDisabled] = useState<string | null>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [loadingDash, setLoadingDash] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [openAddExpenseTrigger, setOpenAddExpenseTrigger] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('savify_theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setProfile(null);
        setIsAdmin(false);
        setAccountDisabled(null);
        setDashboardData(null);
        setCategories([]);
        setFriends([]);
      }
    });
    return () => unsub();
  }, []);

  const loadCoreData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoadingDash(true);
    setGlobalError(null);
    setAccountDisabled(null);
    try {
      const loginSessionKey = `savify_login_recorded_${firebaseUser.uid}`;
      const shouldRecordLogin = (() => {
        try {
          return (
            sessionStorage.getItem('savify_pending_login') === '1' ||
            sessionStorage.getItem(loginSessionKey) !== '1'
          );
        } catch {
          return true;
        }
      })();

      if (shouldRecordLogin) {
        const loginRes = await authFetch('/api/auth/login-event', {
          method: 'POST',
        });
        const loginJson = await loginRes.json();
        if (loginRes.status === 403 && loginJson.code === 'ACCOUNT_DISABLED') {
          setAccountDisabled(
            loginJson.error ||
              'Your account has been disabled by the administrator.',
          );
          setIsAdmin(false);
          return;
        }
        if (loginRes.ok) {
          try {
            sessionStorage.removeItem('savify_pending_login');
            sessionStorage.setItem(loginSessionKey, '1');
          } catch {
            // ignore storage errors
          }
        }
      }

      const meRes = await authFetch('/api/me');
      const meJson = await meRes.json();
      if (meRes.status === 403 && meJson.code === 'ACCOUNT_DISABLED') {
        setAccountDisabled(
          meJson.error ||
            'Your account has been disabled by the administrator.',
        );
        setIsAdmin(false);
        return;
      }
      if (!meRes.ok) throw new Error(meJson.error || 'Failed to load profile');

      setProfile(meJson.user);
      setIsAdmin(Boolean(meJson.isAdmin));

      const [catRes, frRes, dashRes] = await Promise.all([
        authFetch('/api/categories'),
        authFetch('/api/friends'),
        authFetch(`/api/dashboard?month=${encodeURIComponent(monthKey)}`),
      ]);
      const [catJson, frJson, dashJson] = await Promise.all([
        catRes.json(),
        frRes.json(),
        dashRes.json(),
      ]);
      setCategories(catJson.categories || []);
      setFriends(frJson.friends || []);
      setDashboardData(dashJson);
    } catch (err: unknown) {
      setGlobalError(
        err instanceof Error ? err.message : 'Unable to connect to Savify backend.',
      );
    } finally {
      setLoadingDash(false);
    }
  }, [firebaseUser, monthKey]);

  useEffect(() => {
    loadCoreData();
  }, [loadCoreData]);

  const handleToggleTheme = () => {
    setIsDark((prev) => !prev);
  };

  const handleLogout = async () => {
    const uid = firebaseUser?.uid;
    try {
      sessionStorage.removeItem('savify_pending_login');
      if (uid) sessionStorage.removeItem(`savify_login_recorded_${uid}`);
    } catch {
      // ignore storage errors
    }
    setIsAdmin(false);
    setAccountDisabled(null);
    await logOut();
    setActivePage('dashboard');
    setMobileMenuOpen(false);
  };

  const handleQuickAddExpense = () => {
    setActivePage('expenses');
    setOpenAddExpenseTrigger(true);
    setMobileMenuOpen(false);
  };

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex items-center gap-3 text-slate-600 dark:text-slate-300">
          <SavifyLogo size={32} />
          <span className="font-display text-base font-semibold">Loading Savify...</span>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <AuthScreen isDark={isDark} onToggleTheme={handleToggleTheme} />;
  }

  if (accountDisabled) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-6 dark:bg-slate-950">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400">
            <Ban className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold text-slate-900 dark:text-white">
            Account Disabled
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {accountDisabled}
          </p>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Signed in as {firebaseUser.email}
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    );
  }

  const currency = profile?.currencySymbol || '₹';
  const currentNavLabel =
    activePage === 'admin'
      ? 'Admin Dashboard'
      : NAV_ITEMS.find((item) => item.id === activePage)?.label || 'Dashboard';
  const unreadNotifs = dashboardData?.unreadNotificationsCount ?? 0;

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-6 dark:border-slate-800">
          <SavifyLogo size={30} />
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Savify
          </span>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 truncate">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'reminders' && unreadNotifs > 0 && (
                  <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                    {unreadNotifs}
                  </span>
                )}
              </button>
            );
          })}

          {isAdmin && (
            <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Administration
              </p>
              <button
                type="button"
                onClick={() => setActivePage('admin')}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  activePage === 'admin'
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
                }`}
              >
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span className="truncate">Admin Dashboard</span>
              </button>
            </div>
          )}
        </nav>

        <div className="border-t border-slate-200 p-3 dark:border-slate-800">
          <div className="mb-2 px-3 py-1.5">
            <p className="truncate text-xs font-medium text-slate-900 dark:text-white">
              {profile?.fullName || firebaseUser.displayName || 'Student'}
            </p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {profile?.email || firebaseUser.email}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-red-50 hover:text-red-700 dark:text-slate-300 dark:hover:bg-red-950/40 dark:hover:text-red-400"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-slate-950/60 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="flex w-72 flex-col bg-white dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <SavifyLogo size={28} />
                <span className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Savify
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActivePage(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      active
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'reminders' && unreadNotifs > 0 && (
                      <span className="font-mono text-xs font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                        {unreadNotifs}
                      </span>
                    )}
                  </button>
                );
              })}

              {isAdmin && (
                <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
                  <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Administration
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setActivePage('admin');
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      activePage === 'admin'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>Admin Dashboard</span>
                  </button>
                </div>
              )}
            </nav>

            <div className="border-t border-slate-200 p-3 dark:border-slate-800">
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-slate-400 sm:inline">Savify</span>
              <span className="hidden text-slate-300 dark:text-slate-700 sm:inline">/</span>
              <h1 className="truncate font-display text-base font-semibold text-slate-900 dark:text-white">
                {currentNavLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setActivePage('reminders')}
              className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Notifications and Reminders"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifs > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 font-mono text-[10px] font-bold text-white tabular-nums">
                  {unreadNotifs}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleTheme}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Toggle Light/Dark theme"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={handleQuickAddExpense}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Add Expense</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          {globalError && (
            <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-5 py-3.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {globalError}
            </div>
          )}

          {activePage === 'dashboard' && (
            <DashboardView
              data={dashboardData}
              loading={loadingDash}
              currency={currency}
              isDark={isDark}
              onNavigate={setActivePage}
              onOpenAddExpense={handleQuickAddExpense}
            />
          )}

          {activePage === 'expenses' && (
            <ExpensesView
              categories={categories}
              currency={currency}
              onDataChanged={loadCoreData}
              externalOpenAdd={openAddExpenseTrigger}
              onExternalAddHandled={() => setOpenAddExpenseTrigger(false)}
            />
          )}

          {activePage === 'categories' && (
            <CategoriesView
              categories={categories}
              currency={currency}
              onRefresh={loadCoreData}
            />
          )}

          {activePage === 'borrowed' && (
            <DebtView
              key="borrowed"
              mode="borrowed"
              friends={friends}
              currency={currency}
              onDataChanged={loadCoreData}
            />
          )}

          {activePage === 'lent' && (
            <DebtView
              key="lent"
              mode="lent"
              friends={friends}
              currency={currency}
              onDataChanged={loadCoreData}
            />
          )}

          {activePage === 'friends' && (
            <FriendsView currency={currency} onRefreshGlobal={loadCoreData} />
          )}

          {activePage === 'budgets' && (
            <BudgetsView
              monthKey={monthKey}
              onChangeMonth={setMonthKey}
              currency={currency}
              onDataChanged={loadCoreData}
            />
          )}

          {activePage === 'reminders' && (
            <RemindersView currency={currency} onDataChanged={loadCoreData} />
          )}

          {activePage === 'reports' && (
            <ReportsView
              monthKey={monthKey}
              onChangeMonth={setMonthKey}
              currency={currency}
              isDark={isDark}
            />
          )}

          {activePage === 'goals' && (
            <GoalsView currency={currency} onDataChanged={loadCoreData} />
          )}

          {activePage === 'settings' && profile && (
            <SettingsView
              profile={profile}
              isDark={isDark}
              onToggleTheme={handleToggleTheme}
              onProfileUpdated={(u) => setProfile(u)}
              onLogout={handleLogout}
            />
          )}

          {activePage === 'admin' && isAdmin && <AdminView />}
        </main>
      </div>
    </div>
  );
}
