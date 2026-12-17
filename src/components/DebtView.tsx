import { useEffect, useState, useCallback } from 'react';
import {
  CheckCircle2,
  Copy,
  MessageSquare,
  Pencil,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatMoney, todayIso } from '../lib/format.ts';
import type { BorrowingItem, FriendItem, LendingItem } from '../types.ts';
import { Modal } from './Modal.tsx';

interface DebtViewProps {
  mode: 'borrowed' | 'lent';
  friends: FriendItem[];
  currency: string;
  onDataChanged: () => void;
}

type StatusFilter = 'ALL' | 'PENDING' | 'PARTIAL' | 'OVERDUE' | 'COMPLETED';

export function DebtView({
  mode,
  friends,
  currency,
  onDataChanged,
}: DebtViewProps) {
  const isBorrowed = mode === 'borrowed';
  const endpoint = isBorrowed ? '/api/borrowings' : '/api/lending';

  const [borrowings, setBorrowings] = useState<BorrowingItem[]>([]);
  const [lendingList, setLendingList] = useState<LendingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<StatusFilter>('ALL');

  // Add/Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [friendName, setFriendName] = useState('');
  const [amount, setAmount] = useState('');
  const [txDate, setTxDate] = useState(todayIso());
  const [dueDate, setDueDate] = useState(todayIso());
  const [description, setDescription] = useState('');
  const [setReminder, setSetReminder] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Repayment modal
  const [repayOpen, setRepayOpen] = useState(false);
  const [repayTarget, setRepayTarget] = useState<{
    id: number;
    friendName: string;
    remaining: number;
  } | null>(null);
  const [repayAmount, setRepayAmount] = useState('');
  const [repayDate, setRepayDate] = useState(todayIso());
  const [repayMethod, setRepayMethod] = useState('UPI');
  const [repayNotes, setRepayNotes] = useState('');
  const [repayError, setRepayError] = useState<string | null>(null);
  const [repaySubmitting, setRepaySubmitting] = useState(false);

  // Share reminder modal
  const [shareOpen, setShareOpen] = useState(false);
  const [shareMessage, setShareMessage] = useState('');
  const [copied, setCopied] = useState(false);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch(endpoint);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load records');
      if (isBorrowed) setBorrowings(json.borrowings || []);
      else setLendingList(json.lending || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load records');
    } finally {
      setLoading(false);
    }
  }, [endpoint, isBorrowed]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  const normalized = isBorrowed
    ? borrowings.map((b) => ({
        id: b.id,
        friendName: b.friendName,
        totalAmount: b.borrowedAmount,
        settledAmount: b.amountRepaid,
        remainingAmount: b.remainingAmount,
        txDate: b.borrowingDate,
        expectedRepaymentDate: b.expectedRepaymentDate,
        description: b.description,
        status: b.status,
        repayments: b.repayments,
      }))
    : lendingList.map((l) => ({
        id: l.id,
        friendName: l.friendName,
        totalAmount: l.amountLent,
        settledAmount: l.amountReceived,
        remainingAmount: l.remainingAmount,
        txDate: l.lendingDate,
        expectedRepaymentDate: l.expectedRepaymentDate,
        description: l.description,
        status: l.status,
        repayments: l.repayments,
      }));

  const filtered =
    filter === 'ALL'
      ? normalized
      : normalized.filter((r) => r.status === filter);

  const totalPrincipal = normalized.reduce((s, r) => s + r.totalAmount, 0);
  const totalSettled = normalized.reduce((s, r) => s + r.settledAmount, 0);
  const totalRemaining = normalized.reduce((s, r) => s + r.remainingAmount, 0);
  const overdueCount = normalized.filter((r) => r.status === 'OVERDUE').length;

  const openAdd = () => {
    setEditingId(null);
    setFriendName('');
    setAmount('');
    setTxDate(todayIso());
    setDueDate(todayIso());
    setDescription('');
    setSetReminder(true);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (rec: (typeof normalized)[0]) => {
    setEditingId(rec.id);
    setFriendName(rec.friendName);
    setAmount(String(rec.totalAmount));
    setTxDate(rec.txDate);
    setDueDate(rec.expectedRepaymentDate);
    setDescription(rec.description);
    setFormError(null);
    setFormOpen(true);
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const amt = Number(amount);
    if (!friendName.trim()) {
      setFormError("Friend's name is required.");
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setFormError('Amount must be greater than zero.');
      return;
    }

    setSubmitting(true);
    try {
      const matchedFriend = friends.find(
        (f) => f.name.toLowerCase() === friendName.trim().toLowerCase(),
      );
      const payload = isBorrowed
        ? {
            friendId: matchedFriend?.id,
            friendName: friendName.trim(),
            borrowedAmount: amt,
            borrowingDate: txDate,
            expectedRepaymentDate: dueDate,
            description: description.trim(),
            setReminder,
          }
        : {
            friendId: matchedFriend?.id,
            friendName: friendName.trim(),
            amountLent: amt,
            lendingDate: txDate,
            expectedRepaymentDate: dueDate,
            description: description.trim(),
            setReminder,
          };

      const url = editingId ? `${endpoint}/${editingId}` : endpoint;
      const method = editingId ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save record');
      setFormOpen(false);
      await loadRecords();
      onDataChanged();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to save record');
    } finally {
      setSubmitting(false);
    }
  };

  const openRepay = (rec: (typeof normalized)[0], full = false) => {
    setRepayTarget({
      id: rec.id,
      friendName: rec.friendName,
      remaining: rec.remainingAmount,
    });
    setRepayAmount(full ? String(rec.remainingAmount) : '');
    setRepayDate(todayIso());
    setRepayMethod('UPI');
    setRepayNotes(full ? 'Full settlement' : '');
    setRepayError(null);
    setRepayOpen(true);
  };

  const handleRecordRepayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repayTarget) return;
    setRepayError(null);
    const amt = Number(repayAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setRepayError('Repayment amount must be positive.');
      return;
    }
    if (amt > repayTarget.remaining + 0.001) {
      setRepayError(
        `Cannot exceed outstanding amount (${formatMoney(repayTarget.remaining, currency)}).`,
      );
      return;
    }

    setRepaySubmitting(true);
    try {
      const res = await authFetch(`${endpoint}/${repayTarget.id}/repayments`, {
        method: 'POST',
        body: JSON.stringify({
          amount: amt,
          repaymentDate: repayDate,
          paymentMethod: repayMethod,
          notes: repayNotes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to record repayment');
      setRepayOpen(false);
      await loadRecords();
      onDataChanged();
    } catch (err: unknown) {
      setRepayError(err instanceof Error ? err.message : 'Failed to record repayment');
    } finally {
      setRepaySubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const res = await authFetch(`${endpoint}/${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to delete record');
      await loadRecords();
      onDataChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const openShareModal = (rec: (typeof normalized)[0]) => {
    const formatted = formatMoney(rec.remainingAmount, currency);
    const msg = isBorrowed
      ? `Hi ${rec.friendName}, just confirming my pending repayment of ${formatted}${rec.description ? ` for ${rec.description}` : ''}. I plan to return it by ${rec.expectedRepaymentDate}.`
      : `Hi ${rec.friendName}, this is a friendly reminder regarding the ${formatted} payment${rec.description ? ` (${rec.description})` : ''}. Please return it when convenient. Thank you!`;
    setShareMessage(msg);
    setCopied(false);
    setShareOpen(true);
  };

  const copyMessage = async () => {
    try {
      await navigator.clipboard.writeText(shareMessage);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isBorrowed ? 'Total Borrowed' : 'Total Lent'}
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">
            {formatMoney(totalPrincipal, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isBorrowed ? 'Amount Repaid' : 'Amount Received'}
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
            {formatMoney(totalSettled, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isBorrowed ? 'Remaining to Repay' : 'Pending Collection'}
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold text-amber-600 tabular-nums dark:text-amber-400">
            {formatMoney(totalRemaining, currency)}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs text-slate-500 dark:text-slate-400">Overdue Items</p>
          <p className="mt-1 font-mono text-2xl font-semibold text-red-600 tabular-nums dark:text-red-400">
            {overdueCount}
          </p>
        </div>
      </div>

      {/* Filter tabs + Add CTA */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          {(['ALL', 'PENDING', 'PARTIAL', 'OVERDUE', 'COMPLETED'] as StatusFilter[]).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilter(st)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  filter === st
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {st === 'ALL'
                  ? 'All'
                  : st.charAt(0) + st.slice(1).toLowerCase()}
              </button>
            ),
          )}
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>{isBorrowed ? 'Add Borrowed Money' : 'Add Lent Money'}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Records List */}
      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No {filter === 'ALL' ? '' : filter.toLowerCase() + ' '}
            {isBorrowed ? 'borrowed' : 'lent'} records found.
          </p>
          <button
            type="button"
            onClick={openAdd}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            <span>{isBorrowed ? 'Record Borrowed Money' : 'Record Lent Money'}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((rec) => {
            const pct =
              rec.totalAmount > 0 ? (rec.settledAmount / rec.totalAmount) * 100 : 0;
            const statusColor =
              rec.status === 'COMPLETED'
                ? 'text-emerald-700 dark:text-emerald-400'
                : rec.status === 'OVERDUE'
                  ? 'text-red-600 dark:text-red-400'
                  : rec.status === 'PARTIAL'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-600 dark:text-slate-300';

            return (
              <div
                key={rec.id}
                className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                        {rec.friendName}
                      </h3>
                      <span className="text-xs text-slate-400">·</span>
                      <span className={`text-xs font-semibold ${statusColor}`}>
                        {rec.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {isBorrowed ? 'Borrowed' : 'Lent'} on {rec.txDate} · Expected return:{' '}
                      <span className="font-mono">{rec.expectedRepaymentDate}</span>
                      {rec.description ? ` · ${rec.description}` : ''}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums dark:text-white">
                      {formatMoney(rec.remainingAmount, currency)}{' '}
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        remaining
                      </span>
                    </p>
                    <p className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      {isBorrowed ? 'Repaid' : 'Received'}{' '}
                      {formatMoney(rec.settledAmount, currency)} of{' '}
                      {formatMoney(rec.totalAmount, currency)}
                    </p>
                  </div>
                </div>

                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full ${
                      rec.status === 'COMPLETED'
                        ? 'bg-emerald-600'
                        : rec.status === 'OVERDUE'
                          ? 'bg-red-600'
                          : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, pct)}%` }}
                  />
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {rec.remainingAmount > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => openRepay(rec, false)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          <Wallet className="h-3.5 w-3.5" />
                          <span>
                            {isBorrowed ? 'Record Repayment' : 'Record Collection'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openRepay(rec, true)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                          <span>{isBorrowed ? 'Mark Paid' : 'Mark Received'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openShareModal(rec)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>Prepare Reminder</span>
                        </button>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(rec)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                      aria-label="Edit record"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(rec.id)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                      aria-label="Delete record"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {rec.repayments.length > 0 && (
                  <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Repayment History
                    </p>
                    <div className="mt-2 space-y-1.5">
                      {rec.repayments.map((rp) => (
                        <div
                          key={rp.id}
                          className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300"
                        >
                          <span>
                            {rp.repaymentDate} · {rp.paymentMethod}
                            {rp.notes ? ` · ${rp.notes}` : ''}
                          </span>
                          <span className="font-mono font-medium text-emerald-700 tabular-nums dark:text-emerald-400">
                            +{formatMoney(rp.amount, currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Borrowing or Lending Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={
          editingId
            ? isBorrowed
              ? 'Edit Borrowed Record'
              : 'Edit Lent Record'
            : isBorrowed
              ? 'Add Borrowed Money'
              : 'Add Lent Money'
        }
      >
        <form onSubmit={handleSaveRecord} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Friend&apos;s Name *
            </label>
            <input
              type="text"
              list="savify-friends-list"
              required
              value={friendName}
              onChange={(e) => setFriendName(e.target.value)}
              placeholder="e.g., Rahul, Amit"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <datalist id="savify-friends-list">
              {friends.map((f) => (
                <option key={f.id} value={f.name} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Amount ({currency}) *
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="500.00"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                {isBorrowed ? 'Borrowing Date *' : 'Lending Date *'}
              </label>
              <input
                type="date"
                required
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Expected Return Date *
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Description
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., Exam fee split, Canteen dinner"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          {!editingId && (
            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={setReminder}
                onChange={(e) => setSetReminder(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
              />
              <span>Automatically create a reminder for the expected date</span>
            </label>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {submitting ? 'Saving...' : 'Save Record'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Partial / Full Repayment Modal */}
      <Modal
        open={repayOpen}
        onClose={() => setRepayOpen(false)}
        title={isBorrowed ? 'Record Repayment' : 'Record Collection'}
        subtitle={
          repayTarget
            ? `${repayTarget.friendName} · Outstanding: ${formatMoney(repayTarget.remaining, currency)}`
            : undefined
        }
      >
        <form onSubmit={handleRecordRepayment} className="space-y-4">
          {repayError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {repayError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Amount ({currency}) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={repayTarget?.remaining}
                required
                value={repayAmount}
                onChange={(e) => setRepayAmount(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Date *
              </label>
              <input
                type="date"
                required
                value={repayDate}
                onChange={(e) => setRepayDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Payment Method
              </label>
              <select
                value={repayMethod}
                onChange={(e) => setRepayMethod(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="UPI">UPI</option>
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Card">Card</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Notes
              </label>
              <input
                type="text"
                value={repayNotes}
                onChange={(e) => setRepayNotes(e.target.value)}
                placeholder="Optional note"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setRepayOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={repaySubmitting}
              className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {repaySubmitting ? 'Recording...' : 'Confirm Payment'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Prepare Shareable Reminder Message Modal */}
      <Modal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title="Prepare Reminder Message"
        subtitle="Review, copy, or share manually—nothing is sent automatically"
      >
        <div className="space-y-4">
          <textarea
            rows={4}
            value={shareMessage}
            onChange={(e) => setShareMessage(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={copyMessage}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Copy className="h-4 w-4" />
              <span>{copied ? 'Copied!' : 'Copy Message'}</span>
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(shareMessage)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              <MessageSquare className="h-4 w-4" />
              <span>Share via WhatsApp</span>
            </a>
          </div>
        </div>
      </Modal>
    </div>
  );
}
