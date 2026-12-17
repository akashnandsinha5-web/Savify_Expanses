import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull().default(''),
  college: text('college').notNull().default(''),
  hostel: text('hostel').notNull().default(''),
  currencySymbol: text('currency_symbol').notNull().default('₹'),
  themePreference: text('theme_preference').notNull().default('light'),
  alertWarnPct: integer('alert_warn_pct').notNull().default(70),
  alertHighPct: integer('alert_high_pct').notNull().default(90),
  status: text('status').notNull().default('ACTIVE'),
  authProvider: text('auth_provider').notNull().default('google.com'),
  lastLoginAt: timestamp('last_login_at'),
  disabledAt: timestamp('disabled_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const loginLogs = pgTable(
  'login_logs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    authProvider: text('auth_provider').notNull().default('google.com'),
    loginAt: timestamp('login_at').defaultNow().notNull(),
  },
  (table) => [
    index('login_logs_user_time_idx').on(table.userId, table.loginAt),
    index('login_logs_time_idx').on(table.loginAt),
  ],
);

export const categories = pgTable(
  'categories',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    icon: text('icon').notNull().default('tag'),
    color: text('color').notNull().default('#16A34A'),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('categories_user_name_idx').on(table.userId, table.name),
    index('categories_user_idx').on(table.userId),
  ],
);

export const expenses = pgTable(
  'expenses',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    categoryId: integer('category_id')
      .references(() => categories.id, { onDelete: 'restrict' })
      .notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    description: text('description').notNull(),
    transactionDate: text('transaction_date').notNull(),
    paymentMethod: text('payment_method').notNull().default('UPI'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('expenses_user_date_idx').on(table.userId, table.transactionDate),
    index('expenses_user_category_idx').on(table.userId, table.categoryId),
  ],
);

export const friends = pgTable(
  'friends',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    mobile: text('mobile').notNull().default(''),
    email: text('email').notNull().default(''),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('friends_user_name_idx').on(table.userId, table.name),
    index('friends_user_idx').on(table.userId),
  ],
);

export const borrowings = pgTable(
  'borrowings',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    friendId: integer('friend_id').references(() => friends.id, {
      onDelete: 'set null',
    }),
    friendName: text('friend_name').notNull(),
    borrowedAmount: numeric('borrowed_amount', { precision: 12, scale: 2 }).notNull(),
    amountRepaid: numeric('amount_repaid', { precision: 12, scale: 2 })
      .notNull()
      .default('0.00'),
    remainingAmount: numeric('remaining_amount', { precision: 12, scale: 2 }).notNull(),
    borrowingDate: text('borrowing_date').notNull(),
    expectedRepaymentDate: text('expected_repayment_date').notNull(),
    description: text('description').notNull().default(''),
    status: text('status').notNull().default('PENDING'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('borrowings_user_status_idx').on(table.userId, table.status),
    index('borrowings_user_due_idx').on(table.userId, table.expectedRepaymentDate),
  ],
);

export const borrowingRepayments = pgTable(
  'borrowing_repayments',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    borrowingId: integer('borrowing_id')
      .references(() => borrowings.id, { onDelete: 'cascade' })
      .notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    repaymentDate: text('repayment_date').notNull(),
    paymentMethod: text('payment_method').notNull().default('UPI'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('borrowing_repayments_borrowing_idx').on(table.borrowingId)],
);

export const lending = pgTable(
  'lending',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    friendId: integer('friend_id').references(() => friends.id, {
      onDelete: 'set null',
    }),
    friendName: text('friend_name').notNull(),
    amountLent: numeric('amount_lent', { precision: 12, scale: 2 }).notNull(),
    amountReceived: numeric('amount_received', { precision: 12, scale: 2 })
      .notNull()
      .default('0.00'),
    remainingAmount: numeric('remaining_amount', { precision: 12, scale: 2 }).notNull(),
    lendingDate: text('lending_date').notNull(),
    expectedRepaymentDate: text('expected_repayment_date').notNull(),
    description: text('description').notNull().default(''),
    status: text('status').notNull().default('PENDING'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('lending_user_status_idx').on(table.userId, table.status),
    index('lending_user_due_idx').on(table.userId, table.expectedRepaymentDate),
  ],
);

export const lendingRepayments = pgTable(
  'lending_repayments',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    lendingId: integer('lending_id')
      .references(() => lending.id, { onDelete: 'cascade' })
      .notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    repaymentDate: text('repayment_date').notNull(),
    paymentMethod: text('payment_method').notNull().default('UPI'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('lending_repayments_lending_idx').on(table.lendingId)],
);

export const budgets = pgTable(
  'budgets',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    monthKey: text('month_key').notNull(),
    categoryId: integer('category_id').references(() => categories.id, {
      onDelete: 'cascade',
    }),
    limitAmount: numeric('limit_amount', { precision: 12, scale: 2 }).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('budgets_user_month_idx').on(table.userId, table.monthKey)],
);

export const reminders = pgTable(
  'reminders',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    reminderType: text('reminder_type').notNull().default('UPCOMING_PAYMENT'),
    dueDate: text('due_date').notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }),
    friendName: text('friend_name').notNull().default(''),
    relatedBorrowingId: integer('related_borrowing_id').references(
      () => borrowings.id,
      { onDelete: 'cascade' },
    ),
    relatedLendingId: integer('related_lending_id').references(() => lending.id, {
      onDelete: 'cascade',
    }),
    status: text('status').notNull().default('PENDING'),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('reminders_user_due_idx').on(table.userId, table.dueDate),
    index('reminders_user_status_idx').on(table.userId, table.status),
  ],
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    notificationType: text('notification_type').notNull().default('INFO'),
    isRead: boolean('is_read').notNull().default(false),
    linkView: text('link_view').notNull().default('reminders'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('notifications_user_read_idx').on(table.userId, table.isRead)],
);

export const savingsGoals = pgTable(
  'savings_goals',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    targetAmount: numeric('target_amount', { precision: 12, scale: 2 }).notNull(),
    savedAmount: numeric('saved_amount', { precision: 12, scale: 2 })
      .notNull()
      .default('0.00'),
    targetDate: text('target_date').notNull(),
    notes: text('notes').notNull().default(''),
    status: text('status').notNull().default('ACTIVE'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('savings_goals_user_idx').on(table.userId)],
);

export const savingsContributions = pgTable(
  'savings_contributions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    goalId: integer('goal_id')
      .references(() => savingsGoals.id, { onDelete: 'cascade' })
      .notNull(),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    contributionDate: text('contribution_date').notNull(),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('savings_contributions_goal_idx').on(table.goalId)],
);

export const usersRelations = relations(users, ({ many }) => ({
  loginLogs: many(loginLogs),
  categories: many(categories),
  expenses: many(expenses),
  friends: many(friends),
  borrowings: many(borrowings),
  lending: many(lending),
  budgets: many(budgets),
  reminders: many(reminders),
  notifications: many(notifications),
  savingsGoals: many(savingsGoals),
}));

export const loginLogsRelations = relations(loginLogs, ({ one }) => ({
  user: one(users, { fields: [loginLogs.userId], references: [users.id] }),
}));

export const categoriesRelations = relations(categories, ({ one, many }) => ({
  user: one(users, { fields: [categories.userId], references: [users.id] }),
  expenses: many(expenses),
  budgets: many(budgets),
}));

export const expensesRelations = relations(expenses, ({ one }) => ({
  user: one(users, { fields: [expenses.userId], references: [users.id] }),
  category: one(categories, {
    fields: [expenses.categoryId],
    references: [categories.id],
  }),
}));

export const borrowingsRelations = relations(borrowings, ({ one, many }) => ({
  user: one(users, { fields: [borrowings.userId], references: [users.id] }),
  friend: one(friends, {
    fields: [borrowings.friendId],
    references: [friends.id],
  }),
  repayments: many(borrowingRepayments),
}));

export const lendingRelations = relations(lending, ({ one, many }) => ({
  user: one(users, { fields: [lending.userId], references: [users.id] }),
  friend: one(friends, { fields: [lending.friendId], references: [friends.id] }),
  repayments: many(lendingRepayments),
}));

export const savingsGoalsRelations = relations(savingsGoals, ({ one, many }) => ({
  user: one(users, { fields: [savingsGoals.userId], references: [users.id] }),
  contributions: many(savingsContributions),
}));
