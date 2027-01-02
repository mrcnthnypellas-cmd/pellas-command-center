/** Workout rules and statistics. Workouts are the same records as Health's exercise log, so both screens always agree. */
import type { Exercise, FitnessGoal, WorkoutCategory, Workspace } from '@/types';
import { addDays, monthKey, range, shiftMonth, startOfWeek, today, toMinutes, weekday } from './dates';
import { sleepHours } from './metrics';
import { clamp, pct, sum } from './util';

export const WORKOUTS = ['Strength', 'Cardio', 'Yoga', 'Pilates', 'Walking', 'HIIT', 'Cycling', 'Sports', 'Stretching', 'Swimming', 'Hiking', 'Dance', 'Other'];
export const INTENSITIES: { value: Exercise['intensity']; label: string }[] = [
  { value: 'very-light', label: 'Very light' }, { value: 'light', label: 'Light' }, { value: 'moderate', label: 'Moderate' }, { value: 'hard', label: 'Hard' }, { value: 'very-hard', label: 'Very hard' },
];
export const FEELINGS = [{ value: '', label: 'Not noted' }, { value: '5', label: 'Energized' }, { value: '4', label: 'Good' }, { value: '3', label: 'Okay' }, { value: '2', label: 'Tired' }, { value: '1', label: 'Drained' }];
export const LEVELS = [{ value: '', label: 'Not set' }, { value: 'new', label: 'Just starting' }, { value: 'some', label: 'Some experience' }, { value: 'regular', label: 'Regular' }, { value: 'advanced', label: 'Advanced' }];
export const AIMS = ['Feel healthier', 'Build strength', 'Improve flexibility', 'Increase endurance', 'Stay consistent', 'Reduce stress', 'Maintain my weight', 'Gain weight', 'Lose weight'];

/* ---- categories ---- */
export const categoryList = (custom: WorkoutCategory[]) => [...WORKOUTS.map((v) => ({ value: v, label: v })), ...custom.map((c) => ({ value: c.id, label: c.name }))];
const GUESS: [RegExp, string][] = [[/yoga/i, 'Yoga'], [/pilates/i, 'Pilates'], [/hiit/i, 'HIIT'], [/strength|weight|gym|lift/i, 'Strength'], [/walk/i, 'Walking'], [/run|jog|cardio/i, 'Cardio'], [/cycl|bik/i, 'Cycling'], [/swim/i, 'Swimming'], [/hik/i, 'Hiking'], [/danc|zumba/i, 'Dance'], [/stretch/i, 'Stretching'], [/badminton|basketball|tennis|volleyball|football|sport/i, 'Sports']];
/** Entries made in Health carry no category, so their name decides. A deleted custom category reads as Other. */
export const categoryOfWorkout = (e: Pick<Exercise, 'category' | 'activity'>, custom: WorkoutCategory[]) =>
  e.category ? (WORKOUTS.includes(e.category) || custom.some((c) => c.id === e.category) ? e.category : 'Other') : GUESS.find(([re]) => re.test(e.activity))?.[1] ?? 'Other';
export const movesOf = (e: Exercise) => (Array.isArray(e.moves) ? e.moves : []);

/* ---- plan and weeks ---- */
export const planFor = (ws: Workspace, day: string) => ws.workoutPlan.find((p) => p.id === String(weekday(day)));
/** The week's target: what the profile says, otherwise the number of planned days. */
export const weekTarget = (ws: Workspace) => ws.fitness.weeklyTarget || ws.workoutPlan.length || 3;
const between = (ws: Workspace, from: string, to: string) => ws.exercises.filter((e) => e.date >= from && e.date <= to);
export const weekOf = (ws: Workspace, monday: string) => {
  const logs = between(ws, monday, addDays(monday, 6));
  return { logs, days: new Set(logs.map((e) => e.date)).size, minutes: sum(logs, (e) => e.minutes) };
};
export const minutesIn = (ws: Workspace, from: string, to: string) => sum(between(ws, from, to), (e) => e.minutes);

/** Days trained in a row. Planned rest days neither add to a streak nor break it, and today stays open until it ends. */
export const workoutStreaks = (ws: Workspace, now = today()) => {
  const days = new Set(ws.exercises.map((e) => e.date)), planned = new Set(ws.workoutPlan.map((p) => p.id));
  const first = [...days].sort()[0];
  let run = 0, best = 0;
  if (first) for (const d of range(first, now)) {
    if (days.has(d)) best = Math.max(best, ++run);
    else if (d !== now && !(planned.size && !planned.has(String(weekday(d))))) run = 0;
  }
  return { current: run, best };
};
export const fitnessStats = (ws: Workspace, now = today()) => {
  const logs = ws.exercises.filter((e) => e.date <= now), target = weekTarget(ws), wk = startOfWeek(now), first = logs.map((e) => e.date).sort()[0];
  const weeks: string[] = [];
  if (first) for (let w = startOfWeek(first); w <= wk; w = addDays(w, 7)) weeks.push(w);
  const last = Array.from({ length: 8 }, (_, i) => addDays(wk, (i - 7) * 7)), months = Array.from({ length: 6 }, (_, i) => shiftMonth(monthKey(now), i - 5));
  const count = new Map<string, number>();
  for (const e of logs) { const c = categoryOfWorkout(e, ws.workoutCategories); count.set(c, (count.get(c) ?? 0) + 1); }
  return {
    total: logs.length, minutes: sum(logs, (e) => e.minutes), target, ...workoutStreaks(ws, now),
    week: weekOf(ws, wk), month: logs.filter((e) => monthKey(e.date) === monthKey(now)).length,
    weeksHit: weeks.filter((w) => weekOf(ws, w).days >= target).length, weeksAll: weeks.length,
    byWeek: last.map((w) => ({ week: w, n: weekOf(ws, w).logs.length, score: Math.min(100, pct(weekOf(ws, w).days, target)) })),
    byMonth: months.map((m) => ({ month: m, minutes: sum(logs.filter((e) => monthKey(e.date) === m), (e) => e.minutes) })),
    byCategory: [...count].sort((a, b) => b[1] - a[1]).map(([category, n]) => ({ category, n })),
  };
};
export const hours = (minutes: number) => `${Math.round(minutes / 6) / 10} h`;

/** Minutes typed in always win, since they come from a watch. Left blank, the two times decide. Text back means a problem to show. */
export const workoutMinutes = (v: { minutes: number | ''; start: string; end: string }): number | string => {
  const span = v.start && v.end ? (toMinutes(v.end) - toMinutes(v.start) + 1440) % 1440 : 0;
  const minutes = Math.round(+v.minutes) || span;
  if (!minutes) return 'Enter how many minutes you worked out.';
  if (minutes < 1 || minutes > 1440) return 'Minutes must be between 1 and 1,440.';
  return minutes;
};

/* ---- goals ---- */
export const goalProgress = (ws: Workspace, g: FitnessGoal, now = today()): { pct: number; text: string } => {
  const wk = startOfWeek(now), unit = g.unit ? ' ' + g.unit : '';
  if (g.kind === 'weekly') { const n = weekOf(ws, wk).days; return { pct: clamp(pct(n, g.target)), text: `${n} of ${g.target} days this week` }; }
  if (g.kind === 'daily') {
    const on = (d: string) => sum(ws.exercises.filter((e) => e.date === d && (!g.category || categoryOfWorkout(e, ws.workoutCategories) === g.category)), (e) => e.minutes);
    const n = range(wk, now).filter((d) => on(d) >= g.target).length;
    return { pct: pct(n, 7), text: `${n} of 7 days this week. Today ${on(now)} of ${g.target} min` };
  }
  const span = g.target - g.start, part = span ? (g.current - g.start) / span : 1;
  return { pct: part >= 1 ? 100 : clamp(Math.floor(part * 100), 0, 99), text: `${g.current} of ${g.target}${unit}` };
};

/* ---- daily checklist ---- */
export const CHECKS = [
  { value: 'workout', label: 'Completed workout' }, { value: 'walk', label: 'Completed daily walk' }, { value: 'stretch', label: 'Stretching' },
  { value: 'water', label: 'Drank enough water' }, { value: 'sleep', label: 'Got adequate sleep' }, { value: 'recovery', label: 'Recovery or rest routine' },
];
/** Items the records already prove, so they need no second tap. */
export const provenChecks = (ws: Workspace, day: string) => {
  const logs = ws.exercises.filter((e) => e.date === day).map((e) => categoryOfWorkout(e, ws.workoutCategories)), night = ws.sleep.find((s) => s.date === day);
  return [logs.length && 'workout', logs.includes('Walking') && 'walk', logs.includes('Stretching') && 'stretch', (ws.water[day] ?? 0) >= ws.wellness.water && 'water', night && sleepHours(night) >= ws.wellness.sleepHours && 'sleep'].filter(Boolean) as string[];
};
export const doneChecks = (ws: Workspace, day: string) => {
  const on = new Set([...provenChecks(ws, day), ...(ws.fitnessDays.find((x) => x.id === day)?.done ?? [])]);
  return ws.fitness.checks.filter((c) => on.has(c));
};
export const checkRate = (ws: Workspace, from: string, to: string) => { const days = range(from, to); return pct(sum(days, (d) => doneChecks(ws, d).length), days.length * ws.fitness.checks.length); };
