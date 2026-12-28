import type { CoachAction, CoachRun, Goal, Task, Workspace } from '@/types';
import { PRIORITY_RANK } from '@/data/options';
import { addDays, diffDays, fmtDate, fmtDay, fmtTime, fmtWeekday, monthKey, relMid, startOfWeek, today, weekday } from '@/lib/dates';
import { byCategory, inMonth, summary } from '@/lib/finance';
import { activeGoals, habitRate, isHabitDue, neglectedGoals, productivity, projectProgress, projectSpend, streak, taskRate } from '@/lib/metrics';
import { byUrgency, isOpen, isOverdue } from '@/lib/tasks';
import { money, plural, uid } from '@/lib/util';
import type { CoachProvider, CoachReply } from './index';

const act = (label: string, run: CoachRun): CoachAction => ({ id: uid(), label, run });
const open = (label: string, route: string) => act(label, { kind: 'open', route });
const has = (m: string, ...w: string[]) => w.some((x) => m.includes(x));

const prioritize = (ws: Workspace): CoachReply => {
  const T = today();
  const score = (t: Task) => PRIORITY_RANK[t.priority] * 2 - (isOverdue(t) ? 3 : 0) + (t.dueDate > T ? 3 : 0);
  const pool = ws.tasks.filter((t) => t.kind === 'task' && isOpen(t) && t.dueDate && t.dueDate <= addDays(T, 2)).sort((a, b) => score(a) - score(b) || byUrgency(a, b));
  if (!pool.length) return { text: 'You have nothing pressing in the next two days. That makes today a good day to move a goal forward instead of reacting.', points: activeGoals(ws).slice(0, 2).map((g) => ({ title: g.title, detail: `At ${g.progress}%. Next: ${[...g.milestones, ...g.steps].find((x) => !x.done)?.title ?? 'choose the next step'}` })), actions: [open('Open goals', 'goals')] };
  const top = pool.slice(0, 3), late = pool.filter((t) => isOverdue(t)).length;
  const blocks = ['08:30', '10:30', '14:00'];
  const loose = top.map((t, i) => ({ t, at: blocks[i] })).filter(({ t }) => !t.startTime || t.dueDate !== T);
  return {
    text: `Focus on ${top.length === 1 ? 'one thing' : `these ${top.length}`} today.${late ? ` ${plural(late, 'item is', 'items are')} already overdue, so I weighed those first.` : ''}`,
    points: top.map((t) => ({ title: t.title, detail: isOverdue(t) ? `Overdue since ${fmtDay(t.dueDate)}. ${t.priority === 'critical' ? 'Critical, clear it before anything else.' : 'Finish it or set an honest new date.'}` : `${t.priority[0].toUpperCase() + t.priority.slice(1)} priority, due ${relMid(t.dueDate)}${t.startTime ? ' at ' + fmtTime(t.startTime) : ''}.` })),
    closing: pool.length > 3 ? `The other ${plural(pool.length - 3, 'task')} can wait until these are done.` : 'Protect the first block of your day for number one.',
    actions: [...(loose.length ? [act('Block time for these today', { kind: 'schedule', items: loose.map(({ t, at }) => ({ taskId: t.id, dueDate: T, startTime: at })) })] : []), open('Open planner', 'planner')],
  };
};

const neglected = (ws: Workspace): CoachReply => {
  const n = neglectedGoals(ws).slice(0, 3);
  if (!activeGoals(ws).length) return { text: 'You have no active goals yet, so nothing is being neglected. Start with one goal that would matter most a year from now.', actions: [open('Open goals', 'goals')] };
  if (!n.length) return { text: 'None right now. Every active goal was updated in the last two weeks and is close to its needed pace.', actions: [open('Open goals', 'goals')] };
  const T = today();
  return {
    text: `${n.length === 1 ? 'One goal needs' : `${n.length} goals need`} your attention.`,
    points: n.map(({ goal, idle, gap }) => ({ title: goal.title, detail: `${idle >= 14 ? `No update in ${idle} days. ` : ''}${gap > 0 ? `At ${goal.progress}%, about ${gap} points behind a steady pace.` : `At ${goal.progress}%.`}` })),
    closing: 'Neglect usually means the next step is too big or has no time set aside. One short block each this week is enough to restart.',
    actions: [act('Add a restart block for each', { kind: 'add-tasks', tasks: n.map(({ goal }, i) => ({ title: `30 minutes: ${[...goal.steps, ...goal.milestones].find((s) => !s.done)?.title ?? goal.title}`, dueDate: addDays(T, i + 1), startTime: '17:00', goalId: goal.id })) }), open('Open goals', 'goals')],
  };
};

const projects = (ws: Workspace, m: string): CoachReply => {
  const live = ws.projects.filter((p) => p.status !== 'completed' && p.status !== 'planned');
  if (!live.length) return { text: 'There are no active projects in your records yet.', actions: [open('Open projects', 'projects')] };
  const named = live.filter((p) => p.name.toLowerCase().split(' ').some((w) => w.length > 4 && w !== 'project' && m.includes(w)));
  const list = (named.length ? named : live).sort((a, b) => a.deadline.localeCompare(b.deadline)).slice(0, 4);
  const T = today();
  const facts = list.map((p) => {
    const v = projectProgress(ws, p), used = Math.min(100, Math.max(0, Math.round((diffDays(T, p.startDate) / Math.max(1, diffDays(p.deadline, p.startDate))) * 100)));
    return { p, v, risk: used - v, over: p.budget ? projectSpend(p) - p.budget : 0 };
  });
  const worst = [...facts].sort((a, b) => b.risk + (b.over > 0 ? 20 : 0) - (a.risk + (a.over > 0 ? 20 : 0)))[0];
  return {
    text: list.length === 1 ? `Here is where ${list[0].name} stands.` : `You have ${plural(live.length, 'project')} in motion. Watch ${worst.p.name} most closely.`,
    points: facts.map(({ p, v, risk, over }) => ({ title: `${p.name}: ${v}%`, detail: `Due ${fmtDate(p.deadline)}. ${risk > 15 ? 'Progress is behind the time already used.' : 'Progress matches the time used.'}${over > 0 ? ` Over budget by ${money(over, ws.currency)}.` : ''}` })),
    closing: worst.over > 0 ? 'Agree the extra cost with the client or adjust scope this week, before more is spent.' : 'Ask each owner for one thing that could delay them. It surfaces problems early.',
    actions: [open(`Open ${worst.p.name}`, 'project--' + worst.p.id), act('Add a project check-in for tomorrow', { kind: 'add-tasks', tasks: [{ title: `Check in on ${worst.p.name}`, dueDate: addDays(T, 1), startTime: '09:00', priority: 'high' }] })],
  };
};

const week = (ws: Workspace): CoachReply => {
  const T = today();
  const late = ws.tasks.filter((t) => isOverdue(t)).sort(byUrgency);
  const from = weekday(T) === 0 || weekday(T) === 6 ? addDays(startOfWeek(T), 7) : T;
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i)).filter((d) => ![0, 6].includes(weekday(d))).slice(0, 5);
  const load = days.map((d) => ({ d, ts: ws.tasks.filter((t) => t.dueDate === d && isOpen(t)) }));
  const slots: { taskId: string; dueDate: string }[] = [];
  const count = new Map(load.map((l) => [l.d, l.ts.length]));
  late.slice(0, 5).forEach((t) => { const d = [...count].sort((a, b) => a[1] - b[1])[0][0]; count.set(d, count.get(d)! + 1); slots.push({ taskId: t.id, dueDate: d }); });
  const g = neglectedGoals(ws)[0]?.goal ?? activeGoals(ws)[0];
  return {
    text: 'Here is a balanced shape for your next working days, based on what is already on your calendar.',
    points: load.map(({ d, ts }) => ({ title: `${fmtWeekday(d)} ${fmtDay(d)}: ${plural(ts.length, 'item')}`, detail: ts.length ? ts.sort(byUrgency).slice(0, 3).map((t) => t.title).join('. ') + '.' : g ? `Open. Good day for “${g.title}”.` : 'Open. Keep it for deep work.' })),
    closing: slots.length ? `You also carry ${plural(late.length, 'overdue task')}. I can place ${slots.length === 1 ? 'it' : 'them'} on your lightest days.` : 'Nothing is overdue, so keep one afternoon free for the unexpected.',
    actions: [...(slots.length ? [act('Place overdue tasks on light days', { kind: 'schedule', items: slots })] : []), open('Open planner', 'planner')],
  };
};

const improve = (ws: Workspace): CoachReply => {
  const T = today(), ago = addDays(T, -29);
  const weak = ws.habits.map((h) => ({ h, r: habitRate([h], ago, T) })).filter((x) => x.r.due > 4).sort((a, b) => a.r.rate - b.r.rate)[0];
  const tr = taskRate(ws, ago, addDays(T, -1)), txs = inMonth(ws, monthKey(T)), cats = byCategory(txs);
  const over = ws.budgets.map((b) => ({ b, used: cats.find((c) => c.category === b.category)?.amount ?? 0 })).filter((x) => x.used > x.b.limit).sort((a, b) => b.used - b.b.limit - (a.used - a.b.limit))[0];
  const goal = neglectedGoals(ws)[0];
  const points = [
    weak && weak.r.rate < 85 && { title: `${weak.h.name}: kept ${weak.r.rate}% of the time`, detail: 'Your least steady habit. Make it smaller, or tie it to something you already do daily.' },
    tr.due > 0 && tr.rate < 90 && { title: `Finish more of what you plan: ${tr.rate}%`, detail: `${tr.due - tr.done} of ${tr.due} tasks from the last 30 days are still open. Plan fewer and finish them.` },
    over && { title: `${over.b.category} is over budget`, detail: `${money(over.used - over.b.limit, ws.currency)} above your ${money(over.b.limit, ws.currency)} limit this month.` },
    goal && { title: `Restart “${goal.goal.title}”`, detail: goal.idle >= 14 ? `It has been quiet for ${goal.idle} days.` : `It is ${goal.gap} points behind pace.` },
  ].filter(Boolean) as { title: string; detail: string }[];
  if (!points.length) return { text: 'Nothing stands out as weak in the last 30 days. Keep the same rhythm, and raise one target slightly.', actions: [open('Open reviews', 'reviews')] };
  return { text: `Over the last 30 days, ${points.length === 1 ? 'one area stands' : 'these areas stand'} out. Pick one, not all.`, points: points.slice(0, 3), closing: `My suggestion is to start with the first. Small and steady will beat a big push.`, actions: [act('Save this to my vault', { kind: 'save-note', title: `What to improve, ${fmtDay(T)}`, category: 'Important lessons', body: points.slice(0, 3).map((p) => `${p.title}\n${p.detail}`).join('\n\n') }), open('Open reviews', 'reviews')] };
};

const breakdown = (ws: Workspace, m: string): CoachReply => {
  const gs = activeGoals(ws);
  if (!gs.length) return { text: 'Add a goal first, and I can help split it into steps.', actions: [open('Open goals', 'goals')] };
  const words = (g: Goal) => g.title.toLowerCase().split(/\W+/).filter((w) => w.length > 4);
  const g = gs.find((x) => words(x).some((w) => m.includes(w))) ?? [...gs].sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || a.progress - b.progress)[0];
  const T = today();
  const left = [...g.steps, ...g.milestones].filter((x) => !x.done).map((x) => x.title);
  const titles = [left[0] ?? `Write what done looks like for “${g.title}”`, `List what could block it, and who can help`, left[1] ?? 'Finish one visible piece of it', 'Review progress and choose the next three steps'];
  const at = [1, 2, 5, 8];
  return { text: `Let’s break down “${g.title}”. It is at ${g.progress}% with ${plural(Math.max(0, diffDays(g.targetDate, T)), 'day')} left. Here are the next four moves.`, points: titles.map((t, i) => ({ title: t, detail: `By ${fmtDay(addDays(T, at[i]))}, about ${[45, 20, 90, 20][i]} minutes` })), closing: 'Each one fits in a single sitting, so you can always start.', actions: [act('Add these four tasks', { kind: 'add-tasks', tasks: titles.map((title, i) => ({ title, dueDate: addDays(T, at[i]), goalId: g.id, priority: i === 0 ? 'high' : 'medium' })) }), open('Open this goal', 'goal--' + g.id)] };
};

const ideas = (ws: Workspace): CoachReply => {
  const n = ws.notes.filter((x) => ['Business ideas', 'Future ideas'].includes(x.category)).sort((a, b) => +b.favorite - +a.favorite || b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4);
  if (!n.length) return { text: 'Your vault has no business ideas yet. Write down three, even rough ones, and I will help you sort them.', actions: [open('Open vault', 'vault')] };
  return { text: `You have saved ${plural(n.length, 'idea')} worth sorting. Test each against three questions: who pays, how soon, and what it takes away from current work.`, points: n.map((x, i) => ({ title: x.title, detail: i === 0 ? 'Test first. Ask two real customers about it this week.' : i === 1 ? 'Test next. Estimate the cost of the smallest version.' : 'Keep for later. Review next quarter.' })), closing: 'One idea in testing at a time is plenty while you are running active projects.', actions: [act('Add a customer test for the first', { kind: 'add-tasks', tasks: [{ title: `Ask two customers about: ${n[0].title}`, dueDate: addDays(today(), 3), priority: 'medium' }] }), open('Open vault', 'vault')] };
};

const progress = (ws: Workspace): CoachReply => {
  const T = today(), now = productivity(ws, addDays(T, -6), T), was = productivity(ws, addDays(T, -13), addDays(T, -7));
  const t = taskRate(ws, addDays(T, -6), T), h = habitRate(ws.habits, addDays(T, -6), T), best = [...ws.habits].sort((a, b) => streak(b) - streak(a))[0];
  const done = ws.tasks.filter((x) => !isOpen(x) && (x.completedAt ?? '') >= addDays(T, -6)).length;
  return { text: `Your productivity over the last seven days is ${now}%, ${now === was ? 'the same as' : now > was ? `up ${now - was} points from` : `down ${was - now} points from`} the week before.`, points: [{ title: `${plural(done, 'task')} completed`, detail: `${t.done} of ${t.due} tasks due this week are finished.` }, { title: `Habits kept ${h.rate}%`, detail: best ? `Strongest run: ${best.name}, ${plural(streak(best), 'day')}.` : 'Add a habit to begin a streak.' }], closing: now >= was ? 'What made this week work? Write it down in your weekly review so you can repeat it.' : 'One slower week is information, not failure. Look at what crowded out your plan.', actions: [open('Write weekly review', 'reviews')] };
};

const finance = (ws: Workspace): CoachReply => {
  const s = summary(inMonth(ws, monthKey(today()))), top = byCategory(inMonth(ws, monthKey(today()))).slice(0, 2), c = ws.currency;
  if (!ws.transactions.length) return { text: 'There are no transactions yet. Record this week’s income and spending, and I can summarize your position.', actions: [open('Open finance', 'finance')] };
  return { text: `This month ${money(s.cashIn, c)} came in and ${money(s.cashOut, c)} went out, a net of ${money(s.net, c)}.`, points: top.map((x) => ({ title: `${x.category}: ${money(x.amount, c)}`, detail: 'One of your two largest expense areas this month.' })), closing: 'This is a summary of your own records, not financial advice.', actions: [open('Open finance', 'finance')] };
};

const habits = (ws: Workspace): CoachReply => {
  const T = today(), left = ws.habits.filter((h) => isHabitDue(h, T) && !h.log[T]);
  if (!ws.habits.length) return { text: 'Start with one habit you could keep on your worst day. Two minutes is enough.', actions: [open('Open habits', 'habits')] };
  return { text: left.length ? `You have ${plural(left.length, 'habit')} left today.` : 'Every habit scheduled for today is done.', points: left.slice(0, 4).map((h) => ({ title: h.name, detail: streak(h) ? `Keeps a run of ${plural(streak(h), 'day')} alive.` : 'Today can be day one.' })), closing: 'Never miss twice. One gap is normal, two is a new pattern.', actions: [open('Open habits', 'habits')] };
};

export const answer = (message: string, ws: Workspace): CoachReply => {
  const m = message.toLowerCase();
  if (has(m, 'neglect', 'forgot', 'ignoring', 'stuck')) return neglected(ws);
  if (has(m, 'break', 'smaller', 'split', 'steps')) return breakdown(ws, m);
  if (has(m, 'idea')) return ideas(ws);
  if (has(m, 'week')) return has(m, 'productive', 'how was', 'review') ? progress(ws) : week(ws);
  if (has(m, 'improve', 'better', 'weak', 'month')) return improve(ws);
  if (has(m, 'project', 'client', 'business')) return projects(ws, m);
  if (has(m, 'money', 'spend', 'budget', 'finance', 'saving', 'cash', 'debt')) return finance(ws);
  if (has(m, 'habit', 'streak', 'discipline', 'routine')) return habits(ws);
  if (has(m, 'productiv', 'progress', 'doing', 'reflect', 'review')) return progress(ws);
  if (has(m, 'priorit', 'today', 'focus', 'first', 'plan', 'tomorrow', 'task')) return prioritize(ws);
  if (has(m, 'goal')) return breakdown(ws, m);
  return { text: 'I am a simulated coach, so I can only answer from set topics using your records. I can help with priorities, neglected goals, projects, your week, habits, money, ideas, or breaking a goal into steps.', closing: 'Try one of the suggested questions.' };
};

export const simulatedCoach: CoachProvider = {
  simulated: true,
  reply: (message, ws) => new Promise((done) => setTimeout(() => done(answer(message, ws)), 650)),
};
