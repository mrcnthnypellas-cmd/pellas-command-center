import type { Priority } from '@/types';

export const GOAL_CATEGORIES = [
  'Personal', 'Family', 'Financial', 'Business', 'Career', 'Education', 'Health', 'Lifestyle',
  'Spiritual and personal development',
];
export const NOTE_CATEGORIES = [
  'Personal notes', 'Business ideas', 'Important lessons', 'Research notes', 'Meeting notes',
  'Book summaries', 'Future ideas', 'Important references', 'Project notes',
];
export const INCOME_CATEGORIES = ['Salary', 'Business income', 'Services', 'Sales', 'Investments', 'Other income'];
export const EXPENSE_CATEGORIES = [
  'Housing', 'Food', 'Transport', 'Utilities', 'Family', 'Education', 'Health', 'Business', 'Leisure', 'Shopping', 'Other',
];
/** Expense category every paid order is recorded under, so one budget covers all online shopping. */
export const SHOPPING = 'Shopping';
export const SHOP_APPS = ['Shopee', 'Lazada', 'TikTok', 'SHEIN', 'Pinduoduo'];
export const ORDER_CATEGORIES = ['Clothing', 'Beauty', 'Electronics', 'Home', 'Food', 'Accessories', 'Other'];
export const ORDER_STATUSES = [
  { value: 'to-pay', label: 'To pay' },
  { value: 'paid', label: 'Paid' },
  { value: 'refunded', label: 'Refunded' },
];
export const PROJECT_CATEGORIES = ['Client work', 'Operations', 'Marketing', 'Product', 'Infrastructure', 'Expansion', 'Internal'];
export const VISION_AREAS = ['Personal', 'Business', 'Financial', 'Career', 'Family', 'Lifestyle'];
export const HABIT_AREAS = ['Discipline', 'Health', 'Learning', 'Business', 'Finance', 'Personal growth'];
export const DOC_KINDS = ['Contract', 'Permit', 'Invoice', 'Proposal', 'Policy', 'Other'];

export const PRIORITIES: { value: Priority; label: string }[] = [
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];
export const PRIORITY_RANK: Record<Priority, number> = { critical: 0, high: 1, medium: 2, low: 3 };
export const STAGES = [
  { value: 'todo', label: 'To do' },
  { value: 'doing', label: 'In progress' },
  { value: 'review', label: 'In review' },
  { value: 'done', label: 'Done' },
] as const;
export const PROJECT_STATUSES = [
  { value: 'planned', label: 'Planned' },
  { value: 'active', label: 'Active' },
  { value: 'on-hold', label: 'On hold' },
  { value: 'completed', label: 'Completed' },
] as const;
export const GOAL_STATUSES = [
  { value: 'not-started', label: 'Not started' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'on-hold', label: 'On hold' },
  { value: 'completed', label: 'Completed' },
] as const;
export const RECURRENCES = [
  { value: 'none', label: 'Does not repeat' },
  { value: 'daily', label: 'Every day' },
  { value: 'weekdays', label: 'Every weekday' },
  { value: 'weekly', label: 'Every week' },
  { value: 'monthly', label: 'Every month' },
] as const;
export const TX_TYPES = [
  { value: 'income', label: 'Income' },
  { value: 'expense', label: 'Expense' },
  { value: 'to-savings', label: 'Move to savings' },
  { value: 'from-savings', label: 'Withdraw from savings' },
  { value: 'debt-payment', label: 'Debt payment' },
  { value: 'collection', label: 'Receivable collected' },
  { value: 'borrowed', label: 'Money borrowed' },
  { value: 'lent', label: 'Money lent' },
] as const;
export const labelOf = (list: readonly { value: string; label: string }[], v: string) =>
  list.find((o) => o.value === v)?.label ?? v;
