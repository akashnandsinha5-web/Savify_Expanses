import { useEffect, useState, useCallback } from 'react';
import {
  Bell,
  Check,
  Clock,
  Copy,
  MessageSquare,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatMoney, todayIso } from '../lib/format.ts';
import type { NotificationItem, ReminderItem } from '../types.ts';
import { Modal } from './Modal.tsx';

const REMINDER_TYPES = [
  { value: 'BORROWING_REPAYMENT', label: 'Borrowed Money Repayment' },
  { value: 'LENDING_COLLECTION', label: 'Lent Money Collection' },
  { value: 'UPCOMING_PAYMENT', label: 'Upcoming Payment' },
  { value: 'OVERDUE_PAYMENT', label: 'Overdue Payment' },
  { value: 'BUDGET_WARNING', label: 'Budget Limit Warning' },
];

interface RemindersViewProps {
  currency: string;
  onDataChanged: () => void;
}

export function RemindersView({ currency, onDataChanged }: RemindersViewProps) {
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'ACTIVE' | 'OVERDUE' | 'COMPLETED'>('ACTIVE');

  // Create Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [reminderType, setReminderType] = useState('UPCOMING_PAYMENT');
  const [dueDate, setDueDate] = useState(todayIso());
  const [amount, setAmount] = useState('');
  const [friendName, setFriendName] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Share Modal
  const [shareOpen, setShareOpen] = useState(false);
  const [shareMessage, setShareMessage] = useState('');
  const [copied, setCopied] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [remRes, notifRes] = await Promise.all([
        authFetch('/api/reminders'),
        authFetch('/api/notifications'),
      ]);
      const remJson = await remRes.json();
      const notifJson = await notifRes.json();
      if (!remRes.ok) throw new Error(remJson.error || 'Failed to load reminders');
      setReminders(remJson.reminders || []);
      setNotifications(notifJson.notifications || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load reminders');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAction = async (
    id: number,
    action: 'COMPLETE' | 'REOPEN' | 'SNOOZE',
    snoozeDays = 3,
  ) => {
    try {
      const res = await authFetch(`/api/reminders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action, snoozeDays }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update reminder');
      await loadData();
      onDataChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const res = await authFetch(`/api/reminders/${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to delete reminder');
      await loadData();
      onDataChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!title.trim()) {
      setFormError('Title is required.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await authFetch('/api/reminders', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          reminderType,
          dueDate,
          amount: amount ? Number(amount) : null,
          friendName: friendName.trim(),
          notes: notes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to create reminder');
      setModalOpen(false);
      setTitle('');
      setAmount('');
      setFriendName('');
      setNotes('');
      await loadData();
      onDataChanged();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to create reminder');
    } finally {
      setSubmitting(false);
    }
  };

  const markAllRead = async () => {
    await authFetch('/api/notifications/read', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    await loadData();
    onDataChanged();
  };

  const openShare = (r: ReminderItem) => {
    const amtText = r.amount !== null ? formatMoney(r.amount, currency) : 'the pending';
    const name = r.friendName || 'there';
    const msg = `Hi ${name}, this is a friendly reminder regarding ${amtText} payment (${r.title}). Please settle it when convenient. Thank you!`;
    setShareMessage(msg);
    setCopied(false);
    setShareOpen(true);
  };

  const filtered = reminders.filter((r) => {
    if (tab === 'COMPLETED') return r.status === 'COMPLETED';
    if (tab === 'OVERDUE') return r.status !== 'COMPLETED' && r.isOverdue;
    return r.status !== 'COMPLETED';
  });

  const overdueCount = reminders.filter(
    (r) => r.status !== 'COMPLETED' && r.isOverdue,
  ).length;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left: Reminders */}
      <div className="space-y-4 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setTab('ACTIVE')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === 'ACTIVE'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Upcoming &amp; Active
            </button>
            <button
              type="button"
              onClick={() => setTab('OVERDUE')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === 'OVERDUE'
                  ? 'bg-white text-red-600 shadow-sm dark:bg-slate-900 dark:text-red-400'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Overdue ({overdueCount})
            </button>
            <button
              type="button"
              onClick={() => setTab('COMPLETED')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === 'COMPLETED'
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Completed
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            <span>New Reminder</span>
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </div>
        )}

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No reminders in this view.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                        {r.title}
                      </h3>
                      {r.isOverdue && (
                        <span className="text-xs font-semibold text-red-600 dark:text-red-400">
                          · Overdue
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {REMINDER_TYPES.find((t) => t.value === r.reminderType)?.label ||
                        r.reminderType}{' '}
                      · Due <span className="font-mono">{r.dueDate}</span>
                      {r.friendName ? ` · ${r.friendName}` : ''}
                    </p>
                    {r.notes && (
                      <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                        {r.notes}
                      </p>
                    )}
                  </div>

                  {r.amount !== null && (
                    <span className="font-mono text-base font-semibold text-slate-900 tabular-nums dark:text-white">
                      {formatMoney(r.amount, currency)}
                    </span>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {r.status !== 'COMPLETED' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleAction(r.id, 'COMPLETE')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Complete</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAction(r.id, 'SNOOZE', 3)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <Clock className="h-3.5 w-3.5" />
                          <span>Snooze +3d</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openShare(r)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>Share</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleAction(r.id, 'REOPEN')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Reopen</span>
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(r.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                    aria-label="Delete reminder"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Right: In-App Notifications */}
      <div className="lg:col-span-5">
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                In-App Alerts
              </h3>
            </div>
            {notifications.some((n) => !n.isRead) && (
              <button
                type="button"
                onClick={markAllRead}
                className="text-xs font-medium text-emerald-700 hover:underline dark:text-emerald-400"
              >
                Mark all read
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No active notifications. Budget alerts and overdue payment notices appear here.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className={`px-5 py-3.5 ${
                    n.isRead ? 'opacity-70' : 'bg-emerald-50/40 dark:bg-emerald-950/20'
                  }`}
                >
                  <p className="text-sm font-medium text-slate-900 dark:text-white">
                    {n.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    {n.message}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Create Reminder Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Create Reminder"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Pay hostel mess bill, Remind Amit"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Reminder Type
              </label>
              <select
                value={reminderType}
                onChange={(e) => setReminderType(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {REMINDER_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Due Date *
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

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Amount ({currency}) (Optional)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="500"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Friend / Contact (Optional)
              </label>
              <input
                type="text"
                value={friendName}
                onChange={(e) => setFriendName(e.target.value)}
                placeholder="e.g., Rahul"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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
              {submitting ? 'Saving...' : 'Create Reminder'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Share Message Modal */}
      <Modal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title="Share Reminder Message"
        subtitle="Confirm message text before copying or opening WhatsApp"
      >
        <div className="space-y-4">
          <textarea
            rows={4}
            value={shareMessage}
            onChange={(e) => setShareMessage(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(shareMessage);
                setCopied(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Copy className="h-4 w-4" />
              <span>{copied ? 'Copied!' : 'Copy'}</span>
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(shareMessage)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              <MessageSquare className="h-4 w-4" />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>
      </Modal>
    </div>
  );
}
