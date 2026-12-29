import type { Recurrence, Task } from '@/types';
import { PRIORITY_RANK } from '@/data/options';
import { addDays, addMonths, diffDays, monthEnd, monthKey, monthStart, today, weekday } from './dates';
import { uid } from './util';

export const isOpen = (t: Task) => t.stage !== 'done';
export const isOverdue = (t: Task, now = today()) => t.kind === 'task' && isOpen(t) && !!t.dueDate && t.dueDate < now;

/** The remembered day only applies while the date sits on a month's last day; a date the user moved stands on its own. */
const monthDay = (t: Pick<Task, 'dueDate' | 'monthDay'>) =>
  Math.max(+t.dueDate.slice(8), t.dueDate === monthEnd(monthKey(t.dueDate)) ? t.monthDay ?? 0 : 0);
const inMonths = (d: string, n: number, day: number) => {
  const m = monthKey(addMonths(monthStart(monthKey(d)), n)), last = monthEnd(m);
  return `${m}-${String(Math.min(day, +last.slice(8))).padStart(2, '0')}`;
};
export const nextDate = (d: string, r: Recurrence, day = +d.slice(8)): string => {
  if (r === 'daily') return addDays(d, 1);
  if (r === 'weekly') return addDays(d, 7);
  if (r === 'monthly') return inMonths(d, 1, day);
  if (r === 'weekdays') {
    let n = addDays(d, 1);
    while ([0, 6].includes(weekday(n))) n = addDays(n, 1);
    return n;
  }
  return d;
};

/** True when an open recurring task will come round again on `date` (a projected, not yet real, occurrence). */
export const projectsOnto = (t: Task, date: string) => {
  if (t.recurrence === 'none' || !isOpen(t) || !t.dueDate || date <= t.dueDate) return false;
  if (t.recurrence === 'daily') return true;
  if (t.recurrence === 'weekdays') return ![0, 6].includes(weekday(date));
  if (t.recurrence === 'weekly') return diffDays(date, t.dueDate) % 7 === 0;
  const months = (+date.slice(0, 4) - +t.dueDate.slice(0, 4)) * 12 + (+date.slice(5, 7) - +t.dueDate.slice(5, 7));
  return months > 0 && inMonths(t.dueDate, months, monthDay(t)) === date;
};

/** Moves a task to a stage. Completing a recurring task creates its next occurrence; reopening it takes that back. */
export const setStage = (tasks: Task[], id: string, stage: Task['stage'], now = today()): Task[] => {
  const t = tasks.find((x) => x.id === id);
  if (!t || t.stage === stage) return tasks;
  const spawned = t.stage === 'done' && t.nextId;
  const next = tasks
    .filter((x) => !(spawned && x.id === spawned && x.stage === 'todo'))
    .map((x) => (x.id === id ? { ...x, stage, completedAt: stage === 'done' ? now : undefined, nextId: undefined } : x));
  if (stage === 'done' && t.recurrence !== 'none' && t.dueDate) {
    // A long-overdue recurring task resumes from today instead of piling up missed copies.
    const day = monthDay(t);
    let due = nextDate(t.dueDate, t.recurrence, day);
    while (due < now) due = nextDate(due, t.recurrence, day);
    const twin = tasks.some((x) => x.id !== id && x.title === t.title && x.dueDate === due);
    if (!twin) {
      const nextId = uid();
      next.push({ ...t, id: nextId, dueDate: due, stage: 'todo', completedAt: undefined, nextId: undefined, monthDay: t.recurrence === 'monthly' ? day : undefined, createdAt: now });
      return next.map((x) => (x.id === id ? { ...x, nextId } : x));
    }
  }
  return next;
};

export const byUrgency = (a: Task, b: Task) =>
  PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
  (a.dueDate || '9999').localeCompare(b.dueDate || '9999') ||
  (a.startTime || '99').localeCompare(b.startTime || '99');
export const byTime = (a: Task, b: Task) =>
  (a.dueDate || '9999').localeCompare(b.dueDate || '9999') ||
  (a.startTime || '99').localeCompare(b.startTime || '99') ||
  PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
