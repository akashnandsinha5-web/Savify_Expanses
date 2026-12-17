export type NavPage =
  | 'dashboard'
  | 'expenses'
  | 'categories'
  | 'borrowed'
  | 'lent'
  | 'friends'
  | 'budgets'
  | 'reminders'
  | 'reports'
  | 'goals'
  | 'settings'
  | 'admin';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  college: string;
  hostel: string;
  currencySymbol: string;
  themePreference: 'light' | 'dark';
  alertWarnPct: number;
  alertHighPct: number;
  status: 'ACTIVE' | 'DISABLED';
  authProvider: string;
  lastLoginAt: string | null;
  disabledAt: string | null;
  createdAt: string;
}

export interface AdminLoginLog {
  id: number;
  userId: number;
  name: string;
  email: string;
  authProvider: string;
  loginAt: string;
}

export interface AdminOverviewData {
  metrics: {
    totalUsers: number;
    activeUsers: number;
    disabledUsers: number;
    newRegistrationsToday: number;
    newRegistrationsLast7Days: number;
  };
  recentLogins: AdminLoginLog[];
}

export interface AdminUserRecord {
  id: number;
  uid: string;
  fullName: string;
  email: string;
  college: string;
  hostel: string;
  status: 'ACTIVE' | 'DISABLED';
  authProvider: string;
  createdAt: string;
  lastLoginAt: string | null;
  disabledAt: string | null;
  isOwner: boolean;
  loginCount: number;
}

export interface AdminUserDetail {
  user: Omit<AdminUserRecord, 'loginCount'>;
  loginHistory: AdminLoginLog[];
}

export interface CategoryItem {
  id: number;
  name: string;
  icon: string;
  color: string;
  isDefault: boolean;
  expenseCount: number;
  totalSpent: number;
}

export interface ExpenseItem {
  id: number;
  categoryId: number;
  categoryName: string;
  categoryColor: string;
  categoryIcon: string;
  amount: number;
  description: string;
  transactionDate: string;
  paymentMethod: string;
  notes: string;
}

export interface FriendItem {
  id: number;
  name: string;
  mobile: string;
  email: string;
  notes: string;
  youOwe: number;
  owesYou: number;
  netBalance: number;
  transactionCount: number;
}

export interface RepaymentRecord {
  id: number;
  amount: number;
  repaymentDate: string;
  paymentMethod: string;
  notes: string;
}

export interface BorrowingItem {
  id: number;
  friendId: number | null;
  friendName: string;
  borrowedAmount: number;
  amountRepaid: number;
  remainingAmount: number;
  borrowingDate: string;
  expectedRepaymentDate: string;
  description: string;
  status: string;
  repayments: RepaymentRecord[];
}

export interface LendingItem {
  id: number;
  friendId: number | null;
  friendName: string;
  amountLent: number;
  amountReceived: number;
  remainingAmount: number;
  lendingDate: string;
  expectedRepaymentDate: string;
  description: string;
  status: string;
  repayments: RepaymentRecord[];
}

export interface CategoryBudgetItem {
  budgetId: number | null;
  categoryId: number;
  categoryName: string;
  categoryColor: string;
  limitAmount: number;
  spentAmount: number;
  remainingAmount: number;
  utilizationPct: number;
  alertLevel: 'UNSET' | 'NORMAL' | 'WARNING' | 'HIGH' | 'EXCEEDED';
}

export interface BudgetSuggestion {
  categoryId: number;
  categoryName: string;
  threeMonthAvg: number;
  currentSpent: number;
  suggestedBudget: number;
  trend: 'UP' | 'DOWN' | 'STEADY';
  message: string;
}

export interface BudgetsOverview {
  monthKey: string;
  thresholds: { warnPct: number; highPct: number };
  overall: {
    budgetId: number | null;
    limitAmount: number;
    spentAmount: number;
    remainingAmount: number;
    utilizationPct: number;
    alertLevel: 'UNSET' | 'NORMAL' | 'WARNING' | 'HIGH' | 'EXCEEDED';
  };
  categories: CategoryBudgetItem[];
  suggestions: BudgetSuggestion[];
}

export interface ReminderItem {
  id: number;
  title: string;
  reminderType: string;
  dueDate: string;
  amount: number | null;
  friendName: string;
  relatedBorrowingId: number | null;
  relatedLendingId: number | null;
  status: 'PENDING' | 'COMPLETED' | 'SNOOZED';
  notes: string;
  isOverdue: boolean;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  notificationType: string;
  isRead: boolean;
  linkView: string;
  createdAt: string;
}

export interface SavingsContribution {
  id: number;
  goalId: number;
  amount: number;
  contributionDate: string;
  notes: string;
}

export interface SavingsGoalItem {
  id: number;
  name: string;
  targetAmount: number;
  savedAmount: number;
  remainingAmount: number;
  progressPct: number;
  targetDate: string;
  notes: string;
  status: 'ACTIVE' | 'COMPLETED';
  contributions: SavingsContribution[];
}

export interface DashboardData {
  monthKey: string;
  kpis: {
    totalExpensesThisMonth: number;
    remainingMonthlyBudget: number | null;
    monthlyBudgetLimit: number;
    totalBorrowedOutstanding: number;
    totalLentOutstanding: number;
    pendingRepaymentsCount: number;
    totalPendingRepaymentsAmount: number;
    totalSavings: number;
    todaySpending: number;
    highestCategory: { name: string; color: string; total: number } | null;
  };
  recentTransactions: Array<{
    id: number;
    amount: number;
    description: string;
    transactionDate: string;
    paymentMethod: string;
    categoryName: string;
    categoryColor: string;
  }>;
  monthlySeries: Array<{ month: string; total: number }>;
  categoryBreakdown: Array<{ name: string; color: string; total: number }>;
  budgetProgress: BudgetsOverview;
  upcomingReminders: ReminderItem[];
  overdueCount: number;
  unreadNotificationsCount: number;
}

export interface ReportsData {
  monthly: {
    monthKey: string;
    totalExpenses: number;
    dailyAverage: number;
    highestCategory: { name: string; color: string; total: number; count: number } | null;
    lowestCategory: { name: string; color: string; total: number; count: number } | null;
    categories: Array<{ name: string; color: string; total: number; count: number }>;
    dailySeries: Array<{ date: string; total: number }>;
    budgetUtilizationPct: number;
    budgetLimit: number;
    totalBorrowed: number;
    totalBorrowedOutstanding: number;
    totalLent: number;
    totalLentOutstanding: number;
    transactions: Array<{
      id: number;
      amount: number;
      transactionDate: string;
      description: string;
      paymentMethod: string;
      categoryName: string;
      categoryColor: string;
    }>;
  };
  yearly: {
    year: string;
    totalExpenses: number;
    monthlyAverage: number;
    monthByMonth: Array<{ month: string; total: number }>;
    categories: Array<{ name: string; color: string; total: number }>;
  };
}
