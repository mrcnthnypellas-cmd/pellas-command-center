import { loginEmail, loginName, usernameProblem } from '@/services/auth';
import { beforeEach, describe, expect, it } from 'vitest';
import { addDays, addMonths, startOfWeek, today } from '@/lib/dates';
import { projectsOnto, setStage } from '@/lib/tasks';
import { billMonth, billsDue, keepPast, netWorth, orderMonth, outstanding, savedFor, summary, withOrder, withWish } from '@/lib/finance';
import { sleepHours, streak, withProgress } from '@/lib/metrics';
import { buildNotices } from '@/lib/notifications';
import { buildSample, emptyWorkspace } from '@/data/seed';
import { DEMO } from '@/data/seedUsers';
import { openWorkspace, useStore } from '@/state/store';
import { categoryOfWorkout, checkRate, fitnessStats, goalProgress, workoutMinutes, workoutStreaks } from '@/lib/fitness';
import { libraryStats, moveBook, progress, setPage } from '@/lib/books';
import { readBackup } from '@/services/backup';
import { canUseModule } from '@/services/access';
import { buy, categoryOf, pictureOf, savings, sortWishes, unbuy, webLink, wishStats } from '@/lib/wishes';
import type { Bill, Book, Exercise, FitnessGoal, Order, Task, Transaction, Wish } from '@/types';

const s = () => useStore.getState();
const register = (d: Parameters<ReturnType<typeof s>['register']>[0]) => s().register(d) as { error?: string; pending?: boolean };
const T = today();
const signIn = (who: keyof typeof DEMO) => s().login(DEMO[who].email, DEMO[who].password, true);

beforeEach(() => {
  if (s().sessionId !== 'u-admin') { s().logout(); signIn('admin'); }
  s().resetDemo();
});

describe('dates', () => {
  it('clamps month arithmetic and starts weeks on Monday', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(startOfWeek('2026-12-27')).toBe('2026-12-21');
  });
});

describe('accounts', () => {
  it('signs in, rejects bad passwords and blocks suspended or inactive accounts', () => {
    expect(s().login(DEMO.admin.email, 'wrong', true)).toMatch(/do not match/);
    expect(s().login('grace@example.com', DEMO.subscriber.password, true)).toMatch(/suspended/);
    expect(s().login('paolo@example.com', DEMO.subscriber.password, true)).toMatch(/not active/);
    expect(signIn('subscriber')).toBeNull();
    expect(s().ws?.ownerId).toBe('u-demo');
  });
  it('keeps workspaces private, even from an admin', () => {
    signIn('admin');
    const admin = s().users.find((u) => u.id === 'u-admin')!;
    expect(() => openWorkspace(admin, 'u-demo')).toThrow(/another account/);
    expect(s().usageCounts('u-3')).toBeNull();
    expect(s().usageCounts('u-demo')).toMatchObject({ Goals: 5 });
  });
  it('registers a separate empty workspace and refuses duplicates', () => {
    register({ name: 'New Person', email: 'New@x.com', password: 'abcd1234', sample: false });
    expect(s().ws?.goals).toHaveLength(0);
    s().upsert('notes', { id: 'n', title: 'mine', body: '', category: '', tags: [], favorite: false, createdAt: '', updatedAt: '' });
    s().logout();
    expect(register({ name: 'X', email: 'new@x.com', password: 'abcd1234', sample: false }).error).toMatch(/already exists/);
    signIn('subscriber');
    expect(s().ws?.notes.some((n) => n.title === 'mine')).toBe(false);
    s().logout();
    expect(s().login('new@x.com', 'abcd1234', true)).toBeNull();
    expect(s().ws?.notes[0].title).toBe('mine');
  });
  it('stops subscribers from using admin actions and protects the last admin', () => {
    signIn('subscriber');
    expect(() => s().deleteUser('u-3')).toThrow(/Super Admin/);
    signIn('admin');
    expect(s().updateUser('u-admin', { status: 'suspended' })).toMatch(/At least one/);
    expect(s().deleteUser('u-admin')).toMatch(/cannot delete/);
  });
  it('applies module permissions', () => {
    const daniel = s().users.find((u) => u.id === 'u-7')!;
    expect(canUseModule(daniel, 'goals')).toBe(true);
    expect(canUseModule(daniel, 'finance')).toBe(false);
  });
  it('holds new registrations for approval when the admin asks for it', () => {
    signIn('admin');
    s().setPlatform({ requireApproval: true });
    s().logout();
    expect(register({ name: 'P', email: 'p@x.com', password: 'abcd1234', sample: false }).pending).toBe(true);
    expect(s().sessionId).toBeNull();
    signIn('admin');
    s().setPlatform({ requireApproval: false });
  });
  it('rejects a malformed backup without touching records', () => {
    signIn('subscriber');
    const before = s().ws!.goals.length;
    expect(s().importWorkspace('{"version":1,"goals":[],"tasks":"x"}')).toMatch(/tasks/);
    expect(s().ws!.goals).toHaveLength(before);
    expect(s().importWorkspace(JSON.stringify(s().ws))).toBeNull();
  });
});

describe('tasks', () => {
  const t: Task = { id: 'a', kind: 'task', title: 'Daily', notes: '', priority: 'low', dueDate: addDays(T, -3), startTime: '', duration: 30, recurrence: 'daily', reminder: true, stage: 'todo', goalId: '', projectId: '', businessId: '', assignee: '', createdAt: T };
  it('creates the next occurrence once, without a backlog of missed copies', () => {
    const one = setStage([t], 'a', 'done');
    expect(one).toHaveLength(2);
    expect(one[1]).toMatchObject({ dueDate: T, stage: 'todo' });
    const again = setStage(setStage(one, 'a', 'todo'), 'a', 'done');
    expect(again).toHaveLength(2);
  });
  it('projects future occurrences', () => {
    expect(projectsOnto({ ...t, dueDate: '2026-01-31', recurrence: 'monthly' }, '2026-02-28')).toBe(true);
    expect(projectsOnto({ ...t, dueDate: '2026-01-05', recurrence: 'weekly' }, '2026-01-13')).toBe(false);
  });
});

describe('finance', () => {
  const tx = (d: Partial<Transaction>): Transaction => ({ id: Math.random() + '', type: 'income', amount: 0, category: '', description: '', date: T, obligationId: '', savingsGoalId: '', ...d });
  it('keeps net worth steady when money only moves between places', () => {
    const w = { ...emptyWorkspace('x'), openingCash: 1000,
      obligations: [{ id: 'o', kind: 'payable' as const, party: '', total: 500, openingPaid: 0, dueDate: T, notes: '' }],
      savingsGoals: [{ id: 's', name: '', target: 900, opening: 100, targetDate: T }] };
    expect(netWorth(w).total).toBe(600);
    const moved = { ...w, transactions: [tx({ type: 'to-savings', amount: 200, savingsGoalId: 's' }), tx({ type: 'debt-payment', amount: 300, obligationId: 'o' })] };
    expect(netWorth(moved).total).toBe(600);
    expect(outstanding(moved, moved.obligations[0])).toBe(200);
    expect(savedFor(moved, moved.savingsGoals[0])).toBe(300);
    expect(netWorth({ ...w, transactions: [tx({ type: 'expense', amount: 50 })] }).total).toBe(550);
  });
});

describe('metrics', () => {
  it('does not break a streak while today is still open', () => {
    const h = { id: 'h', name: '', area: '', days: [0, 1, 2, 3, 4, 5, 6], reminderTime: '', why: '', createdAt: addDays(T, -9), log: { [addDays(T, -1)]: true, [addDays(T, -2)]: true } as Record<string, true> };
    expect(streak(h)).toBe(2);
    expect(streak({ ...h, log: { ...h.log, [T]: true } })).toBe(3);
  });
  it('completes a goal at 100% and reopens it below', () => {
    const g = buildSample('x', 'owner').goals[0];
    const full = withProgress(g, 100, '');
    expect(full).toMatchObject({ status: 'completed', completedAt: T });
    expect(withProgress(full, 80, '')).toMatchObject({ status: 'in-progress', completedAt: undefined });
  });
  it('counts sleep across midnight', () => expect(sleepHours({ bedtime: '22:30', wake: '06:00' })).toBe(7.5));
  it('gives notifications stable, unique ids', () => {
    const ids = buildNotices(buildSample('x', 'owner')).map((n) => n.id);
    expect(ids.length).toBeGreaterThan(5);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('themes', () => {
  it('belongs to one account and survives clearing or reloading records', () => {
    signIn('subscriber');
    s().patch(() => ({ theme: 'blush' }));
    s().clearWorkspace();
    expect(s().ws?.theme).toBe('blush');
    s().loadSample();
    expect(s().ws?.theme).toBe('blush');
    signIn('admin');
    expect(s().ws?.theme).toBe('library');
    signIn('subscriber');
    expect(s().ws?.theme).toBe('blush');
  });
});

describe('found in testing', () => {
  const at = (dueDate: string, x: Partial<Task> = {}) => ({ ...buildSample('u', 'owner').tasks[0], id: 'r', title: 'Rent', stage: 'todo', recurrence: 'monthly', dueDate, ...x }) as Task;
  it('keeps a monthly task on its day after a short month', () => {
    let list = [at('2027-01-31')];
    const dates = [];
    for (let i = 0; i < 3; i++) {
      const open = list.find((t) => t.stage === 'todo')!;
      list = setStage(list, open.id, 'done', open.dueDate);
      dates.push(list.find((t) => t.stage === 'todo')!.dueDate);
    }
    expect(dates).toEqual(['2027-02-28', '2027-03-31', '2027-04-30']);
    expect(projectsOnto(at('2027-02-28', { monthDay: 30 }), '2027-03-30')).toBe(true);
    expect(projectsOnto(at('2027-03-15', { monthDay: 31 }), '2027-04-15')).toBe(true);
  });
  it('takes back the next occurrence when a recurring task is reopened', () => {
    const done = setStage([at('2027-01-05')], 'r', 'done', '2027-01-05');
    expect(done).toHaveLength(2);
    const back = setStage(done, 'r', 'todo', '2027-01-05');
    expect(back.map((t) => t.id)).toEqual(['r']);
  });
  it('restores its own backups and refuses damaged ones without touching records', () => {
    signIn('admin');
    const before = JSON.stringify(s().ws);
    expect(s().importWorkspace(before)).toBeNull();
    expect(JSON.stringify(s().ws)).toBe(before);
    const w = JSON.parse(before);
    for (const bad of ['{"version":1,"goals":[null]}', '{"version":1,"goals":[{"id":"x"}]}', '{"version":1,"goals":[],"wellness":{}}',
      JSON.stringify({ ...w, transactions: [{ ...w.transactions[0], amount: 'abc' }] }), JSON.stringify({ ...w, tasks: [{ ...w.tasks[0], dueDate: 'soon' }] })])
      expect(s().importWorkspace(bad)).toMatch(/problem in/);
    expect(JSON.stringify(s().ws)).toBe(before);
  });
});

describe('usernames', () => {
  it('round-trip through the address the sign-in server stores, and leave real emails alone', () => {
    expect(loginEmail(' Jamee ')).toBe('jamee@user.invalid');
    expect(loginName('jamee@user.invalid')).toBe('jamee');
    expect(loginName(loginEmail('Owner@Example.com'))).toBe('owner@example.com');
  });
  it('refuse what the server could not store', () => {
    for (const bad of ['', 'ab', 'ju an', 'a@b.com', '.ana', 'ana..b', 'ana-', 'niña', 'x'.repeat(31)]) expect(usernameProblem(bad)).not.toBeNull();
    for (const good of ['jamee', 'Jamee', 'ana.cruz', 'ana_2']) expect(usernameProblem(good)).toBeNull();
  });
});

describe('bills and online orders', () => {
  const bill = (x: Partial<Bill> = {}): Bill => ({ id: 'b', name: 'WiFi', category: 'Utilities', amount: 1500, dueDay: 31, start: '2027-01', until: '', notes: '', months: {}, ...x });
  const paid = (amount: number, billMonth = '2027-02'): Transaction => ({ id: 't' + amount, type: 'expense', amount, category: 'Utilities', description: '', date: '2027-02-10', obligationId: '', savingsGoalId: '', billId: 'b', billMonth });
  const w = (b: Bill, ...transactions: Transaction[]) => ({ ...emptyWorkspace('x'), bills: [b], transactions });
  it('takes a bill’s status from its payments', () => {
    const at = (b: Bill, ...t: Transaction[]) => billMonth(w(b, ...t), b, '2027-02');
    expect(at(bill())).toMatchObject({ status: 'unpaid', left: 1500, due: '2027-02-28' });
    expect(at(bill(), paid(500.1))).toMatchObject({ status: 'partial', left: 999.9 });
    expect(at(bill(), paid(1000), paid(500))).toMatchObject({ status: 'paid', left: 0 });
    expect(at(bill(), paid(1500, '2027-01')).status).toBe('unpaid');
    expect(at(bill({ amount: 0 })).status).toBe('unset');
    expect(at(bill({ months: { '2027-02': { amount: 0, notes: '' } } })).status).toBe('none');
  });
  it('reminds a week before and after the due date, only while something is owed', () => {
    const due = (b: Bill, now: string, ...t: Transaction[]) => billsDue(w(b, ...t), now).map((x) => x.month);
    expect(due(bill({ start: '2027-02' }), '2027-02-20')).toEqual([]);
    expect(due(bill({ start: '2027-02' }), '2027-02-21')).toEqual(['2027-02']);
    expect(due(bill({ start: '2027-02' }), '2027-02-21', paid(1500))).toEqual([]);
    expect(due(bill({ until: '2027-01' }), '2027-03-30')).toEqual(['2027-01']);
    expect(due(bill({ dueDay: 2, start: '2027-03' }), '2027-02-26')).toEqual(['2027-03']);
  });
  it('keeps past months as they were when the usual amount changes', () => {
    const b = bill({ months: { '2027-02': { amount: 1700, notes: 'x' } } });
    expect(keepPast(b, '2027-04')).toEqual({ '2027-01': { amount: 1500, notes: '' }, '2027-02': { amount: 1700, notes: 'x' }, '2027-03': { amount: 1500, notes: '' } });
  });
  it('counts only a paid order as spending, once', () => {
    const order: Order = { id: 'o', date: '2027-01-30', app: 'Shopee', item: 'Case', category: 'Accessories', amount: 199, status: 'to-pay', paidOn: '', notes: '' };
    let ws = emptyWorkspace('x');
    const set = (x: Order | null) => { ws = { ...ws, ...withOrder(ws, x, 'o') }; return summary(ws.transactions).expenses; };
    expect(set(order)).toBe(0);
    expect(set({ ...order, status: 'paid', paidOn: '2027-02-02' })).toBe(199);
    expect(set({ ...order, status: 'paid', paidOn: '2027-02-02', amount: 250 })).toBe(250);
    expect(orderMonth(ws.orders[0])).toBe('2027-02');
    expect(set({ ...order, status: 'refunded' })).toBe(0);
    set({ ...order, status: 'paid', paidOn: '2027-02-02' });
    expect(set(null)).toBe(0);
    expect(ws.orders).toEqual([]);
  });
  it('are kept by a backup, and a broken month is refused', () => {
    const ws = buildSample('x', 'owner');
    expect(readBackup(JSON.stringify(ws), 'x')).toEqual({ ws: JSON.parse(JSON.stringify(ws)) });
    const { bills: _b, orders: _o, ...old } = ws;
    expect(readBackup(JSON.stringify(old), 'x')).toMatchObject({ ws: { bills: [], orders: [] } });
    expect(readBackup(JSON.stringify({ ...ws, bills: [{ ...ws.bills[0], months: { '2027-01': 5 } }] }), 'x')).toHaveProperty('error');
  });
});

describe('library', () => {
  const b: Book = { id: 'k', title: 'T', author: 'A', genre: 'Fiction', pages: 300, page: 100, status: 'reading', cover: '', finishedOn: '', rating: 0, notes: '' };
  it('keeps page, shelf and date in step', () => {
    expect(progress(b)).toBe(33);
    expect(progress({ ...b, page: 299 })).toBe(99);
    expect(setPage(b, 150)).toMatchObject({ page: 150, status: 'reading' });
    expect(setPage(b, 999, '2027-01-05')).toMatchObject({ page: 300, status: 'finished', finishedOn: '2027-01-05' });
    expect(setPage({ ...b, page: 0, status: 'want' }, 10).status).toBe('reading');
    expect(setPage({ ...b, status: 'hold' }, 100).status).toBe('hold');
    const done = moveBook(b, 'finished', '2027-01-05');
    expect(done).toMatchObject({ page: 300, finishedOn: '2027-01-05' });
    expect(setPage(done, 40)).toMatchObject({ page: 40, status: 'reading', finishedOn: '' });
    expect(moveBook(done, 'reading')).toMatchObject({ page: 0, finishedOn: '' });
    expect(moveBook(b, 'hold').page).toBe(100);
  });
  it('adds up the statistics', () => {
    expect(libraryStats([b, { ...b, id: '2', status: 'finished', page: 300 }, { ...b, id: '3', status: 'want', page: 0 }])).toEqual({ total: 3, reading: 1, finished: 1, want: 1, read: 400, all: 900, overall: 44 });
    expect(libraryStats([]).overall).toBe(0);
  });
});

describe('wishlist', () => {
  const w: Wish = { id: 'w', name: 'Airwrap', category: 'Beauty & Skincare', price: 25000, currency: 'PHP', store: 'Dyson', url: '', priority: 'high', status: 'saving', targetDate: '2027-03-01', notes: 'n', image: 'x', favorite: true, dream: true, saved: 10000, actual: 0, purchasedOn: '', before: 'wanted', createdAt: '2027-01-02T00:00:00.000Z' };
  it('tracks savings', () => {
    expect(savings(w)).toEqual({ left: 15000, pct: 40 });
    expect(savings({ ...w, saved: 24999 })).toEqual({ left: 1, pct: 99 });
    expect(savings({ ...w, saved: 30000 })).toEqual({ left: 0, pct: 100 });
    expect(savings({ ...w, price: 0 }).pct).toBe(0);
  });
  it('keeps every detail through a purchase and its undo', () => {
    const b = buy(w, 23000, '2027-01-05');
    expect(b).toEqual({ ...w, status: 'purchased', before: 'saving', actual: 23000, purchasedOn: '2027-01-05' });
    expect(buy(b, 1).before).toBe('saving');
    expect(unbuy(b)).toEqual({ ...w, before: 'saving' });
  });
  it('owns one expense in Finance, which follows the purchase', () => {
    let ws = { ...emptyWorkspace('x'), wishes: [w] };
    const put = (x: Wish | null) => { ws = { ...ws, ...withWish(ws, x, 'w') }; };
    const b = buy(w, 23000, '2027-01-05');
    put(b); put(b);
    expect(ws.transactions).toEqual([{ id: 'wish-w', type: 'expense', amount: 23000, category: 'Shopping', description: 'Airwrap, Dyson', date: '2027-01-05', obligationId: '', savingsGoalId: '', wishId: 'w' }]);
    put({ ...b, actual: 100 });
    expect(ws.transactions.map((t) => t.amount)).toEqual([100]);
    put(unbuy(b));
    expect(ws.transactions).toEqual([]);
    put({ ...b, currency: 'USD' });
    expect(ws.transactions).toEqual([]);
    put({ ...b, actual: 0 });
    expect(ws.transactions).toEqual([]);
    put(b); put(null);
    expect(ws).toMatchObject({ wishes: [], transactions: [] });
  });
  it('totals by currency and never mixes them', () => {
    const xs = [w, { ...w, id: '2', currency: 'USD', price: 40, status: 'wanted' as const }, buy({ ...w, id: '3', price: 100 }, 80.5)];
    expect(wishStats(xs, 'PHP')).toEqual({ active: 2, value: '₱25,000 + $40', saving: 1, bought: 1, spent: '₱80.5', boughtValue: '₱100' });
    expect(wishStats([], 'PHP').value).toBe('₱0');
    const ids = (by: Parameters<typeof sortWishes>[1]) => sortWishes([{ ...w, id: 'none', price: 0, targetDate: '', priority: 'low' }, xs[1], { ...w, id: 'c', price: 5, targetDate: '2027-02-01', createdAt: '2026-01-01' }, w], by, 'PHP').map((x) => x.id);
    expect(ids('low')).toEqual(['c', 'w', '2', 'none']);
    expect(ids('high')).toEqual(['w', 'c', '2', 'none']);
    expect(ids('target')[0]).toBe('c');
    expect(ids('target')[3]).toBe('none');
    expect(ids('priority')[3]).toBe('none');
    expect(ids('oldest')[0]).toBe('c');
  });
  it('reads a deleted custom category as Other', () => {
    expect(categoryOf({ ...w, category: 'x1' }, [{ id: 'x1', name: 'Pets' }])).toBe('x1');
    expect(categoryOf({ ...w, category: 'x1' }, [])).toBe('Other');
  });
  it('accepts only real web addresses', () => {
    expect(webLink('Look at this! https://shopee.ph/a?b=1 now')).toBe('https://shopee.ph/a?b=1');
    expect(webLink('shopee.ph/item')).toBe('https://shopee.ph/item');
    for (const x of ['javascript:alert(1)', 'data:text/html,x', 'hello', '', 'a@b.co']) expect(webLink(x)).toBe('');
    expect(pictureOf('http://a.co/x.jpg')).toBe('https://a.co/x.jpg');
    expect(pictureOf('data:image/jpeg;base64,AAAA')).toBe('data:image/jpeg;base64,AAAA');
    expect(pictureOf('data:image/svg+xml;base64,AAAA')).toBe('');
  });
});

describe('workouts', () => {
  // 2027-01-06 is a Wednesday; its week starts on Monday the 4th.
  const now = '2027-01-06', e = (date: string, d: Partial<Exercise> = {}): Exercise => ({ id: date + Math.random(), date, activity: 'Gym', minutes: 40, intensity: 'moderate', notes: '', ...d });
  const w = (exercises: Exercise[], days: number[] = []) => ({ ...emptyWorkspace('x'), exercises, workoutPlan: days.map((n) => ({ id: String(n), category: 'Strength', name: '', minutes: 45 })) });
  it('keeps a streak through planned rest days only', () => {
    const logs = ['2027-01-01', '2027-01-04', '2027-01-05'].map((d) => e(d));
    expect(workoutStreaks(w(logs, [1, 2, 3, 5]), now)).toEqual({ current: 3, best: 3 });
    expect(workoutStreaks(w(logs), now)).toEqual({ current: 2, best: 2 });
    expect(workoutStreaks(w(logs, [1, 2, 3, 5]), '2027-01-07')).toEqual({ current: 0, best: 3 });
    expect(workoutStreaks(w([]), now)).toEqual({ current: 0, best: 0 });
  });
  it('counts weeks, months and minutes', () => {
    const s = fitnessStats(w([e('2026-12-29'), e('2026-12-31', { activity: 'Brisk walk' }), e('2027-01-04'), e('2027-01-04', { minutes: 20 }), e('2027-01-05')], [1, 3]), now);
    expect(s).toMatchObject({ total: 5, minutes: 180, target: 2, month: 3, weeksHit: 2, weeksAll: 2 });
    expect(s.week).toMatchObject({ days: 2, minutes: 100 });
    expect(s.byWeek.slice(-2).map((x) => [x.week, x.n, x.score])).toEqual([['2026-12-28', 2, 100], ['2027-01-04', 3, 100]]);
    expect(s.byMonth.slice(-2).map((x) => x.minutes)).toEqual([80, 100]);
    expect(s.byCategory).toEqual([{ category: 'Strength', n: 4 }, { category: 'Walking', n: 1 }]);
  });
  it('takes the minutes typed in, or the two times', () => {
    expect(workoutMinutes({ minutes: 45, start: '', end: '' })).toBe(45);
    expect(workoutMinutes({ minutes: 0, start: '23:40', end: '00:10' })).toBe(30);
    expect(workoutMinutes({ minutes: 40, start: '17:00', end: '18:00' })).toBe(40);
    expect(workoutMinutes({ minutes: 70, start: '17:00', end: '18:00' })).toBe(70);
    for (const v of [{ minutes: 0, start: '', end: '' }, { minutes: 0, start: '17:00', end: '17:00' }, { minutes: 1500, start: '', end: '' }] as const) expect(typeof workoutMinutes(v)).toBe('string');
  });
  it('measures goals', () => {
    const g: FitnessGoal = { id: 'g', name: 'G', kind: 'weekly', target: 4, start: 0, current: 0, unit: '', category: '', targetDate: '', createdAt: now };
    const ws = w([e('2027-01-04'), e('2027-01-05', { activity: 'Walk', minutes: 30 }), e(now, { category: 'Walking', minutes: 10 })]);
    expect(goalProgress(ws, g, now).pct).toBe(75);
    expect(goalProgress(ws, { ...g, kind: 'daily', target: 30, category: 'Walking' }, now)).toEqual({ pct: 14, text: '1 of 7 days this week. Today 10 of 30 min' });
    const own = { ...g, kind: 'manual' as const, start: 20, current: 50, target: 60 };
    expect(goalProgress(ws, own, now).pct).toBe(75);
    expect(goalProgress(ws, { ...own, start: 30, current: 27, target: 25 }, now).pct).toBe(60);
    expect(goalProgress(ws, { ...own, current: 70 }, now).pct).toBe(100);
  });
  it('ticks the checklist from records as well as by hand', () => {
    const ws = { ...w([e(now, { activity: 'Evening walk' })]), water: { [now]: 8 }, fitnessDays: [{ id: now, done: ['recovery', 'walk'] }] };
    expect(checkRate(ws, now, now)).toBe(67);
    expect(checkRate(ws, '2027-01-04', now)).toBe(22);
    expect(checkRate({ ...ws, fitness: { ...ws.fitness, checks: [] } }, now, now)).toBe(0);
    expect(categoryOfWorkout({ activity: 'x', category: 'gone' }, [])).toBe('Other');
  });
});
