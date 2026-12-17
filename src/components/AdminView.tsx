import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Eye,
  History,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type {
  AdminOverviewData,
  AdminUserDetail,
  AdminUserRecord,
} from '../types.ts';
import { Modal } from './Modal.tsx';

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Never';
  return d.toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateOnly(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

export function AdminView() {
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [usersList, setUsersList] = useState<AdminUserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'DISABLED'>('ALL');
  const [activeTab, setActiveTab] = useState<'USERS' | 'LOGINS'>('USERS');

  // User Detail & Login History Modal
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [statusUpdatingId, setStatusUpdatingId] = useState<number | null>(null);

  const loadAdminData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter !== 'ALL') params.set('status', statusFilter);

      const [ovRes, usersRes] = await Promise.all([
        authFetch('/api/admin/overview'),
        authFetch(`/api/admin/users?${params.toString()}`),
      ]);
      const [ovJson, usersJson] = await Promise.all([ovRes.json(), usersRes.json()]);
      if (!ovRes.ok) throw new Error(ovJson.error || 'Failed to load admin overview');
      if (!usersRes.ok) throw new Error(usersJson.error || 'Failed to load users');
      setOverview(ovJson);
      setUsersList(usersJson.users || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load admin panel');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const openUserDetail = async (userId: number) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetail(null);
    try {
      const res = await authFetch(`/api/admin/users/${userId}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load user details');
      setDetail(json);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load user details');
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleToggleUserStatus = async (user: AdminUserRecord) => {
    const nextStatus = user.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    setStatusUpdatingId(user.id);
    setError(null);
    setActionMsg(null);
    try {
      const res = await authFetch(`/api/admin/users/${user.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update account status');
      setActionMsg(
        `Account #${user.id} (${user.email}) is now ${nextStatus === 'ACTIVE' ? 'Active' : 'Disabled'}.`,
      );
      await loadAdminData();
      if (detail && detail.user.id === user.id) {
        setDetail({ ...detail, user: { ...detail.user, status: nextStatus } });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Status update failed');
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const metrics = overview?.metrics;

  return (
    <div className="space-y-6">
      {/* Privacy & Security Notice */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Owner Administration Console
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Account directory and login activity only. Users&apos; private expenses, budgets, savings goals, and loans remain strictly hidden.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadAdminData}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Total Registered Users</span>
            <Users className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {metrics?.totalUsers ?? '—'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Active Users</span>
            <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
            {metrics?.activeUsers ?? '—'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Disabled Users</span>
            <UserX className="h-4 w-4 text-red-600 dark:text-red-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-red-600 tabular-nums dark:text-red-400">
            {metrics?.disabledUsers ?? '—'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>New Registrations (7d)</span>
            <UserPlus className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {metrics?.newRegistrationsLast7Days ?? '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Today: <span className="font-mono tabular-nums">{metrics?.newRegistrationsToday ?? 0}</span>
          </p>
        </div>
      </div>

      {actionMsg && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{actionMsg}</span>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Workspace Controls: View Switcher + Search & Filter */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('USERS')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'USERS'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Users ({usersList.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('LOGINS')}
            className={`inline-flex items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              activeTab === 'LOGINS'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Recent Login Activity</span>
          </button>
        </div>

        {activeTab === 'USERS' && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[230px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search ID, name, or email..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(['ALL', 'ACTIVE', 'DISABLED'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    statusFilter === st
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {st === 'ALL' ? 'All' : st === 'ACTIVE' ? 'Active' : 'Disabled'}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Table Area */}
      {activeTab === 'USERS' ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {loading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-10 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
              ))}
            </div>
          ) : usersList.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No registered users match your current search or filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3">User ID</th>
                    <th className="px-5 py-3">Name</th>
                    <th className="px-5 py-3">Email</th>
                    <th className="px-5 py-3">Registered</th>
                    <th className="px-5 py-3">Last Login</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {usersList.map((u) => (
                    <tr
                      key={u.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-300">
                        #{u.id}
                      </td>
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-900 dark:text-white">
                          {u.fullName || 'Student'}
                          {u.isOwner && (
                            <span className="ml-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                              · Owner
                            </span>
                          )}
                        </p>
                      </td>
                      <td className="px-5 py-3 text-slate-600 dark:text-slate-300">
                        {u.email}
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400 whitespace-nowrap">
                        {formatDateOnly(u.createdAt)}
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-300 whitespace-nowrap">
                        {formatDateTime(u.lastLoginAt)}
                      </td>
                      <td className="px-5 py-3 whitespace-nowrap">
                        {u.status === 'ACTIVE' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-600 dark:text-red-400">
                            <Ban className="h-3.5 w-3.5" />
                            Disabled
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openUserDetail(u.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>History ({u.loginCount})</span>
                          </button>

                          {!u.isOwner ? (
                            <button
                              type="button"
                              disabled={statusUpdatingId === u.id}
                              onClick={() => handleToggleUserStatus(u)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                                u.status === 'ACTIVE'
                                  ? 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
                              }`}
                            >
                              {u.status === 'ACTIVE' ? 'Disable' : 'Reactivate'}
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-1 text-xs text-slate-400">
                              <Lock className="h-3 w-3" />
                              Protected
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {!overview || overview.recentLogins.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              No login events recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3">User ID</th>
                    <th className="px-5 py-3">Name</th>
                    <th className="px-5 py-3">Email</th>
                    <th className="px-5 py-3">Auth Provider</th>
                    <th className="px-5 py-3 text-right">Login Date &amp; Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {overview.recentLogins.map((log) => (
                    <tr
                      key={log.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-300">
                        #{log.userId}
                      </td>
                      <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">
                        {log.name}
                      </td>
                      <td className="px-5 py-3 text-slate-600 dark:text-slate-300">
                        {log.email}
                      </td>
                      <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {log.authProvider}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs text-slate-600 tabular-nums dark:text-slate-300 whitespace-nowrap">
                        {formatDateTime(log.loginAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* User Registration Details & Login History Modal */}
      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={
          detail
            ? `${detail.user.fullName || 'Student'} (#${detail.user.id})`
            : 'User Account Details'
        }
        subtitle="Account registration metadata and login history"
        maxWidthClass="max-w-2xl"
      >
        {detailLoading || !detail ? (
          <div className="space-y-3 py-4">
            <div className="h-16 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
            <div className="h-32 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
          </div>
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 p-4 text-xs dark:border-slate-800 sm:grid-cols-2">
              <div>
                <p className="text-slate-500 dark:text-slate-400">Email</p>
                <p className="mt-0.5 font-medium text-slate-900 dark:text-white">
                  {detail.user.email}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Account Status</p>
                <p
                  className={`mt-0.5 font-semibold ${
                    detail.user.status === 'ACTIVE'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {detail.user.status}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Auth Provider</p>
                <p className="mt-0.5 font-medium text-slate-900 dark:text-white">
                  {detail.user.authProvider}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Registered At</p>
                <p className="mt-0.5 font-mono text-slate-900 tabular-nums dark:text-white">
                  {formatDateTime(detail.user.createdAt)}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Last Login</p>
                <p className="mt-0.5 font-mono text-slate-900 tabular-nums dark:text-white">
                  {formatDateTime(detail.user.lastLoginAt)}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">College / Hostel</p>
                <p className="mt-0.5 text-slate-900 dark:text-white">
                  {[detail.user.college, detail.user.hostel].filter(Boolean).join(' · ') ||
                    'Not specified'}
                </p>
              </div>
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Login History ({detail.loginHistory.length})
              </h3>
              {detail.loginHistory.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  No logins recorded for this account yet.
                </p>
              ) : (
                <div className="mt-2 max-h-64 overflow-y-auto divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {detail.loginHistory.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs"
                    >
                      <span className="text-slate-700 dark:text-slate-200">
                        {log.authProvider} · {log.email}
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums dark:text-slate-400">
                        {formatDateTime(log.loginAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
