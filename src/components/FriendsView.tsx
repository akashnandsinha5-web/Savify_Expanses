import { useEffect, useState, useCallback } from 'react';
import { Eye, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatMoney } from '../lib/format.ts';
import type { BorrowingItem, FriendItem, LendingItem } from '../types.ts';
import { Modal } from './Modal.tsx';

interface FriendsViewProps {
  currency: string;
  onRefreshGlobal: () => void;
}

export function FriendsView({ currency, onRefreshGlobal }: FriendsViewProps) {
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add/Edit modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FriendItem | null>(null);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Ledger modal
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [ledgerData, setLedgerData] = useState<{
    friend: FriendItem;
    borrowings: BorrowingItem[];
    lending: LendingItem[];
    youOwe: number;
    owesYou: number;
  } | null>(null);

  const loadFriends = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const res = await authFetch(`/api/friends${q}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load contacts');
      setFriends(json.friends || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load contacts');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadFriends();
  }, [loadFriends]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setMobile('');
    setEmail('');
    setNotes('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (f: FriendItem) => {
    setEditing(f);
    setName(f.name);
    setMobile(f.mobile || '');
    setEmail(f.email || '');
    setNotes(f.notes || '');
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError("Friend's name is required.");
      return;
    }
    setSubmitting(true);
    try {
      const url = editing ? `/api/friends/${editing.id}` : '/api/friends';
      const method = editing ? 'PUT' : 'POST';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify({
          name: name.trim(),
          mobile: mobile.trim(),
          email: email.trim(),
          notes: notes.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save contact');
      setModalOpen(false);
      await loadFriends();
      onRefreshGlobal();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Failed to save contact');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const res = await authFetch(`/api/friends/${id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to delete contact');
      await loadFriends();
      onRefreshGlobal();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const openLedger = async (f: FriendItem) => {
    setLedgerOpen(true);
    setLedgerLoading(true);
    setLedgerData(null);
    try {
      const res = await authFetch(`/api/friends/${f.id}/ledger`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load friend ledger');
      setLedgerData(json);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load ledger');
      setLedgerOpen(false);
    } finally {
      setLedgerLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="relative min-w-[240px] flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search friends by name, mobile, or email..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>Add Contact</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-40 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : friends.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No friends or contacts yet. Add contacts to track shared splits, borrowings, and loans.
          </p>
          <button
            type="button"
            onClick={openAdd}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            <span>Add First Contact</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {friends.map((f) => (
            <div
              key={f.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                      {f.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {[f.mobile, f.email].filter(Boolean).join(' · ') || 'No contact info'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(f)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                      aria-label="Edit contact"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(f.id)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                      aria-label="Delete contact"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {f.notes && (
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                    {f.notes}
                  </p>
                )}

                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">You Owe</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-amber-600 tabular-nums dark:text-amber-400">
                      {formatMoney(f.youOwe, currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">Owes You</p>
                    <p className="mt-0.5 font-mono text-sm font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                      {formatMoney(f.owesYou, currency)}
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => openLedger(f)}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>View Transactions ({f.transactionCount})</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Add/Edit Contact Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Contact' : 'Add Friend / Contact'}
      >
        <form onSubmit={handleSave} className="space-y-4">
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
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Rahul Sharma"
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Mobile Number
              </label>
              <input
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="+91 9876543210"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Email Address (Optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rahul@college.edu"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Notes (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Room number, UPI ID, or remarks"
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
              {submitting ? 'Saving...' : 'Save Contact'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Friend Financial Ledger Modal */}
      <Modal
        open={ledgerOpen}
        onClose={() => setLedgerOpen(false)}
        title={ledgerData ? `${ledgerData.friend.name} — Financial Ledger` : 'Friend Ledger'}
        maxWidthClass="max-w-2xl"
      >
        {ledgerLoading || !ledgerData ? (
          <div className="space-y-3 py-4">
            <div className="h-12 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
            <div className="h-24 animate-pulse rounded bg-slate-100 dark:bg-slate-800" />
          </div>
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">You Owe Friend</p>
                <p className="mt-1 font-mono text-lg font-semibold text-amber-600 tabular-nums dark:text-amber-400">
                  {formatMoney(ledgerData.youOwe, currency)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Friend Owes You</p>
                <p className="mt-1 font-mono text-lg font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                  {formatMoney(ledgerData.owesYou, currency)}
                </p>
              </div>
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Borrowed From {ledgerData.friend.name}
              </h3>
              {ledgerData.borrowings.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  No borrowed records.
                </p>
              ) : (
                <div className="mt-2 divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {ledgerData.borrowings.map((b) => (
                    <div key={b.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                      <div>
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {b.description || 'Borrowed funds'}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">
                          {b.borrowingDate} · Due {b.expectedRepaymentDate} · {b.status}
                        </p>
                      </div>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums dark:text-white">
                        {formatMoney(b.remainingAmount, currency)} / {formatMoney(b.borrowedAmount, currency)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Lent To {ledgerData.friend.name}
              </h3>
              {ledgerData.lending.length === 0 ? (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  No lent records.
                </p>
              ) : (
                <div className="mt-2 divide-y divide-slate-200 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {ledgerData.lending.map((l) => (
                    <div key={l.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                      <div>
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {l.description || 'Lent funds'}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">
                          {l.lendingDate} · Due {l.expectedRepaymentDate} · {l.status}
                        </p>
                      </div>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums dark:text-white">
                        {formatMoney(l.remainingAmount, currency)} / {formatMoney(l.amountLent, currency)}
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
