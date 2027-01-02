/** Every create/edit form in the app. Screens call these; the shared dialog renders them. */
import type {
  Asset, Bill, Book, Budget, Business, Collection, Goal, Habit, Note, Obligation, Order, Project, RecordOf, SavingsGoal, Stage, Task, Transaction, VisionItem, Wish, WishCategory, Workspace,
} from '@/types';
import {
  EXPENSE_CATEGORIES, GOAL_CATEGORIES, GOAL_STATUSES, HABIT_AREAS, INCOME_CATEGORIES, NOTE_CATEGORIES, ORDER_CATEGORIES, ORDER_STATUSES, PRIORITIES, PROJECT_CATEGORIES,
  PROJECT_STATUSES, RECURRENCES, SHOP_APPS, SHOPPING, STAGES, TX_TYPES, VISION_AREAS,
} from '@/data/options';
import { BOOK_STATUSES, GENRES, moveBook } from '@/lib/books';
import { buy, categoriesOf, categoryOf, pictureOf, savings, unbuy, webLink, WISH_PRIORITIES, WISH_STATUSES } from '@/lib/wishes';
import { addDays, fmtDate, fmtDay, fmtMonth, monthKey, shiftMonth, today } from '@/lib/dates';
import { checklistProgress, withProgress } from '@/lib/metrics';
import { setStage } from '@/lib/tasks';
import { billMonth, keepPast, outstanding, savedFor, withOrder, withWish, type BillMonth } from '@/lib/finance';
import { CURRENCIES, money, uid } from '@/lib/util';
import { store } from '@/state/store';
import { askConfirm, openForm, toast, useUi, type Field, type Values } from '@/state/ui';

const ws = () => store().ws as Workspace;
const o = (xs: readonly string[]) => xs.map((x) => ({ value: x, label: x }));
const none = (label: string, xs: { id: string; name?: string; title?: string }[]) =>
  [{ value: '', label }, ...xs.map((x) => ({ value: x.id, label: x.name ?? x.title ?? '' }))];
const known = (id: string, xs: { id: string }[]) => (xs.some((x) => x.id === id) ? id : '');

export const removeRecord = async (col: Collection, id: string, name: string, warn = '') => {
  if (!(await askConfirm(`Delete “${name}”?`, warn || 'You can undo this for a few seconds afterwards.'))) return false;
  const list = ws()[col] as { id: string }[];
  const i = list.findIndex((x) => x.id === id), rec = list[i];
  if (!rec) return false;
  store().remove(col, id);
  useUi.setState({ form: null });
  toast(`Deleted “${name}”`, () => store().patch((w) => {
    const next = [...(w[col] as { id: string }[])];
    next.splice(Math.min(i, next.length), 0, rec);
    return { [col]: next };
  }));
  return true;
};
const put = <K extends Collection>(col: K, rec: RecordOf<K>, text: string) => { store().upsert(col, rec); toast(text); };
type Opts<T> = { rec?: T; preset?: Partial<T> };
const remover = (col: Collection, rec: { id: string } | undefined, name: string) => (rec ? () => removeRecord(col, rec.id, name) : undefined);

/* ---------- tasks ---------- */
export const moveTask = (id: string, stage: Stage) => {
  const before = ws().tasks, t = before.find((x) => x.id === id);
  if (!t || t.stage === stage) return;
  store().patch((w) => ({ tasks: setStage(w.tasks, id, stage) }));
  const next = ws().tasks.find((x) => !before.some((b) => b.id === x.id));
  if (stage === 'done') toast(next ? `Done. Next one is set for ${fmtDay(next.dueDate)}.` : 'Task completed');
};
export const toggleTask = (t: Task) => moveTask(t.id, t.stage === 'done' ? 'todo' : 'done');

export const editTask = ({ rec, preset }: Opts<Task> = {}) => {
  const w = ws(), kind = rec?.kind ?? preset?.kind ?? 'task';
  const base: Task = { id: uid(), kind, title: '', notes: '', priority: 'medium', dueDate: today(), startTime: '', duration: 60, recurrence: 'none', reminder: true, stage: 'todo', goalId: '', projectId: '', businessId: '', assignee: '', createdAt: today(), ...preset, ...rec };
  base.goalId = known(base.goalId, w.goals); base.projectId = known(base.projectId, w.projects); base.businessId = known(base.businessId, w.businesses);
  const noun = kind === 'event' ? 'event' : 'task';
  openForm({
    title: rec ? `Edit ${noun}` : `New ${noun}`, submit: rec ? 'Save changes' : `Add ${noun}`, values: base, onDelete: remover('tasks', rec, base.title),
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true, placeholder: kind === 'event' ? 'Client meeting' : 'What needs to be done?' },
      { name: 'dueDate', label: kind === 'event' ? 'Date' : 'Due date', type: 'date', half: true, required: true },
      { name: 'priority', label: 'Priority', type: 'select', options: PRIORITIES, half: true },
      { name: 'startTime', label: 'Start time', type: 'time', half: true, help: 'Set a time to block it on your day.' },
      { name: 'duration', label: 'Length in minutes', type: 'number', min: 5, max: 1440, half: true, show: (v) => !!v.startTime },
      { name: 'recurrence', label: 'Repeats', type: 'select', options: RECURRENCES, half: true },
      { name: 'stage', label: 'Status', type: 'select', options: STAGES, half: true },
      { name: 'goalId', label: 'Goal', type: 'select', options: none('No goal', w.goals), half: true },
      { name: 'projectId', label: 'Project', type: 'select', options: none('No project', w.projects), half: true },
      { name: 'businessId', label: 'Business', type: 'select', options: none('No business', w.businesses), half: true, show: (v) => !v.projectId },
      { name: 'assignee', label: 'Assigned to', type: 'text', half: true, placeholder: 'You' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
      { name: 'reminder', label: 'Remind me when it is close', type: 'toggle' },
    ],
    onSubmit: (v) => {
      const project = w.projects.find((p) => p.id === v.projectId);
      const stage = v.stage as Stage, prev = rec?.stage ?? 'todo';
      const t = { ...base, ...v, duration: v.duration || 60, businessId: project ? project.businessId : v.businessId, stage: prev } as Task;
      store().patch((x) => {
        const list = x.tasks.some((y) => y.id === t.id) ? x.tasks.map((y) => (y.id === t.id ? t : y)) : [...x.tasks, t];
        return { tasks: setStage(list, t.id, stage) };
      });
      toast(rec ? 'Changes saved' : `${kind === 'event' ? 'Event' : 'Task'} added`);
    },
  });
};

/* ---------- goals ---------- */
export const editGoal = ({ rec, preset }: Opts<Goal> = {}) => {
  const base: Goal = { id: uid(), title: '', description: '', category: 'Personal', targetDate: addDays(today(), 90), priority: 'medium', progress: 0, autoProgress: false, milestones: [], steps: [], status: 'not-started', notes: '', history: [], createdAt: today(), updatedAt: today(), ...preset, ...rec };
  openForm({
    title: rec ? 'Edit goal' : 'New goal', submit: rec ? 'Save changes' : 'Add goal', values: base, onDelete: remover('goals', rec, base.title),
    fields: [
      { name: 'title', label: 'Goal title', type: 'text', required: true, placeholder: 'What do you want to achieve?' },
      { name: 'description', label: 'Description', type: 'textarea', placeholder: 'Why it matters, and what done looks like' },
      { name: 'category', label: 'Category', type: 'select', options: o(GOAL_CATEGORIES), half: true },
      { name: 'targetDate', label: 'Target date', type: 'date', required: true, half: true },
      { name: 'priority', label: 'Priority', type: 'select', options: PRIORITIES, half: true },
      { name: 'status', label: 'Status', type: 'select', options: GOAL_STATUSES, half: true },
      { name: 'autoProgress', label: 'Calculate progress from milestones and action steps', type: 'toggle' },
      { name: 'progress', label: 'Progress', type: 'range', show: (v) => !v.autoProgress },
      { name: 'milestones', label: 'Milestones', type: 'checklist', dated: true },
      { name: 'steps', label: 'Action steps', type: 'checklist' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    onSubmit: (v) => {
      let g = { ...base, ...v, updatedAt: today() } as Goal;
      if (!rec) g.history = [{ date: today(), progress: 0, note: 'Goal created' }];
      let p = g.autoProgress ? checklistProgress(g) : g.progress;
      if (v.status === 'completed' && base.status !== 'completed') p = 100;
      else if (base.status === 'completed' && v.status !== 'completed' && p === 100) p = 90;
      if (p !== (rec?.progress ?? 0)) {
        const chosen = v.status as Goal['status'];
        g = withProgress({ ...g, status: chosen }, p, 'Progress updated');
      } else if (rec) g.history = [...g.history, { date: today(), progress: p, note: 'Details edited' }];
      put('goals', g, rec ? 'Goal saved' : 'Goal added');
    },
  });
};
export const saveGoalProgress = (g: Goal, p: number, note = 'Progress updated') => {
  store().upsert('goals', withProgress(g, p, note));
  if (p >= 100) toast('Goal completed. Well done.');
};
export const tickGoalItem = (g: Goal, list: 'milestones' | 'steps', id: string) => {
  const item = g[list].find((x) => x.id === id)!;
  const next = { ...g, [list]: g[list].map((x) => (x.id === id ? { ...x, done: !x.done } : x)) };
  store().upsert('goals', withProgress(next, g.autoProgress ? checklistProgress(next) : g.progress, `${item.done ? 'Reopened' : 'Completed'}: ${item.title}`));
};

/* ---------- habits ---------- */
export const editHabit = ({ rec }: Opts<Habit> = {}) => {
  const base: Habit = { id: uid(), name: '', area: 'Discipline', days: [0, 1, 2, 3, 4, 5, 6], reminderTime: '', why: '', log: {}, createdAt: today(), ...rec };
  openForm({
    title: rec ? 'Edit habit' : 'New habit', submit: rec ? 'Save changes' : 'Add habit', values: base, onDelete: remover('habits', rec, base.name),
    fields: [
      { name: 'name', label: 'Habit', type: 'text', required: true, placeholder: 'Read 20 pages' },
      { name: 'days', label: 'Days', type: 'days', required: true },
      { name: 'area', label: 'Area', type: 'select', options: o(HABIT_AREAS), half: true },
      { name: 'reminderTime', label: 'Reminder time', type: 'time', half: true },
      { name: 'why', label: 'Why it matters', type: 'textarea' },
    ],
    onSubmit: (v) => put('habits', { ...base, ...v } as Habit, rec ? 'Habit saved' : 'Habit added'),
  });
};
export const tickHabit = (id: string, date: string) => {
  if (date > today()) return;
  store().patch((w) => ({
    habits: w.habits.map((h) => {
      if (h.id !== id) return h;
      const log = { ...h.log };
      if (log[date]) delete log[date]; else log[date] = true;
      return { ...h, log, createdAt: date < h.createdAt ? date : h.createdAt };
    }),
  }));
};

/* ---------- business and projects ---------- */
export const editBusiness = ({ rec }: Opts<Business> = {}) => {
  const base: Business = { id: uid(), name: '', industry: '', description: '', status: 'operating', founded: '', contact: '', goals: [], notes: '', documents: [], team: [], results: [], createdAt: today(), ...rec };
  openForm({
    title: rec ? 'Edit business' : 'New business', submit: rec ? 'Save changes' : 'Add business', values: base, onDelete: remover('businesses', rec, base.name),
    fields: [
      { name: 'name', label: 'Business name', type: 'text', required: true },
      { name: 'industry', label: 'Industry', type: 'text', half: true },
      { name: 'status', label: 'Status', type: 'select', half: true, options: BUSINESS_STATUSES },
      { name: 'founded', label: 'Founded', type: 'date', half: true },
      { name: 'contact', label: 'Contact', type: 'text', half: true },
      { name: 'description', label: 'Description', type: 'textarea' },
      { name: 'goals', label: 'Business goals', type: 'checklist', dated: true },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    onSubmit: (v) => put('businesses', { ...base, ...v } as Business, rec ? 'Business saved' : 'Business added'),
  });
};
export const BUSINESS_STATUSES = [{ value: 'operating', label: 'Operating' }, { value: 'planning', label: 'Planning' }, { value: 'paused', label: 'Paused' }] as const;

export const editProject = ({ rec, preset }: Opts<Project> = {}) => {
  const w = ws();
  const base: Project = { id: uid(), name: '', description: '', category: 'Client work', businessId: '', budget: 0, expenses: [], startDate: today(), deadline: addDays(today(), 30), status: 'planned', priority: 'medium', progress: 0, autoProgress: true, milestones: [], notes: '', createdAt: today(), updatedAt: today(), ...preset, ...rec };
  base.businessId = known(base.businessId, w.businesses);
  openForm({
    title: rec ? 'Edit project' : 'New project', submit: rec ? 'Save changes' : 'Add project', values: base, onDelete: remover('projects', rec, base.name),
    fields: [
      { name: 'name', label: 'Project name', type: 'text', required: true },
      { name: 'description', label: 'Description', type: 'textarea' },
      { name: 'businessId', label: 'Business', type: 'select', options: none('Personal project', w.businesses), half: true },
      { name: 'category', label: 'Category', type: 'select', options: o(PROJECT_CATEGORIES), half: true },
      { name: 'startDate', label: 'Start date', type: 'date', required: true, half: true },
      { name: 'deadline', label: 'Deadline', type: 'date', required: true, half: true },
      { name: 'status', label: 'Status', type: 'select', options: PROJECT_STATUSES, half: true },
      { name: 'priority', label: 'Priority', type: 'select', options: PRIORITIES, half: true },
      { name: 'budget', label: 'Budget', type: 'money' },
      { name: 'autoProgress', label: 'Calculate progress from tasks and milestones', type: 'toggle' },
      { name: 'progress', label: 'Progress', type: 'range', show: (v) => !v.autoProgress },
      { name: 'milestones', label: 'Milestones', type: 'checklist', dated: true },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    onSubmit: (v) => {
      if (v.deadline < v.startDate) return 'The deadline is before the start date.';
      put('projects', { ...base, ...v, updatedAt: today() } as Project, rec ? 'Project saved' : 'Project added');
    },
  });
};
export const setProjectStatus = (p: Project, status: Project['status']) => {
  if (p.status !== status) put('projects', { ...p, status, updatedAt: today() }, `Moved to ${PROJECT_STATUSES.find((s) => s.value === status)!.label}`);
};

/** Edits one entry in a list that lives inside another record (expenses, documents, team, monthly results). */
export const editEntry = <T extends { id: string }>(p: { title: string; fields: Field[]; values: Omit<T, 'id'> & { id?: string }; list: T[]; save: (list: T[]) => void }) =>
  openForm({
    title: p.title, fields: p.fields, values: p.values, submit: 'Save',
    onSubmit: (v) => {
      const rec = { ...v, id: p.values.id ?? uid() } as unknown as T;
      p.save(p.values.id ? p.list.map((x) => (x.id === rec.id ? rec : x)) : [rec, ...p.list]);
      toast('Saved');
    },
    onDelete: p.values.id ? async () => {
      if (!(await askConfirm('Delete this entry?', 'This cannot be undone.'))) return;
      p.save(p.list.filter((x) => x.id !== p.values.id));
      useUi.setState({ form: null });
      toast('Deleted');
    } : undefined,
  });

/* ---------- finance ---------- */
export const editTx = ({ rec, preset }: Opts<Transaction> = {}) => {
  const w = ws();
  const order = rec?.orderId && w.orders.find((x) => x.id === rec.orderId);
  if (order) return editOrder({ rec: order });
  const bought = rec?.wishId && w.wishes.find((x) => x.id === rec.wishId);
  if (bought) return editWish({ rec: bought });
  const base: Transaction = { id: uid(), type: 'expense', amount: 0, category: 'Food', description: '', date: today(), obligationId: '', savingsGoalId: '', ...preset, ...rec };
  base.obligationId = known(base.obligationId, w.obligations); base.savingsGoalId = known(base.savingsGoalId, w.savingsGoals);
  const is = (...t: string[]) => (v: Values) => t.includes(v.type);
  const party = (kind: string) => w.obligations.filter((x) => x.kind === kind).map((x) => ({ id: x.id, name: x.party }));
  openForm({
    title: rec ? 'Edit transaction' : 'New transaction', submit: rec ? 'Save changes' : 'Record transaction', onDelete: remover('transactions', rec, base.description || base.category),
    values: { ...base, amount: base.amount || '', inCat: INCOME_CATEGORIES.includes(base.category) ? base.category : INCOME_CATEGORIES[0], exCat: EXPENSE_CATEGORIES.includes(base.category) ? base.category : 'Other', payId: base.type === 'debt-payment' ? base.obligationId : '', colId: base.type === 'collection' ? base.obligationId : '' },
    fields: [
      { name: 'type', label: 'Type', type: 'select', options: TX_TYPES, half: true },
      { name: 'amount', label: 'Amount', type: 'money', required: true, half: true },
      { name: 'exCat', label: 'Category', type: 'select', options: o(EXPENSE_CATEGORIES), half: true, show: is('expense') },
      { name: 'inCat', label: 'Category', type: 'select', options: o(INCOME_CATEGORIES), half: true, show: is('income') },
      { name: 'savingsGoalId', label: 'Savings goal', type: 'select', options: none('General savings', w.savingsGoals), half: true, show: is('to-savings', 'from-savings') },
      { name: 'payId', label: 'Debt', type: 'select', options: none('Not linked', party('payable')), half: true, show: is('debt-payment') },
      { name: 'colId', label: 'Receivable', type: 'select', options: none('Not linked', party('receivable')), half: true, show: is('collection') },
      { name: 'date', label: 'Date', type: 'date', required: true, half: true },
      { name: 'description', label: 'Description', type: 'text', placeholder: 'What was it for?' },
    ],
    onSubmit: ({ inCat, exCat, payId, colId, ...v }) => {
      const t = v.type, others = { ...ws(), transactions: ws().transactions.filter((x) => x.id !== base.id) };
      const owed = w.obligations.find((x) => x.id === (t === 'debt-payment' ? payId : t === 'collection' ? colId : ''));
      const pot = t === 'from-savings' && w.savingsGoals.find((x) => x.id === v.savingsGoalId);
      if (owed && v.amount > outstanding(others, owed)) return `Only ${money(outstanding(others, owed), w.currency)} is left on ${owed.party}.`;
      if (pot && v.amount > savedFor(others, pot)) return `${pot.name} only has ${money(Math.max(0, savedFor(others, pot)), w.currency)}.`;
      const category = t === 'expense' ? exCat : t === 'income' ? inCat : t.includes('savings') ? 'Savings' : t === 'collection' ? 'Collections' : 'Debt';
      put('transactions', {
        ...base, ...v, category, obligationId: t === 'debt-payment' ? payId : t === 'collection' ? colId : '', savingsGoalId: t.includes('savings') ? v.savingsGoalId : '',
        ...(t !== 'expense' && { billId: undefined, billMonth: undefined }),
      } as Transaction, rec ? 'Transaction saved' : 'Transaction recorded');
    },
  });
};
export const editObligation = ({ rec, preset }: Opts<Obligation> = {}) => {
  const base: Obligation = { id: uid(), kind: 'payable', party: '', total: 0, openingPaid: 0, dueDate: addDays(today(), 30), notes: '', ...preset, ...rec };
  openForm({
    title: rec ? 'Edit balance' : base.kind === 'payable' ? 'New debt payable' : 'New receivable', values: { ...base, total: base.total || '' }, onDelete: remover('obligations', rec, base.party),
    fields: [
      { name: 'kind', label: 'Type', type: 'select', half: true, options: [{ value: 'payable', label: 'I owe this' }, { value: 'receivable', label: 'They owe me' }] },
      { name: 'party', label: 'Person or company', type: 'text', required: true, half: true },
      { name: 'total', label: 'Total amount', type: 'money', required: true, half: true },
      { name: 'openingPaid', label: 'Already settled before today', type: 'money', half: true, help: 'Later payments are recorded as transactions.' },
      { name: 'dueDate', label: 'Next due date', type: 'date', required: true, half: true },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    onSubmit: (v) => { if (v.openingPaid > v.total) return 'The settled amount is larger than the total.'; put('obligations', { ...base, ...v } as Obligation, 'Balance saved'); },
  });
};
export const editSavingsGoal = ({ rec }: Opts<SavingsGoal> = {}) => {
  const base: SavingsGoal = { id: uid(), name: '', target: 0, opening: 0, targetDate: addDays(today(), 365), ...rec };
  openForm({
    title: rec ? 'Edit savings goal' : 'New savings goal', values: { ...base, target: base.target || '' }, onDelete: remover('savingsGoals', rec, base.name),
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true },
      { name: 'target', label: 'Target amount', type: 'money', required: true, half: true },
      { name: 'opening', label: 'Starting balance', type: 'money', half: true, help: 'What was saved before you began recording here.' },
      { name: 'targetDate', label: 'Target date', type: 'date', required: true, half: true },
    ],
    onSubmit: (v) => put('savingsGoals', { ...base, ...v } as SavingsGoal, 'Savings goal saved'),
  });
};
export const editAsset = ({ rec }: Opts<Asset> = {}) => {
  const base: Asset = { id: uid(), name: '', kind: 'asset', value: 0, ...rec };
  openForm({
    title: rec ? 'Edit item' : 'New asset or liability', values: { ...base, value: base.value || '' }, onDelete: remover('assets', rec, base.name),
    fields: [
      { name: 'name', label: 'Name', type: 'text', required: true },
      { name: 'kind', label: 'Type', type: 'select', half: true, options: [{ value: 'asset', label: 'Asset' }, { value: 'liability', label: 'Liability' }] },
      { name: 'value', label: 'Current value', type: 'money', required: true, half: true },
    ],
    onSubmit: (v) => put('assets', { ...base, ...v } as Asset, 'Saved'),
  });
};
/* ---- books ---- */
export const editBook = ({ rec, preset }: Opts<Book> = {}) => {
  const base: Book = { id: uid(), title: '', author: '', genre: 'Fiction', pages: 0, page: 0, status: 'want', cover: '', finishedOn: '', rating: 0, notes: '', ...preset, ...rec };
  const is = (...t: string[]) => (v: Values) => t.includes(v.status);
  openForm({
    title: rec ? 'Edit book' : 'Add a book', submit: rec ? 'Save changes' : 'Add book', values: { ...base, pages: base.pages || '', page: base.page || '', rating: String(base.rating) }, onDelete: remover('books', rec, base.title),
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'author', label: 'Author', type: 'text', required: true, half: true },
      { name: 'genre', label: 'Genre', type: 'select', options: o([...new Set([...GENRES, base.genre])]), half: true },
      { name: 'cover', label: 'Book cover', type: 'image', help: 'Without a picture, LifeOS draws a cover with the title.' },
      { name: 'pages', label: 'Total pages', type: 'number', required: true, min: 1, max: 50000, step: 1, half: true },
      { name: 'status', label: 'Shelf', type: 'select', options: BOOK_STATUSES, half: true },
      { name: 'page', label: 'Page you are on', type: 'number', min: 0, step: 1, half: true, show: is('reading', 'hold', 'dnf') },
      { name: 'finishedOn', label: 'Finished on', type: 'date', half: true, show: is('finished') },
      { name: 'rating', label: 'Your rating', type: 'select', half: true, show: is('finished', 'dnf'), options: [{ value: '0', label: 'Not rated' }, ...[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: n === 1 ? '1 star' : `${n} stars` }))] },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    onSubmit: (v) => {
      const pages = Math.round(v.pages), page = Math.round(v.page), open = is('reading', 'hold', 'dnf')(v);
      if (open && page >= pages) return page > pages ? `This book has ${pages} pages.` : 'That is the last page. Choose the Finished shelf instead.';
      const b = { ...base, ...v, pages, page: open ? page : v.status === 'finished' ? pages : 0, rating: +v.rating, finishedOn: v.status === 'finished' ? v.finishedOn : '' } as Book;
      put('books', b.status === 'finished' && base.status !== 'finished' && !v.finishedOn ? moveBook({ ...b, status: base.status }, 'finished') : b, rec ? 'Book saved' : 'Book added');
    },
  });
};

/* ---- wishlist ---- */
/** Saves a wish together with the expense its purchase owns. */
export const saveWish = (x: Wish) => store().patch((w) => withWish(w, x, x.id));
export const removeWish = async (x: Wish) => {
  const paid = ws().transactions.some((t) => t.wishId === x.id);
  if (!(await askConfirm(`Delete “${x.name}”?`, `${paid ? 'Its expense in Finance is removed too. ' : ''}You can undo this for a few seconds afterwards.`))) return;
  store().patch((w) => withWish(w, null, x.id));
  useUi.setState({ form: null });
  toast(`Deleted “${x.name}”`, () => saveWish(x));
};
const sameName = (name: string, except = '') => categoriesOf(ws().wishCategories).some((c) => c.value !== except && c.label.toLowerCase() === name.trim().toLowerCase());
export const addWishCategory = (name: string): WishCategory | null => {
  if (sameName(name)) return null;
  const c = { id: uid(), name: name.trim() };
  store().patch((w) => ({ wishCategories: [...w.wishCategories, c] }));
  return c;
};
export const editWishCategory = (rec: WishCategory) => openForm({
  title: 'Rename category', submit: 'Save name', values: rec,
  fields: [{ name: 'name', label: 'Name', type: 'text', required: true }],
  onSubmit: (v) => { if (sameName(v.name, rec.id)) return 'You already have a category with this name.'; put('wishCategories', { ...rec, name: v.name }, 'Category renamed'); },
});
export const editWish = ({ rec, preset }: Opts<Wish> = {}) => {
  const w = ws(), NEW = '+', is = (...t: string[]) => (v: Values) => t.includes(v.status);
  const base: Wish = { id: uid(), name: '', category: w.wishes[0] ? categoryOf(w.wishes[0], w.wishCategories) : 'Beauty & Skincare', price: 0, currency: w.currency, store: '', url: '', priority: 'medium', status: 'wanted', targetDate: '', notes: '', image: '', favorite: false, dream: false, saved: 0, actual: 0, purchasedOn: '', before: 'wanted', createdAt: new Date().toISOString(), ...preset, ...rec };
  openForm({
    title: rec ? 'Edit wishlist item' : 'Add to Wishlist', submit: rec ? 'Save changes' : 'Add to Wishlist', onDelete: rec && (() => removeWish(rec)),
    values: { ...base, category: categoryOf(base, w.wishCategories), price: base.price || '', saved: base.saved || '', actual: base.status === 'purchased' ? base.actual : '', other: '' },
    fields: [
      { name: 'name', label: 'Item name', type: 'text', required: true, placeholder: 'What are you dreaming of?' },
      { name: 'image', label: 'Picture', type: 'image', link: true },
      { name: 'category', label: 'Category', type: 'select', options: [...categoriesOf(w.wishCategories), { value: NEW, label: 'New category' }], half: true },
      { name: 'other', label: 'Category name', type: 'text', required: true, half: true, show: (v) => v.category === NEW },
      { name: 'store', label: 'Store or brand', type: 'text', half: true },
      { name: 'price', label: 'Estimated price', type: 'money', half: true },
      { name: 'currency', label: 'Currency', type: 'select', options: CURRENCIES, half: true },
      { name: 'url', label: 'Purchase link', type: 'text', placeholder: 'Paste the link from the shop' },
      { name: 'priority', label: 'Priority', type: 'select', options: WISH_PRIORITIES, half: true },
      { name: 'status', label: 'Status', type: 'select', options: WISH_STATUSES, half: true },
      { name: 'saved', label: 'Already saved', type: 'money', half: true, show: is('saving') },
      { name: 'targetDate', label: 'Target purchase date', type: 'date', half: true, show: is('wanted', 'saving') },
      { name: 'actual', label: 'Actual price paid', type: 'money', half: true, show: is('purchased'), help: 'Leave blank to use the estimated price.' },
      { name: 'purchasedOn', label: 'Purchase date', type: 'date', half: true, show: is('purchased'), help: 'Leave blank for today.' },
      { name: 'notes', label: 'Personal notes', type: 'textarea' },
      { name: 'dream', label: 'Also show in Dream Purchases', type: 'toggle' },
    ],
    onSubmit: ({ other, ...v }) => {
      const url = webLink(v.url), image = pictureOf(v.image), blank = v.actual === 0 && !(rec?.status === 'purchased' && rec.actual === 0);
      if (v.status === 'saving' && !v.price) return 'Add the estimated price, so your savings have a target.';
      if (v.url && !url) return 'This purchase link is not a web address. Copy it again from the shop.';
      if (v.image && !image) return 'This picture address cannot be used. Upload the picture instead.';
      let category = v.category;
      if (category === NEW) {
        const c = addWishCategory(other);
        if (!c) return 'You already have a category with this name.';
        category = c.id;
      }
      const x = { ...base, ...v, category, url, image, status: base.status, actual: base.actual, purchasedOn: base.purchasedOn } as Wish;
      const next = v.status === 'purchased' ? buy(x, blank ? x.price : v.actual, v.purchasedOn || today()) : { ...(base.status === 'purchased' ? unbuy(x) : x), status: v.status };
      saveWish(next as Wish);
      toast(rec ? 'Changes saved' : 'Added to your wishlist');
    },
  });
};
export const editSavings = (x: Wish) => {
  const is = (k: string) => (v: Values) => v.how === k;
  openForm({
    title: `Savings for ${x.name}`, submit: 'Save', values: { how: 'add', amount: '', total: x.saved || '' },
    fields: [
      { name: 'how', label: 'What changed?', type: 'select', options: [{ value: 'add', label: 'I saved more' }, { value: 'take', label: 'I used some of it' }, { value: 'set', label: 'Set the total saved' }] },
      { name: 'amount', label: 'Amount', type: 'money', required: true, show: (v) => v.how !== 'set', help: `${money(x.saved, x.currency)} saved, ${money(savings(x).left, x.currency)} to go.` },
      { name: 'total', label: 'Total saved', type: 'money', show: is('set') },
    ],
    onSubmit: (v) => {
      const now = ws().wishes.find((i) => i.id === x.id) ?? x;
      const saved = Math.round((v.how === 'set' ? v.total : now.saved + (v.how === 'add' ? v.amount : -v.amount)) * 100) / 100;
      if (saved < 0) return `You have ${money(now.saved, x.currency)} saved.`;
      const done = savings({ ...now, saved });
      put('wishes', { ...now, saved }, done.pct === 100 ? 'You saved the whole price' : `${done.pct}% saved`);
    },
  });
};
export const chooseDreams = () => {
  const open = ws().wishes.filter((x) => x.status !== 'purchased');
  openForm({
    title: 'Choose your Dream Purchases', submit: 'Save', values: { ids: open.filter((x) => x.dream).map((x) => x.id) },
    fields: [{ name: 'ids', label: 'They also stay on your wishlist.', type: 'multi', options: open.map((x) => ({ value: x.id, label: x.name })) }],
    onSubmit: (v) => {
      const ids = new Set(v.ids as string[]), asked = new Set(open.map((x) => x.id));
      store().patch((w) => ({ wishes: w.wishes.map((x) => (asked.has(x.id) && x.dream !== ids.has(x.id) ? { ...x, dream: ids.has(x.id) } : x)) }));
      toast('Dream Purchases updated');
    },
  });
};

/* ---- monthly bills ---- */
export const editBill = ({ rec, preset }: Opts<Bill> = {}) => {
  const now = monthKey(today());
  const base: Bill = { id: uid(), name: '', category: 'Utilities', amount: 0, dueDay: 15, start: now, until: '', notes: '', months: {}, ...preset, ...rec };
  const from = base.start < shiftMonth(now, -24) ? base.start : shiftMonth(now, -24), months: string[] = [];
  for (let m = from; m <= shiftMonth(now, 12) || m <= base.start || m <= base.until; m = shiftMonth(m, 1)) months.push(m);
  const list = months.map((m) => ({ value: m, label: fmtMonth(m) }));
  openForm({
    title: rec ? 'Edit bill' : 'New monthly bill', submit: rec ? 'Save changes' : 'Add bill', values: { ...base, amount: base.amount || '' },
    onDelete: rec && (() => removeRecord('bills', rec.id, rec.name, 'What you already paid stays in your transactions. To keep the bill’s history, set its last month instead.')),
    fields: [
      { name: 'name', label: 'Bill', type: 'text', required: true, placeholder: 'Meralco, water, rent, Netflix', half: true },
      { name: 'category', label: 'Expense category', type: 'select', options: o(EXPENSE_CATEGORIES), half: true },
      { name: 'amount', label: 'Usual amount', type: 'money', half: true, help: 'Leave blank if it changes every month.' },
      { name: 'dueDay', label: 'Due day of the month', type: 'number', required: true, min: 1, max: 31, step: 1, half: true },
      { name: 'start', label: 'First month', type: 'select', options: list, half: true },
      { name: 'until', label: 'Last month', type: 'select', options: [{ value: '', label: 'Still continuing' }, ...list], half: true },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    onSubmit: (v) => {
      if (v.until && v.until < v.start) return 'The last month is before the first month.';
      const cur = ws().bills.find((x) => x.id === base.id) ?? base;
      put('bills', { ...cur, ...v, dueDay: Math.round(v.dueDay), months: v.amount !== cur.amount ? keepPast(cur) : cur.months } as Bill, 'Bill saved');
    },
  });
};
/** Records a payment as an expense, so the bill and the finance figures can never disagree. */
const payBill = (w: Workspace, b: Bill, month: string, amount: number, date: string) => {
  const id = `bill-${b.id}-${month}`;
  const tx: Transaction = { id: w.transactions.some((t) => t.id === id) ? uid() : id, type: 'expense', amount, category: b.category, description: `${b.name}, ${fmtMonth(month)}`, date, obligationId: '', savingsGoalId: '', billId: b.id, billMonth: month };
  return tx;
};
const setMonth = (w: Workspace, id: string, month: string, x: { amount: number; notes: string }) =>
  w.bills.map((b) => (b.id === id ? { ...b, months: { ...b.months, [month]: x } } : b));
export const markBillPaid = ({ bill, month }: BillMonth) => {
  const w = ws(), x = billMonth(w, bill, month);
  if (!x.left) return;
  const tx = payBill(w, bill, month, x.left, today());
  store().patch((s) => ({ transactions: [tx, ...s.transactions], bills: setMonth(s, bill.id, month, { amount: x.amount, notes: x.notes }) }));
  toast(`${bill.name} paid, ${money(x.left, w.currency)}`, () => store().remove('transactions', tx.id));
};
export const editBillMonth = ({ bill, month }: BillMonth) => {
  const w = ws(), x = billMonth(w, bill, month);
  openForm({
    title: `${bill.name}, ${fmtMonth(month)}`, submit: 'Save',
    values: { none: x.status === 'none', amount: x.amount || '', pay: '', date: today(), notes: x.notes },
    fields: [
      { name: 'none', label: 'No bill this month', type: 'toggle' },
      { name: 'amount', label: 'Bill amount', type: 'money', required: true, show: (v) => !v.none, help: x.paid ? `${money(x.paid, w.currency)} paid so far. To correct a payment, open it in Transactions.` : `Due ${fmtDate(x.due)}.` },
      { name: 'pay', label: 'Pay now', type: 'money', half: true, show: (v) => !v.none, help: 'Leave blank if you are not paying yet. A part of the bill is fine.' },
      { name: 'date', label: 'Paid on', type: 'date', required: true, half: true, show: (v) => !v.none && v.pay > 0 },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    onSubmit: (v) => {
      const now = ws(), paid = billMonth(now, bill, month).paid, amount = v.none ? 0 : v.amount, pay = v.none ? 0 : v.pay;
      if (v.none && paid) return `${money(paid, w.currency)} is already paid for this month.`;
      if (amount < paid) return `${money(paid, w.currency)} is already paid, more than this amount.`;
      if (pay > Math.round((amount - paid) * 100) / 100) return `Only ${money(amount - paid, w.currency)} is left to pay.`;
      store().patch((s) => ({ bills: setMonth(s, bill.id, month, { amount, notes: v.notes }), ...(pay && { transactions: [payBill(s, bill, month, pay, v.date), ...s.transactions] }) }));
      toast(pay ? 'Payment recorded' : 'Bill saved');
    },
  });
};

/* ---- online orders ---- */
const saveOrder = (x: Order, text: string) => { store().patch((w) => withOrder(w, x, x.id)); toast(text); };
export const markOrderPaid = (x: Order) => {
  store().patch((w) => withOrder(w, { ...x, status: 'paid', paidOn: today() }, x.id));
  toast(`Paid, ${x.item}`, () => store().patch((w) => withOrder(w, x, x.id)));
};
export const editOrder = ({ rec, preset }: Opts<Order> = {}) => {
  const w = ws();
  const base: Order = { id: uid(), date: today(), app: w.orders[0]?.app ?? SHOP_APPS[0], item: '', category: 'Clothing', amount: 0, status: 'paid', paidOn: '', notes: '', ...preset, ...rec };
  const apps = [...new Set([...SHOP_APPS, ...w.orders.map((x) => x.app), base.app])], NEW = '+';
  openForm({
    title: rec ? 'Edit order' : 'New online order', submit: rec ? 'Save changes' : 'Add order', values: { ...base, amount: base.amount || '', other: '' },
    onDelete: rec && (async () => {
      if (!(await askConfirm(`Delete “${rec.item}”?`, rec.status === 'paid' ? 'Its expense is removed too. You can undo this for a few seconds afterwards.' : 'You can undo this for a few seconds afterwards.'))) return;
      store().patch((s) => withOrder(s, null, rec.id));
      useUi.setState({ form: null });
      toast(`Deleted “${rec.item}”`, () => store().patch((s) => withOrder(s, rec, rec.id)));
    }),
    fields: [
      { name: 'item', label: 'Item', type: 'text', required: true, placeholder: 'What did you buy?' },
      { name: 'app', label: 'App or shop', type: 'select', options: [...o(apps), { value: NEW, label: 'Another shop' }], half: true },
      { name: 'other', label: 'Shop name', type: 'text', required: true, half: true, show: (v) => v.app === NEW },
      { name: 'category', label: 'Category', type: 'select', options: o(ORDER_CATEGORIES), half: true },
      { name: 'amount', label: 'Amount', type: 'money', required: true, half: true },
      { name: 'date', label: 'Order date', type: 'date', required: true, half: true },
      { name: 'status', label: 'Status', type: 'select', options: ORDER_STATUSES, half: true, help: 'Only paid orders count as spending.' },
      { name: 'paidOn', label: 'Paid on', type: 'date', half: true, show: (v) => v.status === 'paid', help: 'Leave blank if you paid when you ordered.' },
      { name: 'notes', label: 'Notes', type: 'textarea' },
    ],
    onSubmit: ({ other, ...v }) => saveOrder({ ...base, ...v, app: v.app === NEW ? other : v.app, paidOn: v.status === 'paid' ? v.paidOn || v.date : '' } as Order, rec ? 'Order saved' : 'Order added'),
  });
};
export const editShoppingBudget = () => {
  const rec = ws().budgets.find((b) => b.category === SHOPPING);
  if (rec) editBudget({ rec }); else editBudget({ preset: { category: SHOPPING } });
};
export const editBudget = ({ rec, preset }: Opts<Budget> = {}) => {
  const used = ws().budgets.filter((b) => b.id !== rec?.id).map((b) => b.category);
  const left = EXPENSE_CATEGORIES.filter((c) => !used.includes(c));
  if (!left.length) return toast('Every category already has a budget');
  const base: Budget = { id: uid(), category: left[0], limit: 0, ...preset, ...rec };
  openForm({
    title: rec ? 'Edit budget' : 'New monthly budget', values: { ...base, limit: base.limit || '' }, onDelete: remover('budgets', rec, `${base.category} budget`),
    fields: [
      { name: 'category', label: 'Category', type: 'select', options: o(left), half: true },
      { name: 'limit', label: 'Monthly limit', type: 'money', required: true, half: true },
    ],
    onSubmit: (v) => put('budgets', { ...base, ...v } as Budget, 'Budget saved'),
  });
};

/* ---------- notes and vision ---------- */
export const editNote = ({ rec, preset }: Opts<Note> = {}) => {
  const stamp = new Date().toISOString();
  const base: Note = { id: uid(), title: '', body: '', category: NOTE_CATEGORIES[0], tags: [], favorite: false, createdAt: stamp, updatedAt: stamp, ...preset, ...rec };
  openForm({
    title: rec ? 'Edit note' : 'New note', submit: rec ? 'Save changes' : 'Save note', values: { ...base, tags: base.tags.join(', ') }, onDelete: remover('notes', rec, base.title),
    fields: [
      { name: 'title', label: 'Title', type: 'text', required: true },
      { name: 'body', label: 'Note', type: 'textarea', required: true },
      { name: 'category', label: 'Category', type: 'select', options: o(NOTE_CATEGORIES), half: true },
      { name: 'tags', label: 'Tags', type: 'tags', half: true },
      { name: 'favorite', label: 'Keep in favorites', type: 'toggle' },
    ],
    onSubmit: (v) => put('notes', { ...base, ...v, tags: [...new Set((v.tags as string).split(',').map((t) => t.trim().toLowerCase()).filter(Boolean))], updatedAt: new Date().toISOString() } as Note, 'Note saved'),
  });
};
export const editVision = ({ rec, preset }: Opts<VisionItem> = {}) => {
  const base: VisionItem = { id: uid(), title: '', description: '', area: 'Personal', horizon: 1, date: addDays(today(), 180), done: false, ...preset, ...rec };
  openForm({
    title: rec ? 'Edit milestone' : 'New milestone', values: base, onDelete: remover('visionItems', rec, base.title),
    fields: [
      { name: 'title', label: 'Milestone', type: 'text', required: true },
      { name: 'area', label: 'Area', type: 'select', options: o(VISION_AREAS), half: true },
      { name: 'date', label: 'Target date', type: 'date', required: true, half: true, help: 'The date places it in your 1, 3 or 5-year vision.' },
      { name: 'description', label: 'Description', type: 'textarea' },
      { name: 'done', label: 'Achieved', type: 'toggle' },
    ],
    onSubmit: (v) => {
      const years = (new Date(v.date).getTime() - Date.now()) / 31557600000;
      put('visionItems', { ...base, ...v, horizon: years <= 1.02 ? 1 : years <= 3.02 ? 3 : 5 } as VisionItem, 'Milestone saved');
    },
  });
};
