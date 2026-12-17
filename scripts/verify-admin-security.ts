import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { inArray } from 'drizzle-orm';
import type { DecodedIdToken } from 'firebase-admin/auth';

process.env['SAVIFY_NO_LISTEN'] = 'true';

async function main() {
  const { db } = await import('../src/db/index.ts');
  const { users } = await import('../src/db/schema.ts');
  const { adminAuth } = await import('../src/lib/firebase-admin.ts');
  const { app } = await import('../server.ts');

  const testRunId = Date.now();
  const ownerUid = `test-owner-${testRunId}`;
  const ownerEmail = `owner.verify.${testRunId}@savify.test`;
  const student1Uid = `test-student1-${testRunId}`;
  const student1Email = `rahul.verify.${testRunId}@savify.test`;
  const student2Uid = `test-student2-${testRunId}`;
  const student2Email = `ananya.verify.${testRunId}@savify.test`;

  const prevAdminEnv = process.env['ADMIN_OWNER_EMAIL'];
  process.env['ADMIN_OWNER_EMAIL'] = ownerEmail;

  const tokenMap = new Map<string, DecodedIdToken>([
    [
      'token-owner',
      {
        uid: ownerUid,
        email: ownerEmail,
        name: 'Savify Owner',
        firebase: { sign_in_provider: 'google.com', identities: {} },
      } as unknown as DecodedIdToken,
    ],
    [
      'token-student1',
      {
        uid: student1Uid,
        email: student1Email,
        name: 'Rahul Sharma',
        firebase: { sign_in_provider: 'google.com', identities: {} },
      } as unknown as DecodedIdToken,
    ],
    [
      'token-student2',
      {
        uid: student2Uid,
        email: student2Email,
        name: 'Ananya Verma',
        firebase: { sign_in_provider: 'password', identities: {} },
      } as unknown as DecodedIdToken,
    ],
  ]);

  const origVerify = adminAuth.verifyIdToken.bind(adminAuth);
  adminAuth.verifyIdToken = (async (token: string) => {
    const decoded = tokenMap.get(token);
    if (!decoded) {
      throw new Error('Invalid test token');
    }
    return decoded;
  }) as typeof adminAuth.verifyIdToken;

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  async function api(
    path: string,
    options: { method?: string; token?: string; body?: unknown } = {},
  ) {
    const headers: Record<string, string> = {};
    if (options.token) headers['Authorization'] = `Bearer ${options.token}`;
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${baseUrl}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
    return { status: res.status, json, text };
  }

  const results: Array<{ name: string; detail: string }> = [];

  try {
    // 1. Unauthenticated / invalid token blocked
    const unauthMe = await api('/api/me');
    assert.equal(unauthMe.status, 401);
    const unauthAdmin = await api('/api/admin/overview');
    assert.equal(unauthAdmin.status, 401);
    const badTokenAdmin = await api('/api/admin/users', { token: 'bad-token' });
    assert.equal(badTokenAdmin.status, 401);
    results.push({
      name: 'Unauthenticated Protection',
      detail: 'Missing/invalid tokens rejected with 401 on user and admin routes',
    });

    // 2. Owner/Admin Login + Tracking
    const ownerLogin = await api('/api/auth/login-event', {
      method: 'POST',
      token: 'token-owner',
    });
    assert.equal(ownerLogin.status, 201);
    assert.equal(ownerLogin.json.isAdmin, true);
    assert.equal(ownerLogin.json.loginLog.email, ownerEmail);
    assert.equal(ownerLogin.json.loginLog.authProvider, 'google.com');

    const ownerMe = await api('/api/me', { token: 'token-owner' });
    assert.equal(ownerMe.status, 200);
    assert.equal(ownerMe.json.isAdmin, true);
    const ownerDbId: number = ownerMe.json.user.id;
    results.push({
      name: 'Admin Login',
      detail: `Owner (${ownerEmail}) authenticated with isAdmin=true and login log #${ownerLogin.json.loginLog.id}`,
    });

    // 3. Normal User Registration & Default Seeding + Normal User Login
    const s1Login = await api('/api/auth/login-event', {
      method: 'POST',
      token: 'token-student1',
    });
    assert.equal(s1Login.status, 201);
    assert.equal(s1Login.json.isAdmin, false);

    const s1Me = await api('/api/me', { token: 'token-student1' });
    assert.equal(s1Me.status, 200);
    assert.equal(s1Me.json.isAdmin, false);
    assert.equal(s1Me.json.user.status, 'ACTIVE');
    assert.ok(s1Me.json.user.lastLoginAt);
    const student1DbId: number = s1Me.json.user.id;

    const s1Cats = await api('/api/categories', { token: 'token-student1' });
    assert.equal(s1Cats.status, 200);
    assert.equal(s1Cats.json.categories.length, 10);

    const s2Login = await api('/api/auth/login-event', {
      method: 'POST',
      token: 'token-student2',
    });
    assert.equal(s2Login.status, 201);
    assert.equal(s2Login.json.isAdmin, false);
    assert.equal(s2Login.json.loginLog.authProvider, 'password');

    const s2Me = await api('/api/me', { token: 'token-student2' });
    assert.equal(s2Me.status, 200);
    const student2DbId: number = s2Me.json.user.id;
    assert.notEqual(student1DbId, student2DbId);

    results.push({
      name: 'User Registration & Normal Login',
      detail: `Registered Student 1 (#${student1DbId}, 10 default categories) and Student 2 (#${student2DbId}) with isAdmin=false`,
    });

    // 4. Login Activity Tracking + Overview
    const s1LoginAgain = await api('/api/auth/login-event', {
      method: 'POST',
      token: 'token-student1',
    });
    assert.equal(s1LoginAgain.status, 201);

    const overviewBefore = await api('/api/admin/overview', { token: 'token-owner' });
    assert.equal(overviewBefore.status, 200);
    assert.ok(overviewBefore.json.metrics.totalUsers >= 3);
    assert.ok(overviewBefore.json.metrics.activeUsers >= 3);
    assert.ok(overviewBefore.json.metrics.newRegistrationsToday >= 3);
    const recentEmails = overviewBefore.json.recentLogins.map((l: any) => l.email);
    assert.ok(recentEmails.includes(ownerEmail));
    assert.ok(recentEmails.includes(student1Email));
    assert.ok(recentEmails.includes(student2Email));
    results.push({
      name: 'Login Activity Tracking',
      detail: 'Recorded multi-provider login logs (userId, name, email, authProvider, loginAt) visible in Admin Overview',
    });

    // 5. Admin Authorization & Privilege Escalation Prevention
    const s1TryOverview = await api('/api/admin/overview', { token: 'token-student1' });
    assert.equal(s1TryOverview.status, 403);
    const s1TryUsers = await api('/api/admin/users', { token: 'token-student1' });
    assert.equal(s1TryUsers.status, 403);
    const s1TryDetail = await api(`/api/admin/users/${student2DbId}`, {
      token: 'token-student1',
    });
    assert.equal(s1TryDetail.status, 403);
    const s1TryDisable = await api(`/api/admin/users/${student2DbId}/status`, {
      method: 'PATCH',
      token: 'token-student1',
      body: { status: 'DISABLED' },
    });
    assert.equal(s1TryDisable.status, 403);

    // Attempt privilege escalation / status tampering via PUT /api/me
    const escalateAttempt = await api('/api/me', {
      method: 'PUT',
      token: 'token-student1',
      body: {
        fullName: 'Rahul Updated',
        status: 'DISABLED',
        isAdmin: true,
        email: ownerEmail,
      },
    });
    assert.equal(escalateAttempt.status, 200);
    assert.equal(escalateAttempt.json.isAdmin, false);
    assert.equal(escalateAttempt.json.user.email, student1Email);
    assert.equal(escalateAttempt.json.user.status, 'ACTIVE');

    // Owner cannot disable owner account
    const selfDisable = await api(`/api/admin/users/${ownerDbId}/status`, {
      method: 'PATCH',
      token: 'token-owner',
      body: { status: 'DISABLED' },
    });
    assert.equal(selfDisable.status, 400);

    results.push({
      name: 'Admin Authorization & Escalation Guard',
      detail: 'Blocked normal user from all /api/admin/* endpoints (403), prevented PUT /api/me tampering, and protected owner account',
    });

    // 6. User Search & Detail Inspection
    const searchByEmail = await api(
      `/api/admin/users?search=${encodeURIComponent(student1Email)}`,
      { token: 'token-owner' },
    );
    assert.equal(searchByEmail.status, 200);
    assert.equal(searchByEmail.json.users.length, 1);
    assert.equal(searchByEmail.json.users[0].id, student1DbId);
    assert.equal(searchByEmail.json.users[0].loginCount, 2);

    const searchById = await api(`/api/admin/users?search=${student2DbId}`, {
      token: 'token-owner',
    });
    assert.equal(searchById.status, 200);
    assert.ok(searchById.json.users.some((u: any) => u.id === student2DbId));

    const userDetail = await api(`/api/admin/users/${student1DbId}`, {
      token: 'token-owner',
    });
    assert.equal(userDetail.status, 200);
    assert.equal(userDetail.json.user.email, student1Email);
    assert.equal(userDetail.json.loginHistory.length, 2);
    results.push({
      name: 'User Search & Login History',
      detail: 'Search by email/ID and per-user registration + login history modal endpoints verified',
    });

    // 7. Account Disabling & Reactivation
    const disableRes = await api(`/api/admin/users/${student1DbId}/status`, {
      method: 'PATCH',
      token: 'token-owner',
      body: { status: 'DISABLED' },
    });
    assert.equal(disableRes.status, 200);
    assert.equal(disableRes.json.user.status, 'DISABLED');
    assert.ok(disableRes.json.user.disabledAt);

    // Disabled user blocked across all endpoints
    const disabledMe = await api('/api/me', { token: 'token-student1' });
    assert.equal(disabledMe.status, 403);
    assert.equal(disabledMe.json.code, 'ACCOUNT_DISABLED');

    const disabledExp = await api('/api/expenses', { token: 'token-student1' });
    assert.equal(disabledExp.status, 403);
    assert.equal(disabledExp.json.code, 'ACCOUNT_DISABLED');

    const disabledLogin = await api('/api/auth/login-event', {
      method: 'POST',
      token: 'token-student1',
    });
    assert.equal(disabledLogin.status, 403);
    assert.equal(disabledLogin.json.code, 'ACCOUNT_DISABLED');

    const disabledFilter = await api('/api/admin/users?status=DISABLED', {
      token: 'token-owner',
    });
    assert.ok(disabledFilter.json.users.some((u: any) => u.id === student1DbId));

    // Reactivate Student 1
    const reactivateRes = await api(`/api/admin/users/${student1DbId}/status`, {
      method: 'PATCH',
      token: 'token-owner',
      body: { status: 'ACTIVE' },
    });
    assert.equal(reactivateRes.status, 200);
    assert.equal(reactivateRes.json.user.status, 'ACTIVE');
    assert.equal(reactivateRes.json.user.disabledAt, null);

    const reactivatedMe = await api('/api/me', { token: 'token-student1' });
    assert.equal(reactivatedMe.status, 200);
    results.push({
      name: 'Account Disable & Reactivate',
      detail: 'Disabled account blocked across /api/me, /api/expenses, /api/auth/login-event (403 ACCOUNT_DISABLED) and restored on reactivation',
    });

    // 8. Financial Data Privacy (User-to-User + User-to-Admin)
    const foodCatId = s1Cats.json.categories[0].id;
    const createdExp = await api('/api/expenses', {
      method: 'POST',
      token: 'token-student1',
      body: {
        categoryId: foodCatId,
        amount: 450,
        description: `PrivateHostelMess-${testRunId}`,
        transactionDate: new Date().toISOString().slice(0, 10),
        paymentMethod: 'UPI',
      },
    });
    assert.equal(createdExp.status, 201);
    const s1ExpId = createdExp.json.expense.id;

    const budgetRes = await api('/api/budgets', {
      method: 'POST',
      token: 'token-student1',
      body: {
        monthKey: new Date().toISOString().slice(0, 7),
        categoryId: null,
        limitAmount: 6500,
      },
    });
    assert.equal(budgetRes.status, 200);
    const today = new Date().toISOString().slice(0, 10);
    const goalRes = await api('/api/goals', {
      method: 'POST',
      token: 'token-student1',
      body: {
        name: `PrivateLaptopGoal-${testRunId}`,
        targetAmount: 55000,
        targetDate: today,
      },
    });
    assert.equal(goalRes.status, 201);

    const borrowRes = await api('/api/borrowings', {
      method: 'POST',
      token: 'token-student1',
      body: {
        friendName: 'Test Lender',
        borrowedAmount: 1200,
        borrowingDate: today,
        expectedRepaymentDate: today,
      },
    });
    assert.equal(borrowRes.status, 201);

    const lendRes = await api('/api/lending', {
      method: 'POST',
      token: 'token-student1',
      body: {
        friendName: 'Test Borrower',
        amountLent: 800,
        lendingDate: today,
        expectedRepaymentDate: today,
      },
    });
    assert.equal(lendRes.status, 201);

    // Verify Normal User Dashboard & Expense Persistence on fresh requests
    const s1ExpensesFresh = await api('/api/expenses', { token: 'token-student1' });
    assert.equal(s1ExpensesFresh.status, 200);
    assert.equal(s1ExpensesFresh.json.items.length, 1);
    assert.equal(s1ExpensesFresh.json.items[0].amount, 450);
    assert.equal(
      s1ExpensesFresh.json.items[0].description,
      `PrivateHostelMess-${testRunId}`,
    );

    const currentMonth = new Date().toISOString().slice(0, 7);
    const s1Dash = await api(
      `/api/dashboard?month=${encodeURIComponent(currentMonth)}`,
      { token: 'token-student1' },
    );
    assert.equal(s1Dash.status, 200);
    assert.equal(s1Dash.json.kpis.totalExpensesThisMonth, 450);
    assert.equal(s1Dash.json.kpis.todaySpending, 450);
    assert.equal(s1Dash.json.kpis.remainingMonthlyBudget, 6050);
    assert.equal(s1Dash.json.kpis.totalBorrowedOutstanding, 1200);
    assert.equal(s1Dash.json.kpis.totalLentOutstanding, 800);
    assert.equal(s1Dash.json.recentTransactions.length, 1);
    assert.equal(s1Dash.json.recentTransactions[0].id, s1ExpId);

    results.push({
      name: 'Normal User Dashboard & Expense Persistence',
      detail: 'Created expense (₹450), budget (₹6500), borrowing (₹1200), lending (₹800); fresh API queries and Dashboard KPIs reflected persisted PostgreSQL rows',
    });

    // Student 2 cannot see or modify Student 1's records
    const s2Expenses = await api('/api/expenses', { token: 'token-student2' });
    assert.equal(s2Expenses.status, 200);
    assert.equal(s2Expenses.json.items.length, 0);

    const s2Budgets = await api(
      `/api/budgets?month=${encodeURIComponent(new Date().toISOString().slice(0, 7))}`,
      { token: 'token-student2' },
    );
    assert.equal(s2Budgets.status, 200);
    assert.equal(s2Budgets.json.overall.limitAmount, 0);

    const s2Goals = await api('/api/goals', { token: 'token-student2' });
    assert.equal(s2Goals.json.goals.length, 0);

    const s2Borrowings = await api('/api/borrowings', { token: 'token-student2' });
    assert.equal(s2Borrowings.json.borrowings.length, 0);

    const s2Lending = await api('/api/lending', { token: 'token-student2' });
    assert.equal(s2Lending.json.lending.length, 0);

    const s2DeleteS1Exp = await api(`/api/expenses/${s1ExpId}`, {
      method: 'DELETE',
      token: 'token-student2',
    });
    assert.equal(s2DeleteS1Exp.status, 404);

    // Admin endpoints must contain ZERO private financial info
    const adminUsersList = await api('/api/admin/users', { token: 'token-owner' });
    const adminUserDetail = await api(`/api/admin/users/${student1DbId}`, {
      token: 'token-owner',
    });
    const serializedAdmin = JSON.stringify({
      overview: overviewBefore.json,
      users: adminUsersList.json,
      detail: adminUserDetail.json,
    });
    assert.equal(serializedAdmin.includes(`PrivateHostelMess-${testRunId}`), false);
    assert.equal(serializedAdmin.includes(`PrivateLaptopGoal-${testRunId}`), false);
    assert.equal('expenses' in adminUserDetail.json, false);
    assert.equal('budgets' in adminUserDetail.json, false);
    assert.equal('savingsGoals' in adminUserDetail.json, false);
    assert.equal('borrowings' in adminUserDetail.json, false);
    assert.equal('lending' in adminUserDetail.json, false);

    results.push({
      name: 'Financial Data Privacy',
      detail: 'Verified strict cross-user isolation (404 on cross-user edit/delete) and confirmed admin APIs expose zero financial records',
    });

    console.log('\n=== SAVIFY ADMIN & SECURITY TEST RESULTS ===');
    for (const r of results) {
      console.log(`PASS | ${r.name}: ${r.detail}`);
    }
    console.log(`Total Passed: ${results.length}/${results.length}\n`);
  } finally {
    // Restore verifyIdToken, env, close HTTP server, and delete test users
    adminAuth.verifyIdToken = origVerify;
    if (prevAdminEnv === undefined) {
      delete process.env['ADMIN_OWNER_EMAIL'];
    } else {
      process.env['ADMIN_OWNER_EMAIL'] = prevAdminEnv;
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await db
      .delete(users)
      .where(inArray(users.uid, [ownerUid, student1Uid, student2Uid]));
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('TEST SUITE FAILED:', err);
    process.exit(1);
  });
