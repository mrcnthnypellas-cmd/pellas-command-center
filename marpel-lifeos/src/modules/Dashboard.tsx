import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, GripVertical, LayoutGrid, Maximize2, Plus, X } from 'lucide-react';
import type { ModuleId, WidgetPlacement, Workspace } from '@/types';
import { addDays, fmtDay, fmtLong, fmtMonthShort, fmtTime, fromMinutes, monthKey, relDay, relMid, startOfWeek, today } from '@/lib/dates';
import { summary, inMonth, monthlySeries, netWorth } from '@/lib/finance';
import { activeGoals, goalHealth, habitRate, isHabitDue, productivity, projectProgress, streak, weeklyTrend } from '@/lib/metrics';
import { buildNotices } from '@/lib/notifications';
import { byTime, byUrgency, isOpen, isOverdue } from '@/lib/tasks';
import { cx, money, moneyShort, plural } from '@/lib/util';
import { hasModule, store, useMe, useWs } from '@/state/store';
import { go, toast } from '@/state/ui';
import { DEFAULT_WIDGETS } from '@/data/seed';
import { Dial, useMinute } from '@/components/Dial';
import { ChartPanel, Ring } from '@/components/charts';
import { TaskList } from '@/components/records';
import { Bar, Button, Empty, Figures, IconButton, Panel, Tag, Tick } from '@/components/ui';
import { editGoal, editProject, editTask, tickHabit } from './editors';

const More = ({ to, children = 'View all' }: { to: string; children?: string }) => <a href={'#' + to} className="btn btn-text">{children}</a>;

const Day = () => {
  const ws = useWs(), me = useMe()!, now = useMinute(), T = today();
  const mine = ws.tasks.filter((t) => t.dueDate === T);
  const top = ws.tasks.filter((t) => t.kind === 'task' && isOpen(t) && t.dueDate && t.dueDate <= T).sort(byUrgency).slice(0, 4);
  const next = mine.filter((t) => isOpen(t) && t.startTime && t.startTime >= fromMinutes(now)).sort(byTime)[0];
  const done = mine.filter((t) => !isOpen(t)).length;
  const h = Math.floor(now / 60);
  const planner = hasModule(me, 'planner');
  return (
    <section className="panel grid items-center gap-x-8 gap-y-5 overflow-hidden bg-[radial-gradient(70%_120%_at_22%_40%,var(--color-glow),var(--color-panel)_72%)] p-5 md:p-7 xl:grid-cols-[minmax(0,410px)_1fr]">
      <Dial tasks={planner ? mine : []} now={now} onPick={(t) => editTask({ rec: t })}>
        <span className="font-display text-[36px] leading-none sm:text-[42px]">{fmtTime(fromMinutes(now)).replace(/ .M/, '')}</span>
        <span className="mt-2 text-sm leading-snug text-soft">{!planner ? '' : next ? <>Next at {fmtTime(next.startTime)}<br /><span className="line-clamp-2 text-champagne">{next.title}</span></> : 'No more blocks today'}</span>
      </Dial>
      <div className="max-xl:order-first">
        <p className="text-soft">{fmtLong(T)}</p>
        <h1 className="mt-1 font-display text-[32px] leading-[1.1] sm:text-[42px]">{h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'}, {me.name.split(' ')[0]}</h1>
        {planner && <>
          <p className="mt-2 text-soft">{mine.length ? `${done} of ${plural(mine.length, 'item')} done today.` : 'Nothing is planned for today yet.'}</p>
          <div className="mt-5 flex items-center justify-between"><h2 className="text-[17px] font-semibold">Today’s priorities</h2><Button kind="text" icon={Plus} onClick={() => editTask()}>Add</Button></div>
          <div className="-mx-5 border-t border-line pt-1 xl:mr-0"><TaskList tasks={top} empty="No open priorities. Plan something that matters." /></div>
        </>}
      </div>
    </section>
  );
};

const FiguresWidget = ({ ws }: { ws: Workspace }) => {
  const T = today(), week = startOfWeek(T);
  const tasks = ws.tasks.filter((t) => t.kind === 'task'), late = tasks.filter((t) => isOverdue(t)).length;
  const p = productivity(ws, addDays(T, -6), T), before = productivity(ws, addDays(T, -13), addDays(T, -7));
  const h = habitRate(ws.habits, addDays(T, -6), T);
  const m = summary(inMonth(ws, monthKey(T)));
  const me = useMe()!;
  return <Figures items={[
    { label: 'Productivity, 7 days', value: p + '%', note: p === before ? 'Same as last week' : `${Math.abs(p - before)} points ${p > before ? 'up' : 'down'}`, tone: p >= before ? 'good' : 'warn', onClick: () => go('reviews') },
    { label: 'Pending tasks', value: tasks.filter(isOpen).length, note: late ? `${late} overdue` : 'None overdue', tone: late ? 'bad' : 'good', onClick: () => go('planner') },
    { label: 'Completed this week', value: tasks.filter((t) => (t.completedAt ?? '') >= week).length, note: 'Since Monday', onClick: () => go('planner') },
    { label: 'Active goals', value: activeGoals(ws).length, note: `${ws.goals.length - activeGoals(ws).length} completed`, onClick: () => go('goals') },
    { label: 'Habits kept', value: h.rate + '%', note: `${h.done} of ${h.due} in 7 days`, onClick: () => go('habits') },
    ...(hasModule(me, 'finance') ? [{ label: 'Net cash this month', value: moneyShort(m.net, ws.currency), note: m.net >= 0 ? 'More in than out' : 'More out than in', tone: (m.net >= 0 ? 'good' : 'bad') as 'good' | 'bad', onClick: () => go('finance') }] : []),
  ]} />;
};

const Trend = ({ ws }: { ws: Workspace }) => {
  const t = weeklyTrend(ws, 10);
  return <ChartPanel className="h-full" title="Productivity by week" labels={t.map((x) => fmtDay(x.to))} max={100} fmt={(n) => Math.round(n) + '%'}
    series={[{ name: 'Overall', color: 'var(--color-s1)', values: t.map((x) => x.score) }]} action={<More to="reviews">Review</More>} />;
};
const Deadlines = ({ ws }: { ws: Workspace }) => {
  const T = today();
  const rows = [
    ...ws.tasks.filter((t) => isOpen(t) && t.dueDate > T).map((t) => ({ id: t.id, title: t.title, date: t.dueDate, kind: t.kind === 'event' ? 'Event' : 'Task', run: () => editTask({ rec: t }) })),
    ...ws.projects.filter((p) => p.status !== 'completed' && p.deadline >= T).map((p) => ({ id: p.id, title: p.name, date: p.deadline, kind: 'Project', run: () => go('project--' + p.id) })),
    ...activeGoals(ws).filter((g) => g.targetDate >= T).map((g) => ({ id: g.id, title: g.title, date: g.targetDate, kind: 'Goal', run: () => go('goal--' + g.id) })),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 5);
  return (
    <Panel flush title="Upcoming deadlines" className="h-full" action={<More to="planner" />}>
      {rows.length ? <ul>{rows.map((r) => <li key={r.id}><button type="button" onClick={r.run} className="row-hover flex min-h-[50px] w-full items-center gap-4 px-5 py-2 text-left"><span className="w-[74px] flex-none text-sm text-champagne">{relDay(r.date)}</span><span className="flex-1 leading-snug">{r.title}<span className="block text-[13px] text-mute">{r.kind}</span></span></button></li>)}</ul> : <p className="px-5 py-4 text-sm text-mute">No deadlines ahead.</p>}
    </Panel>
  );
};
const Goals = ({ ws }: { ws: Workspace }) => {
  const gs = activeGoals(ws).sort((a, b) => a.targetDate.localeCompare(b.targetDate)).slice(0, 5);
  return (
    <Panel flush title="Active goals" className="h-full" action={<More to="goals" />}>
      {gs.length ? <ul>{gs.map((g) => {
        const s = goalHealth(g);
        return <li key={g.id}><a href={'#goal--' + g.id} className="row-hover block px-5 py-3"><span className="mb-2 flex items-start justify-between gap-3"><span className="leading-snug">{g.title}</span><span className="flex flex-none items-center gap-2 text-sm">{(s === 'behind' || s === 'overdue') && <Tag tone="warn">{s === 'behind' ? 'Behind' : 'Overdue'}</Tag>}{g.progress}%</span></span><Bar value={g.progress} label={g.title} /></a></li>;
      })}</ul> : <Empty icon={Check} title="No active goals" body="Set one goal that would change this year." action={<Button onClick={() => editGoal()}>Add a goal</Button>} />}
    </Panel>
  );
};
const Habits = ({ ws }: { ws: Workspace }) => {
  const T = today(), due = ws.habits.filter((h) => isHabitDue(h, T) || h.log[T]);
  const n = due.filter((h) => h.log[T]).length;
  return (
    <Panel title="Habits today" className="h-full" action={<More to="habits" />}>
      {due.length ? <>
        <div className="mb-3 flex items-center gap-4"><Ring value={Math.round((n / due.length) * 100)} size={76} label="Habits today" /><p className="text-soft">{n} of {due.length} kept today</p></div>
        <ul>{due.slice(0, 6).map((h) => <li key={h.id} className="flex items-center gap-2.5"><Tick on={!!h.log[T]} label={h.name} onClick={() => tickHabit(h.id, T)} /><span className="flex-1">{h.name}</span><span className="text-[13px] text-mute">{plural(streak(h), 'day')}</span></li>)}</ul>
      </> : <p className="text-sm text-mute">No habits are scheduled today.</p>}
    </Panel>
  );
};
const Finance = ({ ws }: { ws: Workspace }) => {
  const s = monthlySeries(ws, monthKey(today()), 6);
  return <ChartPanel className="h-full" title={`Cash flow. Net worth ${moneyShort(netWorth(ws).total, ws.currency)}`} kind="bar" labels={s.map((x) => fmtMonthShort(x.month))} fmt={(n) => moneyShort(n, ws.currency)} action={<More to="finance">Finance</More>}
    series={[{ name: 'Cash in', color: 'var(--color-s1)', values: s.map((x) => x.cashIn) }, { name: 'Cash out', color: 'var(--color-s2)', values: s.map((x) => x.cashOut) }]} />;
};
const Reminders = ({ ws }: { ws: Workspace }) => {
  const n = buildNotices(ws).slice(0, 5);
  return (
    <Panel flush title="Reminders" className="h-full" action={<More to="notifications" />}>
      {n.length ? <ul>{n.map((x) => <li key={x.id}><a href={'#' + x.route} className="row-hover block px-5 py-2.5 leading-snug">{x.title}<span className={cx('block text-[13px]', x.weight === 0 ? 'text-bad' : 'text-mute')}>{x.detail}</span></a></li>)}</ul> : <p className="px-5 py-4 text-sm text-mute">You are all caught up.</p>}
    </Panel>
  );
};
const Projects = ({ ws }: { ws: Workspace }) => {
  const ps = ws.projects.filter((p) => p.status === 'active' || p.status === 'on-hold').sort((a, b) => a.deadline.localeCompare(b.deadline)).slice(0, 5);
  return (
    <Panel flush title="Business project progress" className="h-full" action={<More to="projects" />}>
      {ps.length ? <ul>{ps.map((p) => { const v = projectProgress(ws, p); return <li key={p.id}><a href={'#project--' + p.id} className="row-hover block px-5 py-3"><span className="mb-2 flex items-start justify-between gap-3"><span className="leading-snug">{p.name}<span className="block text-[13px] text-mute">{ws.businesses.find((b) => b.id === p.businessId)?.name ?? 'Personal'} · due {relMid(p.deadline)}</span></span><span className="text-sm">{v}%</span></span><Bar value={v} label={p.name} /></a></li>; })}</ul>
        : <Empty icon={Check} title="No active projects" body="Projects you start appear here with their progress." action={<Button onClick={() => editProject()}>Add a project</Button>} />}
    </Panel>
  );
};
const Completed = ({ ws }: { ws: Workspace }) => (
  <Panel flush title="Recently completed" className="h-full"><TaskList dense tasks={ws.tasks.filter((t) => !isOpen(t)).sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? '')).slice(0, 5)} empty="Finished tasks appear here." /></Panel>
);
const Pending = ({ ws }: { ws: Workspace }) => (
  <Panel flush title="Pending tasks" className="h-full" action={<More to="planner" />}><TaskList dense tasks={ws.tasks.filter((t) => t.kind === 'task' && isOpen(t)).sort(byTime).slice(0, 6)} empty="No pending tasks." /></Panel>
);
const Vision = ({ ws }: { ws: Workspace }) => (
  <Panel title="One-year vision" className="h-full" action={<More to="vision">Open</More>}><p className="font-display text-[21px] leading-snug text-champagne">{ws.visionStatements[1] || 'Write the year you are working toward.'}</p></Panel>
);
const Balances = ({ ws }: { ws: Workspace }) => {
  const n = netWorth(ws);
  return <Panel title="Balances" className="h-full" action={<More to="finance">Finance</More>}><dl className="space-y-3">{([['Cash', n.cash], ['Savings', n.savings], ['Receivables', n.receivables], ['Debts payable', -n.payables], ['Net worth', n.total]] as const).map(([l, v]) => <div key={l} className="flex justify-between gap-3 last:border-t last:border-line last:pt-3 last:font-semibold"><dt className="text-soft">{l}</dt><dd>{money(Math.round(v), ws.currency)}</dd></div>)}</dl></Panel>;
};

const WIDGETS: Record<string, { label: string; module?: ModuleId; C: (p: { ws: Workspace }) => React.ReactNode }> = {
  figures: { label: 'Key figures', C: FiguresWidget },
  trend: { label: 'Productivity by week', C: Trend },
  deadlines: { label: 'Upcoming deadlines', module: 'planner', C: Deadlines },
  goals: { label: 'Active goals', module: 'goals', C: Goals },
  habits: { label: 'Habits today', module: 'habits', C: Habits },
  finance: { label: 'Cash flow', module: 'finance', C: Finance },
  reminders: { label: 'Reminders', C: Reminders },
  projects: { label: 'Project progress', module: 'projects', C: Projects },
  completed: { label: 'Recently completed', module: 'planner', C: Completed },
  pending: { label: 'Pending tasks', module: 'planner', C: Pending },
  vision: { label: 'One-year vision', module: 'vision', C: Vision },
  balances: { label: 'Balances', module: 'finance', C: Balances },
};
const SPAN = { 1: 'xl:col-span-2', 2: 'xl:col-span-4', 3: 'md:col-span-2 xl:col-span-6' };

export const Dashboard = () => {
  const ws = useWs(), me = useMe()!;
  const [edit, setEdit] = useState(false), [drag, setDrag] = useState<string | null>(null);
  const can = (id: string) => WIDGETS[id] && (!WIDGETS[id].module || hasModule(me, WIDGETS[id].module!));
  const shown = useMemo(() => ws.widgets.filter((w) => can(w.id)), [ws.widgets, me]); // eslint-disable-line react-hooks/exhaustive-deps
  const save = (widgets: WidgetPlacement[]) => store().patch(() => ({ widgets }));
  const swap = (id: string, to: string) => {
    const a = [...ws.widgets], i = a.findIndex((w) => w.id === id), j = a.findIndex((w) => w.id === to);
    if (i < 0 || j < 0) return;
    const [x] = a.splice(i, 1);
    a.splice(j, 0, x);
    save(a);
  };
  const missing = Object.keys(WIDGETS).filter((id) => can(id) && !ws.widgets.some((w) => w.id === id));
  return (
    <div className="enter mx-auto max-w-[1320px] space-y-5">
      <Day />
      <div className="flex flex-wrap items-center justify-end gap-2">
        {edit && <p className="mr-auto text-sm text-soft">Drag widgets, or use the arrows, to arrange your dashboard.</p>}
        {edit && <Button onClick={() => { save(DEFAULT_WIDGETS); toast('Default layout restored'); }}>Reset layout</Button>}
        <Button kind={edit ? 'gold' : 'line'} icon={edit ? Check : LayoutGrid} onClick={() => setEdit(!edit)}>{edit ? 'Done' : 'Customize'}</Button>
      </div>
      {edit && missing.length > 0 && (
        <div className="panel flex flex-wrap items-center gap-2 p-4"><span className="mr-1 text-sm text-soft">Add a widget</span>{missing.map((id) => <Button key={id} icon={Plus} onClick={() => save([...ws.widgets, { id, span: id === 'figures' ? 3 : id === 'trend' || id === 'finance' ? 2 : 1 }])}>{WIDGETS[id].label}</Button>)}</div>
      )}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-6">
        {shown.map((w, i) => {
          const { C, label } = WIDGETS[w.id];
          return (
            <div key={w.id} className={cx(SPAN[w.span], 'flex flex-col', edit && 'rounded-2xl p-2 outline-1 outline-dashed outline-gold/50', drag === w.id && 'opacity-40')}
              draggable={edit} onDragStart={(e) => { setDrag(w.id); e.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => setDrag(null)}
              onDragOver={(e) => { if (drag) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); if (drag && drag !== w.id) swap(drag, w.id); setDrag(null); }}>
              {edit && (
                <div className="mb-1 flex items-center gap-0.5"><GripVertical size={18} className="cursor-grab text-mute" /><span className="flex-1 truncate px-1 text-sm">{label}</span>
                  <IconButton icon={ArrowUp} label={`Move ${label} earlier`} disabled={!i} onClick={() => swap(w.id, shown[i - 1].id)} />
                  <IconButton icon={ArrowDown} label={`Move ${label} later`} disabled={i === shown.length - 1} onClick={() => swap(w.id, shown[i + 1].id)} />
                  <IconButton icon={Maximize2} label={`Change width of ${label}`} onClick={() => save(ws.widgets.map((x) => (x.id === w.id ? { ...x, span: ((x.span % 3) + 1) as 1 | 2 | 3 } : x)))} />
                  <IconButton icon={X} label={`Remove ${label}`} onClick={() => save(ws.widgets.filter((x) => x.id !== w.id))} />
                </div>
              )}
              <div className={cx('flex-1', edit && 'pointer-events-none')}><C ws={ws} /></div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
