import type { Goal, Habit, Project, Sleep, Workspace } from '@/types';
import { addDays, diffDays, range, today, toMinutes, weekday } from './dates';
import { isOpen } from './tasks';
import { clamp, pct, sum } from './util';

/* ---------- habits ---------- */
const scheduled = (h: Habit, d: string) => h.days.includes(weekday(d)) && d >= h.createdAt;
export const habitRate = (habits: Habit[], from: string, to: string) => {
  let due = 0, done = 0;
  const end = to > today() ? today() : to;
  for (const h of habits) for (const d of range(from, end)) if (scheduled(h, d)) { due++; if (h.log[d]) done++; }
  return { due, done, rate: pct(done, due) };
};
export const isHabitDue = scheduled;
/** Consecutive scheduled days kept. Today only counts once ticked, and does not break the run while still open. */
export const streak = (h: Habit, now = today()) => {
  let n = 0;
  for (let d = now, i = 0; i < 730 && d >= h.createdAt; d = addDays(d, -1), i++) {
    if (!scheduled(h, d)) continue;
    if (h.log[d]) n++;
    else if (d !== now) break;
  }
  return n;
};
export const bestStreak = (h: Habit, now = today()) => {
  let best = 0, run = 0;
  for (const d of range(h.createdAt, now)) {
    if (!scheduled(h, d)) continue;
    run = h.log[d] ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
};

/* ---------- productivity ---------- */
export const taskRate = (ws: Workspace, from: string, to: string) => {
  const due = ws.tasks.filter((t) => t.kind === 'task' && t.dueDate >= from && t.dueDate <= to);
  const done = due.filter((t) => !isOpen(t) && (t.completedAt ?? '') <= to);
  return { due: due.length, done: done.length, rate: pct(done.length, due.length) };
};
/** Overall productivity = 60% tasks finished + 40% habits kept, using whichever parts have data. */
export const productivity = (ws: Workspace, from: string, to: string) => {
  const t = taskRate(ws, from, to), h = habitRate(ws.habits, from, to);
  if (!t.due && !h.due) return 0;
  if (!t.due) return h.rate;
  if (!h.due) return t.rate;
  return Math.round(t.rate * 0.6 + h.rate * 0.4);
};
/** Seven-day blocks ending today, so the newest point is always a full week. */
export const weeklyTrend = (ws: Workspace, weeks: number, now = today()) =>
  Array.from({ length: weeks }, (_, i) => {
    const to = addDays(now, (i - weeks + 1) * 7);
    const from = addDays(to, -6);
    return { from, to, score: productivity(ws, from, to), tasks: taskRate(ws, from, to).rate, habits: habitRate(ws.habits, from, to).rate };
  });

/* ---------- goals ---------- */
export const checklistProgress = (g: Pick<Goal, 'milestones' | 'steps'>) => {
  const all = [...g.milestones, ...g.steps];
  return pct(all.filter((x) => x.done).length, all.length);
};
export const expectedProgress = (g: Goal, now = today()) => {
  const span = diffDays(g.targetDate, g.createdAt);
  return span <= 0 ? 100 : clamp(Math.round((diffDays(now, g.createdAt) / span) * 100));
};
export const activeGoals = (ws: Workspace) => ws.goals.filter((g) => g.status !== 'completed');
export const goalHealth = (g: Goal, now = today()): 'done' | 'on-hold' | 'overdue' | 'behind' | 'on-track' =>
  g.status === 'completed' ? 'done'
    : g.status === 'on-hold' ? 'on-hold'
    : g.targetDate < now ? 'overdue'
    : expectedProgress(g, now) - g.progress > 15 ? 'behind' : 'on-track';
/** Goals untouched for two weeks or well behind the pace their target date needs. Most neglected first. */
export const neglectedGoals = (ws: Workspace, now = today()) =>
  activeGoals(ws).filter((g) => g.status !== 'on-hold')
    .map((g) => ({ goal: g, idle: diffDays(now, g.updatedAt), gap: expectedProgress(g, now) - g.progress }))
    .filter((x) => x.idle >= 14 || x.gap > 15)
    .sort((a, b) => b.idle + b.gap - (a.idle + a.gap));
/** Applies a new progress value, keeping status, history and completion date consistent. */
export const withProgress = (g: Goal, progress: number, note: string, now = today()): Goal => {
  const p = clamp(Math.round(progress));
  const completed = p === 100;
  return {
    ...g, progress: p, updatedAt: now,
    status: completed ? 'completed' : p > 0 && g.status !== 'on-hold' ? 'in-progress' : g.status === 'completed' ? 'not-started' : g.status,
    completedAt: completed ? g.completedAt ?? now : undefined,
    history: [...g.history, { date: now, progress: p, note }],
  };
};

/* ---------- projects ---------- */
export const projectSpend = (p: Project) => sum(p.expenses, (e) => e.amount);
/** With automatic progress on, a project's tasks and milestones decide the percentage. */
export const projectProgress = (ws: Workspace, p: Project) => {
  if (p.status === 'completed') return 100;
  if (!p.autoProgress) return p.progress;
  const tasks = ws.tasks.filter((t) => t.projectId === p.id && t.kind === 'task');
  const units = tasks.length + p.milestones.length;
  if (!units) return p.progress;
  const part = { todo: 0, doing: 0.4, review: 0.8, done: 1 } as const;
  return Math.round(((sum(tasks, (t) => part[t.stage]) + p.milestones.filter((m) => m.done).length) / units) * 100);
};

/* ---------- wellness ---------- */
export const sleepHours = (s: Pick<Sleep, 'bedtime' | 'wake'>) => {
  const d = toMinutes(s.wake) - toMinutes(s.bedtime);
  return Math.round(((d <= 0 ? d + 1440 : d) / 60) * 10) / 10;
};
