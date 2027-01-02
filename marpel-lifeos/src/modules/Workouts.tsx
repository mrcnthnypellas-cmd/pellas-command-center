/** The fitness command center: weekly plan, workout log, progress, goals and a private profile. */
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Dumbbell, Flame, Lock, Minus, Pencil, Plus, Tags, Target, X } from 'lucide-react';
import type { Exercise, Workspace } from '@/types';
import { categoryOfWorkout, CHECKS, checkRate, doneChecks, FEELINGS, fitnessStats, goalProgress, hours, INTENSITIES, LEVELS, minutesIn, movesOf, planFor, provenChecks, weekOf, weekTarget, WORKOUTS } from '@/lib/fitness';
import { addDays, fmtDate, fmtDay, fmtMonthShort, fmtTime, fmtWeekday, monthKey, monthStart, range, relDay, startOfWeek, today, weekday } from '@/lib/dates';
import { labelOf } from '@/data/options';
import { cx, plural } from '@/lib/util';
import { store, useWs } from '@/state/store';
import { askConfirm, go, toast } from '@/state/ui';
import { ChartPanel, RankBars, Ring } from '@/components/charts';
import { Dialog } from '@/components/Overlays';
import { Chips, Dots, Levels } from '@/components/picks';
import { AddButton, Bar, Button, EditDelete, Empty, Figures, IconButton, Panel, QuickAdd, SearchBox, Select, Tabs, Tag, Tick } from '@/components/ui';
import { removeRecord } from './editors';
import { addWorkoutCategory, chooseChecks, editFitness, editFitnessGoal, editPlan, editWeight, editWorkout, GOAL_IDEAS, iconOf, nameOf, newWorkout, picks, renameWorkoutCategory, REST, saveWorkout, updateFitnessGoal } from './workoutForms';

const level = (e: Exercise) => INTENSITIES.findIndex((x) => x.value === e.intensity) + 1;

/* ---- this week ---- */
const Week = ({ ws }: { ws: Workspace }) => {
  const T = today(), [at, setAt] = useState(startOfWeek(T)), custom = ws.workoutCategories, w = weekOf(ws, at), target = weekTarget(ws), now = startOfWeek(T), strip = useRef<HTMLUListElement>(null);
  // On phones the strip scrolls sideways, so start it at today.
  useEffect(() => { const el = strip.current, card = el?.querySelector<HTMLElement>('.day-today'); if (el) el.scrollLeft = card ? card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2 : 0; }, [at]);
  const mark = (d: string) => {
    const logs = ws.exercises.filter((e) => e.date === d), plan = planFor(ws, d);
    if (logs.length > 1) return go('workouts--log');
    if (logs.length) return void removeRecord('exercises', logs[0].id, logs[0].activity, 'This removes the workout from your log. You can undo this for a few seconds afterwards.');
    if (!plan) return editWorkout({ preset: { date: d } });
    saveWorkout(newWorkout({ date: d, category: plan.category, activity: plan.name || nameOf(plan.category, custom), minutes: plan.minutes }), true);
  };
  return (
    <Panel title="My workout week" action={<><span className="mr-1 text-sm text-soft max-sm:hidden">{w.days} of {target} days</span><IconButton icon={ChevronLeft} label="Week before" onClick={() => setAt(addDays(at, -7))} /><Button kind="text" disabled={at === now} onClick={() => setAt(now)}>Today</Button><IconButton icon={ChevronRight} label="Week after" disabled={at > now} onClick={() => setAt(addDays(at, 7))} /></>}>
      <p className="-mt-1 mb-3 text-sm text-soft sm:hidden">{w.days} of {target} days</p>
      <ul ref={strip} className="week-strip" aria-label={`Week of ${fmtDay(at)}`}>{range(at, addDays(at, 6)).map((d) => {
        const plan = planFor(ws, d), logs = ws.exercises.filter((e) => e.date === d), done = logs.length > 0;
        const cat = done ? categoryOfWorkout(logs[0], custom) : plan?.category ?? REST, I = iconOf(cat), name = done ? logs[0].activity : plan ? plan.name || nameOf(plan.category, custom) : 'Rest', long = fmtWeekday(d);
        return (
          <li key={d} className={cx('day-card', done && 'day-done', d === T && 'day-today')}>
            <button type="button" aria-label={`Plan for ${long}: ${plan ? plan.name || nameOf(plan.category, custom) : 'Rest'}. Change`} onClick={() => editPlan(weekday(d))} className="day-plan"><span className="text-[13px] text-soft">{long} {+d.slice(8)}</span><I size={24} strokeWidth={1.4} className="text-(--pink)" /><span className="line-clamp-2 text-sm leading-tight font-medium">{name}</span></button>
            {(plan || done) && <button type="button" role="checkbox" aria-checked={done} disabled={d > T} aria-label={`${long} ${+d.slice(8)} workout done`} onClick={() => mark(d)} className="grid h-11 w-11 place-items-center"><span className={cx('grid h-6 w-6 place-items-center rounded-full border-[1.5px]', done ? 'border-good bg-good text-[#1c2a20]' : 'border-edge')}>{done && <Check size={15} strokeWidth={3} />}</span></button>}
          </li>);
      })}</ul>
      <p className="mt-3 text-sm text-mute">{ws.workoutPlan.length ? 'The same plan repeats every week. Tap a day to change it. A day ticks itself when you log a workout.' : 'Tap a day to plan it. Your plan repeats every week.'}</p>
    </Panel>
  );
};

const Logger = ({ ws }: { ws: Workspace }) => {
  const plan = planFor(ws, today()), custom = ws.workoutCategories, options = picks(custom).filter((o) => o.value !== 'Other');
  const [cat, setCat] = useState(options.some((o) => o.value === plan?.category) ? plan!.category : 'Strength'), [min, setMin] = useState<number | ''>(plan?.minutes ?? 45), [how, setHow] = useState('moderate'), [err, setErr] = useState('');
  const draft = () => newWorkout({ category: cat, minutes: min || 0, intensity: how as Exercise['intensity'] });
  const step = (d: number) => { setErr(''); setMin(Math.min(1440, Math.max(5, (+min || 0) + d))); };
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!min || min < 1 || min > 1440) return setErr('Enter how many minutes you worked out.');
    saveWorkout({ ...draft(), minutes: Math.round(min), activity: cat === plan?.category && plan.name ? plan.name : nameOf(cat, custom) }, true);
  };
  return (
    <Panel title="Log today’s workout">
      <form noValidate onSubmit={save} className="space-y-6">
        <Chips label="Category" value={cat} onChange={setCat} options={options} />
        <div className="flex flex-wrap items-center justify-between gap-3"><label htmlFor="quick-min" className="font-medium">Duration<span className="block text-sm font-normal text-mute">Minutes, from your watch</span></label>
          <span className="flex items-center gap-2"><IconButton icon={Minus} label="Five minutes less" onClick={() => step(-5)} className="round-btn" /><input id="quick-min" type="number" inputMode="numeric" min={1} max={1440} value={min} onFocus={(e) => e.target.select()} onChange={(e) => { setErr(''); setMin(e.target.value === '' ? '' : +e.target.value); }} className="minutes font-book" /><span className="text-soft">min</span><IconButton icon={Plus} label="Five minutes more" onClick={() => step(5)} className="round-btn" /></span></div>
        <div><p className="mb-2 font-medium">Intensity</p><Levels label="Intensity" value={how} onChange={setHow} options={INTENSITIES} /></div>
        {err && <p role="alert" className="text-sm text-bad">{err}</p>}
        <div className="flex flex-wrap gap-2"><button type="submit" className="btn btn-gold">Save workout</button><Button onClick={() => editWorkout({ preset: { ...draft(), minutes: min || 0 } })}>Add exercises and notes</Button></div>
      </form>
    </Panel>
  );
};

const Checklist = ({ ws }: { ws: Workspace }) => {
  const T = today(), [day, setDay] = useState(T), proven = provenChecks(ws, day), done = doneChecks(ws, day), items = CHECKS.filter((c) => ws.fitness.checks.includes(c.value));
  const toggle = (c: string) => { const rec = ws.fitnessDays.find((x) => x.id === day)?.done ?? []; store().upsert('fitnessDays', { id: day, done: rec.includes(c) ? rec.filter((x) => x !== c) : [...rec, c] }); };
  return (
    <Panel title="Daily checklist" action={<IconButton icon={Pencil} size={16} label="Choose checklist items" onClick={chooseChecks} />}>
      <div className="mb-3 flex items-center justify-between"><IconButton icon={ChevronLeft} label="Day before" onClick={() => setDay(addDays(day, -1))} /><span className="font-medium">{relDay(day)}</span><IconButton icon={ChevronRight} label="Day after" disabled={day >= T} onClick={() => setDay(addDays(day, 1))} /></div>
      {items.length ? <>
        <div className="mb-3 grid grid-cols-2 gap-3 text-center"><div className="grid place-items-center gap-1.5"><Ring value={checkRate(ws, day, day)} size={76} label="Checklist for the day" /><span className="text-sm text-soft">{relDay(day)}</span></div><div className="grid place-items-center gap-1.5"><Ring value={checkRate(ws, startOfWeek(day), day)} size={76} label="Checklist for the week" /><span className="text-sm text-soft">Week so far</span></div></div>
        <ul>{items.map((c) => { const auto = proven.includes(c.value); return <li key={c.value} className="flex min-h-11 items-center gap-2.5"><Tick on={done.includes(c.value)} label={c.label} onClick={() => (auto ? toast('Ticked from your own records') : toggle(c.value))} /><span className="flex-1">{c.label}</span>{auto && <span className="text-[13px] text-mute">From your records</span>}</li>; })}</ul>
      </> : <p className="text-sm text-mute">The checklist is off. Use the pencil to choose what to track.</p>}
    </Panel>
  );
};

const Today = ({ ws }: { ws: Workspace }) => {
  const T = today(), wk = startOfWeek(T), s = fitnessStats(ws);
  return (<>
    <Week ws={ws} />
    <Figures items={[{ label: 'Today', value: `${minutesIn(ws, T, T)} min` }, { label: 'This week', value: `${minutesIn(ws, wk, T)} min`, note: plural(s.week.logs.length, 'workout') }, { label: 'This month', value: `${minutesIn(ws, monthStart(monthKey(T)), T)} min`, note: plural(s.month, 'workout') }, { label: 'Current streak', value: plural(s.current, 'day'), note: s.best ? `Best ${s.best}` : undefined }]} />
    <div className="grid items-start gap-5 lg:grid-cols-[1.7fr_1fr]"><Logger ws={ws} /><Checklist ws={ws} /></div>
    <blockquote className="font-book mx-auto max-w-[30em] py-4 text-center text-[21px] leading-snug text-balance text-(--brass) sm:text-[24px]">“Discipline is choosing what you want most over what you want now.”</blockquote>
  </>);
};

/* ---- log ---- */
const Log = ({ ws }: { ws: Workspace }) => {
  const custom = ws.workoutCategories, [q, setQ] = useState(''), [cat, setCat] = useState(''), [n, setN] = useState(20), [manage, setManage] = useState(false);
  const options = picks(custom), chosen = options.some((o) => o.value === cat) ? cat : '';
  const rows = [...ws.exercises].filter((e) => (!chosen || categoryOfWorkout(e, custom) === chosen) && `${e.activity} ${e.notes} ${movesOf(e).map((m) => m.name).join(' ')}`.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => b.date.localeCompare(a.date) || (b.start ?? '').localeCompare(a.start ?? ''));
  return (<>
    <div className="flex flex-wrap gap-2"><SearchBox value={q} onChange={setQ} placeholder="Search workouts" /><Select label="Category" value={chosen} onChange={setCat} options={[{ value: '', label: 'All categories' }, ...options]} /><Button icon={Tags} onClick={() => setManage(true)}>Categories</Button></div>
    {rows.length ? <ul aria-label="Workout log" className="space-y-3">{rows.slice(0, n).map((e) => { const c = categoryOfWorkout(e, custom), I = iconOf(c), moves = movesOf(e), feel = FEELINGS.find((f) => f.value && f.value === e.feel); return (
      <li key={e.id} className="panel flex gap-4 p-4 sm:p-5">
        <span className="grid h-12 w-12 flex-none place-items-center rounded-xl bg-chip text-(--pink)"><I size={22} strokeWidth={1.5} /></span>
        <div className="flex-1">
          <div className="flex items-start gap-2"><div className="flex-1"><h3 className="font-book text-[19px] leading-tight break-words">{e.activity}</h3><p className="mt-0.5 text-sm text-soft">{fmtDate(e.date)}{nameOf(c, custom) !== e.activity && ` · ${nameOf(c, custom)}`}{e.start && ` · ${fmtTime(e.start)}${e.end ? ` to ${fmtTime(e.end)}` : ''}`}</p></div><EditDelete name={e.activity} onEdit={() => editWorkout({ rec: e })} onDelete={() => removeRecord('exercises', e.id, e.activity)} /></div>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm"><b className="font-semibold">{e.minutes} min</b><span className="flex items-center gap-2 text-soft"><Dots n={level(e)} />{labelOf(INTENSITIES, e.intensity)}</span>{feel && <span className="text-soft">Felt {feel.label.toLowerCase()}</span>}</p>
          {moves.length > 0 && <ul className="mt-3 grid gap-x-6 gap-y-1 border-t border-line pt-3 text-sm sm:grid-cols-2">{moves.map((m) => <li key={m.id} className="flex justify-between gap-3"><span>{m.name}</span><span className="text-right text-soft">{[m.sets && m.reps ? `${m.sets} × ${m.reps}` : m.sets ? `${m.sets} sets` : m.reps && `${m.reps} reps`, m.weight].filter(Boolean).join(', ')}</span></li>)}</ul>}
          {e.notes && <p className="mt-3 text-sm whitespace-pre-wrap text-soft">{e.notes}</p>}
        </div>
      </li>); })}</ul>
      : <Panel><Empty icon={Dumbbell} title={ws.exercises.length ? 'No workouts match' : 'Your first workout starts the story'} body={ws.exercises.length ? 'Try another word or category.' : 'Log one, however small. Ten minutes counts.'} action={!ws.exercises.length && <Button onClick={() => editWorkout()}>Log a workout</Button>} /></Panel>}
    {rows.length > n && <div className="text-center"><Button onClick={() => setN(n + 20)}>Show more</Button></div>}
    {manage && <Categories ws={ws} close={() => setManage(false)} />}
  </>);
};
const Categories = ({ ws, close }: { ws: Workspace; close: () => void }) => {
  const mine = ws.workoutCategories, [err, setErr] = useState(''), count = (id: string) => ws.exercises.filter((e) => categoryOfWorkout(e, mine) === id).length;
  const remove = async (id: string, name: string) => {
    const n = count(id), rec = mine.find((c) => c.id === id)!;
    if (!(await askConfirm(`Delete “${name}”?`, n ? `${plural(n, 'workout')} will show under Other. Nothing is removed from your log.` : 'No workouts use this category.'))) return;
    store().remove('workoutCategories', id);
    toast('Category deleted', () => store().patch((w) => ({ workoutCategories: [...w.workoutCategories, rec] })));
  };
  return (
    <Dialog label="Workout categories" onClose={close} className="w-[min(480px,calc(100vw-32px))]">
      <div className="max-h-[88dvh] overflow-y-auto p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:p-6">
        <div className="mb-3 flex items-center justify-between"><h2 className="font-book text-[25px]">Categories</h2><IconButton icon={X} label="Close" onClick={close} /></div>
        <QuickAdd placeholder="New category name" onAdd={(v) => setErr(addWorkoutCategory(v) ? '' : `You already have “${v}”.`)} />
        {err && <p role="alert" className="mt-2 text-sm text-bad">{err}</p>}
        <ul className="mt-4 divide-y divide-line">
          {mine.map((c) => <li key={c.id} className="flex min-h-12 items-center gap-3"><span className="flex-1 break-words">{c.name}</span><span className="text-sm text-mute">{count(c.id)}</span><EditDelete name={c.name} onEdit={() => renameWorkoutCategory(c)} onDelete={() => remove(c.id, c.name)} /></li>)}
          {WORKOUTS.map((c) => <li key={c} className="flex min-h-12 items-center gap-3"><span className="flex-1">{c}</span><span className="text-sm text-mute">{count(c)}</span><span className="grid h-10 w-20 place-items-center text-mute"><Lock size={15} aria-label="Standard category" /></span></li>)}
        </ul>
      </div>
    </Dialog>
  );
};

/* ---- progress ---- */
const Progress = ({ ws }: { ws: Workspace }) => {
  const s = fitnessStats(ws), whole = (n: number) => String(Math.round(n * 10) / 10);
  return (<>
    <div className="figures-4"><Figures items={[
      { label: 'Workouts completed', value: s.total }, { label: 'Time trained', value: hours(s.minutes) }, { label: 'This week', value: plural(s.week.logs.length, 'workout'), note: `${s.week.days} of ${s.target} days` }, { label: 'This month', value: plural(s.month, 'workout'), note: `${s.byMonth[5].minutes.toLocaleString('en-US')} min` },
      { label: 'Current streak', value: plural(s.current, 'day') }, { label: 'Longest streak', value: plural(s.best, 'day') }, { label: 'Weekly goals achieved', value: s.weeksHit, note: s.weeksAll ? `of ${plural(s.weeksAll, 'week')}` : undefined }, { label: 'Average workout', value: `${s.total ? Math.round(s.minutes / s.total) : 0} min` },
    ]} /></div>
    <p className="flex items-start gap-2 text-sm text-mute"><Flame size={16} className="mt-0.5 flex-none text-(--brass)" />Rest days in your weekly plan do not break a streak.</p>
    <div className="grid gap-5 lg:grid-cols-2">
      <ChartPanel title="Workouts each week" kind="bar" labels={s.byWeek.map((w) => fmtDay(w.week))} fmt={whole} series={[{ name: 'Workouts', color: 'var(--color-s1)', values: s.byWeek.map((w) => w.n) }]} />
      <ChartPanel title="Minutes each month" kind="bar" labels={s.byMonth.map((m) => fmtMonthShort(m.month))} fmt={(n) => Math.round(n).toLocaleString('en-US')} series={[{ name: 'Minutes', color: 'var(--color-s1)', values: s.byMonth.map((m) => m.minutes) }]} />
      <ChartPanel title="Weekly consistency" max={100} labels={s.byWeek.map((w) => fmtDay(w.week))} fmt={(n) => `${Math.round(n)}%`} series={[{ name: 'Of weekly goal', color: 'var(--color-s1)', values: s.byWeek.map((w) => w.score) }]} />
      <Panel title="Workout mix">{s.byCategory.length ? <RankBars rows={s.byCategory.map((c) => ({ label: nameOf(c.category, ws.workoutCategories), value: c.n }))} fmt={(n) => `${n} (${Math.round((n / s.total) * 100)}%)`} /> : <p className="text-sm text-mute">Your categories appear here after the first workout.</p>}</Panel>
    </div>
  </>);
};

/* ---- goals ---- */
const Goals = ({ ws }: { ws: Workspace }) => {
  const used = new Set(ws.fitnessGoals.map((g) => g.name.toLowerCase())), ideas = GOAL_IDEAS.filter((i) => !used.has(i.label.toLowerCase()));
  return (<>
    {ws.fitnessGoals.length > 0 && <ul aria-label="Fitness goals" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{ws.fitnessGoals.map((g) => { const p = goalProgress(ws, g); return (
      <li key={g.id} className="panel flex flex-col gap-3 p-5">
        <div className="flex items-start gap-1"><h3 className="font-book flex-1 text-[20px] leading-tight break-words">{g.name}</h3><span className="-mt-2 -mr-2"><EditDelete name={g.name} onEdit={() => editFitnessGoal({ rec: g })} onDelete={() => removeRecord('fitnessGoals', g.id, g.name)} /></span></div>
        <div className="mt-auto"><p className="mb-2 flex justify-between gap-3 text-sm"><span className="text-soft">{p.text}</span><b className="font-semibold">{p.pct}%</b></p><Bar thick value={p.pct} color={p.pct === 100 ? 'var(--color-good)' : 'var(--color-gold)'} label={g.name} /></div>
        <div className="flex min-h-10 items-center justify-between gap-2 text-sm text-mute"><span>{g.targetDate ? `Target ${fmtDate(g.targetDate)}` : 'No target date'}</span>{g.kind === 'manual' ? <Button kind="text" aria-label={`Update ${g.name}`} onClick={() => updateFitnessGoal(g)}>Update</Button> : p.pct === 100 && <Tag tone="good">Reached</Tag>}</div>
      </li>); })}</ul>}
    <Panel title={ws.fitnessGoals.length ? 'Another goal' : 'Choose what matters to you'} action={<Button kind="text" onClick={() => editFitnessGoal()}>Write my own</Button>}>
      <p className="mb-3 text-sm text-soft">Start from an idea, then make it yours.</p>
      <ul className="flex flex-wrap gap-2">{ideas.map((i) => <li key={i.label}><Button icon={Target} onClick={() => editFitnessGoal({ preset: { ...i.preset, name: i.label } })}>{i.label}</Button></li>)}</ul>
    </Panel>
  </>);
};

/* ---- profile ---- */
const Profile = ({ ws }: { ws: Workspace }) => {
  const f = ws.fitness, list = [...ws.weights].sort((a, b) => a.date.localeCompare(b.date)), last = list[list.length - 1], recent = list.slice(-24), kgs = recent.map((x) => x.kg), pad = Math.max(1, (Math.max(...kgs) - Math.min(...kgs)) * 0.2), types = f.types.filter((t) => picks(ws.workoutCategories).some((c) => c.value === t));
  const row = (k: string, v: string) => <div className="flex justify-between gap-4 border-t border-line py-3 first:border-0"><dt className="text-soft">{k}</dt><dd className="text-right font-medium">{v}</dd></div>;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Panel title="My fitness profile" action={<Button kind="text" onClick={editFitness}>Edit profile</Button>}>
        <dl>{row('Height', f.height ? `${f.height} cm` : 'Not set')}{row('Current weight', last ? `${last.kg} kg` : 'Not set')}{f.targetWeight > 0 && row('Target weight', `${f.targetWeight} kg`)}{row('Experience', labelOf(LEVELS, f.level))}{row('Weekly goal', plural(weekTarget(ws), 'day'))}{row('What matters to me', f.aims.join(', ') || 'Not set')}{row('Workouts I enjoy', types.map((t) => nameOf(t, ws.workoutCategories)).join(', ') || 'Not set')}</dl>
        <p className="mt-3 flex items-center gap-2 text-sm text-mute"><Lock size={14} className="flex-none" />Only your account can see this.</p>
      </Panel>
      <div className="space-y-5">
        {recent.length > 1 ? <ChartPanel title="Weight" min={Math.floor(Math.min(...kgs) - pad)} max={Math.ceil(Math.max(...kgs) + pad)} labels={recent.map((x) => fmtDay(x.date))} fmt={(n) => `${Math.round(n * 10) / 10} kg`} series={[{ name: 'Weight', color: 'var(--color-s1)', values: kgs }]} action={<Button kind="text" onClick={() => editWeight()}>Add weight</Button>} />
          : <Panel title="Weight" action={<Button kind="text" onClick={() => editWeight()}>Add weight</Button>}><p className="text-sm text-mute">{recent.length ? 'Add one more entry to see the chart.' : 'Optional. Add entries whenever you like to see them over time.'}</p></Panel>}
        {list.length > 0 && <Panel flush title="Weight history"><ul className="max-h-72 overflow-y-auto">{[...list].reverse().map((x) => <li key={x.id} className="flex min-h-12 items-center gap-3 border-t border-line pr-2 pl-5"><span className="flex-1">{fmtDate(x.date)}{x.notes && <span className="block text-sm text-mute">{x.notes}</span>}</span><b className="font-medium">{x.kg} kg</b><EditDelete name={`${x.kg} kg, ${fmtDate(x.date)}`} onEdit={() => editWeight(x)} onDelete={() => removeRecord('weights', x.id, `${x.kg} kg on ${fmtDate(x.date)}`)} /></li>)}</ul></Panel>}
      </div>
    </div>
  );
};

const VIEWS = [{ value: 'today', label: 'My week' }, { value: 'log', label: 'Log' }, { value: 'progress', label: 'Progress' }, { value: 'goals', label: 'Goals' }, { value: 'profile', label: 'Profile' }];
export const Workouts = ({ section }: { section: string }) => {
  const ws = useWs(), view = VIEWS.find((v) => v.value === section)?.value ?? 'today', V = { today: Today, log: Log, progress: Progress, goals: Goals, profile: Profile }[view]!;
  return (
    <div className="library workouts workout-tones">
      <div className="relative mx-auto max-w-[1320px] space-y-5">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pt-2 sm:pt-4">
          <div><h1 className="font-book text-[40px] leading-none sm:text-[52px]">Workouts</h1><p className="mt-2.5 text-soft">Your training week, every workout and your log, in one place.</p></div>
          {view === 'goals' ? <AddButton onClick={() => editFitnessGoal()}>Add goal</AddButton> : <AddButton onClick={() => editWorkout()}>Log workout</AddButton>}
        </header>
        <Tabs label="Workouts section" value={view} onChange={(v) => go(v === 'today' ? 'workouts' : `workouts--${v}`)} options={VIEWS} />
        <V ws={ws} />
      </div>
    </div>
  );
};
