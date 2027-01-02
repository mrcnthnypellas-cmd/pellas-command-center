/** Domain model. Every private record lives inside one user's Workspace. */

export type Role = 'admin' | 'subscriber';
export type AccountStatus = 'active' | 'inactive' | 'suspended';

export const MODULES = [
  'dashboard', 'planner', 'goals', 'habits', 'health', 'reviews', 'vision',
  'business', 'projects', 'finance', 'vault', 'coach',
] as const;
export type ModuleId = (typeof MODULES)[number];

export interface User {
  id: string;
  name: string;
  email: string;
  /** Obfuscated, NOT secure. See services/auth.ts. */
  passcode: string;
  role: Role;
  status: AccountStatus;
  modules: ModuleId[];
  phone: string;
  location: string;
  headline: string;
  bio: string;
  createdAt: string;
  lastActiveAt: string | null;
  /** Subscriber's own opt-in: lets an admin see record counts, never contents. */
  shareUsage: boolean;
  /** Cloud builds: still on the temporary password an admin made. */
  mustChange?: boolean;
  passwordResetAt?: string | null;
}

export interface ActivityEntry {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  targetId?: string;
  targetName?: string;
  kind: 'auth' | 'account' | 'permission' | 'settings';
  message: string;
}

export interface PlatformSettings {
  allowRegistration: boolean;
  requireApproval: boolean;
  announcement: string;
  defaultModules: ModuleId[];
}

export type Priority = 'critical' | 'high' | 'medium' | 'low';

export interface ChecklistItem {
  id: string;
  title: string;
  done: boolean;
  date?: string;
}

export type GoalStatus = 'not-started' | 'in-progress' | 'on-hold' | 'completed';
export interface GoalEvent { date: string; progress: number; note: string }
export interface Goal {
  id: string;
  title: string;
  description: string;
  category: string;
  targetDate: string;
  priority: Priority;
  progress: number;
  autoProgress: boolean;
  milestones: ChecklistItem[];
  steps: ChecklistItem[];
  status: GoalStatus;
  notes: string;
  history: GoalEvent[];
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export type Stage = 'todo' | 'doing' | 'review' | 'done';
export type Recurrence = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';
export interface Task {
  id: string;
  kind: 'task' | 'event';
  title: string;
  notes: string;
  priority: Priority;
  dueDate: string;
  startTime: string;
  duration: number;
  recurrence: Recurrence;
  reminder: boolean;
  stage: Stage;
  completedAt?: string;
  /** Day of the month a monthly task belongs to, kept when a short month pulls the date earlier. */
  monthDay?: number;
  /** The occurrence created when this one was completed, so reopening can take it back. */
  nextId?: string;
  goalId: string;
  projectId: string;
  businessId: string;
  assignee: string;
  createdAt: string;
}

export interface Habit {
  id: string;
  name: string;
  area: string;
  /** Weekdays the habit is scheduled for, 0 = Sunday. */
  days: number[];
  reminderTime: string;
  why: string;
  log: Record<string, true>;
  createdAt: string;
}

export interface BusinessDoc { id: string; name: string; kind: string; link: string; date: string }
export interface MonthResult { id: string; month: string; revenue: number; costs: number }
export interface Business {
  id: string;
  name: string;
  industry: string;
  description: string;
  status: 'operating' | 'planning' | 'paused';
  founded: string;
  contact: string;
  goals: ChecklistItem[];
  notes: string;
  documents: BusinessDoc[];
  team: { id: string; name: string; role: string }[];
  results: MonthResult[];
  createdAt: string;
}

export type ProjectStatus = 'planned' | 'active' | 'on-hold' | 'completed';
export interface ProjectExpense { id: string; label: string; amount: number; date: string }
export interface Project {
  id: string;
  name: string;
  description: string;
  category: string;
  businessId: string;
  budget: number;
  expenses: ProjectExpense[];
  startDate: string;
  deadline: string;
  status: ProjectStatus;
  priority: Priority;
  progress: number;
  autoProgress: boolean;
  milestones: ChecklistItem[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type TxType =
  | 'income' | 'expense' | 'to-savings' | 'from-savings'
  | 'debt-payment' | 'collection' | 'borrowed' | 'lent';
export interface Transaction {
  id: string;
  type: TxType;
  amount: number;
  category: string;
  description: string;
  date: string;
  /** Debt or receivable this movement settles. */
  obligationId: string;
  /** Savings goal this movement funds. */
  savingsGoalId: string;
  /** Monthly bill this expense pays, and the month (YYYY-MM) it pays for. */
  billId?: string;
  billMonth?: string;
  /** Online order this expense belongs to. The order is what gets edited; this record follows it. */
  orderId?: string;
  /** Wishlist purchase this expense belongs to. It follows the wish in the same way. */
  wishId?: string;
}
export interface Bill {
  id: string;
  name: string;
  category: string;
  /** Usual monthly amount, or 0 when it changes every month. */
  amount: number;
  /** 1 to 31; short months use their last day. */
  dueDay: number;
  /** First month, YYYY-MM. */
  start: string;
  /** Last month, or empty while the bill continues. */
  until: string;
  notes: string;
  /** What a month's bill came to. A month that is not here uses the usual amount. An amount of 0 means no bill that month. */
  months: Record<string, { amount: number; notes: string }>;
}
export type BookStatus = 'reading' | 'want' | 'finished' | 'hold' | 'dnf';
export interface Book {
  id: string;
  title: string;
  author: string;
  genre: string;
  pages: number;
  page: number;
  status: BookStatus;
  /** A small JPEG as a data address, or empty for a drawn cover. */
  cover: string;
  finishedOn: string;
  /** 1 to 5, or 0 when not rated. */
  rating: number;
  notes: string;
}
export type WishStatus = 'wanted' | 'saving' | 'purchased';
export type WishPriority = Exclude<Priority, 'critical'>;
export interface Wish {
  id: string;
  name: string;
  /** A standard category's name, or the id of a custom one. */
  category: string;
  /** Estimated price, or 0 when not known yet. */
  price: number;
  currency: string;
  store: string;
  url: string;
  priority: WishPriority;
  status: WishStatus;
  targetDate: string;
  notes: string;
  /** A small JPEG as a data address, an https address, or empty. */
  image: string;
  favorite: boolean;
  /** Also shown in Dream Purchases. */
  dream: boolean;
  saved: number;
  actual: number;
  purchasedOn: string;
  /** Status to return to when a purchase is undone. */
  before: Exclude<WishStatus, 'purchased'>;
  createdAt: string;
}
export interface WishCategory { id: string; name: string }
export type OrderStatus = 'to-pay' | 'paid' | 'refunded';
export interface Order {
  id: string;
  date: string;
  app: string;
  item: string;
  category: string;
  amount: number;
  status: OrderStatus;
  /** Date it was paid, or empty. */
  paidOn: string;
  notes: string;
}
export interface Obligation {
  id: string;
  kind: 'payable' | 'receivable';
  party: string;
  total: number;
  openingPaid: number;
  dueDate: string;
  notes: string;
}
export interface SavingsGoal { id: string; name: string; target: number; opening: number; targetDate: string }
export interface Asset { id: string; name: string; kind: 'asset' | 'liability'; value: number }
export interface Budget { id: string; category: string; limit: number }

export interface Note {
  id: string;
  title: string;
  body: string;
  category: string;
  tags: string[];
  favorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkoutMove { id: string; name: string; sets: string; reps: string; weight: string }
/** A workout. Entries from Health's short form leave out the optional details. */
export interface Exercise {
  id: string;
  date: string;
  activity: string;
  minutes: number;
  intensity: 'very-light' | 'light' | 'moderate' | 'hard' | 'very-hard';
  notes: string;
  /** A standard category's name, or the id of a custom one. */
  category?: string;
  start?: string;
  end?: string;
  moves?: WorkoutMove[];
  /** '1' drained to '5' energized, or empty. */
  feel?: string;
}
export interface WorkoutCategory { id: string; name: string }
/** One training day of the repeating week. The id is the weekday, '0' for Sunday. A weekday without one is a rest day. */
export interface PlannedWorkout { id: string; category: string; name: string; minutes: number }
export interface FitnessGoal {
  id: string;
  name: string;
  /** weekly: workout days in the week. daily: minutes each day. manual: the person's own number. */
  kind: 'weekly' | 'daily' | 'manual';
  target: number;
  start: number;
  current: number;
  unit: string;
  category: string;
  targetDate: string;
  createdAt: string;
}
export interface WeightEntry { id: string; date: string; kg: number; notes: string }
/** Checklist items ticked by hand. The id is the date. */
export interface FitnessDay { id: string; done: string[] }
/** weeklyTarget 0 follows the number of planned days. */
export interface FitnessProfile { height: number; targetWeight: number; level: string; weeklyTarget: number; aims: string[]; types: string[]; checks: string[] }
export interface Sleep { id: string; date: string; bedtime: string; wake: string; quality: number }
export interface DayActivity { id: string; date: string; title: string; steps: number; energy: number; notes: string }
export interface Routine { id: string; name: string; time: string; steps: ChecklistItem[]; log: Record<string, string[]> }
export interface WellnessTargets { water: number; sleepHours: number; exerciseMinutes: number; steps: number }

export interface Review {
  id: string;
  type: 'weekly' | 'monthly';
  /** Monday date for weekly, YYYY-MM for monthly. */
  period: string;
  answers: Record<string, string>;
  rating: number;
  updatedAt: string;
}

export type Horizon = 1 | 3 | 5;
export interface VisionItem {
  id: string;
  title: string;
  description: string;
  area: string;
  horizon: Horizon;
  date: string;
  done: boolean;
}

export interface CoachAction { id: string; label: string; done?: boolean; run: CoachRun }
export type CoachRun =
  | { kind: 'add-tasks'; tasks: { title: string; dueDate: string; startTime?: string; goalId?: string; priority?: Priority }[] }
  | { kind: 'schedule'; items: { taskId: string; dueDate: string; startTime?: string }[] }
  | { kind: 'save-note'; title: string; body: string; category: string }
  | { kind: 'open'; route: string };
export interface CoachMessage {
  id: string;
  from: 'user' | 'coach';
  text: string;
  points?: { title: string; detail?: string }[];
  closing?: string;
  actions?: CoachAction[];
  at: string;
}

export interface WidgetPlacement { id: string; span: 1 | 2 | 3 }

export interface Workspace {
  version: 1;
  ownerId: string;
  goals: Goal[];
  tasks: Task[];
  habits: Habit[];
  businesses: Business[];
  projects: Project[];
  transactions: Transaction[];
  obligations: Obligation[];
  savingsGoals: SavingsGoal[];
  assets: Asset[];
  budgets: Budget[];
  bills: Bill[];
  orders: Order[];
  books: Book[];
  wishes: Wish[];
  wishCategories: WishCategory[];
  openingCash: number;
  notes: Note[];
  exercises: Exercise[];
  workoutPlan: PlannedWorkout[];
  workoutCategories: WorkoutCategory[];
  fitnessGoals: FitnessGoal[];
  weights: WeightEntry[];
  fitnessDays: FitnessDay[];
  fitness: FitnessProfile;
  sleep: Sleep[];
  dayActivities: DayActivity[];
  water: Record<string, number>;
  routines: Routine[];
  wellness: WellnessTargets;
  reviews: Review[];
  visionStatements: Record<Horizon, string>;
  visionItems: VisionItem[];
  coach: CoachMessage[];
  widgets: WidgetPlacement[];
  readNotifications: string[];
  dismissedNotifications: string[];
  currency: string;
  theme: string;
}

/** Workspace fields that hold arrays of id-bearing records. */
export type Collection = {
  [K in keyof Workspace]: Workspace[K] extends { id: string }[] ? K : never;
}[keyof Workspace];
export type RecordOf<K extends Collection> = Workspace[K] extends (infer R)[] ? R : never;
