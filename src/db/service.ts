import { and, asc, desc, eq, gte, isNull, lte, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  borrowingRepayments,
  borrowings,
  budgets,
  categories,
  expenses,
  friends,
  lending,
  lendingRepayments,
  loginLogs,
  notifications,
  reminders,
  savingsContributions,
  savingsGoals,
  users,
} from './schema.ts';
import { isOwnerAdminUserRecord } from '../lib/admin-auth.ts';

export const DEFAULT_CATEGORIES = [
  { name: 'Food', icon: 'utensils', color: '#16A34A' },
  { name: 'Clothes', icon: 'shirt', color: '#0EA5E9' },
  { name: 'Movies and Entertainment', icon: 'film', color: '#8B5CF6' },
  { name: 'Mobile Recharge', icon: 'smartphone', color: '#F59E0B' },
  { name: 'Transportation', icon: 'bus', color: '#14B8A6' },
  { name: 'Medical', icon: 'heart-pulse', color: '#EF4444' },
  { name: 'Education', icon: 'book-open', color: '#3B82F6' },
  { name: 'Shopping', icon: 'shopping-bag', color: '#EC4899' },
  { name: 'Hostel and Mess', icon: 'home', color: '#F97316' },
  { name: 'Other Expenses', icon: 'receipt', color: '#64748B' },
];

export const PAYMENT_METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Card', 'Other'] as const;

function toNum(v: string | number | null | undefined): number {
  if (v === null || v === undefined) return 0;
  const n = typeof v === 'number' ? v : parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

function toFixed2(n: number): string {
  return (Math.round(n * 100) / 100).toFixed(2);
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function currentMonthKey(): string {
  return new Date().toISOString().slice(0, 7);
}

function addDaysIso(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function monthBounds(monthKey: string): { start: string; end: string } {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return {
    start: `${monthKey}-01`,
    end: `${monthKey}-${String(lastDay).padStart(2, '0')}`,
  };
}

function prevMonthKey(monthKey: string, offset: number): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Date.UTC(Number(yStr), Number(mStr) - 1 - offset, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export class AppError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status = 400, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string,
  authProvider = 'google.com',
) {
  try {
    return await db.transaction(async (tx) => {
      const existing = await tx
        .select()
        .from(users)
        .where(eq(users.uid, uid))
        .limit(1);

      let user = existing[0];
      if (!user) {
        const inserted = await tx
          .insert(users)
          .values({
            uid,
            email: email || '',
            fullName: displayName || (email ? email.split('@')[0] : 'Student'),
            authProvider: authProvider || 'google.com',
            status: 'ACTIVE',
          })
          .onConflictDoUpdate({
            target: users.uid,
            set: {
              email: email || '',
              authProvider: authProvider || 'google.com',
            },
          })
          .returning();
        user = inserted[0];
      }

      const existingCats = await tx
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.userId, user.id))
        .limit(1);

      if (existingCats.length === 0) {
        await tx
          .insert(categories)
          .values(
            DEFAULT_CATEGORIES.map((c) => ({
              userId: user.id,
              name: c.name,
              icon: c.icon,
              color: c.color,
              isDefault: true,
            })),
          )
          .onConflictDoNothing();
      }

      return user;
    });
  } catch (error) {
    console.error('Database user sync failed:', error);
    throw new Error('Failed to load user account.', { cause: error });
  }
}

export async function updateUserProfile(
  userId: number,
  data: {
    fullName?: string;
    college?: string;
    hostel?: string;
    currencySymbol?: string;
    themePreference?: 'light' | 'dark';
    alertWarnPct?: number;
    alertHighPct?: number;
  },
) {
  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (data.fullName !== undefined) updates['fullName'] = data.fullName.trim();
  if (data.college !== undefined) updates['college'] = data.college.trim();
  if (data.hostel !== undefined) updates['hostel'] = data.hostel.trim();
  if (data.currencySymbol !== undefined && data.currencySymbol.trim()) {
    updates['currencySymbol'] = data.currencySymbol.trim().slice(0, 4);
  }
  if (data.themePreference === 'light' || data.themePreference === 'dark') {
    updates['themePreference'] = data.themePreference;
  }
  if (data.alertWarnPct !== undefined) {
    const w = Math.max(10, Math.min(95, Math.round(data.alertWarnPct)));
    updates['alertWarnPct'] = w;
  }
  if (data.alertHighPct !== undefined) {
    const h = Math.max(20, Math.min(99, Math.round(data.alertHighPct)));
    updates['alertHighPct'] = h;
  }

  const [updated] = await db
    .update(users)
    .set(updates)
    .where(eq(users.id, userId))
    .returning();
  return updated;
}

// ---------------- CATEGORIES ----------------

export async function listCategories(userId: number) {
  const rows = await db
    .select()
    .from(categories)
    .where(eq(categories.userId, userId))
    .orderBy(desc(categories.isDefault), asc(categories.name));

  const counts = await db
    .select({
      categoryId: expenses.categoryId,
      count: sql<number>`count(*)::int`,
      total: sql<string>`coalesce(sum(${expenses.amount}), 0)::text`,
    })
    .from(expenses)
    .where(eq(expenses.userId, userId))
    .groupBy(expenses.categoryId);

  const countMap = new Map(counts.map((c) => [c.categoryId, c]));
  return rows.map((cat) => {
    const stat = countMap.get(cat.id);
    return {
      ...cat,
      expenseCount: stat?.count ?? 0,
      totalSpent: toNum(stat?.total),
    };
  });
}

export async function createCategory(
  userId: number,
  input: { name: string; icon?: string; color?: string },
) {
  const name = input.name.trim();
  if (!name) throw new AppError('Category name is required.');

  const existing = await db
    .select()
    .from(categories)
    .where(and(eq(categories.userId, userId), sql`lower(${categories.name}) = lower(${name})`))
    .limit(1);
  if (existing.length > 0) {
    throw new AppError('A category with this name already exists.');
  }

  const [created] = await db
    .insert(categories)
    .values({
      userId,
      name,
      icon: (input.icon || 'tag').trim(),
      color: (input.color || '#16A34A').trim(),
      isDefault: false,
    })
    .returning();
  return created;
}

export async function updateCategory(
  userId: number,
  id: number,
  input: { name?: string; icon?: string; color?: string },
) {
  const existing = await db
    .select()
    .from(categories)
    .where(and(eq(categories.id, id), eq(categories.userId, userId)))
    .limit(1);
  if (!existing[0]) throw new AppError('Category not found.', 404);

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (input.name !== undefined) {
    const name = input.name.trim();
    if (!name) throw new AppError('Category name cannot be empty.');
    const dup = await db
      .select()
      .from(categories)
      .where(
        and(
          eq(categories.userId, userId),
          sql`lower(${categories.name}) = lower(${name})`,
          sql`${categories.id} <> ${id}`,
        ),
      )
      .limit(1);
    if (dup.length > 0) throw new AppError('Another category with this name already exists.');
    updates['name'] = name;
  }
  if (input.icon !== undefined) updates['icon'] = input.icon.trim();
  if (input.color !== undefined) updates['color'] = input.color.trim();

  const [updated] = await db
    .update(categories)
    .set(updates)
    .where(and(eq(categories.id, id), eq(categories.userId, userId)))
    .returning();
  return updated;
}

export async function deleteCategory(userId: number, id: number) {
  const existing = await db
    .select()
    .from(categories)
    .where(and(eq(categories.id, id), eq(categories.userId, userId)))
    .limit(1);
  if (!existing[0]) throw new AppError('Category not found.', 404);

  const linked = await db
    .select({ id: expenses.id })
    .from(expenses)
    .where(and(eq(expenses.userId, userId), eq(expenses.categoryId, id)))
    .limit(1);
  if (linked.length > 0) {
    throw new AppError(
      'Cannot delete a category that has expenses. Reassign or delete those expenses first.',
    );
  }

  await db
    .delete(categories)
    .where(and(eq(categories.id, id), eq(categories.userId, userId)));
  return { deleted: true };
}

// ---------------- BUDGET ALERT CHECK ----------------

async function evaluateBudgetAlerts(userId: number, monthKey: string) {
  const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!userRow) return;
  const warnPct = userRow.alertWarnPct ?? 70;
  const highPct = userRow.alertHighPct ?? 90;

  const { start, end } = monthBounds(monthKey);
  const monthBudgets = await db
    .select()
    .from(budgets)
    .where(and(eq(budgets.userId, userId), eq(budgets.monthKey, monthKey)));
  if (monthBudgets.length === 0) return;

  const monthExpenses = await db
    .select({
      categoryId: expenses.categoryId,
      total: sql<string>`coalesce(sum(${expenses.amount}), 0)::text`,
    })
    .from(expenses)
    .where(
      and(
        eq(expenses.userId, userId),
        gte(expenses.transactionDate, start),
        lte(expenses.transactionDate, end),
      ),
    )
    .groupBy(expenses.categoryId);

  const catCats = await db
    .select()
    .from(categories)
    .where(eq(categories.userId, userId));
  const catNameMap = new Map(catCats.map((c) => [c.id, c.name]));

  const spentByCat = new Map(monthExpenses.map((e) => [e.categoryId, toNum(e.total)]));
  const totalSpent = monthExpenses.reduce((acc, e) => acc + toNum(e.total), 0);

  for (const b of monthBudgets) {
    const limit = toNum(b.limitAmount);
    if (limit <= 0) continue;
    const spent = b.categoryId === null ? totalSpent : (spentByCat.get(b.categoryId) ?? 0);
    const pct = (spent / limit) * 100;
    const label = b.categoryId === null ? 'Monthly Overall Budget' : `${catNameMap.get(b.categoryId) || 'Category'} Budget`;

    let level: string | null = null;
    if (pct >= 100) level = '100% Budget Limit Reached';
    else if (pct >= highPct) level = `${highPct}% High Spending Warning`;
    else if (pct >= warnPct) level = `${warnPct}% Budget Warning`;

    if (level) {
      const title = `${label}: ${level}`;
      const existingAlert = await db
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, userId),
            eq(notifications.title, title),
            gte(notifications.createdAt, new Date(Date.now() - 24 * 60 * 60 * 1000)),
          ),
        )
        .limit(1);

      if (existingAlert.length === 0) {
        await db.insert(notifications).values({
          userId,
          title,
          message: `You have used ${pct.toFixed(0)}% (${userRow.currencySymbol}${spent.toFixed(0)} of ${userRow.currencySymbol}${limit.toFixed(0)}) for ${monthKey}.`,
          notificationType: pct >= 100 ? 'ALERT' : 'BUDGET',
          linkView: 'budgets',
        });
      }
    }
  }
}

// ---------------- EXPENSES ----------------

export async function listExpenses(
  userId: number,
  filters: {
    search?: string;
    categoryId?: number;
    startDate?: string;
    endDate?: string;
    paymentMethod?: string;
    sortBy?: 'date' | 'amount';
    sortDir?: 'asc' | 'desc';
  } = {},
) {
  const conditions = [eq(expenses.userId, userId)];
  if (filters.categoryId) {
    conditions.push(eq(expenses.categoryId, filters.categoryId));
  }
  if (filters.startDate) {
    conditions.push(gte(expenses.transactionDate, filters.startDate));
  }
  if (filters.endDate) {
    conditions.push(lte(expenses.transactionDate, filters.endDate));
  }
  if (filters.paymentMethod) {
    conditions.push(eq(expenses.paymentMethod, filters.paymentMethod));
  }

  const orderCol =
    filters.sortBy === 'amount' ? expenses.amount : expenses.transactionDate;
  const orderExpr = filters.sortDir === 'asc' ? asc(orderCol) : desc(orderCol);

  const rows = await db
    .select({
      id: expenses.id,
      userId: expenses.userId,
      categoryId: expenses.categoryId,
      categoryName: categories.name,
      categoryColor: categories.color,
      categoryIcon: categories.icon,
      amount: expenses.amount,
      description: expenses.description,
      transactionDate: expenses.transactionDate,
      paymentMethod: expenses.paymentMethod,
      notes: expenses.notes,
      createdAt: expenses.createdAt,
      updatedAt: expenses.updatedAt,
    })
    .from(expenses)
    .innerJoin(categories, eq(expenses.categoryId, categories.id))
    .where(and(...conditions))
    .orderBy(orderExpr, desc(expenses.id));

  const q = filters.search?.trim().toLowerCase();
  const filtered = q
    ? rows.filter(
        (r) =>
          r.description.toLowerCase().includes(q) ||
          r.categoryName.toLowerCase().includes(q) ||
          r.notes.toLowerCase().includes(q) ||
          r.paymentMethod.toLowerCase().includes(q),
      )
    : rows;

  const today = todayIso();
  const month = currentMonthKey();
  const dailyTotal = filtered
    .filter((r) => r.transactionDate === today)
    .reduce((sum, r) => sum + toNum(r.amount), 0);
  const monthlyTotal = filtered
    .filter((r) => r.transactionDate.startsWith(month))
    .reduce((sum, r) => sum + toNum(r.amount), 0);
  const filteredTotal = filtered.reduce((sum, r) => sum + toNum(r.amount), 0);

  return {
    items: filtered.map((r) => ({ ...r, amount: toNum(r.amount) })),
    summary: {
      dailyTotal,
      monthlyTotal,
      filteredTotal,
      count: filtered.length,
    },
  };
}

export async function createExpense(
  userId: number,
  input: {
    amount: number;
    categoryId: number;
    description: string;
    transactionDate: string;
    paymentMethod: string;
    notes?: string;
  },
) {
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new AppError('Expense amount must be greater than zero.');
  }
  const description = input.description.trim();
  if (!description) throw new AppError('Description is required.');
  if (!input.transactionDate) throw new AppError('Transaction date is required.');

  const [cat] = await db
    .select()
    .from(categories)
    .where(and(eq(categories.id, input.categoryId), eq(categories.userId, userId)))
    .limit(1);
  if (!cat) throw new AppError('Selected category does not exist.');

  const [created] = await db
    .insert(expenses)
    .values({
      userId,
      categoryId: input.categoryId,
      amount: toFixed2(amount),
      description,
      transactionDate: input.transactionDate,
      paymentMethod: input.paymentMethod || 'UPI',
      notes: (input.notes || '').trim(),
    })
    .returning();

  await evaluateBudgetAlerts(userId, input.transactionDate.slice(0, 7));

  return { ...created, amount: toNum(created.amount) };
}

export async function updateExpense(
  userId: number,
  id: number,
  input: {
    amount?: number;
    categoryId?: number;
    description?: string;
    transactionDate?: string;
    paymentMethod?: string;
    notes?: string;
  },
) {
  const [existing] = await db
    .select()
    .from(expenses)
    .where(and(eq(expenses.id, id), eq(expenses.userId, userId)))
    .limit(1);
  if (!existing) throw new AppError('Expense record not found.', 404);

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (input.amount !== undefined) {
    const amount = Number(input.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new AppError('Expense amount must be greater than zero.');
    }
    updates['amount'] = toFixed2(amount);
  }
  if (input.categoryId !== undefined) {
    const [cat] = await db
      .select()
      .from(categories)
      .where(and(eq(categories.id, input.categoryId), eq(categories.userId, userId)))
      .limit(1);
    if (!cat) throw new AppError('Selected category does not exist.');
    updates['categoryId'] = input.categoryId;
  }
  if (input.description !== undefined) {
    const description = input.description.trim();
    if (!description) throw new AppError('Description cannot be empty.');
    updates['description'] = description;
  }
  if (input.transactionDate !== undefined) {
    updates['transactionDate'] = input.transactionDate;
  }
  if (input.paymentMethod !== undefined) {
    updates['paymentMethod'] = input.paymentMethod;
  }
  if (input.notes !== undefined) {
    updates['notes'] = input.notes.trim();
  }

  const [updated] = await db
    .update(expenses)
    .set(updates)
    .where(and(eq(expenses.id, id), eq(expenses.userId, userId)))
    .returning();

  await evaluateBudgetAlerts(userId, updated.transactionDate.slice(0, 7));
  return { ...updated, amount: toNum(updated.amount) };
}

export async function deleteExpense(userId: number, id: number) {
  const deleted = await db
    .delete(expenses)
    .where(and(eq(expenses.id, id), eq(expenses.userId, userId)))
    .returning();
  if (deleted.length === 0) throw new AppError('Expense not found.', 404);
  return { deleted: true };
}

// ---------------- FRIENDS & CONTACTS ----------------

async function resolveOrCreateFriend(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  userId: number,
  friendId: number | undefined,
  friendNameInput: string,
): Promise<{ id: number; name: string }> {
  if (friendId) {
    const [f] = await tx
      .select()
      .from(friends)
      .where(and(eq(friends.id, friendId), eq(friends.userId, userId)))
      .limit(1);
    if (f) return { id: f.id, name: f.name };
  }

  const name = friendNameInput.trim();
  if (!name) throw new AppError("Friend's name is required.");

  const [existing] = await tx
    .select()
    .from(friends)
    .where(and(eq(friends.userId, userId), sql`lower(${friends.name}) = lower(${name})`))
    .limit(1);
  if (existing) return { id: existing.id, name: existing.name };

  const [created] = await tx
    .insert(friends)
    .values({ userId, name })
    .returning();
  return { id: created.id, name: created.name };
}

export async function listFriends(userId: number, search?: string) {
  const friendRows = await db
    .select()
    .from(friends)
    .where(eq(friends.userId, userId))
    .orderBy(asc(friends.name));

  const borrowRows = await db
    .select()
    .from(borrowings)
    .where(eq(borrowings.userId, userId));
  const lendRows = await db
    .select()
    .from(lending)
    .where(eq(lending.userId, userId));

  const q = search?.trim().toLowerCase();
  const filtered = q
    ? friendRows.filter(
        (f) =>
          f.name.toLowerCase().includes(q) ||
          f.mobile.toLowerCase().includes(q) ||
          f.email.toLowerCase().includes(q),
      )
    : friendRows;

  return filtered.map((f) => {
    const youOwe = borrowRows
      .filter(
        (b) =>
          b.friendId === f.id ||
          b.friendName.toLowerCase() === f.name.toLowerCase(),
      )
      .reduce((sum, b) => sum + toNum(b.remainingAmount), 0);

    const owesYou = lendRows
      .filter(
        (l) =>
          l.friendId === f.id ||
          l.friendName.toLowerCase() === f.name.toLowerCase(),
      )
      .reduce((sum, l) => sum + toNum(l.remainingAmount), 0);

    const txCount =
      borrowRows.filter(
        (b) =>
          b.friendId === f.id ||
          b.friendName.toLowerCase() === f.name.toLowerCase(),
      ).length +
      lendRows.filter(
        (l) =>
          l.friendId === f.id ||
          l.friendName.toLowerCase() === f.name.toLowerCase(),
      ).length;

    return {
      ...f,
      youOwe,
      owesYou,
      netBalance: owesYou - youOwe,
      transactionCount: txCount,
    };
  });
}

export async function getFriendLedger(userId: number, friendId: number) {
  const [friend] = await db
    .select()
    .from(friends)
    .where(and(eq(friends.id, friendId), eq(friends.userId, userId)))
    .limit(1);
  if (!friend) throw new AppError('Contact not found.', 404);

  const borrowRows = await db
    .select()
    .from(borrowings)
    .where(eq(borrowings.userId, userId))
    .orderBy(desc(borrowings.borrowingDate));
  const lendRows = await db
    .select()
    .from(lending)
    .where(eq(lending.userId, userId))
    .orderBy(desc(lending.lendingDate));

  const matchedBorrowings = borrowRows
    .filter(
      (b) =>
        b.friendId === friend.id ||
        b.friendName.toLowerCase() === friend.name.toLowerCase(),
    )
    .map((b) => ({
      ...b,
      borrowedAmount: toNum(b.borrowedAmount),
      amountRepaid: toNum(b.amountRepaid),
      remainingAmount: toNum(b.remainingAmount),
    }));

  const matchedLending = lendRows
    .filter(
      (l) =>
        l.friendId === friend.id ||
        l.friendName.toLowerCase() === friend.name.toLowerCase(),
    )
    .map((l) => ({
      ...l,
      amountLent: toNum(l.amountLent),
      amountReceived: toNum(l.amountReceived),
      remainingAmount: toNum(l.remainingAmount),
    }));

  return {
    friend,
    borrowings: matchedBorrowings,
    lending: matchedLending,
    youOwe: matchedBorrowings.reduce((s, b) => s + b.remainingAmount, 0),
    owesYou: matchedLending.reduce((s, l) => s + l.remainingAmount, 0),
  };
}

export async function createFriend(
  userId: number,
  input: { name: string; mobile?: string; email?: string; notes?: string },
) {
  const name = input.name.trim();
  if (!name) throw new AppError("Friend's name is required.");

  const dup = await db
    .select()
    .from(friends)
    .where(and(eq(friends.userId, userId), sql`lower(${friends.name}) = lower(${name})`))
    .limit(1);
  if (dup.length > 0) {
    throw new AppError('A contact with this name already exists.');
  }

  const [created] = await db
    .insert(friends)
    .values({
      userId,
      name,
      mobile: (input.mobile || '').trim(),
      email: (input.email || '').trim(),
      notes: (input.notes || '').trim(),
    })
    .returning();
  return created;
}

export async function updateFriend(
  userId: number,
  id: number,
  input: { name?: string; mobile?: string; email?: string; notes?: string },
) {
  const [existing] = await db
    .select()
    .from(friends)
    .where(and(eq(friends.id, id), eq(friends.userId, userId)))
    .limit(1);
  if (!existing) throw new AppError('Contact not found.', 404);

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (input.name !== undefined) {
    const name = input.name.trim();
    if (!name) throw new AppError("Friend's name cannot be empty.");
    const dup = await db
      .select()
      .from(friends)
      .where(
        and(
          eq(friends.userId, userId),
          sql`lower(${friends.name}) = lower(${name})`,
          sql`${friends.id} <> ${id}`,
        ),
      )
      .limit(1);
    if (dup.length > 0) throw new AppError('Another contact with this name already exists.');
    updates['name'] = name;
  }
  if (input.mobile !== undefined) updates['mobile'] = input.mobile.trim();
  if (input.email !== undefined) updates['email'] = input.email.trim();
  if (input.notes !== undefined) updates['notes'] = input.notes.trim();

  const [updated] = await db
    .update(friends)
    .set(updates)
    .where(and(eq(friends.id, id), eq(friends.userId, userId)))
    .returning();
  return updated;
}

export async function deleteFriend(userId: number, id: number) {
  const deleted = await db
    .delete(friends)
    .where(and(eq(friends.id, id), eq(friends.userId, userId)))
    .returning();
  if (deleted.length === 0) throw new AppError('Contact not found.', 404);
  return { deleted: true };
}

// ---------------- BORROWED MONEY & REPAYMENTS ----------------

function computeDebtStatus(
  remaining: number,
  paid: number,
  expectedDate: string,
): string {
  if (remaining <= 0.001) return 'COMPLETED';
  if (expectedDate && expectedDate < todayIso()) return 'OVERDUE';
  if (paid > 0) return 'PARTIAL';
  return 'PENDING';
}

export async function listBorrowings(userId: number) {
  const rows = await db
    .select()
    .from(borrowings)
    .where(eq(borrowings.userId, userId))
    .orderBy(desc(borrowings.borrowingDate), desc(borrowings.id));

  const repayments = await db
    .select()
    .from(borrowingRepayments)
    .where(eq(borrowingRepayments.userId, userId))
    .orderBy(desc(borrowingRepayments.repaymentDate), desc(borrowingRepayments.id));

  return rows.map((b) => {
    const remaining = toNum(b.remainingAmount);
    const repaid = toNum(b.amountRepaid);
    const liveStatus = computeDebtStatus(remaining, repaid, b.expectedRepaymentDate);
    return {
      ...b,
      borrowedAmount: toNum(b.borrowedAmount),
      amountRepaid: repaid,
      remainingAmount: remaining,
      status: liveStatus,
      repayments: repayments
        .filter((r) => r.borrowingId === b.id)
        .map((r) => ({ ...r, amount: toNum(r.amount) })),
    };
  });
}

export async function createBorrowing(
  userId: number,
  input: {
    friendId?: number;
    friendName: string;
    borrowedAmount: number;
    borrowingDate: string;
    expectedRepaymentDate: string;
    description?: string;
    setReminder?: boolean;
  },
) {
  const amount = Number(input.borrowedAmount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new AppError('Borrowed amount must be greater than zero.');
  }
  if (!input.borrowingDate || !input.expectedRepaymentDate) {
    throw new AppError('Borrowing date and expected repayment date are required.');
  }

  return await db.transaction(async (tx) => {
    const friend = await resolveOrCreateFriend(
      tx,
      userId,
      input.friendId,
      input.friendName,
    );
    const status = computeDebtStatus(amount, 0, input.expectedRepaymentDate);

    const [created] = await tx
      .insert(borrowings)
      .values({
        userId,
        friendId: friend.id,
        friendName: friend.name,
        borrowedAmount: toFixed2(amount),
        amountRepaid: '0.00',
        remainingAmount: toFixed2(amount),
        borrowingDate: input.borrowingDate,
        expectedRepaymentDate: input.expectedRepaymentDate,
        description: (input.description || '').trim(),
        status,
      })
      .returning();

    if (input.setReminder !== false) {
      await tx.insert(reminders).values({
        userId,
        title: `Repay ${friend.name}`,
        reminderType: status === 'OVERDUE' ? 'OVERDUE_PAYMENT' : 'BORROWING_REPAYMENT',
        dueDate: input.expectedRepaymentDate,
        amount: toFixed2(amount),
        friendName: friend.name,
        relatedBorrowingId: created.id,
        status: 'PENDING',
        notes: (input.description || '').trim(),
      });
    }

    return {
      ...created,
      borrowedAmount: toNum(created.borrowedAmount),
      amountRepaid: 0,
      remainingAmount: toNum(created.remainingAmount),
      repayments: [],
    };
  });
}

export async function updateBorrowing(
  userId: number,
  id: number,
  input: {
    friendName?: string;
    borrowedAmount?: number;
    borrowingDate?: string;
    expectedRepaymentDate?: string;
    description?: string;
  },
) {
  return await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(borrowings)
      .where(and(eq(borrowings.id, id), eq(borrowings.userId, userId)))
      .limit(1);
    if (!existing) throw new AppError('Borrowing record not found.', 404);

    const repaid = toNum(existing.amountRepaid);
    const nextTotal =
      input.borrowedAmount !== undefined
        ? Number(input.borrowedAmount)
        : toNum(existing.borrowedAmount);

    if (!Number.isFinite(nextTotal) || nextTotal <= 0) {
      throw new AppError('Borrowed amount must be greater than zero.');
    }
    if (nextTotal < repaid) {
      throw new AppError(
        `Borrowed amount cannot be less than already repaid amount (${repaid.toFixed(2)}).`,
      );
    }

    const nextRemaining = Math.max(0, nextTotal - repaid);
    const nextDue = input.expectedRepaymentDate || existing.expectedRepaymentDate;
    const nextStatus = computeDebtStatus(nextRemaining, repaid, nextDue);

    let friendId = existing.friendId;
    let friendName = existing.friendName;
    if (input.friendName && input.friendName.trim() !== existing.friendName) {
      const f = await resolveOrCreateFriend(tx, userId, undefined, input.friendName);
      friendId = f.id;
      friendName = f.name;
    }

    const [updated] = await tx
      .update(borrowings)
      .set({
        friendId,
        friendName,
        borrowedAmount: toFixed2(nextTotal),
        remainingAmount: toFixed2(nextRemaining),
        borrowingDate: input.borrowingDate || existing.borrowingDate,
        expectedRepaymentDate: nextDue,
        description:
          input.description !== undefined
            ? input.description.trim()
            : existing.description,
        status: nextStatus,
        updatedAt: new Date(),
      })
      .where(and(eq(borrowings.id, id), eq(borrowings.userId, userId)))
      .returning();

    return {
      ...updated,
      borrowedAmount: toNum(updated.borrowedAmount),
      amountRepaid: toNum(updated.amountRepaid),
      remainingAmount: toNum(updated.remainingAmount),
    };
  });
}

export async function recordBorrowingRepayment(
  userId: number,
  borrowingId: number,
  input: {
    amount: number;
    repaymentDate: string;
    paymentMethod?: string;
    notes?: string;
  },
) {
  const payAmount = Number(input.amount);
  if (!Number.isFinite(payAmount) || payAmount <= 0) {
    throw new AppError('Repayment amount must be positive.');
  }

  return await db.transaction(async (tx) => {
    const [b] = await tx
      .select()
      .from(borrowings)
      .where(and(eq(borrowings.id, borrowingId), eq(borrowings.userId, userId)))
      .limit(1);
    if (!b) throw new AppError('Borrowing record not found.', 404);

    const remaining = toNum(b.remainingAmount);
    if (remaining <= 0) {
      throw new AppError('This borrowing is already fully repaid.');
    }
    if (payAmount > remaining + 0.001) {
      throw new AppError(
        `Repayment (${payAmount.toFixed(2)}) cannot exceed remaining balance (${remaining.toFixed(2)}).`,
      );
    }

    const cappedPay = Math.min(payAmount, remaining);
    const newRepaid = toNum(b.amountRepaid) + cappedPay;
    const newRemaining = Math.max(0, toNum(b.borrowedAmount) - newRepaid);
    const newStatus = computeDebtStatus(
      newRemaining,
      newRepaid,
      b.expectedRepaymentDate,
    );

    const [repayment] = await tx
      .insert(borrowingRepayments)
      .values({
        userId,
        borrowingId,
        amount: toFixed2(cappedPay),
        repaymentDate: input.repaymentDate || todayIso(),
        paymentMethod: input.paymentMethod || 'UPI',
        notes: (input.notes || '').trim(),
      })
      .returning();

    const [updated] = await tx
      .update(borrowings)
      .set({
        amountRepaid: toFixed2(newRepaid),
        remainingAmount: toFixed2(newRemaining),
        status: newStatus,
        updatedAt: new Date(),
      })
      .where(and(eq(borrowings.id, borrowingId), eq(borrowings.userId, userId)))
      .returning();

    if (newRemaining <= 0.001) {
      await tx
        .update(reminders)
        .set({ status: 'COMPLETED', updatedAt: new Date() })
        .where(
          and(
            eq(reminders.userId, userId),
            eq(reminders.relatedBorrowingId, borrowingId),
          ),
        );
    } else {
      await tx
        .update(reminders)
        .set({ amount: toFixed2(newRemaining), updatedAt: new Date() })
        .where(
          and(
            eq(reminders.userId, userId),
            eq(reminders.relatedBorrowingId, borrowingId),
            eq(reminders.status, 'PENDING'),
          ),
        );
    }

    return {
      borrowing: {
        ...updated,
        borrowedAmount: toNum(updated.borrowedAmount),
        amountRepaid: toNum(updated.amountRepaid),
        remainingAmount: toNum(updated.remainingAmount),
      },
      repayment: { ...repayment, amount: toNum(repayment.amount) },
    };
  });
}

export async function deleteBorrowing(userId: number, id: number) {
  const deleted = await db
    .delete(borrowings)
    .where(and(eq(borrowings.id, id), eq(borrowings.userId, userId)))
    .returning();
  if (deleted.length === 0) throw new AppError('Borrowing record not found.', 404);
  return { deleted: true };
}

// ---------------- LENT MONEY & COLLECTIONS ----------------

export async function listLending(userId: number) {
  const rows = await db
    .select()
    .from(lending)
    .where(eq(lending.userId, userId))
    .orderBy(desc(lending.lendingDate), desc(lending.id));

  const repayments = await db
    .select()
    .from(lendingRepayments)
    .where(eq(lendingRepayments.userId, userId))
    .orderBy(desc(lendingRepayments.repaymentDate), desc(lendingRepayments.id));

  return rows.map((l) => {
    const remaining = toNum(l.remainingAmount);
    const received = toNum(l.amountReceived);
    const liveStatus = computeDebtStatus(remaining, received, l.expectedRepaymentDate);
    return {
      ...l,
      amountLent: toNum(l.amountLent),
      amountReceived: received,
      remainingAmount: remaining,
      status: liveStatus,
      repayments: repayments
        .filter((r) => r.lendingId === l.id)
        .map((r) => ({ ...r, amount: toNum(r.amount) })),
    };
  });
}

export async function createLending(
  userId: number,
  input: {
    friendId?: number;
    friendName: string;
    amountLent: number;
    lendingDate: string;
    expectedRepaymentDate: string;
    description?: string;
    setReminder?: boolean;
  },
) {
  const amount = Number(input.amountLent);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new AppError('Lent amount must be greater than zero.');
  }
  if (!input.lendingDate || !input.expectedRepaymentDate) {
    throw new AppError('Lending date and expected return date are required.');
  }

  return await db.transaction(async (tx) => {
    const friend = await resolveOrCreateFriend(
      tx,
      userId,
      input.friendId,
      input.friendName,
    );
    const status = computeDebtStatus(amount, 0, input.expectedRepaymentDate);

    const [created] = await tx
      .insert(lending)
      .values({
        userId,
        friendId: friend.id,
        friendName: friend.name,
        amountLent: toFixed2(amount),
        amountReceived: '0.00',
        remainingAmount: toFixed2(amount),
        lendingDate: input.lendingDate,
        expectedRepaymentDate: input.expectedRepaymentDate,
        description: (input.description || '').trim(),
        status,
      })
      .returning();

    if (input.setReminder !== false) {
      await tx.insert(reminders).values({
        userId,
        title: `Collect from ${friend.name}`,
        reminderType: status === 'OVERDUE' ? 'OVERDUE_PAYMENT' : 'LENDING_COLLECTION',
        dueDate: input.expectedRepaymentDate,
        amount: toFixed2(amount),
        friendName: friend.name,
        relatedLendingId: created.id,
        status: 'PENDING',
        notes: (input.description || '').trim(),
      });
    }

    return {
      ...created,
      amountLent: toNum(created.amountLent),
      amountReceived: 0,
      remainingAmount: toNum(created.remainingAmount),
      repayments: [],
    };
  });
}

export async function updateLending(
  userId: number,
  id: number,
  input: {
    friendName?: string;
    amountLent?: number;
    lendingDate?: string;
    expectedRepaymentDate?: string;
    description?: string;
  },
) {
  return await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(lending)
      .where(and(eq(lending.id, id), eq(lending.userId, userId)))
      .limit(1);
    if (!existing) throw new AppError('Lending record not found.', 404);

    const received = toNum(existing.amountReceived);
    const nextTotal =
      input.amountLent !== undefined
        ? Number(input.amountLent)
        : toNum(existing.amountLent);

    if (!Number.isFinite(nextTotal) || nextTotal <= 0) {
      throw new AppError('Lent amount must be greater than zero.');
    }
    if (nextTotal < received) {
      throw new AppError(
        `Amount lent cannot be less than already received (${received.toFixed(2)}).`,
      );
    }

    const nextRemaining = Math.max(0, nextTotal - received);
    const nextDue = input.expectedRepaymentDate || existing.expectedRepaymentDate;
    const nextStatus = computeDebtStatus(nextRemaining, received, nextDue);

    let friendId = existing.friendId;
    let friendName = existing.friendName;
    if (input.friendName && input.friendName.trim() !== existing.friendName) {
      const f = await resolveOrCreateFriend(tx, userId, undefined, input.friendName);
      friendId = f.id;
      friendName = f.name;
    }

    const [updated] = await tx
      .update(lending)
      .set({
        friendId,
        friendName,
        amountLent: toFixed2(nextTotal),
        remainingAmount: toFixed2(nextRemaining),
        lendingDate: input.lendingDate || existing.lendingDate,
        expectedRepaymentDate: nextDue,
        description:
          input.description !== undefined
            ? input.description.trim()
            : existing.description,
        status: nextStatus,
        updatedAt: new Date(),
      })
      .where(and(eq(lending.id, id), eq(lending.userId, userId)))
      .returning();

    return {
      ...updated,
      amountLent: toNum(updated.amountLent),
      amountReceived: toNum(updated.amountReceived),
      remainingAmount: toNum(updated.remainingAmount),
    };
  });
}

export async function recordLendingRepayment(
  userId: number,
  lendingId: number,
  input: {
    amount: number;
    repaymentDate: string;
    paymentMethod?: string;
    notes?: string;
  },
) {
  const recAmount = Number(input.amount);
  if (!Number.isFinite(recAmount) || recAmount <= 0) {
    throw new AppError('Collection amount must be positive.');
  }

  return await db.transaction(async (tx) => {
    const [l] = await tx
      .select()
      .from(lending)
      .where(and(eq(lending.id, lendingId), eq(lending.userId, userId)))
      .limit(1);
    if (!l) throw new AppError('Lending record not found.', 404);

    const remaining = toNum(l.remainingAmount);
    if (remaining <= 0) {
      throw new AppError('This lending record is already fully settled.');
    }
    if (recAmount > remaining + 0.001) {
      throw new AppError(
        `Received amount (${recAmount.toFixed(2)}) cannot exceed remaining balance (${remaining.toFixed(2)}).`,
      );
    }

    const cappedRec = Math.min(recAmount, remaining);
    const newReceived = toNum(l.amountReceived) + cappedRec;
    const newRemaining = Math.max(0, toNum(l.amountLent) - newReceived);
    const newStatus = computeDebtStatus(
      newRemaining,
      newReceived,
      l.expectedRepaymentDate,
    );

    const [repayment] = await tx
      .insert(lendingRepayments)
      .values({
        userId,
        lendingId,
        amount: toFixed2(cappedRec),
        repaymentDate: input.repaymentDate || todayIso(),
        paymentMethod: input.paymentMethod || 'UPI',
        notes: (input.notes || '').trim(),
      })
      .returning();

    const [updated] = await tx
      .update(lending)
      .set({
        amountReceived: toFixed2(newReceived),
        remainingAmount: toFixed2(newRemaining),
        status: newStatus,
        updatedAt: new Date(),
      })
      .where(and(eq(lending.id, lendingId), eq(lending.userId, userId)))
      .returning();

    if (newRemaining <= 0.001) {
      await tx
        .update(reminders)
        .set({ status: 'COMPLETED', updatedAt: new Date() })
        .where(
          and(
            eq(reminders.userId, userId),
            eq(reminders.relatedLendingId, lendingId),
          ),
        );
    } else {
      await tx
        .update(reminders)
        .set({ amount: toFixed2(newRemaining), updatedAt: new Date() })
        .where(
          and(
            eq(reminders.userId, userId),
            eq(reminders.relatedLendingId, lendingId),
            eq(reminders.status, 'PENDING'),
          ),
        );
    }

    return {
      lending: {
        ...updated,
        amountLent: toNum(updated.amountLent),
        amountReceived: toNum(updated.amountReceived),
        remainingAmount: toNum(updated.remainingAmount),
      },
      repayment: { ...repayment, amount: toNum(repayment.amount) },
    };
  });
}

export async function deleteLending(userId: number, id: number) {
  const deleted = await db
    .delete(lending)
    .where(and(eq(lending.id, id), eq(lending.userId, userId)))
    .returning();
  if (deleted.length === 0) throw new AppError('Lending record not found.', 404);
  return { deleted: true };
}

// ---------------- BUDGETS & RULE-BASED SUGGESTIONS ----------------

export async function getBudgetsOverview(userId: number, monthKey: string) {
  const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const warnPct = userRow?.alertWarnPct ?? 70;
  const highPct = userRow?.alertHighPct ?? 90;

  const { start, end } = monthBounds(monthKey);
  const budgetRows = await db
    .select()
    .from(budgets)
    .where(and(eq(budgets.userId, userId), eq(budgets.monthKey, monthKey)));

  const userCats = await db
    .select()
    .from(categories)
    .where(eq(categories.userId, userId))
    .orderBy(asc(categories.name));

  const expenseRows = await db
    .select({
      categoryId: expenses.categoryId,
      total: sql<string>`coalesce(sum(${expenses.amount}), 0)::text`,
    })
    .from(expenses)
    .where(
      and(
        eq(expenses.userId, userId),
        gte(expenses.transactionDate, start),
        lte(expenses.transactionDate, end),
      ),
    )
    .groupBy(expenses.categoryId);

  const spentMap = new Map(expenseRows.map((r) => [r.categoryId, toNum(r.total)]));
  const totalSpent = expenseRows.reduce((s, r) => s + toNum(r.total), 0);

  const overallBudgetRow = budgetRows.find((b) => b.categoryId === null);
  const overallLimit = overallBudgetRow ? toNum(overallBudgetRow.limitAmount) : 0;
  const overallPct = overallLimit > 0 ? (totalSpent / overallLimit) * 100 : 0;

  const getAlertLevel = (pct: number, limit: number) => {
    if (limit <= 0) return 'UNSET';
    if (pct >= 100) return 'EXCEEDED';
    if (pct >= highPct) return 'HIGH';
    if (pct >= warnPct) return 'WARNING';
    return 'NORMAL';
  };

  const categoryBudgets = userCats.map((c) => {
    const bRow = budgetRows.find((b) => b.categoryId === c.id);
    const limitAmount = bRow ? toNum(bRow.limitAmount) : 0;
    const spentAmount = spentMap.get(c.id) ?? 0;
    const remainingAmount = limitAmount > 0 ? limitAmount - spentAmount : 0;
    const pct = limitAmount > 0 ? (spentAmount / limitAmount) * 100 : 0;
    return {
      budgetId: bRow?.id ?? null,
      categoryId: c.id,
      categoryName: c.name,
      categoryColor: c.color,
      limitAmount,
      spentAmount,
      remainingAmount,
      utilizationPct: pct,
      alertLevel: getAlertLevel(pct, limitAmount),
    };
  });

  // Rule-based smart budget suggestions using past 3 months of expense records
  const prevMonths = [1, 2, 3].map((i) => prevMonthKey(monthKey, i));
  const earliestStart = monthBounds(prevMonths[2]).start;
  const latestEnd = monthBounds(prevMonths[0]).end;

  const pastExpenses = await db
    .select({
      categoryId: expenses.categoryId,
      month: sql<string>`substr(${expenses.transactionDate}, 1, 7)`,
      total: sql<string>`coalesce(sum(${expenses.amount}), 0)::text`,
    })
    .from(expenses)
    .where(
      and(
        eq(expenses.userId, userId),
        gte(expenses.transactionDate, earliestStart),
        lte(expenses.transactionDate, latestEnd),
      ),
    )
    .groupBy(expenses.categoryId, sql`substr(${expenses.transactionDate}, 1, 7)`);

  const suggestions: Array<{
    categoryId: number;
    categoryName: string;
    threeMonthAvg: number;
    currentSpent: number;
    suggestedBudget: number;
    trend: 'UP' | 'DOWN' | 'STEADY';
    message: string;
  }> = [];

  for (const c of userCats) {
    const monthlyTotals = prevMonths.map((mk) => {
      const row = pastExpenses.find((p) => p.categoryId === c.id && p.month === mk);
      return row ? toNum(row.total) : 0;
    });
    const nonZeroMonths = monthlyTotals.filter((v) => v > 0);
    const currentSpent = spentMap.get(c.id) ?? 0;

    if (nonZeroMonths.length === 0 && currentSpent === 0) continue;

    const avg =
      nonZeroMonths.length > 0
        ? monthlyTotals.reduce((a, b) => a + b, 0) / 3
        : currentSpent;

    const suggestedBudget = Math.max(100, Math.ceil((avg * 1.05) / 50) * 50);
    const cb = categoryBudgets.find((item) => item.categoryId === c.id);

    let trend: 'UP' | 'DOWN' | 'STEADY' = 'STEADY';
    let message = `Your ${c.name} spending averages ${avg.toFixed(2)} over the last 3 months. Suggested monthly budget: ${suggestedBudget}.`;

    if (avg > 0 && currentSpent > avg * 1.15) {
      trend = 'UP';
      message = `Your ${c.name} spending is up (${currentSpent.toFixed(0)} vs 3-month avg ${avg.toFixed(0)}). Consider adjusting your ${c.name} budget.`;
    } else if (avg > 0 && currentSpent > 0 && currentSpent < avg * 0.8) {
      trend = 'DOWN';
      message = `Your ${c.name} expenses have decreased this month (${currentSpent.toFixed(0)} vs 3-month avg ${avg.toFixed(0)}).`;
    } else if (cb && cb.limitAmount > 0 && avg > cb.limitAmount) {
      trend = 'UP';
      message = `Your 3-month average for ${c.name} (${avg.toFixed(0)}) exceeds your current limit (${cb.limitAmount.toFixed(0)}). Consider raising it to ${suggestedBudget}.`;
    }

    suggestions.push({
      categoryId: c.id,
      categoryName: c.name,
      threeMonthAvg: Math.round(avg * 100) / 100,
      currentSpent,
      suggestedBudget,
      trend,
      message,
    });
  }

  return {
    monthKey,
    thresholds: { warnPct, highPct },
    overall: {
      budgetId: overallBudgetRow?.id ?? null,
      limitAmount: overallLimit,
      spentAmount: totalSpent,
      remainingAmount: overallLimit > 0 ? overallLimit - totalSpent : 0,
      utilizationPct: overallPct,
      alertLevel: getAlertLevel(overallPct, overallLimit),
    },
    categories: categoryBudgets,
    suggestions,
  };
}

export async function upsertBudget(
  userId: number,
  input: { monthKey: string; categoryId: number | null; limitAmount: number },
) {
  const limit = Number(input.limitAmount);
  if (!Number.isFinite(limit) || limit <= 0) {
    throw new AppError('Budget limit must be greater than zero.');
  }
  if (!/^\d{4}-\d{2}$/.test(input.monthKey)) {
    throw new AppError('Invalid month format (expected YYYY-MM).');
  }

  if (input.categoryId !== null) {
    const [cat] = await db
      .select()
      .from(categories)
      .where(
        and(eq(categories.id, input.categoryId), eq(categories.userId, userId)),
      )
      .limit(1);
    if (!cat) throw new AppError('Category not found.');
  }

  const result = await db.transaction(async (tx) => {
    const existing = await tx
      .select()
      .from(budgets)
      .where(
        and(
          eq(budgets.userId, userId),
          eq(budgets.monthKey, input.monthKey),
          input.categoryId === null
            ? isNull(budgets.categoryId)
            : eq(budgets.categoryId, input.categoryId),
        ),
      )
      .limit(1);

    if (existing[0]) {
      const [updated] = await tx
        .update(budgets)
        .set({ limitAmount: toFixed2(limit), updatedAt: new Date() })
        .where(eq(budgets.id, existing[0].id))
        .returning();
      return updated;
    }

    const [created] = await tx
      .insert(budgets)
      .values({
        userId,
        monthKey: input.monthKey,
        categoryId: input.categoryId,
        limitAmount: toFixed2(limit),
      })
      .returning();
    return created;
  });

  await evaluateBudgetAlerts(userId, input.monthKey);
  return { ...result, limitAmount: toNum(result.limitAmount) };
}

export async function deleteBudget(userId: number, id: number) {
  const deleted = await db
    .delete(budgets)
    .where(and(eq(budgets.id, id), eq(budgets.userId, userId)))
    .returning();
  if (deleted.length === 0) throw new AppError('Budget not found.', 404);
  return { deleted: true };
}

// ---------------- REMINDERS & NOTIFICATIONS ----------------

export async function listReminders(userId: number) {
  const rows = await db
    .select()
    .from(reminders)
    .where(eq(reminders.userId, userId))
    .orderBy(asc(reminders.dueDate), desc(reminders.id));

  const today = todayIso();
  return rows.map((r) => ({
    ...r,
    amount: r.amount !== null ? toNum(r.amount) : null,
    isOverdue: r.status !== 'COMPLETED' && r.dueDate < today,
  }));
}

export async function createReminder(
  userId: number,
  input: {
    title: string;
    reminderType: string;
    dueDate: string;
    amount?: number | null;
    friendName?: string;
    notes?: string;
  },
) {
  const title = input.title.trim();
  if (!title) throw new AppError('Reminder title is required.');
  if (!input.dueDate) throw new AppError('Due date is required.');

  const [created] = await db
    .insert(reminders)
    .values({
      userId,
      title,
      reminderType: input.reminderType || 'UPCOMING_PAYMENT',
      dueDate: input.dueDate,
      amount:
        input.amount !== undefined && input.amount !== null && Number(input.amount) > 0
          ? toFixed2(Number(input.amount))
          : null,
      friendName: (input.friendName || '').trim(),
      notes: (input.notes || '').trim(),
      status: 'PENDING',
    })
    .returning();

  return {
    ...created,
    amount: created.amount !== null ? toNum(created.amount) : null,
  };
}

export async function updateReminderStatus(
  userId: number,
  id: number,
  action: 'COMPLETE' | 'REOPEN' | 'SNOOZE',
  snoozeDays = 3,
) {
  const [existing] = await db
    .select()
    .from(reminders)
    .where(and(eq(reminders.id, id), eq(reminders.userId, userId)))
    .limit(1);
  if (!existing) throw new AppError('Reminder not found.', 404);

  const updates: Record<string, unknown> = { updatedAt: new Date() };
  if (action === 'COMPLETE') {
    updates['status'] = 'COMPLETED';
  } else if (action === 'REOPEN') {
    updates['status'] = 'PENDING';
  } else if (action === 'SNOOZE') {
    const base = existing.dueDate < todayIso() ? todayIso() : existing.dueDate;
    updates['dueDate'] = addDaysIso(base, snoozeDays);
    updates['status'] = 'SNOOZE' === action ? 'SNOOZED' : 'PENDING';
  }

  const [updated] = await db
    .update(reminders)
    .set(updates)
    .where(and(eq(reminders.id, id), eq(reminders.userId, userId)))
    .returning();
  return {
    ...updated,
    amount: updated.amount !== null ? toNum(updated.amount) : null,
  };
}

export async function deleteReminder(userId: number, id: number) {
  const deleted = await db
    .delete(reminders)
    .where(and(eq(reminders.id, id), eq(reminders.userId, userId)))
    .returning();
  if (deleted.length === 0) throw new AppError('Reminder not found.', 404);
  return { deleted: true };
}

export async function syncAndListNotifications(userId: number) {
  const today = todayIso();
  const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  const sym = userRow?.currencySymbol ?? '₹';

  // Generate overdue notifications once per item per day
  const overdueBorrowings = await db
    .select()
    .from(borrowings)
    .where(
      and(
        eq(borrowings.userId, userId),
        sql`${borrowings.remainingAmount} > 0`,
        sql`${borrowings.expectedRepaymentDate} < ${today}`,
      ),
    );

  const recentCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  for (const b of overdueBorrowings) {
    const title = `Overdue repayment to ${b.friendName}`;
    const existing = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, userId),
          eq(notifications.title, title),
          gte(notifications.createdAt, recentCutoff),
        ),
      )
      .limit(1);
    if (existing.length === 0) {
      await db.insert(notifications).values({
        userId,
        title,
        message: `${sym}${toNum(b.remainingAmount).toFixed(2)} was due on ${b.expectedRepaymentDate}.`,
        notificationType: 'OVERDUE',
        linkView: 'borrowed',
      });
    }
  }

  const overdueLending = await db
    .select()
    .from(lending)
    .where(
      and(
        eq(lending.userId, userId),
        sql`${lending.remainingAmount} > 0`,
        sql`${lending.expectedRepaymentDate} < ${today}`,
      ),
    );

  for (const l of overdueLending) {
    const title = `Overdue collection from ${l.friendName}`;
    const existing = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, userId),
          eq(notifications.title, title),
          gte(notifications.createdAt, recentCutoff),
        ),
      )
      .limit(1);
    if (existing.length === 0) {
      await db.insert(notifications).values({
        userId,
        title,
        message: `${l.friendName} owes ${sym}${toNum(l.remainingAmount).toFixed(2)} (due ${l.expectedRepaymentDate}).`,
        notificationType: 'OVERDUE',
        linkView: 'lent',
      });
    }
  }

  return await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(40);
}

export async function markNotificationRead(userId: number, id?: number) {
  if (id) {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, userId)));
  } else {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, userId));
  }
  return { ok: true };
}

// ---------------- SAVINGS GOALS & CONTRIBUTIONS ----------------

export async function listSavingsGoals(userId: number) {
  const goals = await db
    .select()
    .from(savingsGoals)
    .where(eq(savingsGoals.userId, userId))
    .orderBy(asc(savingsGoals.targetDate), desc(savingsGoals.id));

  const contribs = await db
    .select()
    .from(savingsContributions)
    .where(eq(savingsContributions.userId, userId))
    .orderBy(desc(savingsContributions.contributionDate), desc(savingsContributions.id));

  return goals.map((g) => {
    const target = toNum(g.targetAmount);
    const saved = toNum(g.savedAmount);
    return {
      ...g,
      targetAmount: target,
      savedAmount: saved,
      remainingAmount: Math.max(0, target - saved),
      progressPct: target > 0 ? Math.min(100, (saved / target) * 100) : 0,
      contributions: contribs
        .filter((c) => c.goalId === g.id)
        .map((c) => ({ ...c, amount: toNum(c.amount) })),
    };
  });
}

export async function createSavingsGoal(
  userId: number,
  input: {
    name: string;
    targetAmount: number;
    targetDate: string;
    initialSaved?: number;
    notes?: string;
  },
) {
  const name = input.name.trim();
  if (!name) throw new AppError('Goal name is required.');
  const target = Number(input.targetAmount);
  if (!Number.isFinite(target) || target <= 0) {
    throw new AppError('Target amount must be greater than zero.');
  }
  if (!input.targetDate) throw new AppError('Target date is required.');
  const initial = Math.max(0, Number(input.initialSaved || 0));

  return await db.transaction(async (tx) => {
    const status = initial >= target ? 'COMPLETED' : 'ACTIVE';
    const [goal] = await tx
      .insert(savingsGoals)
      .values({
        userId,
        name,
        targetAmount: toFixed2(target),
        savedAmount: toFixed2(initial),
        targetDate: input.targetDate,
        notes: (input.notes || '').trim(),
        status,
      })
      .returning();

    if (initial > 0) {
      await tx.insert(savingsContributions).values({
        userId,
        goalId: goal.id,
        amount: toFixed2(initial),
        contributionDate: todayIso(),
        notes: 'Initial deposit',
      });
    }

    return {
      ...goal,
      targetAmount: target,
      savedAmount: initial,
      remainingAmount: Math.max(0, target - initial),
      progressPct: Math.min(100, (initial / target) * 100),
      contributions: [],
    };
  });
}

export async function updateSavingsGoal(
  userId: number,
  id: number,
  input: {
    name?: string;
    targetAmount?: number;
    targetDate?: string;
    notes?: string;
  },
) {
  const [existing] = await db
    .select()
    .from(savingsGoals)
    .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, userId)))
    .limit(1);
  if (!existing) throw new AppError('Savings goal not found.', 404);

  const nextTarget =
    input.targetAmount !== undefined
      ? Number(input.targetAmount)
      : toNum(existing.targetAmount);
  if (!Number.isFinite(nextTarget) || nextTarget <= 0) {
    throw new AppError('Target amount must be greater than zero.');
  }

  const saved = toNum(existing.savedAmount);
  const [updated] = await db
    .update(savingsGoals)
    .set({
      name: input.name !== undefined ? input.name.trim() : existing.name,
      targetAmount: toFixed2(nextTarget),
      targetDate: input.targetDate || existing.targetDate,
      notes: input.notes !== undefined ? input.notes.trim() : existing.notes,
      status: saved >= nextTarget ? 'COMPLETED' : 'ACTIVE',
      updatedAt: new Date(),
    })
    .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, userId)))
    .returning();

  return {
    ...updated,
    targetAmount: toNum(updated.targetAmount),
    savedAmount: toNum(updated.savedAmount),
  };
}

export async function addSavingsContribution(
  userId: number,
  goalId: number,
  input: { amount: number; contributionDate: string; notes?: string },
) {
  const amt = Number(input.amount);
  if (!Number.isFinite(amt) || amt <= 0) {
    throw new AppError('Contribution amount must be greater than zero.');
  }

  return await db.transaction(async (tx) => {
    const [goal] = await tx
      .select()
      .from(savingsGoals)
      .where(and(eq(savingsGoals.id, goalId), eq(savingsGoals.userId, userId)))
      .limit(1);
    if (!goal) throw new AppError('Savings goal not found.', 404);

    const newSaved = toNum(goal.savedAmount) + amt;
    const target = toNum(goal.targetAmount);
    const status = newSaved >= target ? 'COMPLETED' : 'ACTIVE';

    const [contribution] = await tx
      .insert(savingsContributions)
      .values({
        userId,
        goalId,
        amount: toFixed2(amt),
        contributionDate: input.contributionDate || todayIso(),
        notes: (input.notes || '').trim(),
      })
      .returning();

    const [updated] = await tx
      .update(savingsGoals)
      .set({
        savedAmount: toFixed2(newSaved),
        status,
        updatedAt: new Date(),
      })
      .where(and(eq(savingsGoals.id, goalId), eq(savingsGoals.userId, userId)))
      .returning();

    return {
      goal: {
        ...updated,
        targetAmount: target,
        savedAmount: newSaved,
        remainingAmount: Math.max(0, target - newSaved),
        progressPct: Math.min(100, (newSaved / target) * 100),
      },
      contribution: { ...contribution, amount: toNum(contribution.amount) },
    };
  });
}

export async function deleteSavingsGoal(userId: number, id: number) {
  const deleted = await db
    .delete(savingsGoals)
    .where(and(eq(savingsGoals.id, id), eq(savingsGoals.userId, userId)))
    .returning();
  if (deleted.length === 0) throw new AppError('Savings goal not found.', 404);
  return { deleted: true };
}

// ---------------- DASHBOARD & REPORTS ----------------

export async function getDashboardData(userId: number, monthKey: string) {
  const today = todayIso();
  const { start, end } = monthBounds(monthKey);

  const [monthExpenses, recentExpenses, budgetData, borrowList, lendList, goalList, reminderList, notificationList] =
    await Promise.all([
      db
        .select({
          id: expenses.id,
          amount: expenses.amount,
          transactionDate: expenses.transactionDate,
          categoryId: expenses.categoryId,
          categoryName: categories.name,
          categoryColor: categories.color,
        })
        .from(expenses)
        .innerJoin(categories, eq(expenses.categoryId, categories.id))
        .where(
          and(
            eq(expenses.userId, userId),
            gte(expenses.transactionDate, start),
            lte(expenses.transactionDate, end),
          ),
        ),
      db
        .select({
          id: expenses.id,
          amount: expenses.amount,
          description: expenses.description,
          transactionDate: expenses.transactionDate,
          paymentMethod: expenses.paymentMethod,
          categoryName: categories.name,
          categoryColor: categories.color,
        })
        .from(expenses)
        .innerJoin(categories, eq(expenses.categoryId, categories.id))
        .where(eq(expenses.userId, userId))
        .orderBy(desc(expenses.transactionDate), desc(expenses.id))
        .limit(7),
      getBudgetsOverview(userId, monthKey),
      listBorrowings(userId),
      listLending(userId),
      listSavingsGoals(userId),
      listReminders(userId),
      syncAndListNotifications(userId),
    ]);

  const totalExpensesThisMonth = monthExpenses.reduce(
    (s, e) => s + toNum(e.amount),
    0,
  );
  const todaySpending = monthExpenses
    .filter((e) => e.transactionDate === today)
    .reduce((s, e) => s + toNum(e.amount), 0);

  // Category breakdown for current month
  const catMap = new Map<
    string,
    { name: string; color: string; total: number }
  >();
  for (const e of monthExpenses) {
    const prev = catMap.get(e.categoryName) ?? {
      name: e.categoryName,
      color: e.categoryColor,
      total: 0,
    };
    prev.total += toNum(e.amount);
    catMap.set(e.categoryName, prev);
  }
  const categoryBreakdown = Array.from(catMap.values()).sort(
    (a, b) => b.total - a.total,
  );
  const highestCategory = categoryBreakdown[0] ?? null;

  // Last 6 months spending trend
  const sixMonthKeys = [5, 4, 3, 2, 1, 0].map((off) =>
    prevMonthKey(monthKey, off),
  );
  const earliest = monthBounds(sixMonthKeys[0]).start;
  const sixMonthRaw = await db
    .select({
      month: sql<string>`substr(${expenses.transactionDate}, 1, 7)`,
      total: sql<string>`coalesce(sum(${expenses.amount}), 0)::text`,
    })
    .from(expenses)
    .where(
      and(
        eq(expenses.userId, userId),
        gte(expenses.transactionDate, earliest),
        lte(expenses.transactionDate, end),
      ),
    )
    .groupBy(sql`substr(${expenses.transactionDate}, 1, 7)`);

  const sixMonthMap = new Map(sixMonthRaw.map((r) => [r.month, toNum(r.total)]));
  const monthlySeries = sixMonthKeys.map((mk) => ({
    month: mk,
    total: sixMonthMap.get(mk) ?? 0,
  }));

  const totalBorrowedOutstanding = borrowList.reduce(
    (s, b) => s + b.remainingAmount,
    0,
  );
  const totalLentOutstanding = lendList.reduce(
    (s, l) => s + l.remainingAmount,
    0,
  );
  const pendingRepaymentsCount =
    borrowList.filter((b) => b.remainingAmount > 0).length +
    lendList.filter((l) => l.remainingAmount > 0).length;
  const totalSavings = goalList.reduce((s, g) => s + g.savedAmount, 0);

  const upcomingReminders = reminderList
    .filter((r) => r.status !== 'COMPLETED')
    .slice(0, 6);
  const overdueReminders = upcomingReminders.filter((r) => r.isOverdue);

  return {
    monthKey,
    kpis: {
      totalExpensesThisMonth,
      remainingMonthlyBudget:
        budgetData.overall.limitAmount > 0
          ? budgetData.overall.remainingAmount
          : null,
      monthlyBudgetLimit: budgetData.overall.limitAmount,
      totalBorrowedOutstanding,
      totalLentOutstanding,
      pendingRepaymentsCount,
      totalPendingRepaymentsAmount:
        totalBorrowedOutstanding + totalLentOutstanding,
      totalSavings,
      todaySpending,
      highestCategory,
    },
    recentTransactions: recentExpenses.map((e) => ({
      ...e,
      amount: toNum(e.amount),
    })),
    monthlySeries,
    categoryBreakdown,
    budgetProgress: budgetData,
    upcomingReminders,
    overdueCount: overdueReminders.length,
    unreadNotificationsCount: notificationList.filter((n) => !n.isRead).length,
  };
}

export async function getReportsData(
  userId: number,
  monthKey: string,
  yearStr: string,
) {
  const { start, end } = monthBounds(monthKey);
  const yearStart = `${yearStr}-01-01`;
  const yearEnd = `${yearStr}-12-31`;

  const [monthRows, yearRows, budgetData, borrowList, lendList] =
    await Promise.all([
      db
        .select({
          id: expenses.id,
          amount: expenses.amount,
          transactionDate: expenses.transactionDate,
          description: expenses.description,
          paymentMethod: expenses.paymentMethod,
          categoryId: expenses.categoryId,
          categoryName: categories.name,
          categoryColor: categories.color,
        })
        .from(expenses)
        .innerJoin(categories, eq(expenses.categoryId, categories.id))
        .where(
          and(
            eq(expenses.userId, userId),
            gte(expenses.transactionDate, start),
            lte(expenses.transactionDate, end),
          ),
        )
        .orderBy(desc(expenses.transactionDate)),
      db
        .select({
          amount: expenses.amount,
          transactionDate: expenses.transactionDate,
          categoryName: categories.name,
          categoryColor: categories.color,
        })
        .from(expenses)
        .innerJoin(categories, eq(expenses.categoryId, categories.id))
        .where(
          and(
            eq(expenses.userId, userId),
            gte(expenses.transactionDate, yearStart),
            lte(expenses.transactionDate, yearEnd),
          ),
        ),
      getBudgetsOverview(userId, monthKey),
      listBorrowings(userId),
      listLending(userId),
    ]);

  // Monthly metrics
  const monthlyTotal = monthRows.reduce((s, r) => s + toNum(r.amount), 0);
  const daysInMonth = Number(end.slice(8, 10));
  const dailyAverage = monthlyTotal / Math.max(1, daysInMonth);

  const monthCatMap = new Map<
    string,
    { name: string; color: string; total: number; count: number }
  >();
  for (const r of monthRows) {
    const prev = monthCatMap.get(r.categoryName) ?? {
      name: r.categoryName,
      color: r.categoryColor,
      total: 0,
      count: 0,
    };
    prev.total += toNum(r.amount);
    prev.count += 1;
    monthCatMap.set(r.categoryName, prev);
  }
  const monthlyCategories = Array.from(monthCatMap.values()).sort(
    (a, b) => b.total - a.total,
  );

  // Daily trend within month
  const dailyMap = new Map<string, number>();
  for (const r of monthRows) {
    dailyMap.set(
      r.transactionDate,
      (dailyMap.get(r.transactionDate) ?? 0) + toNum(r.amount),
    );
  }
  const dailySeries = Array.from(dailyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, total]) => ({ date, total }));

  // Yearly metrics
  const yearlyTotal = yearRows.reduce((s, r) => s + toNum(r.amount), 0);
  const monthsArr = Array.from({ length: 12 }, (_, i) => {
    const mk = `${yearStr}-${String(i + 1).padStart(2, '0')}`;
    const total = yearRows
      .filter((r) => r.transactionDate.startsWith(mk))
      .reduce((s, r) => s + toNum(r.amount), 0);
    return { month: mk, total };
  });

  const yearCatMap = new Map<
    string,
    { name: string; color: string; total: number }
  >();
  for (const r of yearRows) {
    const prev = yearCatMap.get(r.categoryName) ?? {
      name: r.categoryName,
      color: r.categoryColor,
      total: 0,
    };
    prev.total += toNum(r.amount);
    yearCatMap.set(r.categoryName, prev);
  }

  return {
    monthly: {
      monthKey,
      totalExpenses: monthlyTotal,
      dailyAverage,
      highestCategory: monthlyCategories[0] ?? null,
      lowestCategory:
        monthlyCategories.length > 0
          ? monthlyCategories[monthlyCategories.length - 1]
          : null,
      categories: monthlyCategories,
      dailySeries,
      budgetUtilizationPct: budgetData.overall.utilizationPct,
      budgetLimit: budgetData.overall.limitAmount,
      totalBorrowed: borrowList.reduce((s, b) => s + b.borrowedAmount, 0),
      totalBorrowedOutstanding: borrowList.reduce(
        (s, b) => s + b.remainingAmount,
        0,
      ),
      totalLent: lendList.reduce((s, l) => s + l.amountLent, 0),
      totalLentOutstanding: lendList.reduce(
        (s, l) => s + l.remainingAmount,
        0,
      ),
      transactions: monthRows.map((r) => ({ ...r, amount: toNum(r.amount) })),
    },
    yearly: {
      year: yearStr,
      totalExpenses: yearlyTotal,
      monthlyAverage: yearlyTotal / 12,
      monthByMonth: monthsArr,
      categories: Array.from(yearCatMap.values()).sort(
        (a, b) => b.total - a.total,
      ),
    },
  };
}

// ---------------- LOGIN TRACKING & ADMIN MANAGEMENT ----------------

export async function recordUserLogin(
  userId: number,
  authProvider = 'google.com',
) {
  const now = new Date();
  return await db.transaction(async (tx) => {
    const [userRow] = await tx
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!userRow) throw new AppError('User account not found.', 404);
    if (userRow.status === 'DISABLED') {
      throw new AppError(
        'Your account has been disabled by the administrator.',
        403,
        'ACCOUNT_DISABLED',
      );
    }

    const provider = (authProvider || userRow.authProvider || 'google.com').trim();
    const displayName = userRow.fullName || userRow.email || 'Student';

    const [updatedUser] = await tx
      .update(users)
      .set({
        lastLoginAt: now,
        authProvider: provider,
        updatedAt: now,
      })
      .where(eq(users.id, userId))
      .returning();

    const [logRow] = await tx
      .insert(loginLogs)
      .values({
        userId: userRow.id,
        name: displayName,
        email: userRow.email,
        authProvider: provider,
        loginAt: now,
      })
      .returning();

    return { user: updatedUser, loginLog: logRow };
  });
}

export async function getAdminOverview() {
  const allUsers = await db
    .select({
      id: users.id,
      status: users.status,
      createdAt: users.createdAt,
    })
    .from(users);

  const now = Date.now();
  const oneDayAgo = now - 24 * 60 * 60 * 1000;
  const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;

  const totalUsers = allUsers.length;
  const activeUsers = allUsers.filter((u) => u.status === 'ACTIVE').length;
  const disabledUsers = allUsers.filter((u) => u.status === 'DISABLED').length;
  const newRegistrationsToday = allUsers.filter(
    (u) => new Date(u.createdAt).getTime() >= oneDayAgo,
  ).length;
  const newRegistrationsLast7Days = allUsers.filter(
    (u) => new Date(u.createdAt).getTime() >= sevenDaysAgo,
  ).length;

  const recentLogins = await db
    .select({
      id: loginLogs.id,
      userId: loginLogs.userId,
      name: loginLogs.name,
      email: loginLogs.email,
      authProvider: loginLogs.authProvider,
      loginAt: loginLogs.loginAt,
    })
    .from(loginLogs)
    .orderBy(desc(loginLogs.loginAt), desc(loginLogs.id))
    .limit(25);

  return {
    metrics: {
      totalUsers,
      activeUsers,
      disabledUsers,
      newRegistrationsToday,
      newRegistrationsLast7Days,
    },
    recentLogins,
  };
}

export async function listAdminUsers(
  search?: string,
  statusFilter?: string,
) {
  // Strictly select account metadata only — never expose private financial records
  const rows = await db
    .select({
      id: users.id,
      uid: users.uid,
      fullName: users.fullName,
      email: users.email,
      college: users.college,
      hostel: users.hostel,
      status: users.status,
      authProvider: users.authProvider,
      createdAt: users.createdAt,
      lastLoginAt: users.lastLoginAt,
      disabledAt: users.disabledAt,
    })
    .from(users)
    .orderBy(desc(users.createdAt), desc(users.id));

  const counts = await db
    .select({
      userId: loginLogs.userId,
      loginCount: sql<number>`count(*)::int`,
    })
    .from(loginLogs)
    .groupBy(loginLogs.userId);
  const countMap = new Map(counts.map((c) => [c.userId, c.loginCount]));

  const q = search?.trim().toLowerCase();
  const statusNorm = statusFilter?.trim().toUpperCase();

  return rows
    .filter((u) => {
      if (statusNorm && statusNorm !== 'ALL' && u.status !== statusNorm) {
        return false;
      }
      if (!q) return true;
      return (
        String(u.id) === q ||
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.college.toLowerCase().includes(q)
      );
    })
    .map((u) => ({
      ...u,
      isOwner: isOwnerAdminUserRecord({ uid: u.uid, email: u.email }),
      loginCount: countMap.get(u.id) ?? 0,
    }));
}

export async function getAdminUserDetail(targetUserId: number) {
  const [userRow] = await db
    .select({
      id: users.id,
      uid: users.uid,
      fullName: users.fullName,
      email: users.email,
      college: users.college,
      hostel: users.hostel,
      status: users.status,
      authProvider: users.authProvider,
      createdAt: users.createdAt,
      lastLoginAt: users.lastLoginAt,
      disabledAt: users.disabledAt,
    })
    .from(users)
    .where(eq(users.id, targetUserId))
    .limit(1);

  if (!userRow) throw new AppError('User not found.', 404);

  const history = await db
    .select({
      id: loginLogs.id,
      userId: loginLogs.userId,
      name: loginLogs.name,
      email: loginLogs.email,
      authProvider: loginLogs.authProvider,
      loginAt: loginLogs.loginAt,
    })
    .from(loginLogs)
    .where(eq(loginLogs.userId, targetUserId))
    .orderBy(desc(loginLogs.loginAt), desc(loginLogs.id))
    .limit(100);

  return {
    user: {
      ...userRow,
      isOwner: isOwnerAdminUserRecord({ uid: userRow.uid, email: userRow.email }),
    },
    loginHistory: history,
  };
}

export async function setAdminUserStatus(
  targetUserId: number,
  nextStatus: 'ACTIVE' | 'DISABLED',
) {
  if (nextStatus !== 'ACTIVE' && nextStatus !== 'DISABLED') {
    throw new AppError('Status must be ACTIVE or DISABLED.', 400);
  }

  const [existing] = await db
    .select({
      id: users.id,
      uid: users.uid,
      email: users.email,
      fullName: users.fullName,
      status: users.status,
    })
    .from(users)
    .where(eq(users.id, targetUserId))
    .limit(1);

  if (!existing) throw new AppError('User not found.', 404);

  if (
    nextStatus === 'DISABLED' &&
    isOwnerAdminUserRecord({ uid: existing.uid, email: existing.email })
  ) {
    throw new AppError('Cannot disable the application owner account.', 400);
  }

  const now = new Date();
  const [updated] = await db
    .update(users)
    .set({
      status: nextStatus,
      disabledAt: nextStatus === 'DISABLED' ? now : null,
      updatedAt: now,
    })
    .where(eq(users.id, targetUserId))
    .returning({
      id: users.id,
      uid: users.uid,
      fullName: users.fullName,
      email: users.email,
      college: users.college,
      hostel: users.hostel,
      status: users.status,
      authProvider: users.authProvider,
      createdAt: users.createdAt,
      lastLoginAt: users.lastLoginAt,
      disabledAt: users.disabledAt,
    });

  return {
    ...updated,
    isOwner: isOwnerAdminUserRecord({ uid: updated.uid, email: updated.email }),
  };
}
