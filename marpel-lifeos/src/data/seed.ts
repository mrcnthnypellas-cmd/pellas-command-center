/** Sample records. Dates are always relative to today, so the demo never looks stale. */
import type {
  Bill, ChecklistItem, Exercise, Goal, GoalEvent, Habit, Horizon, Note, Order, Priority, Project, Task, Transaction, TxType, WidgetPlacement, Workspace,
} from '@/types';
import { DEFAULT_THEME } from '@/data/themes';
import { addDays, monthEnd, monthKey, monthStart, shiftMonth, startOfWeek, today, weekday } from '@/lib/dates';
import { sampleBooks } from '@/lib/books';
import { sampleWishes } from '@/lib/wishes';
import { withOrder, withWish } from '@/lib/finance';

export const DEFAULT_WIDGETS: WidgetPlacement[] = [
  { id: 'figures', span: 3 },
  { id: 'trend', span: 2 }, { id: 'deadlines', span: 1 },
  { id: 'goals', span: 2 }, { id: 'habits', span: 1 },
  { id: 'finance', span: 2 }, { id: 'reminders', span: 1 },
  { id: 'projects', span: 2 }, { id: 'completed', span: 1 },
];

export const emptyWorkspace = (ownerId: string): Workspace => ({
  version: 1, ownerId, goals: [], tasks: [], habits: [], businesses: [], projects: [], transactions: [], obligations: [],
  savingsGoals: [], assets: [], budgets: [], bills: [], orders: [], books: [], wishes: [], wishCategories: [], openingCash: 0, notes: [], exercises: [], workoutPlan: [], workoutCategories: [], fitnessGoals: [], weights: [], fitnessDays: [],
  fitness: { height: 0, targetWeight: 0, level: '', weeklyTarget: 0, aims: [], types: [], checks: ['workout', 'walk', 'stretch', 'water', 'sleep', 'recovery'] }, sleep: [], dayActivities: [],
  water: {}, routines: [], wellness: { water: 8, sleepHours: 7.5, exerciseMinutes: 150, steps: 8000 }, reviews: [],
  visionStatements: { 1: '', 3: '', 5: '' }, visionItems: [], coach: [], widgets: DEFAULT_WIDGETS,
  readNotifications: [], dismissedNotifications: [], currency: 'PHP', theme: DEFAULT_THEME,
});

type Persona = 'owner' | 'subscriber';

export const buildSample = (ownerId: string, persona: Persona): Workspace => {
  const T = today();
  const d = (n: number) => addDays(T, n);
  const owner = persona === 'owner';
  let k = 0;
  const id = (p: string) => `${p}-${++k}`;
  // Small seeded generator: the same account always gets the same sample.
  let s = owner ? 20260 : 71993;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const between = (a: number, b: number) => a + rnd() * (b - a);
  const list = (rows: [string, boolean, number?][]): ChecklistItem[] =>
    rows.map(([title, done, date]) => ({ id: id('c'), title, done, date: date === undefined ? undefined : d(date) }));

  const goal = (g: {
    id: string; title: string; description: string; category: string; target: number; priority: Priority; progress: number;
    milestones: [string, boolean, number?][]; steps: [string, boolean][]; status?: Goal['status']; notes?: string;
    started: number; idle: number; auto?: boolean;
  }): Goal => {
    const n = 5, history: GoalEvent[] = [];
    for (let i = 0; i <= n; i++) {
      const at = g.started + Math.round(((g.idle - g.started) * i) / n);
      history.push({ date: d(-at), progress: Math.round(g.progress * Math.pow(i / n, 1.15)), note: i ? 'Progress updated' : 'Goal created' });
    }
    const done = g.status === 'completed';
    return {
      id: g.id, title: g.title, description: g.description, category: g.category, targetDate: d(g.target), priority: g.priority,
      progress: g.progress, autoProgress: g.auto ?? false, milestones: list(g.milestones), steps: list(g.steps),
      status: g.status ?? (g.progress ? 'in-progress' : 'not-started'), notes: g.notes ?? '', history,
      createdAt: d(-g.started), updatedAt: d(-g.idle), completedAt: done ? d(-g.idle) : undefined,
    };
  };

  const task = (title: string, due: number, o: Partial<Task> = {}): Task => ({
    id: id('t'), kind: 'task', title, notes: '', priority: 'medium', dueDate: d(due), startTime: '', duration: 60,
    recurrence: 'none', reminder: true, stage: 'todo', goalId: '', projectId: '', businessId: '', assignee: '',
    createdAt: d(Math.min(due, 0) - 5), completedAt: o.stage === 'done' ? d(Math.min(due, 0)) : undefined, ...o,
  });
  const done: Partial<Task> = { stage: 'done' };

  /** Past weeks of finished and missed work, so trends have history behind them. */
  const pastWork = (titles: string[], from: number): Task[] =>
    titles.flatMap((title, i) => {
      const out: Task[] = [];
      for (let back = from + (i % 6); back <= 80; back += 7 + (i % 4)) {
        const kept = rnd() < 0.86 - back / 260;
        out.push(task(title, -back, { stage: 'done', completedAt: d(-back + (kept ? 0 : 9)), priority: (['high', 'medium', 'low'] as const)[i % 3] }));
      }
      return out;
    });

  const habit = (name: string, area: string, days: number[], time: string, keep: number, why: string): Habit => {
    const start = d(-118);
    const log: Record<string, true> = {};
    for (let i = 118; i >= 1; i--) {
      const day = d(-i);
      const lift = (118 - i) / 118; // discipline improves over the sample period
      if (days.includes(weekday(day)) && rnd() < keep * (0.72 + 0.36 * lift)) log[day] = true;
    }
    return { id: id('h'), name, area, days, reminderTime: time, why, log, createdAt: start };
  };
  const all = [0, 1, 2, 3, 4, 5, 6], wk = [1, 2, 3, 4, 5];

  const project = (p: Omit<Project, 'expenses' | 'milestones' | 'startDate' | 'deadline' | 'createdAt' | 'updatedAt' | 'progress' | 'autoProgress' | 'notes'> & {
    start: number; end: number; spend: [string, number, number][]; milestones: [string, boolean, number?][]; progress?: number; auto?: boolean; notes?: string;
  }): Project => {
    const { start, end, spend, milestones, progress = 0, auto = true, notes = '', ...rest } = p;
    return {
      ...rest, progress, autoProgress: auto, notes, startDate: d(start), deadline: d(end), createdAt: d(start), updatedAt: d(-2),
      expenses: spend.map(([label, amount, at]) => ({ id: id('e'), label, amount, date: d(at) })), milestones: list(milestones),
    };
  };

  const note = (title: string, category: string, tags: string[], body: string, age: number, favorite = false): Note => ({
    id: id('n'), title, category, tags, body, favorite,
    createdAt: new Date(Date.now() - (age + 6) * 864e5).toISOString(), updatedAt: new Date(Date.now() - age * 864e5).toISOString(),
  });

  /* ---- money: seven months of believable movement ---- */
  const tx: Transaction[] = [];
  const add = (type: TxType, amount: number, category: string, description: string, date: string, link: Partial<Transaction> = {}) => {
    if (date <= T) tx.push({ id: id('x'), type, amount: Math.round(amount / 10) * 10, category, description, date, obligationId: '', savingsGoalId: '', ...link });
  };
  const first = shiftMonth(monthKey(T), -6);
  const bill = (name: string, dueDay: number, amount: number): Bill => ({ id: 'bill-' + name, name, category: 'Utilities', amount, dueDay, start: first, until: '', notes: '', months: {} });
  const bills = [bill('Meralco', 12, 0), bill('Manila Water', 18, 0), bill('WiFi', 5, 1500)];
  const pay = (name: string, amount: number, billMonth: string, date: string) => {
    if (date > T) return;
    const b = bills.find((x) => x.name === name)!;
    add('expense', amount, b.category, name, date, { billId: b.id, billMonth });
    b.months[billMonth] = { amount: tx[tx.length - 1].amount, notes: '' };
  };
  const scale = owner ? 1 : 0.42;
  for (let m = 6; m >= 0; m--) {
    const mk = shiftMonth(monthKey(T), -m), on = (n: number) => addDays(monthStart(mk), n - 1);
    if (owner) {
      add('income', between(118000, 156000), 'Services', 'Network installation contracts', on(5));
      add('income', between(64000, 92000), 'Business income', 'Owner draw, All Power Tools', on(15));
      add('income', between(9000, 24000), 'Sales', 'Device and accessory sales', on(22));
    } else {
      add('income', between(52000, 71000), 'Business income', 'Owner draw, Kanto Café', on(3));
      add('income', 28500, 'Salary', 'Part-time consulting retainer', on(15));
      if (m % 2) add('income', between(6000, 14000), 'Services', 'Weekend catering', on(20));
    }
    add('expense', 26000 * (owner ? 1 : 0.62), 'Housing', 'Rent', on(1));
    const utilities = between(7200, 9800) * (owner ? 1 : 0.6) - 1500;
    pay('Meralco', utilities * 0.7, mk, on(8)); pay('Manila Water', utilities * 0.3, mk, on(10)); pay('WiFi', 1500, mk, on(3));
    for (const day of [2, 9, 16, 23]) add('expense', between(4600, 7400) * (owner ? 1 : 0.6), 'Food', 'Groceries and dining', on(day));
    add('expense', between(6500, 11500) * scale, 'Transport', 'Fuel and tolls', on(11));
    add('expense', between(9000, 17000) * scale, 'Family', 'Family support', on(6));
    add('expense', between(14000, 27000) * scale, 'Business', owner ? 'Tools, software and supplies' : 'Café equipment and supplies', on(12));
    add('expense', between(2500, 9000) * scale, 'Leisure', 'Family weekend', on(18));
    if (m % 3 === 1) add('expense', between(5000, 9000) * scale, 'Health', 'Check-up and medicine', on(14));
    if (!owner) add('expense', 9500, 'Education', 'MBA tuition instalment', on(10));
    add('to-savings', owner ? 25000 : 8000, 'Savings', 'Emergency fund', on(5), { savingsGoalId: 'sg-1' });
    if (m % 2 === 0) add('to-savings', owner ? 18000 : 5000, 'Savings', owner ? 'Showroom fund' : 'Second branch fund', on(17), { savingsGoalId: 'sg-2' });
    add('debt-payment', owner ? 16500 : 6200, 'Debt', owner ? 'Van loan instalment' : 'Espresso machine instalment', on(7), { obligationId: 'ob-1' });
  }
  add('collection', owner ? 35000 : 6000, 'Collections', owner ? 'Partial payment, Northgate Clinic' : 'Partial payment, office catering', d(-4), { obligationId: 'ob-2' });
  let shopping: Pick<Workspace, 'orders' | 'transactions'> = { orders: [], transactions: tx };
  ([[-52, 'TikTok', 'Ring light', 'Electronics', 649, 'paid'], [-38, 'Shopee', 'Storage boxes', 'Home', 520, 'paid'], [-24, 'SHEIN', 'Linen shirt', 'Clothing', 780, 'refunded'], [-9, 'Shopee', 'Phone case', 'Accessories', 199, 'paid'], [-6, 'Pinduoduo', 'Desk organizer', 'Home', 340, 'paid'], [-2, 'TikTok', 'Sunscreen set', 'Beauty', 459, 'to-pay']] as const).forEach(([at, app, item, category, amount, status], i) => {
    const o: Order = { id: `or-${i + 1}`, date: d(at), app, item, category, amount, status, paidOn: status === 'paid' ? d(at) : '', notes: '' };
    shopping = withOrder({ ...emptyWorkspace(ownerId), ...shopping }, o, o.id);
  });
  let wishing: Pick<Workspace, 'wishes' | 'transactions'> = { wishes: [], transactions: shopping.transactions };
  for (const w of sampleWishes(d).reverse()) wishing = withWish({ ...emptyWorkspace(ownerId), ...wishing }, w, w.id);
  const { orders } = shopping, { transactions, wishes } = wishing;
  transactions.sort((a, b) => b.date.localeCompare(a.date));

  /* ---- wellness ---- */
  const exercises: Exercise[] = [], sleep = [], dayActivities = [], water: Record<string, number> = {};
  const acts = [['Strength training', 45], ['Morning run', 30], ['Brisk walk', 35], ['Cycling', 50], ['Badminton', 60]] as const;
  for (let i = 34; i >= 0; i--) {
    if (i && rnd() < 0.52) {
      const a = acts[Math.floor(rnd() * acts.length)];
      exercises.push({ id: id('ex'), date: d(-i), activity: a[0], minutes: a[1] + Math.round(between(-2, 3)) * 5, intensity: (['light', 'moderate', 'hard'] as const)[Math.floor(rnd() * 3)], notes: '' });
    }
    const bed = Math.round(between(0, 7)) * 15, up = Math.round(between(0, 6)) * 15;
    const hh = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
    sleep.push({ id: id('sl'), date: d(-i), bedtime: hh(22 * 60 + bed), wake: hh(5 * 60 + 15 + up), quality: 2 + Math.round(between(0, 3)) });
    if (i) dayActivities.push({ id: id('da'), date: d(-i), title: weekday(d(-i)) % 6 ? 'Workday' : 'Family day', steps: Math.round(between(48, 122)) * 100, energy: 2 + Math.round(between(0, 3)), notes: '' });
    water[d(-i)] = i ? Math.round(between(4.6, 9.4)) : 3;
  }

  const gym = exercises.filter((e) => e.activity === 'Strength training').pop();
  if (gym) Object.assign(gym, { category: 'Strength', start: '17:30', end: '18:30', feel: '4', notes: 'Last set was heavy but clean.', moves: [{ id: id('mv'), name: 'Goblet squat', sets: '3', reps: '12', weight: '20 kg' }, { id: id('mv'), name: 'Bench press', sets: '4', reps: '8', weight: '40 kg' }, { id: id('mv'), name: 'Plank', sets: '3', reps: '45 sec', weight: '' }] });
  const training: Pick<Workspace, 'workoutPlan' | 'fitnessGoals' | 'weights' | 'fitnessDays' | 'fitness'> = {
    workoutPlan: [{ id: '1', category: 'Pilates', name: '', minutes: 40 }, { id: '2', category: 'Strength', name: 'Upper body', minutes: 45 }, { id: '4', category: 'Walking', name: '', minutes: 30 }, { id: '5', category: 'Strength', name: 'Lower body', minutes: 45 }, { id: '6', category: 'Yoga', name: '', minutes: 30 }],
    fitnessGoals: [
      { id: 'fg-1', name: 'Exercise 4 times a week', kind: 'weekly', target: 4, start: 0, current: 0, unit: '', category: '', targetDate: '', createdAt: d(-30) },
      { id: 'fg-2', name: 'Walk 30 minutes daily', kind: 'daily', target: 30, start: 0, current: 0, unit: '', category: 'Walking', targetDate: d(60), createdAt: d(-30) },
      { id: 'fg-3', name: 'Squat 60 kg', kind: 'manual', target: 60, start: 20, current: 44, unit: 'kg', category: '', targetDate: d(90), createdAt: d(-30) },
    ],
    weights: [64.2, 64, 63.9, 64.1, 63.6, 63.5].map((kg, i) => ({ id: `wt-${i + 1}`, date: d(i * 7 - 36), kg, notes: '' })),
    fitnessDays: [{ id: d(-1), done: ['stretch', 'recovery'] }],
    fitness: { ...emptyWorkspace(ownerId).fitness, height: 165, level: 'some', aims: ['Build strength', 'Stay consistent'], types: ['Strength', 'Pilates', 'Walking'] },
  };
  const base = emptyWorkspace(ownerId);
  const common = { ...training, transactions, bills, orders, books: sampleBooks(d), wishes, exercises: exercises.reverse(), sleep: sleep.reverse(), dayActivities: dayActivities.reverse(), water };
  const lastWeek = addDays(startOfWeek(T), -7), prevWeek = addDays(startOfWeek(T), -14);
  const lastMonth = shiftMonth(monthKey(T), -1);

  if (!owner) {
    const tasks: Task[] = [
      task('Prep café opening checklist', 0, { startTime: '06:30', duration: 45, priority: 'high', businessId: 'b-1', recurrence: 'daily' }),
      task('Review supplier quotation for beans', 0, { startTime: '09:00', duration: 60, priority: 'critical', businessId: 'b-1', projectId: 'p-1' }),
      task('Write marketing case outline', 0, { startTime: '14:00', duration: 90, priority: 'high', goalId: 'g-2' }),
      task('Call Mama', 0, { startTime: '19:30', duration: 30, priority: 'medium' }),
      task('Send catering invoice', -2, { priority: 'high', businessId: 'b-1' }),
      task('Marketing group meeting', 1, { kind: 'event', startTime: '18:00', duration: 60, goalId: 'g-2' }),
      task('Shoot photos of new pastry line', 2, { startTime: '10:00', projectId: 'p-2', businessId: 'b-1', stage: 'doing', assignee: 'Bea' }),
      task('Draft loyalty card rules', 3, { projectId: 'p-2', businessId: 'b-1', assignee: 'Jamee' }),
      task('Compare two branch locations', 5, { projectId: 'p-1', businessId: 'b-1', priority: 'high', stage: 'doing' }),
      task('Submit finance problem set', 6, { priority: 'high', goalId: 'g-2' }),
      task('Pay business tax', 11, { priority: 'critical', businessId: 'b-1' }),
      task('Print new menu boards', -3, { ...done, projectId: 'p-2', businessId: 'b-1' }),
      task('Interview barista applicants', -1, { ...done, projectId: 'p-1', businessId: 'b-1' }),
      ...pastWork(['Weekly stock count', 'Read assigned chapters', 'Post café updates', 'Reconcile cash box', 'Plan next week'], 2),
    ];
    return {
      ...base, ...common, openingCash: 46000, tasks,
      goals: [
        goal({ id: 'g-1', title: 'Open a second café branch', description: 'A smaller kiosk near the university, profitable within six months of opening.', category: 'Business', target: 210, priority: 'critical', progress: 38, started: 110, idle: 3, milestones: [['Validate three locations', true, -30], ['Sign a lease', false, 45], ['Hire opening team', false, 120], ['Opening day', false, 205]], steps: [['Build a cost model', true], ['Meet the building administrator', true], ['Request fit-out quotations', false]] }),
        goal({ id: 'g-2', title: 'Finish the MBA with honors', description: 'Complete the last two terms with a grade average above 1.5.', category: 'Education', target: 300, priority: 'high', progress: 64, started: 118, idle: 2, milestones: [['Pass comprehensive exams', true, -60], ['Submit capstone proposal', false, 40], ['Defend capstone', false, 260]], steps: [['Choose capstone adviser', true], ['Draft problem statement', false]] }),
        goal({ id: 'g-3', title: 'Build a six-month emergency fund', description: 'Enough to cover rent, food and tuition without café income.', category: 'Financial', target: 240, priority: 'high', progress: 45, started: 118, idle: 8, milestones: [['One month saved', true], ['Three months saved', false], ['Six months saved', false]], steps: [['Automate monthly transfer', true]] }),
        goal({ id: 'g-4', title: 'Run a 10K', description: 'Finish under 70 minutes.', category: 'Health', target: 70, priority: 'medium', progress: 25, started: 90, idle: 26, milestones: [['Run 5K without stopping', true], ['Run 8K', false]], steps: [['Buy running shoes', true], ['Join a weekend group', false]] }),
        goal({ id: 'g-5', title: 'Monthly trip with the family', description: 'One full day together, no phones.', category: 'Family', target: 150, priority: 'medium', progress: 50, started: 100, idle: 6, milestones: [['Plan the first three trips', true]], steps: [['Agree on dates', false]] }),
      ],
      habits: [
        habit('Wake up at 5:30', 'Discipline', all, '05:30', 0.84, 'The quiet hour is when I plan.'),
        habit('Study for 45 minutes', 'Learning', wk, '20:00', 0.78, 'Small sessions beat weekend cramming.'),
        habit('Record café sales', 'Finance', all, '21:00', 0.9, 'What gets counted gets managed.'),
        habit('Exercise', 'Health', [1, 3, 5, 6], '17:00', 0.6, 'Energy for long café days.'),
        habit('Daily reflection', 'Personal growth', all, '21:45', 0.7, 'Close the day on purpose.'),
      ],
      businesses: [{
        id: 'b-1', name: 'Kanto Café', industry: 'Food and beverage', description: 'Neighborhood café serving local beans and fresh pastries.', status: 'operating', founded: '2023-03-11', contact: 'hello@kantocafe.example',
        goals: list([['Reach 120 cups a day', true], ['Launch loyalty card', false, 30], ['Open second branch', false, 205]]), notes: 'Foot traffic peaks 7 to 9 AM. Pastry sells out by noon on Fridays.',
        documents: [{ id: 'd-1', name: 'Business permit', kind: 'Permit', link: 'Filing cabinet, folder A', date: d(-90) }],
        team: [{ id: 'm-1', name: 'Bea', role: 'Shift lead' }, { id: 'm-2', name: 'Marco', role: 'Barista' }],
        results: Array.from({ length: 6 }, (_, i) => ({ id: id('r'), month: shiftMonth(monthKey(T), i - 6), revenue: 182000 + i * 9500 + Math.round(between(-9, 9)) * 1000, costs: 131000 + i * 4200 + Math.round(between(-6, 6)) * 1000 })),
        createdAt: d(-120),
      }],
      projects: [
        project({ id: 'p-1', name: 'University kiosk', description: 'Site search, lease and fit-out for the second branch.', category: 'Expansion', businessId: 'b-1', budget: 480000, status: 'active', priority: 'critical', start: -40, end: 130, spend: [['Site survey', 8500, -28], ['Design deposit', 35000, -9]], milestones: [['Shortlist locations', true, -20], ['Sign lease', false, 45], ['Finish fit-out', false, 115]] }),
        project({ id: 'p-2', name: 'Loyalty card launch', description: 'Paper card first, then a simple digital version.', category: 'Marketing', businessId: 'b-1', budget: 25000, status: 'active', priority: 'high', start: -21, end: 24, spend: [['Card printing', 6200, -5]], milestones: [['Design approved', true, -8], ['Staff trained', false, 14]] }),
      ],
      obligations: [
        { id: 'ob-1', kind: 'payable', party: 'Equipment supplier', total: 148000, openingPaid: 42000, dueDate: d(9), notes: 'Espresso machine, monthly instalments.' },
        { id: 'ob-2', kind: 'receivable', party: 'Office catering client', total: 18500, openingPaid: 0, dueDate: d(5), notes: '' },
      ],
      savingsGoals: [{ id: 'sg-1', name: 'Emergency fund', target: 240000, opening: 52000, targetDate: d(240) }, { id: 'sg-2', name: 'Second branch fund', target: 200000, opening: 60000, targetDate: d(120) }],
      assets: [{ id: 'as-1', name: 'Café equipment', kind: 'asset', value: 265000 }, { id: 'as-2', name: 'Motorcycle', kind: 'asset', value: 58000 }],
      budgets: [['Housing', 17000], ['Food', 15000], ['Transport', 4500], ['Utilities', 6000], ['Family', 6000], ['Education', 9500], ['Business', 10000], ['Leisure', 3000], ['Shopping', 2500]].map(([category, limit]) => ({ id: id('bg'), category: category as string, limit: limit as number })),
      notes: [
        note('Kiosk menu, first draft', 'Business ideas', ['café', 'branch'], 'Keep it to eight drinks and four pastries.\n\nA short menu means faster queues between classes and less waste.', 2, true),
        note('Lessons from the slow month', 'Important lessons', ['cash flow'], 'Sales dropped after the holidays and I had already ordered for a busy month. Order to the forecast, not to hope.', 20),
        note('Operations class: queueing', 'Research notes', ['mba'], 'Average wait falls sharply when the order and pickup points are separate. Test this at the counter.', 9),
        note('Meeting with building admin', 'Meeting notes', ['branch', 'lease'], 'Two units open in the next quarter. Ask about grease trap and signage rules.', 5),
      ],
      routines: [{ id: 'rt-1', name: 'Closing the day', time: '21:30', steps: list([['Prepare clothes', false], ['Write three wins', false], ['Phone away', false]]), log: {} }],
      reviews: [{ id: 'rv-1', type: 'weekly', period: lastWeek, rating: 4, updatedAt: d(-2), answers: { accomplished: 'Finished the menu boards and interviewed three barista applicants.', progressed: 'The second branch moved forward: two locations are now on the shortlist.', remains: 'The catering invoice still needs to go out.', problems: 'Study time kept losing to closing shifts.', improve: 'Protect two weeknights for school.', priorities: 'Supplier quotation, case outline, and lease questions.' } }],
      visionStatements: { 1: 'Two cafés that run well without me on the floor every day, and a finished degree.', 3: 'A small group of cafés known for training great people.', 5: 'Own the building of our first branch and take a full month off each year with family.' },
      visionItems: [
        ['Open the second branch', 'Business', 1, 205], ['Graduate from the MBA program', 'Career', 1, 300], ['Emergency fund complete', 'Financial', 1, 240],
        ['Fourth branch and a central kitchen', 'Business', 3, 900], ['Family home down payment', 'Family', 3, 1000], ['Buy the first branch building', 'Financial', 5, 1700],
      ].map(([title, area, horizon, at]) => ({ id: id('v'), title: title as string, description: '', area: area as string, horizon: horizon as Horizon, date: d(at as number), done: false })),
    };
  }

  const tasks: Task[] = [
    task('Plan the day and review priorities', 0, { startTime: '06:00', duration: 30, priority: 'high', recurrence: 'daily', ...done }),
    task('Finalize Northgate Clinic network proposal', 0, { startTime: '08:30', duration: 120, priority: 'critical', projectId: 'p-1', businessId: 'b-1', goalId: 'g-1', stage: 'doing' }),
    task('Site visit: warehouse CCTV layout', 0, { kind: 'event', startTime: '11:00', duration: 90, priority: 'high', projectId: 'p-2', businessId: 'b-1' }),
    task('Approve power tools reorder list', 0, { startTime: '14:00', duration: 45, priority: 'high', businessId: 'b-2', projectId: 'p-3' }),
    task('Study: network security module 6', 0, { startTime: '16:00', duration: 60, priority: 'medium', goalId: 'g-4' }),
    task('Dinner with the family', 0, { kind: 'event', startTime: '18:30', duration: 90, goalId: 'g-3' }),
    task('Log expenses and update cash position', 0, { startTime: '20:30', duration: 30, priority: 'medium', recurrence: 'daily' }),
    task('Follow up Northgate Clinic balance', -2, { priority: 'critical', businessId: 'b-1' }),
    task('Renew business permit documents', -5, { priority: 'high', businessId: 'b-2' }),
    task('Order rack cabinets and patch panels', 1, { startTime: '09:00', priority: 'high', projectId: 'p-1', businessId: 'b-1', assignee: 'Jun' }),
    task('Record product demo for cordless drill line', 1, { startTime: '15:00', duration: 90, projectId: 'p-4', businessId: 'b-2', assignee: 'Lea' }),
    task('Weekly team huddle', weekday(T) === 1 ? 7 : 7 - ((weekday(T) + 6) % 7), { kind: 'event', startTime: '08:00', duration: 45, recurrence: 'weekly', businessId: 'b-1' }),
    task('Configure warehouse camera NVR', 2, { startTime: '10:00', duration: 180, projectId: 'p-2', businessId: 'b-1', assignee: 'Jun', stage: 'doing' }),
    task('Write product descriptions, batch 2', 3, { projectId: 'p-4', businessId: 'b-2', assignee: 'Lea', stage: 'review' }),
    task('Test point-of-sale stock sync', 4, { startTime: '13:00', duration: 120, projectId: 'p-3', businessId: 'b-2', priority: 'high' }),
    task('Review monthly budget', 5, { startTime: '19:00', recurrence: 'monthly', goalId: 'g-2' }),
    task('Draft referral message for clients', 6, { priority: 'low', goalId: 'g-1' }),
    task('Van loan instalment', 9, { priority: 'critical', recurrence: 'monthly' }),
    task('Certification mock exam', 12, { startTime: '09:00', duration: 180, priority: 'high', goalId: 'g-4' }),
    task('Barcode label all shelves', 8, { projectId: 'p-3', businessId: 'b-2', assignee: 'Rico' }),
    task('Survey clinic cabling routes', -6, { ...done, projectId: 'p-1', businessId: 'b-1', assignee: 'Jun' }),
    task('Get supplier prices for switches', -3, { ...done, projectId: 'p-1', businessId: 'b-1' }),
    task('Mount cameras in loading bay', -1, { ...done, projectId: 'p-2', businessId: 'b-1', assignee: 'Jun' }),
    task('Set up online shop theme', -4, { ...done, projectId: 'p-4', businessId: 'b-2', assignee: 'Lea' }),
    task('Import product catalog', -2, { ...done, projectId: 'p-3', businessId: 'b-2', assignee: 'Rico' }),
    ...pastWork(['Client follow-ups', 'Stock and reorder check', 'Study session', 'Weekly cash review', 'Team one-on-one', 'Supplier calls', 'Plan next week'], 1),
  ];

  return {
    ...base, ...common, openingCash: 84000, tasks,
    goals: [
      goal({ id: 'g-1', title: 'Grow MARPEL Tech to 12 service contracts', description: 'Recurring maintenance contracts give the business a stable base before hiring a second field team.', category: 'Business', target: 175, priority: 'critical', progress: 58, started: 118, idle: 1, milestones: [['First 3 contracts signed', true, -70], ['7 contracts signed', true, -12], ['10 contracts signed', false, 80], ['12 contracts signed', false, 170]], steps: [['Create a standard proposal', true], ['List 30 target companies', true], ['Ask five clients for referrals', false], ['Publish case study', false]] }),
      goal({ id: 'g-2', title: 'Build a ₱1.2M reserve fund', description: 'Six months of family and business costs, kept separate from operating cash.', category: 'Financial', target: 330, priority: 'high', progress: 46, started: 118, idle: 5, milestones: [['₱300K saved', true], ['₱600K saved', false, 90], ['₱1.2M saved', false, 330]], steps: [['Open a separate account', true], ['Automate monthly transfer', true], ['Cut two unused subscriptions', false]] }),
      goal({ id: 'g-3', title: 'Be fully present with family every weekend', description: 'No client calls on Sundays, and one planned activity each week.', category: 'Family', target: 120, priority: 'high', progress: 70, started: 100, idle: 4, milestones: [['Four phone-free Sundays', true], ['Plan the year-end trip', false, 60]], steps: [['Tell clients about Sunday hours', true], ['Share the family calendar', false]] }),
      goal({ id: 'g-4', title: 'Pass the network security certification', description: 'Strengthens credibility for clinic and enterprise work.', category: 'Education', target: 48, priority: 'high', progress: 40, started: 96, idle: 17, milestones: [['Finish modules 1 to 5', true], ['Finish modules 6 to 10', false, 20], ['Pass a mock exam', false, 12]], steps: [['Buy the study guide', true], ['Book the exam date', false], ['Set up a practice lab', false]] }),
      goal({ id: 'g-5', title: 'Lose 8 kg and hold it', description: 'Strength training three times a week and better sleep.', category: 'Health', target: 100, priority: 'medium', progress: 35, started: 85, idle: 21, milestones: [['First 3 kg', true], ['5 kg', false], ['8 kg', false]], steps: [['Meal plan for weekdays', false], ['Find a training partner', true]] }),
      goal({ id: 'g-6', title: 'Open the All Power Tools showroom', description: 'A small walk-in space where contractors can try tools before buying.', category: 'Business', target: 260, priority: 'medium', progress: 15, started: 40, idle: 9, milestones: [['Location shortlist', false, 50], ['Lease signed', false, 120], ['Opening', false, 255]], steps: [['Estimate fit-out cost', true], ['Visit three spaces', false]] }),
      goal({ id: 'g-7', title: 'Read 12 books this year', description: 'One a month: business, biography, or faith.', category: 'Spiritual and personal development', target: 150, priority: 'low', progress: 67, started: 118, idle: 6, milestones: [['6 books', true], ['12 books', false]], steps: [['Keep a book by the bed', true]] }),
      goal({ id: 'g-8', title: 'Document every repeat process', description: 'Written guides for quotations, installs and stock counts.', category: 'Career', target: -8, priority: 'medium', progress: 100, status: 'completed', started: 112, idle: 11, milestones: [['Quotation guide', true], ['Install guide', true], ['Stock count guide', true]], steps: [['Review with the team', true]] }),
    ],
    habits: [
      habit('Wake up at 5:00', 'Discipline', all, '05:00', 0.9, 'Win the first hour.'),
      habit('Exercise', 'Health', [1, 3, 5, 6], '05:30', 0.66, 'Energy is a business asset.'),
      habit('Read 20 pages', 'Learning', all, '21:00', 0.8, 'Twelve books a year.'),
      habit('Study for certification', 'Learning', wk, '16:00', 0.62, 'Forty-five focused minutes.'),
      habit('Business planning', 'Business', wk, '07:00', 0.86, 'Work on the business before working in it.'),
      habit('Record every expense', 'Finance', all, '20:30', 0.88, 'No surprises at month end.'),
      habit('Daily reflection', 'Personal growth', all, '21:30', 0.74, 'What went well, what did I learn.'),
    ],
    businesses: [
      {
        id: 'b-1', name: 'MARPEL Tech & Network Solutions', industry: 'IT services', description: 'Structured cabling, CCTV, wireless networks and maintenance contracts for clinics, warehouses and offices.', status: 'operating', founded: '2021-06-01', contact: 'tech@marpel.example',
        goals: list([['Sign 12 maintenance contracts', false, 170], ['Hire a second field team', false, 210], ['Standardize proposals', true]]), notes: 'Clinics renew when response time is under four hours. Make that the promise.',
        documents: [{ id: 'd-1', name: 'Service agreement template', kind: 'Contract', link: 'Office drive, Contracts', date: d(-60) }, { id: 'd-2', name: 'Northgate Clinic proposal', kind: 'Proposal', link: 'Office drive, Proposals', date: d(-3) }],
        team: [{ id: 'm-1', name: 'Jun', role: 'Lead technician' }, { id: 'm-2', name: 'Carla', role: 'Accounts and admin' }],
        results: Array.from({ length: 6 }, (_, i) => ({ id: id('r'), month: shiftMonth(monthKey(T), i - 6), revenue: 286000 + i * 21000 + Math.round(between(-18, 18)) * 1000, costs: 192000 + i * 9000 + Math.round(between(-9, 9)) * 1000 })),
        createdAt: d(-200),
      },
      {
        id: 'b-2', name: 'All Power Tools', industry: 'Retail', description: 'Power tools, parts and accessories for contractors and home workshops, sold online and by delivery.', status: 'operating', founded: '2022-11-15', contact: 'sales@allpowertools.example',
        goals: list([['Launch the online shop', false, 28], ['Cut dead stock by 30%', false, 90], ['Open a showroom', false, 255]]), notes: 'Cordless drills and grinders carry the month. Accessories have the best margin.',
        documents: [{ id: 'd-3', name: 'Distributor agreement', kind: 'Contract', link: 'Office drive, Suppliers', date: d(-140) }],
        team: [{ id: 'm-3', name: 'Lea', role: 'Online sales' }, { id: 'm-4', name: 'Rico', role: 'Warehouse' }],
        results: Array.from({ length: 6 }, (_, i) => ({ id: id('r'), month: shiftMonth(monthKey(T), i - 6), revenue: 214000 + i * 11000 + Math.round(between(-16, 16)) * 1000, costs: 168000 + i * 6500 + Math.round(between(-8, 8)) * 1000 })),
        createdAt: d(-200),
      },
      {
        id: 'b-3', name: 'Rental equipment service', industry: 'Equipment rental', description: 'Idea stage: daily rental of heavy tools for small contractors, using All Power Tools stock.', status: 'planning', founded: '', contact: '',
        goals: list([['Interview ten contractors', false, 40], ['Price a pilot set of tools', false, 60]]), notes: '', documents: [], team: [], results: [], createdAt: d(-12),
      },
    ],
    projects: [
      project({ id: 'p-1', name: 'Northgate Clinic network', description: 'Cabling, switches and wireless for a two-floor clinic, with a maintenance contract after handover.', category: 'Client work', businessId: 'b-1', budget: 320000, status: 'active', priority: 'critical', start: -24, end: 26, spend: [['Switches and access points', 118000, -8], ['Cabling materials', 46500, -6], ['Permits', 5200, -15]], milestones: [['Site survey', true, -18], ['Proposal approved', false, 2], ['Installation complete', false, 18], ['Handover', false, 26]] }),
      project({ id: 'p-2', name: 'Warehouse CCTV upgrade', description: 'Sixteen cameras, new recorder and remote viewing.', category: 'Client work', businessId: 'b-1', budget: 145000, status: 'active', priority: 'high', start: -30, end: 7, spend: [['Cameras and recorder', 98000, -20], ['Lift rental', 21000, -5], ['Extra conduit', 31500, -2]], milestones: [['Cameras delivered', true, -18], ['Cameras mounted', true, -1], ['Remote viewing tested', false, 6]] }),
      project({ id: 'p-3', name: 'Inventory system rollout', description: 'Barcodes, stock counts and point-of-sale sync for All Power Tools.', category: 'Operations', businessId: 'b-2', budget: 90000, status: 'active', priority: 'high', start: -45, end: 40, spend: [['Barcode scanners', 18500, -30], ['Software, annual', 24000, -28]], milestones: [['Catalog imported', true, -2], ['Shelves labeled', false, 8], ['First full stock count', false, 32]] }),
      project({ id: 'p-4', name: 'Online shop launch', description: 'Storefront, photos and first 150 products.', category: 'Marketing', businessId: 'b-2', budget: 75000, status: 'active', priority: 'medium', start: -20, end: 28, spend: [['Product photography', 15000, -10], ['Theme and setup', 9800, -12]], milestones: [['Theme ready', true, -4], ['150 products live', false, 16], ['Launch promo', false, 28]] }),
      project({ id: 'p-5', name: 'Showroom feasibility', description: 'Rent, fit-out and break-even study for a walk-in space.', category: 'Expansion', businessId: 'b-2', budget: 30000, status: 'planned', priority: 'low', start: 20, end: 75, spend: [], milestones: [['Shortlist three spaces', false, 45]] }),
      project({ id: 'p-6', name: 'Process handbook', description: 'Written guides for quotations, installs and stock counts.', category: 'Internal', businessId: 'b-1', budget: 12000, status: 'completed', priority: 'medium', start: -110, end: -10, progress: 100, spend: [['Editor', 9500, -25]], milestones: [['Guides published', true, -11]] }),
    ],
    obligations: [
      { id: 'ob-1', kind: 'payable', party: 'Metro Auto Finance', total: 594000, openingPaid: 198000, dueDate: d(9), notes: 'Service van, monthly instalments.' },
      { id: 'ob-2', kind: 'receivable', party: 'Northgate Clinic', total: 120000, openingPaid: 0, dueDate: d(-2), notes: 'Down payment balance.' },
      { id: 'ob-3', kind: 'receivable', party: 'Harbor Logistics', total: 48500, openingPaid: 0, dueDate: d(14), notes: 'Maintenance, last quarter.' },
      { id: 'ob-4', kind: 'payable', party: 'Tool distributor', total: 86000, openingPaid: 40000, dueDate: d(21), notes: '45-day terms.' },
    ],
    savingsGoals: [
      { id: 'sg-1', name: 'Reserve fund', target: 1200000, opening: 380000, targetDate: d(330) },
      { id: 'sg-2', name: 'Showroom fund', target: 400000, opening: 45000, targetDate: d(250) },
    ],
    assets: [
      { id: 'as-1', name: 'Service van', kind: 'asset', value: 720000 }, { id: 'as-2', name: 'Tools and test equipment', kind: 'asset', value: 210000 },
      { id: 'as-3', name: 'Credit card balance', kind: 'liability', value: 28400 },
    ],
    budgets: [['Housing', 26000], ['Food', 24000], ['Transport', 10000], ['Utilities', 9500], ['Family', 15000], ['Business', 22000], ['Leisure', 6000], ['Health', 7000], ['Shopping', 4000]].map(([category, limit]) => ({ id: id('bg'), category: category as string, limit: limit as number })),
    notes: [
      note('Promise a four-hour response', 'Business ideas', ['marpel tech', 'contracts'], 'Every clinic we lost said the same thing about their last provider: slow to answer.\n\nOffer a four-hour response in the maintenance contract, and price it in. Track it publicly on the monthly report.', 1, true),
      note('Rent heavy tools by the day', 'Business ideas', ['rental', 'all power tools'], 'Small contractors buy cheap tools because renting is a hassle.\n\nPilot with five items: demolition hammer, tile cutter, generator, laser level, concrete vibrator.', 6, true),
      note('Never quote without a site visit', 'Important lessons', ['pricing'], 'The warehouse job went over budget because of conduit we did not see. A one-hour visit would have saved it.', 2),
      note('Northgate Clinic kickoff', 'Meeting notes', ['northgate', 'network'], 'Two floors, 38 drops, one server room. They want installation after 6 PM only.\n\nDecision maker: operations manager. Send the proposal with a floor plan.', 4),
      note('Network segmentation checklist', 'Research notes', ['security', 'certification'], 'Separate guest, clinical and payment traffic. Default deny between segments. Log every exception.', 17),
      note('Deep Work', 'Book summaries', ['focus'], 'Schedule focus like a client meeting. Shallow work expands to fill whatever is left.\n\nMy rule: first work block of the day is never email.', 25),
      note('Family trip ideas', 'Personal notes', ['family'], 'A beach that is under four hours away. Two nights, not one. No laptop.', 13),
      note('Smart home packages', 'Future ideas', ['marpel tech'], 'Bundle locks, cameras and Wi-Fi for new townhouses. Partner with one developer first.', 30),
      note('Permit renewal requirements', 'Important references', ['compliance'], 'Barangay clearance, lease contract, previous permit, financial statement. Start in the first week of the year.', 8),
      note('CCTV cable run notes', 'Project notes', ['warehouse'], 'Camera 7 and 8 need a longer run around the crane rail. Use outdoor-rated cable near the bay doors.', 2),
    ],
    routines: [
      { id: 'rt-1', name: 'Morning launch', time: '05:00', steps: list([['Water and stretch', false], ['Prayer or quiet time', false], ['Train or walk', false], ['Plan the day', false]]), log: {} },
      { id: 'rt-2', name: 'Evening close', time: '21:00', steps: list([['Log expenses', false], ['Set out tomorrow’s three', false], ['Read 20 pages', false]]), log: {} },
    ],
    reviews: [
      { id: 'rv-1', type: 'weekly', period: lastWeek, rating: 4, updatedAt: d(-2), answers: { accomplished: 'Mounted all cameras at the warehouse and imported the full product catalog.', progressed: 'Service contracts moved to seven signed. The reserve fund had its monthly transfer.', remains: 'The Northgate balance and the permit renewal are still open.', problems: 'The warehouse job went over budget on conduit.', improve: 'Visit every site before quoting.', priorities: 'Northgate proposal, stock sync test, and two study sessions.' } },
      { id: 'rv-2', type: 'weekly', period: prevWeek, rating: 3, updatedAt: d(-9), answers: { accomplished: 'Finished the process handbook with the team.', progressed: 'Family weekends: four Sundays in a row with no client calls.', remains: 'Certification modules.', problems: 'Too many small interruptions in the afternoon.', improve: 'Batch calls between 1 and 2 PM.', priorities: 'Clinic site survey and online shop theme.' } },
      { id: 'rv-3', type: 'monthly', period: lastMonth, rating: 4, updatedAt: monthEnd(lastMonth), answers: { accomplishments: 'Completed the process handbook. Signed two new maintenance contracts.', lessons: 'Written guides cut my follow-up calls in half.', nextGoals: 'Launch the online shop and book the certification exam.' } },
    ],
    visionStatements: {
      1: 'Two businesses with written processes and leaders I trust, a full reserve fund, and Sundays that belong to family.',
      3: 'MARPEL Tech is the first call for clinics and warehouses in the metro. All Power Tools has a showroom that pays for itself.',
      5: 'A group of companies that grows without needing me every day, a debt-free home, and the freedom to choose my work.',
    },
    visionItems: ([
      ['Launch the online shop', 'Business', 1, 28], ['Security certification', 'Career', 1, 48], ['12 service contracts', 'Business', 1, 170], ['Reserve fund complete', 'Financial', 1, 330],
      ['Open the showroom', 'Business', 1, 255], ['Second field team', 'Business', 3, 520], ['Family home purchase', 'Family', 3, 960], ['Net worth of ₱8M', 'Financial', 3, 1040],
      ['Month-long family trip', 'Lifestyle', 5, 1500], ['Group of three companies', 'Business', 5, 1650], ['Mentor ten young founders', 'Personal', 5, 1790],
    ] as [string, string, Horizon, number][]).map(([title, area, horizon, at]) => ({ id: id('v'), title, description: '', area, horizon, date: d(at), done: false }))
      .concat([{ id: id('v'), title: 'Process handbook finished', description: 'Written guides for every repeat process.', area: 'Business', horizon: 1, date: d(-11), done: true }]),
  };
};
