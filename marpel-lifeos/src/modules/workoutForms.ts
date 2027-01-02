/** Forms for the Workouts section. */
import { Activity, Bike, Circle, Dumbbell, Flower2, Footprints, Moon, Mountain, Music, PersonStanding, Sparkle, StretchHorizontal, Trophy, Waves, Zap, type LucideIcon } from 'lucide-react';
import type { Exercise, FitnessGoal, WeightEntry, WorkoutCategory, WorkoutMove, Workspace } from '@/types';
import { AIMS, categoryList, categoryOfWorkout, CHECKS, FEELINGS, INTENSITIES, LEVELS, movesOf, weekOf, weekTarget, workoutMinutes } from '@/lib/fitness';
import { fmtDate, startOfWeek, today } from '@/lib/dates';
import { uid } from '@/lib/util';
import { store } from '@/state/store';
import { openForm, toast, type Field, type Values } from '@/state/ui';
import type { Pick } from '@/components/picks';
import { removeRecord } from './editors';

const ws = () => store().ws as Workspace;
export const REST = 'rest', NEW = '+';
const ICONS: Record<string, LucideIcon> = { Strength: Dumbbell, Cardio: Activity, Yoga: Flower2, Pilates: PersonStanding, Walking: Footprints, HIIT: Zap, Cycling: Bike, Sports: Trophy, Stretching: StretchHorizontal, Swimming: Waves, Hiking: Mountain, Dance: Music, Other: Circle, [REST]: Moon };
export const iconOf = (category: string) => ICONS[category] ?? Sparkle;
export const picks = (custom: WorkoutCategory[]): Pick[] => categoryList(custom).map((o) => ({ ...o, icon: iconOf(o.value) }));
export const nameOf = (category: string, custom: WorkoutCategory[]) => categoryList(custom).find((o) => o.value === category)?.label ?? 'Other';

/* ---- categories ---- */
const taken = (name: string, except = '') => categoryList(ws().workoutCategories).some((c) => c.value !== except && c.label.toLowerCase() === name.trim().toLowerCase());
export const addWorkoutCategory = (name: string): WorkoutCategory | null => {
  if (taken(name)) return null;
  const c = { id: uid(), name: name.trim() };
  store().patch((w) => ({ workoutCategories: [...w.workoutCategories, c] }));
  return c;
};
export const renameWorkoutCategory = (rec: WorkoutCategory) => openForm({
  title: 'Rename category', submit: 'Save name', values: rec, fields: [{ name: 'name', label: 'Name', type: 'text', required: true }],
  onSubmit: (v) => { if (taken(v.name, rec.id)) return 'You already have a category with this name.'; store().upsert('workoutCategories', { ...rec, name: v.name }); toast('Category renamed'); },
});
const TAKEN = 'You already have a category with this name.';
/** The chosen category's id, creating the new one when that was picked. Null when its name is taken. */
const settle = (v: Values) => (v.category === NEW ? addWorkoutCategory(v.other)?.id ?? null : (v.category as string));
const newName: Field = { name: 'other', label: 'Category name', type: 'text', required: true, show: (v) => v.category === NEW };

/* ---- workouts ---- */
export const saveWorkout = (e: Exercise, isNew: boolean) => {
  const wk = startOfWeek(today()), target = weekTarget(ws()), before = weekOf(ws(), wk).days;
  store().upsert('exercises', e);
  const n = weekOf(ws(), wk).days;
  toast(!isNew ? 'Workout saved' : n > before && n === target ? `Weekly goal reached, ${n} of ${target} days` : e.date >= wk ? `Logged. ${n} of ${target} days this week` : 'Workout logged', isNew ? () => store().remove('exercises', e.id) : undefined);
};
export const newWorkout = (d: Partial<Exercise> = {}): Exercise => ({ id: uid(), date: today(), activity: '', minutes: 45, intensity: 'moderate', notes: '', category: 'Strength', start: '', end: '', moves: [], feel: '', ...d });
export const editWorkout = ({ rec, preset }: { rec?: Exercise; preset?: Partial<Exercise> } = {}) => {
  const w = ws(), custom = w.workoutCategories, base = { ...newWorkout(preset), ...rec };
  const category = rec ? categoryOfWorkout(rec, custom) : base.category!;
  openForm({
    title: rec ? 'Edit workout' : 'Log a workout', submit: rec ? 'Save changes' : 'Log workout', onDelete: rec && (() => removeRecord('exercises', rec.id, rec.activity)),
    values: { ...base, category, moves: movesOf(base), other: '' },
    fields: [
      { name: 'category', label: 'Category', type: 'chips', options: [...picks(custom), { value: NEW, label: 'New', icon: Sparkle }] }, newName,
      { name: 'activity', label: 'Workout name', type: 'text', placeholder: 'Upper body, morning run…', half: true },
      { name: 'date', label: 'Date', type: 'date', required: true, half: true },
      { name: 'minutes', label: 'Duration in minutes', type: 'number', min: 0, max: 1440, step: 1, help: 'From your watch. Leave blank to use the start and end times.' },
      { name: 'start', label: 'Start time', type: 'time', half: true }, { name: 'end', label: 'End time', type: 'time', half: true },
      { name: 'intensity', label: 'Intensity', type: 'levels', options: INTENSITIES },
      { name: 'moves', label: 'Exercises performed', type: 'moves' },
      { name: 'feel', label: 'How did you feel afterwards?', type: 'select', options: FEELINGS },
      { name: 'notes', label: 'Personal notes', type: 'textarea' },
    ],
    onSubmit: ({ other, ...v }) => {
      if (v.date > today()) return 'Choose today or an earlier date. Use the weekly plan for coming workouts.';
      const minutes = workoutMinutes(v as never);
      if (typeof minutes === 'string') return minutes;
      const c = settle({ ...v, other });
      if (!c) return TAKEN;
      const moves = (v.moves as WorkoutMove[]).filter((m) => m.name.trim());
      saveWorkout({ ...base, ...v, category: c, minutes, moves, activity: v.activity || nameOf(c, ws().workoutCategories) } as Exercise, !rec);
    },
  });
};

/* ---- weekly plan ---- */
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const editPlan = (day: number) => {
  const w = ws(), rec = w.workoutPlan.find((p) => p.id === String(day)), custom = w.workoutCategories;
  const known = rec && categoryList(custom).some((c) => c.value === rec.category) ? rec.category : rec ? 'Other' : REST;
  openForm({
    title: `Every ${DAYS[day]}`, submit: 'Save plan', values: { category: known, name: rec?.name ?? '', minutes: rec?.minutes ?? 45, other: '' },
    fields: [
      { name: 'category', label: 'Plan', type: 'chips', options: [{ value: REST, label: 'Rest', icon: Moon }, ...picks(custom), { value: NEW, label: 'New', icon: Sparkle }] }, newName,
      { name: 'name', label: 'Workout name', type: 'text', half: true, placeholder: 'Upper body', show: (v) => v.category !== REST },
      { name: 'minutes', label: 'Planned minutes', type: 'number', min: 1, max: 1440, step: 1, required: true, half: true, show: (v) => v.category !== REST },
    ],
    onSubmit: (v) => {
      if (v.category === REST) { if (rec) store().remove('workoutPlan', rec.id); return void toast(`${DAYS[day]} is a rest day`); }
      const category = settle(v);
      if (!category) return TAKEN;
      store().upsert('workoutPlan', { id: String(day), category, name: v.name, minutes: Math.round(v.minutes) });
      toast(`${DAYS[day]} planned`);
    },
  });
};

/* ---- goals ---- */
export const GOAL_IDEAS: { label: string; preset: Partial<FitnessGoal> }[] = [
  { label: 'Exercise 4 times a week', preset: { kind: 'weekly', target: 4 } },
  { label: 'Walk 30 minutes daily', preset: { kind: 'daily', target: 30, category: 'Walking' } },
  { label: 'Practice yoga for 10 minutes daily', preset: { kind: 'daily', target: 10, category: 'Yoga' } },
  { label: 'Improve strength', preset: { kind: 'manual', unit: 'kg' } },
  { label: 'Improve flexibility', preset: { kind: 'manual', unit: 'sessions' } },
  { label: 'Increase endurance', preset: { kind: 'manual', unit: 'km' } },
  { label: 'Maintain a consistent routine', preset: { kind: 'weekly', target: 3 } },
];
export const editFitnessGoal = ({ rec, preset }: { rec?: FitnessGoal; preset?: Partial<FitnessGoal> } = {}) => {
  const base: FitnessGoal = { id: uid(), name: '', kind: 'weekly', target: 0, start: 0, current: 0, unit: '', category: '', targetDate: '', createdAt: today(), ...preset, ...rec };
  const is = (...k: string[]) => (v: Values) => k.includes(v.kind), custom = ws().workoutCategories;
  openForm({
    title: rec ? 'Edit fitness goal' : 'New fitness goal', submit: rec ? 'Save changes' : 'Add goal', onDelete: rec && (() => removeRecord('fitnessGoals', rec.id, rec.name)),
    values: { ...base, category: base.category && categoryList(custom).some((c) => c.value === base.category) ? base.category : '', target: base.target || '' },
    fields: [
      { name: 'name', label: 'Goal', type: 'text', required: true, placeholder: 'Exercise 4 times a week' },
      { name: 'kind', label: 'How progress is counted', type: 'select', options: [{ value: 'weekly', label: 'Workout days each week, from my log' }, { value: 'daily', label: 'Minutes every day, from my log' }, { value: 'manual', label: 'I update it myself' }] },
      { name: 'category', label: 'Counts', type: 'select', half: true, show: is('daily'), options: [{ value: '', label: 'Any workout' }, ...categoryList(custom)] },
      { name: 'target', label: 'Target', type: 'number', required: true, half: true, help: 'Days a week, minutes a day, or the number you want to reach.' },
      { name: 'unit', label: 'Unit', type: 'text', half: true, placeholder: 'kg, km, minutes', show: is('manual') },
      { name: 'start', label: 'Starting from', type: 'number', half: true, show: is('manual') },
      { name: 'current', label: 'Where I am now', type: 'number', half: true, show: is('manual') },
      { name: 'targetDate', label: 'Target date', type: 'date', half: true },
    ],
    onSubmit: (v) => {
      if (v.target <= 0) return 'The target must be more than zero.';
      if (v.kind === 'weekly' && (v.target > 7 || v.target % 1)) return 'Choose 1 to 7 days a week.';
      if (v.kind === 'daily' && v.target > 1440) return 'A day has 1,440 minutes.';
      if (v.kind === 'manual' && v.start === v.target) return 'The starting number and the target are the same.';
      store().upsert('fitnessGoals', { ...base, ...v } as FitnessGoal);
      toast(rec ? 'Goal saved' : 'Goal added');
    },
  });
};
export const updateFitnessGoal = (g: FitnessGoal) => openForm({
  title: g.name, submit: 'Save progress', values: { current: g.current }, fields: [{ name: 'current', label: `Where I am now${g.unit && ` (${g.unit})`}`, type: 'number', required: true }],
  onSubmit: (v) => { store().upsert('fitnessGoals', { ...g, current: v.current }); toast('Progress saved'); },
});

/* ---- profile ---- */
export const editFitness = () => {
  const f = ws().fitness, custom = ws().workoutCategories;
  openForm({
    title: 'My fitness profile', submit: 'Save profile', values: { ...f, height: f.height || '', targetWeight: f.targetWeight || '', weeklyTarget: String(f.weeklyTarget) },
    fields: [
      { name: 'height', label: 'Height in cm', type: 'number', max: 260, half: true }, { name: 'targetWeight', label: 'Target weight in kg (optional)', type: 'number', max: 500, half: true },
      { name: 'level', label: 'Experience', type: 'select', options: LEVELS, half: true },
      { name: 'weeklyTarget', label: 'Workout days a week', type: 'select', half: true, options: [{ value: '0', label: 'Same as my weekly plan' }, ...[1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: String(n), label: n === 1 ? '1 day' : `${n} days` }))] },
      { name: 'aims', label: 'What matters to me', type: 'multi', options: AIMS.map((v) => ({ value: v, label: v })) },
      { name: 'types', label: 'Workouts I enjoy', type: 'multi', options: categoryList(custom).filter((c) => c.value !== 'Other') },
    ],
    onSubmit: (v) => { store().patch(() => ({ fitness: { ...f, ...v, weeklyTarget: +v.weeklyTarget } as never })); toast('Profile saved'); },
  });
};
export const editWeight = (rec?: WeightEntry) => openForm({
  title: rec ? 'Edit weight' : 'Add weight', submit: 'Save', values: rec ?? { id: uid(), date: today(), kg: '', notes: '' }, onDelete: rec && (() => removeRecord('weights', rec.id, `${rec.kg} kg on ${fmtDate(rec.date)}`)),
  fields: [{ name: 'kg', label: 'Weight in kg', type: 'number', required: true, min: 1, max: 500, half: true }, { name: 'date', label: 'Date', type: 'date', required: true, half: true }, { name: 'notes', label: 'Notes', type: 'textarea' }],
  onSubmit: (v) => {
    if (v.date > today()) return 'Choose today or an earlier date.';
    if (ws().weights.some((x) => x.date === v.date && x.id !== v.id)) return 'That day already has a weight. Edit it in the history instead.';
    store().upsert('weights', v as WeightEntry); toast('Weight saved');
  },
});
export const chooseChecks = () => openForm({
  title: 'Daily checklist', submit: 'Save', values: { checks: ws().fitness.checks }, fields: [{ name: 'checks', label: 'Show these every day', type: 'multi', options: CHECKS }],
  onSubmit: (v) => { store().patch((w) => ({ fitness: { ...w.fitness, checks: CHECKS.map((c) => c.value).filter((c) => v.checks.includes(c)) } })); toast('Checklist saved'); },
});
