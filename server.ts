import express, { type Request, type Response, type NextFunction } from 'express';
import http from 'node:http';
import path from 'path';
import { fileURLToPath } from 'url';
import * as dotenv from 'dotenv';
import {
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from './src/middleware/auth.ts';
import { isOwnerAdminToken } from './src/lib/admin-auth.ts';
import {
  addSavingsContribution,
  AppError,
  createBorrowing,
  createCategory,
  createExpense,
  createFriend,
  createLending,
  createReminder,
  createSavingsGoal,
  currentMonthKey,
  deleteBorrowing,
  deleteBudget,
  deleteCategory,
  deleteExpense,
  deleteFriend,
  deleteLending,
  deleteReminder,
  deleteSavingsGoal,
  getAdminOverview,
  getAdminUserDetail,
  getBudgetsOverview,
  getDashboardData,
  getFriendLedger,
  getOrCreateUser,
  getReportsData,
  listAdminUsers,
  listBorrowings,
  listCategories,
  listExpenses,
  listFriends,
  listLending,
  listReminders,
  listSavingsGoals,
  markNotificationRead,
  recordBorrowingRepayment,
  recordLendingRepayment,
  recordUserLogin,
  setAdminUserStatus,
  syncAndListNotifications,
  updateBorrowing,
  updateCategory,
  updateExpense,
  updateFriend,
  updateLending,
  updateReminderStatus,
  updateSavingsGoal,
  updateUserProfile,
  upsertBudget,
} from './src/db/service.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

function extractAuthProvider(req: AuthRequest): string {
  const fb = req.user?.firebase as { sign_in_provider?: string } | undefined;
  return fb?.sign_in_provider || 'google.com';
}

async function resolveUser(req: AuthRequest) {
  const uid = req.user?.uid;
  if (!uid) throw new AppError('Unauthorized', 401);
  const email = req.user?.email ?? '';
  const name =
    typeof req.user?.name === 'string' ? req.user.name : undefined;
  const provider = extractAuthProvider(req);
  const user = await getOrCreateUser(uid, email, name, provider);
  if (user.status === 'DISABLED') {
    throw new AppError(
      'Your account has been disabled by the administrator.',
      403,
      'ACCOUNT_DISABLED',
    );
  }
  return user;
}

function parseId(raw: string | string[] | undefined): number {
  const val = Array.isArray(raw) ? raw[0] : raw;
  const n = Number(val);
  if (!Number.isInteger(n) || n <= 0) {
    throw new AppError('Invalid identifier.', 400);
  }
  return n;
}

function handleRoute(
  fn: (req: AuthRequest, res: Response) => Promise<void>,
) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };
}

// -------- USER PROFILE, LOGIN TRACKING & SETTINGS --------
app.post(
  '/api/auth/login-event',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const provider = extractAuthProvider(req);
    const result = await recordUserLogin(user.id, provider);
    res.status(201).json({
      ok: true,
      loginLog: result.loginLog,
      isAdmin: isOwnerAdminToken(req.user),
    });
  }),
);

app.get(
  '/api/me',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    res.json({ user, isAdmin: isOwnerAdminToken(req.user) });
  }),
);

app.put(
  '/api/me',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const updated = await updateUserProfile(user.id, req.body ?? {});
    res.json({ user: updated, isAdmin: isOwnerAdminToken(req.user) });
  }),
);

// -------- DASHBOARD --------
app.get(
  '/api/dashboard',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const monthKey =
      typeof req.query['month'] === 'string' && /^\d{4}-\d{2}$/.test(req.query['month'])
        ? req.query['month']
        : currentMonthKey();
    const data = await getDashboardData(user.id, monthKey);
    res.json(data);
  }),
);

// -------- CATEGORIES --------
app.get(
  '/api/categories',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const items = await listCategories(user.id);
    res.json({ categories: items });
  }),
);

app.post(
  '/api/categories',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const created = await createCategory(user.id, req.body ?? {});
    res.status(201).json({ category: created });
  }),
);

app.put(
  '/api/categories/:id',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const updated = await updateCategory(user.id, parseId(req.params['id']), req.body ?? {});
    res.json({ category: updated });
  }),
);

app.delete(
  '/api/categories/:id',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const out = await deleteCategory(user.id, parseId(req.params['id']));
    res.json(out);
  }),
);

// -------- EXPENSES --------
app.get(
  '/api/expenses',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const q = req.query;
    const data = await listExpenses(user.id, {
      search: typeof q['search'] === 'string' ? q['search'] : undefined,
      categoryId:
        typeof q['categoryId'] === 'string' && Number(q['categoryId']) > 0
          ? Number(q['categoryId'])
          : undefined,
      startDate: typeof q['startDate'] === 'string' ? q['startDate'] : undefined,
      endDate: typeof q['endDate'] === 'string' ? q['endDate'] : undefined,
      paymentMethod:
        typeof q['paymentMethod'] === 'string' && q['paymentMethod']
          ? q['paymentMethod']
          : undefined,
      sortBy: q['sortBy'] === 'amount' ? 'amount' : 'date',
      sortDir: q['sortDir'] === 'asc' ? 'asc' : 'desc',
    });
    res.json(data);
  }),
);

app.post(
  '/api/expenses',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const created = await createExpense(user.id, req.body ?? {});
    res.status(201).json({ expense: created });
  }),
);

app.put(
  '/api/expenses/:id',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const updated = await updateExpense(user.id, parseId(req.params['id']), req.body ?? {});
    res.json({ expense: updated });
  }),
);

app.delete(
  '/api/expenses/:id',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const out = await deleteExpense(user.id, parseId(req.params['id']));
    res.json(out);
  }),
);

// -------- FRIENDS & CONTACTS --------
app.get(
  '/api/friends',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const search =
      typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
    const items = await listFriends(user.id, search);
    res.json({ friends: items });
  }),
);

app.get(
  '/api/friends/:id/ledger',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const ledger = await getFriendLedger(user.id, parseId(req.params['id']));
    res.json(ledger);
  }),
);

app.post(
  '/api/friends',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const created = await createFriend(user.id, req.body ?? {});
    res.status(201).json({ friend: created });
  }),
);

app.put(
  '/api/friends/:id',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const updated = await updateFriend(user.id, parseId(req.params['id']), req.body ?? {});
    res.json({ friend: updated });
  }),
);

app.delete(
  '/api/friends/:id',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const out = await deleteFriend(user.id, parseId(req.params['id']));
    res.json(out);
  }),
);

// -------- BORROWED MONEY --------
app.get(
  '/api/borrowings',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const items = await listBorrowings(user.id);
    res.json({ borrowings: items });
  }),
);

app.post(
  '/api/borrowings',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const created = await createBorrowing(user.id, req.body ?? {});
    res.status(201).json({ borrowing: created });
  }),
);

app.put(
  '/api/borrowings/:id',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const updated = await updateBorrowing(user.id, parseId(req.params['id']), req.body ?? {});
    res.json({ borrowing: updated });
  }),
);

app.post(
  '/api/borrowings/:id/repayments',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const result = await recordBorrowingRepayment(
      user.id,
      parseId(req.params['id']),
      req.body ?? {},
    );
    res.status(201).json(result);
  }),
);

app.delete(
  '/api/borrowings/:id',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const out = await deleteBorrowing(user.id, parseId(req.params['id']));
    res.json(out);
  }),
);

// -------- LENT MONEY --------
app.get(
  '/api/lending',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const items = await listLending(user.id);
    res.json({ lending: items });
  }),
);

app.post(
  '/api/lending',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const created = await createLending(user.id, req.body ?? {});
    res.status(201).json({ lending: created });
  }),
);

app.put(
  '/api/lending/:id',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const updated = await updateLending(user.id, parseId(req.params['id']), req.body ?? {});
    res.json({ lending: updated });
  }),
);

app.post(
  '/api/lending/:id/repayments',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const result = await recordLendingRepayment(
      user.id,
      parseId(req.params['id']),
      req.body ?? {},
    );
    res.status(201).json(result);
  }),
);

app.delete(
  '/api/lending/:id',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const out = await deleteLending(user.id, parseId(req.params['id']));
    res.json(out);
  }),
);

// -------- BUDGETS --------
app.get(
  '/api/budgets',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const monthKey =
      typeof req.query['month'] === 'string' && /^\d{4}-\d{2}$/.test(req.query['month'])
        ? req.query['month']
        : currentMonthKey();
    const data = await getBudgetsOverview(user.id, monthKey);
    res.json(data);
  }),
);

app.post(
  '/api/budgets',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const saved = await upsertBudget(user.id, req.body ?? {});
    res.json({ budget: saved });
  }),
);

app.delete(
  '/api/budgets/:id',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const out = await deleteBudget(user.id, parseId(req.params['id']));
    res.json(out);
  }),
);

// -------- REMINDERS & NOTIFICATIONS --------
app.get(
  '/api/reminders',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const items = await listReminders(user.id);
    res.json({ reminders: items });
  }),
);

app.post(
  '/api/reminders',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const created = await createReminder(user.id, req.body ?? {});
    res.status(201).json({ reminder: created });
  }),
);

app.patch(
  '/api/reminders/:id',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const body = req.body ?? {};
    const action = body.action;
    if (action !== 'COMPLETE' && action !== 'REOPEN' && action !== 'SNOOZE') {
      throw new AppError('Invalid reminder action.');
    }
    const updated = await updateReminderStatus(
      user.id,
      parseId(req.params['id']),
      action,
      Number(body.snoozeDays || 3),
    );
    res.json({ reminder: updated });
  }),
);

app.delete(
  '/api/reminders/:id',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const out = await deleteReminder(user.id, parseId(req.params['id']));
    res.json(out);
  }),
);

app.get(
  '/api/notifications',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const items = await syncAndListNotifications(user.id);
    res.json({ notifications: items });
  }),
);

app.post(
  '/api/notifications/read',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const id = req.body?.id ? Number(req.body.id) : undefined;
    const out = await markNotificationRead(user.id, id);
    res.json(out);
  }),
);

// -------- SAVINGS GOALS --------
app.get(
  '/api/goals',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const items = await listSavingsGoals(user.id);
    res.json({ goals: items });
  }),
);

app.post(
  '/api/goals',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const created = await createSavingsGoal(user.id, req.body ?? {});
    res.status(201).json({ goal: created });
  }),
);

app.put(
  '/api/goals/:id',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const updated = await updateSavingsGoal(user.id, parseId(req.params['id']), req.body ?? {});
    res.json({ goal: updated });
  }),
);

app.post(
  '/api/goals/:id/contributions',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const result = await addSavingsContribution(
      user.id,
      parseId(req.params['id']),
      req.body ?? {},
    );
    res.status(201).json(result);
  }),
);

app.delete(
  '/api/goals/:id',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const out = await deleteSavingsGoal(user.id, parseId(req.params['id']));
    res.json(out);
  }),
);

// -------- REPORTS --------
app.get(
  '/api/reports',
  requireAuth,
  handleRoute(async (req, res) => {
    const user = await resolveUser(req);
    const monthKey =
      typeof req.query['month'] === 'string' && /^\d{4}-\d{2}$/.test(req.query['month'])
        ? req.query['month']
        : currentMonthKey();
    const yearStr =
      typeof req.query['year'] === 'string' && /^\d{4}$/.test(req.query['year'])
        ? req.query['year']
        : monthKey.slice(0, 4);
    const data = await getReportsData(user.id, monthKey, yearStr);
    res.json(data);
  }),
);

// -------- ADMIN DASHBOARD & USER MANAGEMENT (OWNER ONLY) --------
app.get(
  '/api/admin/overview',
  requireAuth,
  requireAdmin,
  handleRoute(async (_req, res) => {
    const overview = await getAdminOverview();
    res.json(overview);
  }),
);

app.get(
  '/api/admin/users',
  requireAuth,
  requireAdmin,
  handleRoute(async (req, res) => {
    const search =
      typeof req.query['search'] === 'string' ? req.query['search'] : undefined;
    const status =
      typeof req.query['status'] === 'string' ? req.query['status'] : undefined;
    const usersList = await listAdminUsers(search, status);
    res.json({ users: usersList });
  }),
);

app.get(
  '/api/admin/users/:id',
  requireAuth,
  requireAdmin,
  handleRoute(async (req, res) => {
    const detail = await getAdminUserDetail(parseId(req.params['id']));
    res.json(detail);
  }),
);

app.patch(
  '/api/admin/users/:id/status',
  requireAuth,
  requireAdmin,
  handleRoute(async (req, res) => {
    const body = req.body ?? {};
    const status = body.status;
    if (status !== 'ACTIVE' && status !== 'DISABLED') {
      throw new AppError('Status must be ACTIVE or DISABLED.', 400);
    }
    const updated = await setAdminUserStatus(parseId(req.params['id']), status);
    res.json({ user: updated });
  }),
);

// Global API Error Handler
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof AppError) {
    res.status(err.status).json({
      error: err.message,
      ...(err.code ? { code: err.code } : {}),
    });
    return;
  }
  console.error('Unhandled API error:', err);
  res.status(500).json({ error: 'An unexpected server error occurred. Please try again.' });
});

export { app };

async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  const httpServer = http.createServer(app);

  if (process.env['NODE_ENV'] === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Savify server listening on http://0.0.0.0:${port}`);
  });
}

if (process.env['SAVIFY_NO_LISTEN'] !== 'true') {
  startServer();
}
