import type { Workspace } from '@/types';
import { addDays, diffDays, fmtTime, relDay, relMid, today } from './dates';
import { billsDue, outstanding } from './finance';
import { isHabitDue, neglectedGoals, projectProgress, projectSpend } from './metrics';
import { isOpen, isOverdue } from './tasks';
import { money, plural } from './util';

export type NoticeKind = 'overdue' | 'deadline' | 'goal' | 'habit' | 'project' | 'event' | 'finance';
export interface Notice { id: string; kind: NoticeKind; title: string; detail: string; route: string; weight: number }

/** Simulated notifications: computed from the user's records each time, so they are always current. */
export const buildNotices = (ws: Workspace, now = today()): Notice[] => {
  const out: Notice[] = [];
  const soon = addDays(now, 3);
  for (const t of ws.tasks) {
    if (!isOpen(t) || !t.dueDate) continue;
    if (isOverdue(t, now)) out.push({ id: `overdue:${t.id}:${t.dueDate}`, kind: 'overdue', title: t.title, detail: `Was due ${relMid(t.dueDate, now)}`, route: 'planner', weight: 0 });
    else if (t.dueDate <= soon && t.dueDate >= now && t.reminder)
      out.push({ id: `${t.kind}:${t.id}:${t.dueDate}`, kind: t.kind === 'event' ? 'event' : 'deadline', title: t.title, detail: `${relDay(t.dueDate, now)}${t.startTime ? ' at ' + fmtTime(t.startTime) : ''}`, route: 'planner', weight: 1 + diffDays(t.dueDate, now) });
  }
  for (const { goal, idle, gap } of neglectedGoals(ws, now).slice(0, 4))
    out.push({ id: `goal:${goal.id}:${goal.updatedAt}`, kind: 'goal', title: goal.title, detail: idle >= 14 ? `No update in ${idle} days` : `${gap} points behind the pace for its target date`, route: 'goals', weight: 4 });
  const open = ws.habits.filter((h) => isHabitDue(h, now) && !h.log[now]);
  if (open.length) out.push({ id: `habit:${now}`, kind: 'habit', title: `${plural(open.length, 'habit')} left today`, detail: open.slice(0, 3).map((h) => h.name).join(', ') + (open.length > 3 ? ' and more' : ''), route: 'habits', weight: 2 });
  for (const p of ws.projects) {
    if (p.status === 'completed') continue;
    const d = diffDays(p.deadline, now), prog = projectProgress(ws, p);
    if (d < 0) out.push({ id: `project-late:${p.id}:${p.deadline}`, kind: 'project', title: p.name, detail: `Deadline passed ${relMid(p.deadline, now)} at ${prog}%`, route: 'projects', weight: 0 });
    else if (d <= 14) out.push({ id: `project-due:${p.id}:${p.deadline}`, kind: 'project', title: p.name, detail: `Due in ${plural(d, 'day')}, ${prog}% complete`, route: 'projects', weight: 3 });
    const over = projectSpend(p) - p.budget;
    if (p.budget && over > 0) out.push({ id: `project-budget:${p.id}:${over}`, kind: 'project', title: `${p.name} is over budget`, detail: `${money(over, ws.currency)} above plan`, route: 'projects', weight: 2 });
  }
  for (const o of ws.obligations) {
    const left = outstanding(ws, o);
    const d = diffDays(o.dueDate, now);
    if (left > 0 && d <= 7) out.push({ id: `money:${o.id}:${o.dueDate}`, kind: 'finance', title: o.kind === 'payable' ? `Payment to ${o.party}` : `Collect from ${o.party}`, detail: `${money(left, ws.currency)}, due ${relMid(o.dueDate, now)}`, route: 'finance', weight: d < 0 ? 0 : 2 });
  }
  for (const x of billsDue(ws, now)) {
    const d = diffDays(x.due, now);
    out.push({ id: `bill:${x.bill.id}:${x.due}`, kind: 'finance', title: `${x.bill.name} bill`, detail: `${x.status === 'unset' ? 'Amount not entered' : money(x.left, ws.currency)}, due ${relMid(x.due, now)}`, route: 'finance--bills', weight: d < 0 ? 0 : 2 });
  }
  return out.filter((n) => !ws.dismissedNotifications.includes(n.id)).sort((a, b) => a.weight - b.weight);
};
