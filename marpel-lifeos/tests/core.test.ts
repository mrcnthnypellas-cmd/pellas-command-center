import { loginEmail, loginName, usernameProblem } from '@/services/auth';
import { beforeEach, describe, expect, it } from 'vitest';
import { addDays, addMonths, startOfWeek, today } from '@/lib/dates';
import { projectsOnto, setStage } from '@/lib/tasks';
import { netWorth, outstanding, savedFor } from '@/lib/finance';
import { sleepHours, streak, withProgress } from '@/lib/metrics';
import { buildNotices } from '@/lib/notifications';
import { buildSample, emptyWorkspace } from '@/data/seed';
import { DEMO } from '@/data/seedUsers';
import { openWorkspace, useStore } from '@/state/store';
import { canUseModule } from '@/services/access';
import type { Task, Transaction } from '@/types';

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
    expect(s().ws?.theme).toBe('gold');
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
