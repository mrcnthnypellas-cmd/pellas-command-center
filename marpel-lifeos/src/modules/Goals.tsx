import { useState } from 'react';
import { Check, Pencil, Target, Trash2 } from 'lucide-react';
import type { Goal } from '@/types';
import { GOAL_CATEGORIES, GOAL_STATUSES } from '@/data/options';
import { diffDays, fmtDate, fmtDay, today } from '@/lib/dates';
import { activeGoals, expectedProgress, goalHealth } from '@/lib/metrics';
import { byTime } from '@/lib/tasks';
import { pct, plural, sum } from '@/lib/util';
import { store, useWs } from '@/state/store';
import { go } from '@/state/ui';
import { ChartPanel, RankBars, Ring } from '@/components/charts';
import { TaskList } from '@/components/records';
import { AddButton, Button, Empty, Figures, Page, Panel, PriorityTag, SearchBox, Select, Tag, Tick, opts, type Tone } from '@/components/ui';
import { editGoal, editTask, removeRecord, saveGoalProgress, tickGoalItem } from './editors';

const HEALTH: Record<ReturnType<typeof goalHealth>, [string, Tone]> = { done: ['Completed', 'good'], 'on-hold': ['On hold', 'neutral'], overdue: ['Past target date', 'bad'], behind: ['Behind pace', 'warn'], 'on-track': ['On track', 'good'] };

export const Goals = () => {
  const ws = useWs();
  const [q, setQ] = useState(''), [cat, setCat] = useState(''), [st, setSt] = useState('active');
  const active = activeGoals(ws);
  const list = ws.goals
    .filter((g) => (!cat || g.category === cat) && (st === 'all' || (st === 'active' ? g.status !== 'completed' : g.status === st)) && `${g.title} ${g.description}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.targetDate.localeCompare(b.targetDate));
  const cats = GOAL_CATEGORIES.map((c) => { const gs = ws.goals.filter((g) => g.category === c); return { label: c, value: gs.length ? Math.round(sum(gs, (g) => g.progress) / gs.length) : -1 }; }).filter((r) => r.value >= 0);
  const behind = active.filter((g) => ['behind', 'overdue'].includes(goalHealth(g))).length;
  return (
    <Page title="Goals" actions={<AddButton onClick={() => editGoal()}>Add goal</AddButton>}>
      <Figures items={[
        { label: 'Active goals', value: active.length },
        { label: 'Average progress', value: (active.length ? Math.round(sum(active, (g) => g.progress) / active.length) : 0) + '%' },
        { label: 'Behind pace', value: behind, note: behind ? 'Needs attention' : activeGoals(ws).length ? 'All on track' : 'No active goals', tone: behind ? 'warn' : activeGoals(ws).length ? 'good' : undefined },
        { label: 'Completed', value: ws.goals.length - active.length, note: `${pct(ws.goals.length - active.length, ws.goals.length)}% of all goals` },
      ]} />
      <div className="grid items-start gap-5 xl:grid-cols-[1fr_330px]">
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <SearchBox value={q} onChange={setQ} placeholder="Search goals" />
            <Select label="Status" value={st} onChange={setSt} options={[{ value: 'active', label: 'All active' }, ...GOAL_STATUSES, { value: 'all', label: 'Everything' }]} />
            <Select label="Category" value={cat} onChange={setCat} options={[{ value: '', label: 'All categories' }, ...opts(GOAL_CATEGORIES)]} />
          </div>
          {list.length ? (
            <div className="grid gap-4 lg:grid-cols-2">
              {list.map((g) => {
                const [label, tone] = HEALTH[goalHealth(g)], next = [...g.milestones, ...g.steps].find((m) => !m.done);
                return (
                  <a key={g.id} href={'#goal--' + g.id} className="panel flex flex-col p-5 transition-colors hover:border-gold/60">
                    <span className="flex items-start gap-4"><Ring value={g.progress} size={70} stroke={6} label={g.title} /><span className="flex-1"><span className="block text-[17px] leading-snug font-semibold">{g.title}</span><span className="mt-1 block text-sm text-mute">{g.category}</span></span></span>
                    <span className="mt-4 mb-4 flex-1 text-sm text-soft">{next ? <>Next: {next.title}</> : g.description}</span>
                    <span className="flex flex-wrap items-center gap-2 text-sm text-mute"><Tag tone={tone}>{label}</Tag><span className="ml-auto">{g.status === 'completed' ? `Finished ${fmtDay(g.completedAt ?? '')}` : `By ${fmtDate(g.targetDate)}`}</span></span>
                  </a>
                );
              })}
            </div>
          ) : <Panel><Empty icon={Target} title={ws.goals.length ? 'No goals match' : 'Set your first goal'} body={ws.goals.length ? 'Try another category or status.' : 'Name one result, give it a date, and break it into milestones.'} action={!ws.goals.length && <AddButton onClick={() => editGoal()}>Add goal</AddButton>} /></Panel>}
        </div>
        {cats.length > 0 && <Panel title="Progress by area"><RankBars max={100} rows={cats} fmt={(n) => n + '%'} /></Panel>}
      </div>
    </Page>
  );
};

const Checks = ({ g, kind, title }: { g: Goal; kind: 'milestones' | 'steps'; title: string }) => (
  <Panel title={title} action={<span className="text-sm text-mute">{g[kind].filter((x) => x.done).length} of {g[kind].length}</span>}>
    {g[kind].length ? <ul>{g[kind].map((m) => <li key={m.id} className="flex items-center gap-2.5"><Tick on={m.done} label={m.title} onClick={() => tickGoalItem(g, kind, m.id)} /><span className={m.done ? 'flex-1 text-mute' : 'flex-1'}>{m.title}</span>{m.date && <span className="text-[13px] text-mute">{fmtDay(m.date)}</span>}</li>)}</ul>
      : <p className="text-sm text-mute">None yet. <button type="button" className="text-champagne underline underline-offset-4" onClick={() => editGoal({ rec: g })}>Add some</button></p>}
  </Panel>
);

export const GoalDetail = ({ id }: { id: string }) => {
  const ws = useWs(), g = ws.goals.find((x) => x.id === id);
  const [draft, setDraft] = useState<number | null>(null);
  if (!g) return <Page title="Goal not found" back={{ label: 'Goals', to: 'goals' }}><Panel><Empty icon={Target} title="This goal was deleted" body="It is no longer in your records." /></Panel></Page>;
  const [label, tone] = HEALTH[goalHealth(g)];
  const tasks = ws.tasks.filter((t) => t.goalId === g.id).sort((a, b) => +(a.stage === 'done') - +(b.stage === 'done') || byTime(a, b));
  const del = async () => { if (await removeRecord('goals', g.id, g.title)) go('goals'); };
  return (
    <Page title={g.title} back={{ label: 'Goals', to: 'goals' }} sub={<span className="mt-3 flex flex-wrap items-center gap-2"><Tag tone={tone}>{label}</Tag><PriorityTag p={g.priority} /><Tag>{g.category}</Tag></span>}
      actions={<><Button icon={Trash2} onClick={del}>Delete</Button><Button icon={Pencil} onClick={() => editGoal({ rec: g })}>Edit</Button>{g.status !== 'completed' ? <Button kind="gold" icon={Check} onClick={() => saveGoalProgress(g, 100, 'Marked as completed')}>Mark complete</Button> : <Button onClick={() => store().upsert('goals', { ...g, status: 'in-progress', progress: 90, completedAt: undefined, updatedAt: today(), history: [...g.history, { date: today(), progress: 90, note: 'Reopened' }] })}>Reopen</Button>}</>}>
      <div className="grid gap-5 lg:grid-cols-[1fr_1.3fr]">
        <Panel title="Progress">
          <div className="flex items-center gap-6"><Ring value={draft ?? g.progress} size={124} stroke={9} /><div className="flex-1 space-y-1 text-soft"><p>Target {fmtDate(g.targetDate)}</p><p className="text-sm text-mute">{g.status === 'completed' ? `Finished ${fmtDate(g.completedAt ?? '')}` : `${diffDays(g.targetDate, today()) >= 0 ? plural(diffDays(g.targetDate, today()), 'day') + ' left' : 'Past its date'}. Steady pace would be ${expectedProgress(g)}% by now.`}</p></div></div>
          {g.status !== 'completed' && (g.autoProgress ? <p className="mt-4 text-sm text-mute">Progress follows the milestones and action steps you finish.</p> : <div className="mt-4"><label htmlFor="goal-progress" className="text-sm text-soft">Update progress</label><input id="goal-progress" type="range" min={0} max={100} value={draft ?? g.progress} onChange={(e) => setDraft(+e.target.value)} />{draft !== null && draft !== g.progress && <div className="mt-2 flex gap-2"><Button kind="gold" onClick={() => { saveGoalProgress(g, draft); setDraft(null); }}>Save {draft}%</Button><Button onClick={() => setDraft(null)}>Cancel</Button></div>}</div>)}
          {g.description && <p className="mt-4 border-t border-line pt-4 text-soft">{g.description}</p>}
          {g.notes && <p className="mt-3 text-sm whitespace-pre-wrap text-mute">{g.notes}</p>}
        </Panel>
        <ChartPanel title="Progress history" labels={g.history.map((h) => fmtDay(h.date))} max={100} fmt={(n) => Math.round(n) + '%'} series={[{ name: 'Progress', color: 'var(--color-s1)', values: g.history.map((h) => h.progress) }]} />
        <Checks g={g} kind="milestones" title="Milestones" />
        <Checks g={g} kind="steps" title="Action steps" />
        <Panel flush title="Linked tasks" action={<Button kind="text" onClick={() => editTask({ preset: { goalId: g.id } })}>Add task</Button>}><TaskList tasks={tasks} empty="Turn the next step into a task with a date." /></Panel>
        <Panel title="History"><ol className="max-h-72 space-y-3 overflow-y-auto">{[...g.history].reverse().map((h, i) => <li key={i} className="flex gap-4 text-sm"><span className="w-16 flex-none text-mute">{fmtDay(h.date)}</span><span className="flex-1">{h.note}</span><span className="text-champagne">{h.progress}%</span></li>)}</ol></Panel>
      </div>
    </Page>
  );
};
