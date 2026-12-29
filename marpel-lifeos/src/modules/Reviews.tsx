import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Star } from 'lucide-react';
import type { Review } from '@/types';
import { addDays, fmtDate, fmtDay, fmtMonth, monthEnd, monthKey, monthStart, shiftMonth, startOfWeek, today } from '@/lib/dates';
import { inMonth, summary } from '@/lib/finance';
import { activeGoals, habitRate, productivity, projectProgress, taskRate, weeklyTrend } from '@/lib/metrics';
import { isOpen } from '@/lib/tasks';
import { cx, money, moneyShort, plural, sum, uid } from '@/lib/util';
import { store, useWs } from '@/state/store';
import { toast } from '@/state/ui';
import { ChartPanel, RankBars } from '@/components/charts';
import { TaskList } from '@/components/records';
import { Button, Figures, IconButton, Page, Panel, Tabs } from '@/components/ui';
import { removeRecord } from './editors';

const WEEKLY = [['accomplished', 'What did I accomplish?'], ['progressed', 'What goals progressed?'], ['remains', 'What tasks remain?'], ['problems', 'What problems did I encounter?'], ['improve', 'What should I improve?'], ['priorities', 'What are my priorities next week?']] as const;
const MONTHLY = [['accomplishments', 'Monthly accomplishments'], ['lessons', 'What did this month teach me?'], ['nextGoals', 'Next month’s goals']] as const;

const Form = ({ type, period }: { type: Review['type']; period: string }) => {
  const ws = useWs(), saved = ws.reviews.find((r) => r.type === type && r.period === period);
  const [a, setA] = useState<Record<string, string>>(saved?.answers ?? {}), [rating, setRating] = useState(saved?.rating ?? 0), [dirty, setDirty] = useState(false);
  const write = () => store().upsert('reviews', { id: saved?.id ?? uid(), type, period, answers: a, rating, updatedAt: today() });
  const latest = useRef(() => {});
  latest.current = () => { if (dirty) write(); };
  // Moving to another week or page keeps what was typed.
  useEffect(() => { const flush = () => latest.current(); window.addEventListener('pagehide', flush); return () => { window.removeEventListener('pagehide', flush); flush(); }; }, []);
  const save = () => { write(); setDirty(false); toast('Review saved'); };
  return (
    <Panel title="Reflection" action={saved && !dirty ? <span className="text-sm text-good">Saved {fmtDay(saved.updatedAt)}</span> : dirty ? <span className="text-sm text-warn">Not saved yet</span> : null}>
      <div className="space-y-5">
        <div><p className="mb-1 text-sm font-medium text-soft">How did it go?</p><div className="-ml-2 flex">{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={`${n} of 5`} aria-pressed={rating === n} onClick={() => { setRating(n); setDirty(true); }} className={cx('icon-btn', n <= rating && 'text-gold!')}><Star size={22} fill={n <= rating ? 'currentColor' : 'none'} /></button>)}</div></div>
        {(type === 'weekly' ? WEEKLY : MONTHLY).map(([k, q]) => <div key={k}><label htmlFor={'rv-' + k} className="mb-1.5 block font-medium">{q}</label><textarea id={'rv-' + k} className="field" value={a[k] ?? ''} onChange={(e) => { setA({ ...a, [k]: e.target.value }); setDirty(true); }} /></div>)}
        <Button kind="gold" onClick={save} disabled={!dirty}>Save review</Button>
      </div>
    </Panel>
  );
};

export const Reviews = () => {
  const ws = useWs(), T = today(), cur = ws.currency;
  const [type, setType] = useState<Review['type']>('weekly'), [week, setWeek] = useState(startOfWeek(T)), [month, setMonth] = useState(monthKey(T));
  const weekly = type === 'weekly', period = weekly ? week : month;
  const from = weekly ? week : monthStart(month), end = weekly ? addDays(week, 6) : monthEnd(month), to = end > T ? T : end;
  const t = taskRate(ws, from, to), h = habitRate(ws.habits, from, to), p = productivity(ws, from, to);
  const done = ws.tasks.filter((x) => !isOpen(x) && (x.completedAt ?? '') >= from && (x.completedAt ?? '') <= to);
  const moved = ws.goals.map((g) => { const inn = g.history.filter((e) => e.date >= from && e.date <= to), before = g.history.filter((e) => e.date < from).at(-1)?.progress ?? 0; return { g, gain: inn.length ? inn.at(-1)!.progress - before : 0 }; }).filter((x) => x.gain > 0).sort((a, b) => b.gain - a.gain);
  const finished = ws.goals.filter((g) => g.completedAt && g.completedAt >= from && g.completedAt <= to).length;
  const s = summary(inMonth(ws, month)), trend = weeklyTrend(ws, 12);
  const past = [...ws.reviews].sort((a, b) => (b.type === 'monthly' ? b.period + '-31' : b.period).localeCompare(a.type === 'monthly' ? a.period + '-31' : a.period));
  const label = (r: Pick<Review, 'type' | 'period'>) => (r.type === 'weekly' ? `Week of ${fmtDate(r.period)}` : fmtMonth(r.period));
  return (
    <Page title="Reviews" sub="Look back honestly, then choose what comes next.">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs label="Review type" value={type} onChange={setType} options={[{ value: 'weekly', label: 'Weekly review' }, { value: 'monthly', label: 'Monthly review' }]} />
        <div className="flex items-center"><IconButton icon={ChevronLeft} label="Previous period" onClick={() => (weekly ? setWeek(addDays(week, -7)) : setMonth(shiftMonth(month, -1)))} /><span className="min-w-44 text-center text-sm">{weekly ? `${fmtDay(week)} to ${fmtDay(end)}` : fmtMonth(month)}</span><IconButton icon={ChevronRight} label="Next period" disabled={weekly ? week >= startOfWeek(T) : month >= monthKey(T)} onClick={() => (weekly ? setWeek(addDays(week, 7)) : setMonth(shiftMonth(month, 1)))} /></div>
      </div>
      <Figures items={[
        { label: 'Productivity', value: p + '%' }, { label: 'Tasks finished', value: `${t.done} of ${t.due}`, note: 'Due in this period' }, { label: 'Habit consistency', value: h.rate + '%', note: `${h.done} of ${h.due}` },
        weekly ? { label: 'Goals moved', value: moved.length } : { label: 'Goals completed', value: finished, note: `${plural(moved.length, 'goal')} moved` },
        ...(!weekly ? [{ label: 'Net cash', value: moneyShort(s.net, cur), note: `${moneyShort(s.income, cur)} income`, tone: (s.net >= 0 ? 'good' : 'bad') as 'good' }] : []),
      ]} />
      <div className="grid items-start gap-5 xl:grid-cols-[1.15fr_1fr]">
        <Form key={type + period} type={type} period={period} />
        <div className="space-y-5">
          <Panel title="Goals that progressed">{moved.length ? <ul className="space-y-2.5">{moved.slice(0, 6).map(({ g, gain }) => <li key={g.id} className="flex justify-between gap-4"><a href={'#goal--' + g.id} className="hover:text-champagne">{g.title}</a><span className="flex-none whitespace-nowrap text-good">+{gain} points</span></li>)}</ul> : <p className="text-sm text-mute">No goal progress was recorded in this period.</p>}</Panel>
          {weekly ? <>
            <Panel flush title={`Accomplished, ${done.length}`}><TaskList dense tasks={done.slice(0, 6)} empty="Nothing completed yet." /></Panel>
            <Panel flush title="Still open"><TaskList dense tasks={ws.tasks.filter((x) => x.kind === 'task' && isOpen(x) && x.dueDate <= end).slice(0, 6)} empty="Nothing left open. Well done." /></Panel>
          </> : <>
            <Panel title="Business project progress"><RankBars max={100} fmt={(n) => n + '%'} rows={ws.projects.filter((x) => x.status !== 'planned' && x.startDate <= end).map((x) => ({ label: x.name, value: projectProgress(ws, x) }))} /></Panel>
            <Panel title="Financial overview"><dl className="space-y-2.5">{([['Income', s.income], ['Expenses', s.expenses], ['Moved to savings', s.saved], ['Net cash', s.net]] as const).map(([l, v]) => <div key={l} className="flex justify-between"><dt className="text-soft">{l}</dt><dd>{money(v, cur)}</dd></div>)}</dl></Panel>
          </>}
        </div>
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[1.15fr_1fr]">
        <ChartPanel title="Productivity trend" labels={trend.map((x) => fmtDay(x.to))} max={100} fmt={(n) => Math.round(n) + '%'} series={[{ name: 'Tasks finished', color: 'var(--color-s1)', values: trend.map((x) => x.tasks) }, { name: 'Habits kept', color: 'var(--color-s2)', values: trend.map((x) => x.habits) }]} />
        <Panel flush title="Past reviews">
          {past.length ? <ul>{past.map((r) => <li key={r.id} className="row-hover flex items-center gap-2 border-t border-line pr-3 pl-5"><button type="button" className="min-h-13 flex-1 py-2 text-left" onClick={() => { setType(r.type); if (r.type === 'weekly') setWeek(r.period); else setMonth(r.period); }}>{label(r)}<span className="line-clamp-1 text-[13px] text-mute">{r.answers.accomplished ?? r.answers.accomplishments}</span></button><span className="text-sm text-gold">{r.rating > 0 && `${r.rating} of 5`}</span><Button kind="text" onClick={() => removeRecord('reviews', r.id, label(r))}>Delete</Button></li>)}</ul> : <p className="px-5 py-4 text-sm text-mute">Saved reviews appear here.</p>}
          <p className="px-5 pt-3 text-[13px] text-mute">Productivity is 60% tasks finished and 40% habits kept. {plural(activeGoals(ws).length, 'goal')} active, {sum(activeGoals(ws), (g) => g.milestones.filter((m) => !m.done).length)} milestones ahead.</p>
        </Panel>
      </div>
    </Page>
  );
};
