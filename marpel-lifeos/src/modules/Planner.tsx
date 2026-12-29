import { useState } from 'react';
import { CalendarDays, CalendarRange, ChevronLeft, ChevronRight, ListChecks, Repeat, Sun } from 'lucide-react';
import type { Task } from '@/types';
import { PRIORITIES } from '@/data/options';
import { addDays, fmtDay, fmtLong, fmtTime, fmtWeekday, fromMinutes, range, startOfWeek, today, toMinutes } from '@/lib/dates';
import { byTime, byUrgency, isOpen, isOverdue, projectsOnto } from '@/lib/tasks';
import { cx, plural } from '@/lib/util';
import { store, useWs } from '@/state/store';
import { useMinute } from '@/components/Dial';
import { MonthCalendar } from '@/components/Calendar';
import { TaskList } from '@/components/records';
import { AddButton, Button, Empty, IconButton, Page, Panel, SearchBox, Select, Tabs } from '@/components/ui';
import { editTask } from './editors';

type View = 'day' | 'week' | 'month' | 'list';
const HOUR = 56, FROM = 4;

const DayGrid = ({ date, tasks }: { date: string; tasks: Task[] }) => {
  const now = useMinute();
  const timed = tasks.filter((t) => t.startTime).sort(byTime);
  const start = Math.min(FROM, ...timed.map((t) => Math.floor(toMinutes(t.startTime) / 60)));
  const hours = Array.from({ length: 24 - start }, (_, i) => i + start);
  const y = (m: number) => ((m - start * 60) / 60) * HOUR;
  // Overlapping blocks share the width.
  const cols: { t: Task; a: number; b: number; col: number; of: number }[] = [];
  let group: typeof cols = [], end = -1;
  const flush = () => { const n = Math.max(0, ...group.map((g) => g.col + 1)); group.forEach((g) => (g.of = n)); cols.push(...group); group = []; };
  for (const t of timed) {
    const a = toMinutes(t.startTime), b = Math.min(1440, a + Math.max(25, t.duration));
    if (a >= end) flush();
    let col = 0;
    while (group.some((g) => g.col === col && g.b > a)) col++;
    group.push({ t, a, b, col, of: 1 });
    end = Math.max(group.length === 1 ? b : end, b);
  }
  flush();
  return (
    <div className="relative" style={{ height: hours.length * HOUR }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        const id = e.dataTransfer.getData('text/task');
        const m = start * 60 + Math.round((((e.clientY - e.currentTarget.getBoundingClientRect().top) / HOUR) * 60) / 15) * 15;
        if (id) store().patch((w) => ({ tasks: w.tasks.map((t) => (t.id === id ? { ...t, dueDate: date, startTime: fromMinutes(Math.min(1425, Math.max(0, m))) } : t)) }));
      }}>
      {hours.map((h) => (
        <button key={h} type="button" aria-label={`Add at ${fmtTime(fromMinutes(h * 60))}`} onClick={() => editTask({ preset: { dueDate: date, startTime: fromMinutes(h * 60) } })} className="absolute inset-x-0 flex border-t border-line text-left hover:bg-gold/5" style={{ top: y(h * 60), height: HOUR }}>
          <span className="w-[66px] pt-1 pl-4 text-[13px] text-mute">{fmtTime(fromMinutes(h * 60))}</span>
        </button>
      ))}
      <div className="pointer-events-none absolute inset-y-0 right-3 left-[72px]">
        {cols.map(({ t, a, b, col, of }) => (
          <button key={t.id} type="button" draggable onDragStart={(e) => e.dataTransfer.setData('text/task', t.id)} onClick={() => editTask({ rec: t })}
            className={cx('pointer-events-auto absolute overflow-hidden rounded-lg border px-3 text-left leading-tight transition-colors', b - a >= 50 ? 'py-1.5' : 'flex items-center gap-2',
              t.stage === 'done' ? 'border-line bg-raised text-mute line-through' : t.priority === 'critical' ? 'border-bad/60 bg-crit hover:bg-crit2' : t.kind === 'event' ? 'border-champagne/70 bg-event hover:bg-event2' : 'border-gold/45 bg-block hover:bg-block2')}
            style={{ top: y(a) + 1, height: ((b - a) / 60) * HOUR - 3, left: `${(col / of) * 100}%`, width: `calc(${100 / of}% - 4px)` }}>
            <span className="block truncate text-sm font-medium">{t.title}</span>
            <span className="block truncate text-[13px]">{fmtTime(t.startTime)} to {fmtTime(fromMinutes(b))}</span>
          </button>
        ))}
        {date === today() && now >= start * 60 && <div className="absolute -left-2 right-0 border-t-2 border-champagne" style={{ top: y(now) }}><i className="absolute -top-[5px] -left-1 h-2 w-2 rounded-full bg-champagne" /></div>}
      </div>
    </div>
  );
};

const DayView = () => {
  const ws = useWs();
  const [d, setD] = useState(today());
  const tasks = ws.tasks.filter((t) => t.dueDate === d);
  const loose = tasks.filter((t) => !t.startTime).sort(byUrgency), late = ws.tasks.filter((t) => isOverdue(t)).sort(byTime);
  const ghosts = ws.tasks.filter((t) => projectsOnto(t, d));
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[1fr_380px]">
      <Panel flush title={fmtLong(d).replace(/, \d{4}$/, '')} action={<><Button kind="text" onClick={() => setD(today())}>Today</Button><IconButton icon={ChevronLeft} label="Previous day" onClick={() => setD(addDays(d, -1))} /><IconButton icon={ChevronRight} label="Next day" onClick={() => setD(addDays(d, 1))} /></>}>
        <DayGrid date={d} tasks={tasks} />
      </Panel>
      <div className="space-y-5 max-xl:order-first">
        <Panel flush title="Without a time" action={<Button kind="text" onClick={() => editTask({ preset: { dueDate: d } })}>Add</Button>}>
          <TaskList tasks={loose} showDate={false} empty={tasks.length ? 'Every task on this day has a time block.' : 'Nothing is planned for this day.'} />
          {ghosts.length > 0 && <div className="border-t border-line px-5 pt-3 pb-2 text-sm text-mute"><p className="mb-1 flex items-center gap-2"><Repeat size={14} />Also repeats on this day</p>{ghosts.map((t) => <p key={t.id}>{t.title}{t.startTime && `, ${fmtTime(t.startTime)}`}</p>)}</div>}
        </Panel>
        {late.length > 0 && (
          <Panel flush title={`Overdue, ${late.length}`} action={<Button kind="text" onClick={() => store().patch((w) => ({ tasks: w.tasks.map((t) => (isOverdue(t) ? { ...t, dueDate: today() } : t)) }))}>Move all to today</Button>}>
            <TaskList tasks={late} empty="" />
          </Panel>
        )}
      </div>
    </div>
  );
};

const WeekView = () => {
  const ws = useWs(), T = today();
  const [from, setFrom] = useState(startOfWeek(T));
  const move = (id: string, d: string) => store().patch((w) => ({ tasks: w.tasks.map((t) => (t.id === id ? { ...t, dueDate: d } : t)) }));
  return (
    <Panel flush title={`${fmtDay(from)} to ${fmtDay(addDays(from, 6))}`} action={<><Button kind="text" onClick={() => setFrom(startOfWeek(T))}>This week</Button><IconButton icon={ChevronLeft} label="Previous week" onClick={() => setFrom(addDays(from, -7))} /><IconButton icon={ChevronRight} label="Next week" onClick={() => setFrom(addDays(from, 7))} /></>}>
      <div className="grid gap-px bg-line md:grid-cols-7">
        {range(from, addDays(from, 6)).map((d) => {
          const ts = ws.tasks.filter((t) => t.dueDate === d).sort((a, b) => (a.startTime || '99').localeCompare(b.startTime || '99'));
          const ghosts = ws.tasks.filter((t) => projectsOnto(t, d));
          return (
            <div key={d} className={cx('bg-panel p-2 md:min-h-[420px]', d === T && 'bg-todaycol')} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const id = e.dataTransfer.getData('text/task'); if (id) move(id, d); }}>
              <div className="mb-2 flex items-center justify-between px-1"><span className={cx('text-sm', d === T ? 'font-semibold text-champagne' : 'text-soft')}>{fmtWeekday(d)} {+d.slice(8)}</span><button type="button" aria-label={`Add on ${fmtDay(d)}`} onClick={() => editTask({ preset: { dueDate: d } })} className="grid h-9 w-9 place-items-center rounded-lg text-lg text-mute hover:bg-raised hover:text-champagne">+</button></div>
              <div className="space-y-1.5">
                {ts.map((t) => <button key={t.id} type="button" draggable onDragStart={(e) => e.dataTransfer.setData('text/task', t.id)} onClick={() => editTask({ rec: t })} className={cx('block w-full rounded-lg border px-2.5 py-2 text-left text-sm leading-snug', t.stage === 'done' ? 'border-line text-mute line-through' : isOverdue(t) || t.priority === 'critical' ? 'border-bad/50 bg-bad/10' : 'border-gold/35 bg-gold/8')}>{t.startTime && <span className="block text-[13px] text-mute">{fmtTime(t.startTime)}</span>}{t.title}</button>)}
                {ghosts.map((t) => <p key={t.id} className="flex items-center gap-1.5 px-2.5 text-[13px] text-mute"><Repeat size={12} className="flex-none" /><span className="truncate">{t.title}</span></p>)}
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
};

const MonthView = () => {
  const ws = useWs(), T = today();
  const span = range(addDays(T, 1), addDays(T, 70));
  const ghosts = ws.tasks.filter((t) => t.recurrence !== 'none' && t.recurrence !== 'daily' && t.recurrence !== 'weekdays' && isOpen(t));
  return <MonthCalendar onAdd={(d) => editTask({ preset: { dueDate: d } })}
    items={[
      ...ws.tasks.filter((t) => t.dueDate).sort(byTime).map((t) => ({ id: t.id, date: t.dueDate, title: t.title, tone: (t.stage === 'done' ? 'done' : isOverdue(t) || t.priority === 'critical' ? 'bad' : t.kind === 'event' ? 'line' : 'gold') as 'gold' })),
      ...ghosts.flatMap((t) => span.filter((d) => projectsOnto(t, d)).map((d) => ({ id: t.id + d, date: d, title: t.title, tone: 'ghost' as const }))),
    ]}
    day={(d) => <TaskList tasks={ws.tasks.filter((t) => t.dueDate === d).sort(byTime)} showDate={false} empty="Nothing on this day." />} />;
};

const ListView = () => {
  const ws = useWs(), T = today();
  const [q, setQ] = useState(''), [show, setShow] = useState('open'), [prio, setPrio] = useState(''), [n, setN] = useState(40);
  const base = ws.tasks.filter((t) => (!prio || t.priority === prio) && `${t.title} ${t.notes} ${t.assignee}`.toLowerCase().includes(q.toLowerCase()));
  const open = base.filter(isOpen).sort(byTime);
  const groups: [string, Task[]][] = show === 'done'
    ? [['Completed', base.filter((t) => !isOpen(t)).sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))]]
    : show === 'overdue' ? [['Overdue', open.filter((t) => isOverdue(t))]]
    : [['Overdue', open.filter((t) => isOverdue(t))], ['Today', open.filter((t) => t.dueDate === T)], ['Next 7 days', open.filter((t) => t.dueDate > T && t.dueDate <= addDays(T, 7))], ['Later', open.filter((t) => t.dueDate > addDays(T, 7) || !t.dueDate || (t.kind === 'event' && t.dueDate < T))]];
  const total = groups.reduce((s, g) => s + g[1].length, 0);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Search tasks" />
        <Select label="Status" value={show} onChange={setShow} options={[{ value: 'open', label: 'Open' }, { value: 'overdue', label: 'Overdue' }, { value: 'done', label: 'Completed' }]} />
        <Select label="Priority" value={prio} onChange={setPrio} options={[{ value: '', label: 'Any priority' }, ...PRIORITIES]} />
      </div>
      {total === 0 && <Panel><Empty icon={ListChecks} title="No tasks here" body={q || prio ? 'Try a different search or filter.' : 'Add a task to start planning.'} /></Panel>}
      {groups.filter((g) => g[1].length).map(([l, ts]) => <Panel key={l} flush title={`${l}, ${ts.length}`}><TaskList tasks={ts.slice(0, n)} empty="" />{ts.length > n && <div className="px-5 py-2"><Button onClick={() => setN(n + 60)}>Show more</Button></div>}</Panel>)}
    </div>
  );
};

export const Planner = () => {
  const ws = useWs();
  const [view, setView] = useState<View>('day');
  const T = today(), left = ws.tasks.filter((t) => t.dueDate === T && isOpen(t)).length;
  return (
    <Page title="Planner" sub={`${plural(left, 'item')} left today`} actions={<><Button onClick={() => editTask({ preset: { kind: 'event', startTime: '09:00' } })}>Add event</Button><AddButton onClick={() => editTask()}>Add task</AddButton></>}>
      <Tabs label="Planner view" value={view} onChange={setView} options={[{ value: 'day', label: 'Day', icon: Sun }, { value: 'week', label: 'Week', icon: CalendarRange }, { value: 'month', label: 'Month', icon: CalendarDays }, { value: 'list', label: 'Tasks', icon: ListChecks }]} />
      {view === 'day' ? <DayView /> : view === 'week' ? <WeekView /> : view === 'month' ? <MonthView /> : <ListView />}
    </Page>
  );
};
