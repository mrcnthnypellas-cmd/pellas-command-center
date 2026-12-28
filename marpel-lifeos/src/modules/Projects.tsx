import { useState } from 'react';
import { CalendarDays, GanttChart, List, Pencil, SquareKanban, Trash2, Workflow } from 'lucide-react';
import type { Project, ProjectExpense, Stage, Workspace } from '@/types';
import { PROJECT_STATUSES, STAGES, labelOf } from '@/data/options';
import { addDays, diffDays, fmtDate, fmtDay, fmtMonthShort, fmtMonth, monthKey, monthStart, relDay, relMid, shiftMonth, today } from '@/lib/dates';
import { projectProgress, projectSpend } from '@/lib/metrics';
import { byUrgency, isOverdue } from '@/lib/tasks';
import { cx, money, moneyShort, pct, plural, sum } from '@/lib/util';
import { store, useWs } from '@/state/store';
import { go } from '@/state/ui';
import { MonthCalendar } from '@/components/Calendar';
import { Ring } from '@/components/charts';
import { AddButton, Bar, Button, Empty, Figures, IconButton, Page, Panel, PriorityTag, SearchBox, Select, Tabs, Tag, Tick, type Tone } from '@/components/ui';
import { editEntry, editProject, editTask, moveTask, removeRecord, setProjectStatus } from './editors';

const statusTone: Record<Project['status'], Tone> = { planned: 'neutral', active: 'gold', 'on-hold': 'warn', completed: 'good' };
const late = (p: Project) => p.status !== 'completed' && p.deadline < today();
const bname = (ws: Workspace, p: Project) => ws.businesses.find((b) => b.id === p.businessId)?.name ?? 'Personal';

/** Kanban column set. Cards drag on desktop; the select on every card does the same job by touch or keyboard. */
function Board<S extends string>({ columns, cards, onMove, label }: { label: string; columns: readonly { value: S; label: string }[]; onMove: (id: string, to: S) => void; cards: { id: string; col: S; name: string; node: React.ReactNode }[] }) {
  const [over, setOver] = useState('');
  return (
    <div role="group" aria-label={label} className="scroll-x -mx-4 snap-x snap-mandatory px-4 pb-2 md:mx-0 md:px-0">
      <div className="grid min-w-full auto-cols-[minmax(262px,1fr)] grid-flow-col gap-3 max-sm:auto-cols-[84%]">
        {columns.map((c) => {
          const own = cards.filter((x) => x.col === c.value);
          return (
            <section key={c.value} className={cx('snap-center rounded-xl border bg-nav p-2.5 transition-colors', over === c.value ? 'border-gold' : 'border-line')}
              onDragOver={(e) => { e.preventDefault(); setOver(c.value); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(''); }}
              onDrop={(e) => { e.preventDefault(); setOver(''); const id = e.dataTransfer.getData('text/card'); if (id) onMove(id, c.value); }}>
              <h3 className="flex justify-between px-1.5 pt-1 pb-2.5 text-sm font-semibold">{c.label}<span className="font-normal text-mute">{own.length}</span></h3>
              <div className="min-h-24 space-y-2.5">
                {own.map((x) => (
                  <div key={x.id} draggable onDragStart={(e) => { e.dataTransfer.setData('text/card', x.id); e.dataTransfer.effectAllowed = 'move'; }} className="cursor-grab rounded-[10px] border border-line bg-panel p-3.5 transition-colors hover:border-edge active:cursor-grabbing">
                    {x.node}
                    <select aria-label={`Move ${x.name}`} value={x.col} onChange={(e) => onMove(x.id, e.target.value as S)} className="field mt-3 min-h-10! py-1! text-sm!">{columns.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                  </div>
                ))}
                {!own.length && <p className="px-2 py-6 text-center text-sm text-mute">Nothing here</p>}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

const Timeline = ({ ps }: { ps: Project[] }) => {
  const ws = useWs(), T = today();
  if (!ps.length) return null;
  const from = monthStart(monthKey(ps.reduce((m, p) => (p.startDate < m ? p.startDate : m), T)));
  const lastM = monthKey(ps.reduce((m, p) => (p.deadline > m ? p.deadline : m), addDays(T, 20)));
  const to = monthStart(shiftMonth(lastM, 1)), span = diffDays(to, from);
  const x = (d: string) => (diffDays(d, from) / span) * 100;
  const months: string[] = [];
  for (let m = monthKey(from); m <= lastM; m = shiftMonth(m, 1)) months.push(m);
  return (
    <Panel flush title="Project timeline">
      <div className="scroll-x px-5 pb-3"><div className="relative" style={{ minWidth: Math.max(620, months.length * 110) }}>
        <div className="relative h-8 text-[13px] text-mute">{months.map((m) => <span key={m} className="absolute top-1.5" style={{ left: `${x(monthStart(m))}%` }}>{fmtMonthShort(m)}</span>)}</div>
        <div className="relative">
          {months.map((m) => <i key={m} className="absolute inset-y-0 w-px bg-line" style={{ left: `${x(monthStart(m))}%` }} />)}
          <i className="absolute inset-y-0 z-10 w-0.5 bg-champagne" style={{ left: `${x(T)}%` }} />
          {[...ps].sort((a, b) => a.startDate.localeCompare(b.startDate)).map((p) => {
            const v = projectProgress(ws, p), a = x(p.startDate), w = Math.max(1.5, x(p.deadline) - a);
            return (
              <div key={p.id} className="relative h-[68px]">
                <a href={'#project--' + p.id} className="absolute top-1 text-sm whitespace-nowrap hover:text-champagne" style={a > 60 ? { right: `${100 - a - w}%` } : { left: `${a}%` }}>{p.name} <span className={late(p) ? 'text-bad' : 'text-mute'}>{v}%, due {fmtDay(p.deadline)}</span></a>
                <div className="absolute top-8 h-5 overflow-hidden rounded-md bg-chip" style={{ left: `${a}%`, width: `${w}%` }}><div className="h-full" style={{ width: `${v}%`, background: p.status === 'completed' ? 'var(--color-doneb)' : 'linear-gradient(90deg,var(--color-sheen3),var(--color-gold))' }} /></div>
                {p.milestones.filter((m) => m.date && m.date >= from && m.date < to).map((m) => <i key={m.id} title={`${m.title}, ${fmtDay(m.date!)}`} className={cx('absolute top-[35px] z-10 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-2 border-panel', m.done ? 'bg-champagne' : 'bg-edge')} style={{ left: `${x(m.date!)}%` }} />)}
              </div>
            );
          })}
        </div>
      </div></div>
      <p className="px-5 pb-3 text-[13px] text-mute">Diamonds are milestones, bright when reached. The upright line is today.</p>
    </Panel>
  );
};

export const Projects = () => {
  const ws = useWs(), cur = ws.currency;
  const [view, setView] = useState<'board' | 'list' | 'calendar' | 'timeline'>('board');
  const [q, setQ] = useState(''), [biz, setBiz] = useState('');
  const ps = ws.projects.filter((p) => (!biz || (biz === 'personal' ? !p.businessId : p.businessId === biz)) && `${p.name} ${p.description} ${p.category}`.toLowerCase().includes(q.toLowerCase()));
  const open = ws.projects.filter((p) => p.status !== 'completed');
  const budget = sum(open, (p) => p.budget), spent = sum(open, projectSpend);
  return (
    <Page title="Projects" actions={<AddButton onClick={() => editProject()}>Add project</AddButton>}>
      <Figures items={[
        { label: 'Open projects', value: open.length, note: `${ws.projects.length - open.length} completed` },
        { label: 'Average progress', value: (open.length ? Math.round(sum(open, (p) => projectProgress(ws, p)) / open.length) : 0) + '%' },
        { label: 'Budget in use', value: pct(spent, budget) + '%', note: `${moneyShort(spent, cur)} of ${moneyShort(budget, cur)}` },
        { label: 'Past deadline', value: open.filter(late).length, tone: open.some(late) ? 'bad' : 'good', note: open.some(late) ? 'Needs a new date or a push' : 'None' },
      ]} />
      <div className="flex flex-wrap items-center gap-2">
        <Tabs label="Project view" value={view} onChange={setView} options={[{ value: 'board', label: 'Board', icon: SquareKanban }, { value: 'list', label: 'List', icon: List }, { value: 'calendar', label: 'Calendar', icon: CalendarDays }, { value: 'timeline', label: 'Timeline', icon: GanttChart }]} />
        <SearchBox value={q} onChange={setQ} placeholder="Search projects" />
        <Select label="Business" value={biz} onChange={setBiz} className="w-auto! max-w-60" options={[{ value: '', label: 'All businesses' }, ...ws.businesses.map((b) => ({ value: b.id, label: b.name })), { value: 'personal', label: 'Personal' }]} />
      </div>
      {!ps.length ? <Panel><Empty icon={Workflow} title={ws.projects.length ? 'No projects match' : 'Start a project'} body={ws.projects.length ? 'Try another search or business.' : 'Give it a deadline, a budget and its first milestone.'} action={!ws.projects.length && <AddButton onClick={() => editProject()}>Add project</AddButton>} /></Panel>
        : view === 'board' ? (
          <Board label="Projects by status" columns={PROJECT_STATUSES} onMove={(id, s) => setProjectStatus(ws.projects.find((p) => p.id === id)!, s)} cards={ps.map((p) => {
            const v = projectProgress(ws, p), over = p.budget > 0 && projectSpend(p) > p.budget;
            return { id: p.id, col: p.status, name: p.name, node: (
              <a href={'#project--' + p.id} draggable={false} className="block"><span className="block leading-snug font-semibold">{p.name}</span><span className="mt-0.5 block text-[13px] text-mute">{bname(ws, p)}</span>
                <span className="mt-3 mb-2 flex justify-between text-sm"><span>{v}%</span><span className={late(p) ? 'text-bad' : 'text-mute'}>{p.status === 'completed' ? 'Finished' : `Due ${relMid(p.deadline)}`}</span></span><Bar value={v} label={p.name} />
                <span className="mt-3 flex flex-wrap gap-1.5"><PriorityTag p={p.priority} />{over && <Tag tone="bad">Over budget</Tag>}</span></a>
            ) };
          })} />
        ) : view === 'list' ? (
          <Panel flush><div className="scroll-x"><table className="data min-w-[860px]"><thead><tr><th>Project</th><th>Status</th><th className="w-44">Progress</th><th>Budget</th><th>Spent</th><th>Deadline</th><th /></tr></thead>
            <tbody>{[...ps].sort((a, b) => a.deadline.localeCompare(b.deadline)).map((p) => { const v = projectProgress(ws, p), s = projectSpend(p); return (
              <tr key={p.id} className="row-hover"><td><a href={'#project--' + p.id} className="font-medium hover:text-champagne">{p.name}</a><span className="block text-[13px] text-mute">{bname(ws, p)} · {p.category}</span></td><td><Tag tone={statusTone[p.status]}>{labelOf(PROJECT_STATUSES, p.status)}</Tag></td><td><span className="flex items-center gap-3"><Bar value={v} label={p.name} /><span className="w-10 text-right">{v}%</span></span></td><td>{money(p.budget, cur)}</td><td className={p.budget && s > p.budget ? 'text-bad' : ''}>{money(s, cur)}</td><td className={late(p) ? 'text-bad' : ''}>{fmtDate(p.deadline)}</td><td className="p-0!"><IconButton icon={Pencil} size={16} label={`Edit ${p.name}`} onClick={() => editProject({ rec: p })} /></td></tr>); })}</tbody></table></div></Panel>
        ) : view === 'calendar' ? (
          <MonthCalendar onAdd={(d) => editProject({ preset: { deadline: d, startDate: d < today() ? d : today() } })} items={ps.flatMap((p) => [
            { id: p.id, date: p.deadline, title: `Deadline: ${p.name}`, tone: (p.status === 'completed' ? 'done' : late(p) ? 'bad' : 'gold') as 'gold', onClick: () => go('project--' + p.id) },
            ...p.milestones.filter((m) => m.date).map((m) => ({ id: m.id, date: m.date!, title: `${m.title}, ${p.name}`, tone: (m.done ? 'done' : 'line') as 'line', onClick: () => go('project--' + p.id) })),
            ...ws.tasks.filter((t) => t.projectId === p.id).map((t) => ({ id: t.id, date: t.dueDate, title: t.title, tone: (t.stage === 'done' ? 'done' : isOverdue(t) ? 'bad' : 'ghost') as 'ghost', onClick: () => editTask({ rec: t }) })),
          ])} />
        ) : <Timeline ps={ps} />}
    </Page>
  );
};

export const ProjectDetail = ({ id }: { id: string }) => {
  const ws = useWs(), p = ws.projects.find((x) => x.id === id), cur = ws.currency;
  if (!p) return <Page title="Project not found" back={{ label: 'Projects', to: 'projects' }}><Panel><Empty icon={Workflow} title="This project was deleted" body="It is no longer in your records." /></Panel></Page>;
  const save = (d: Partial<Project>) => store().upsert('projects', { ...p, ...d, updatedAt: today() });
  const v = projectProgress(ws, p), s = projectSpend(p), left = p.budget - s, days = diffDays(p.deadline, today());
  const elapsed = Math.min(100, Math.max(0, pct(diffDays(today(), p.startDate), diffDays(p.deadline, p.startDate))));
  const tasks = ws.tasks.filter((t) => t.projectId === p.id).sort(byUrgency);
  const expense = (e?: ProjectExpense) => editEntry<ProjectExpense>({ title: e ? 'Edit expense' : 'Add expense', list: p.expenses, save: (expenses) => save({ expenses }), values: e ?? { label: '', amount: 0, date: today() }, fields: [{ name: 'label', label: 'What was it for?', type: 'text', required: true }, { name: 'amount', label: 'Amount', type: 'money', required: true, half: true }, { name: 'date', label: 'Date', type: 'date', required: true, half: true }] });
  return (
    <Page title={p.name} back={{ label: 'Projects', to: 'projects' }} sub={<><span className="mt-3 flex flex-wrap items-center gap-2"><Tag tone={statusTone[p.status]}>{labelOf(PROJECT_STATUSES, p.status)}</Tag><PriorityTag p={p.priority} /><Tag>{p.category}</Tag>{p.businessId && <a className="text-sm text-champagne underline underline-offset-4" href={'#business-profile--' + p.businessId}>{bname(ws, p)}</a>}</span>{p.description && <p className="mt-3">{p.description}</p>}</>}
      actions={<><Button icon={Trash2} onClick={async () => { if (await removeRecord('projects', p.id, p.name, 'Its tasks stay in your planner.')) go('projects'); }}>Delete</Button><Button icon={Pencil} onClick={() => editProject({ rec: p })}>Edit</Button><Select label="Project status" value={p.status} onChange={(x) => setProjectStatus(p, x as Project['status'])} options={PROJECT_STATUSES} /></>}>
      <div className="grid gap-5 lg:grid-cols-3">
        <Panel title="Progress"><div className="flex items-center gap-5"><Ring value={v} size={112} stroke={9} label={p.name} /><div className="flex-1 text-sm text-soft"><p>{p.status === 'completed' ? 'Project finished' : days < 0 ? <span className="text-bad">{plural(-days, 'day')} past deadline</span> : `${plural(days, 'day')} left`}</p><p className="mt-1 text-mute">{fmtDay(p.startDate)} to {fmtDate(p.deadline)}</p><p className="mt-3 mb-1.5">Time used {elapsed}%</p><Bar value={elapsed} color="var(--color-s2)" label="Time used" /></div></div>
          {!p.autoProgress && p.status !== 'completed' && <div className="mt-4"><label htmlFor="pp" className="text-sm text-soft">Update progress</label><input id="pp" type="range" min={0} max={100} value={p.progress} onChange={(e) => save({ progress: +e.target.value })} /></div>}
        </Panel>
        <Panel title="Budget" action={<Button kind="text" onClick={() => expense()}>Add expense</Button>}>
          <p className="text-[27px] leading-tight font-medium">{money(s, cur)}</p><p className="mb-3 text-sm text-mute">spent of {money(p.budget, cur)}</p><Bar thick value={p.budget ? (s / p.budget) * 100 : 0} color={left < 0 ? 'var(--color-s3)' : 'var(--color-gold)'} label="Budget used" />
          <p className={cx('mt-3 text-sm', left < 0 ? 'text-bad' : 'text-good')}>{left < 0 ? `${money(-left, cur)} over budget` : `${money(left, cur)} remaining`}</p>
        </Panel>
        <Panel title="Milestones" action={<Button kind="text" onClick={() => editProject({ rec: p })}>Edit</Button>}>
          {p.milestones.length ? <ul>{p.milestones.map((m) => <li key={m.id} className="flex items-center gap-2.5"><Tick on={m.done} label={m.title} onClick={() => save({ milestones: p.milestones.map((x) => (x.id === m.id ? { ...x, done: !x.done } : x)) })} /><span className={m.done ? 'flex-1 text-mute' : 'flex-1'}>{m.title}</span>{m.date && <span className="text-[13px] text-mute">{fmtDay(m.date)}</span>}</li>)}</ul> : <p className="text-sm text-mute">No milestones yet.</p>}
        </Panel>
      </div>
      <div className="flex items-center justify-between pt-2"><h2 className="text-[19px] font-semibold">Task board</h2><AddButton onClick={() => editTask({ preset: { projectId: p.id, businessId: p.businessId } })}>Add task</AddButton></div>
      <Board<Stage> label="Tasks by stage" columns={STAGES} onMove={moveTask} cards={tasks.map((t) => ({ id: t.id, col: t.stage, name: t.title, node: (
        <button type="button" onClick={() => editTask({ rec: t })} className="block w-full text-left"><span className={cx('block leading-snug', t.stage === 'done' && 'text-mute')}>{t.title}</span><span className={cx('mt-1.5 block text-[13px]', isOverdue(t) ? 'text-bad' : 'text-mute')}>{[t.assignee || 'You', relDay(t.dueDate)].join(' · ')}</span></button>
      ) }))} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel flush title="Expenses" action={<Button kind="text" onClick={() => expense()}>Add</Button>}>
          {p.expenses.length ? <ul>{[...p.expenses].sort((a, b) => b.date.localeCompare(a.date)).map((e) => <li key={e.id}><button type="button" onClick={() => expense(e)} className="row-hover flex min-h-12 w-full items-center gap-4 px-5 py-2 text-left"><span className="flex-1">{e.label}<span className="block text-[13px] text-mute">{fmtDate(e.date)}</span></span>{money(e.amount, cur)}</button></li>)}</ul> : <p className="px-5 py-4 text-sm text-mute">No expenses recorded. {monthKey(p.startDate) > monthKey(today()) && `Starts ${fmtMonth(monthKey(p.startDate))}.`}</p>}
        </Panel>
        <Panel title="Notes" action={<Button kind="text" onClick={() => editProject({ rec: p })}>Edit</Button>}><p className="whitespace-pre-wrap text-soft">{p.notes || 'No notes yet.'}</p></Panel>
      </div>
    </Page>
  );
};
