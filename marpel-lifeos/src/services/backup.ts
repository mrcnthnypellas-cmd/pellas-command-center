/** Checks a backup before it replaces anything. A file that would break a screen is refused, with the reason. */
import type { Workspace } from '@/types';
import { buildSample, emptyWorkspace } from '@/data/seed';

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const kind = (x: unknown) => (Array.isArray(x) ? 'array' : x === null ? 'null' : typeof x);
const YMD = /^\d{4}-\d{2}-\d{2}$/;

/** Fields every sample record of a collection has, with an example and whether it is always a date. Optional fields are left out. */
const shapeOf = (rows: Obj[]) =>
  Object.entries(rows[0] ?? {})
    .filter(([k]) => rows.every((r) => r[k] !== undefined && kind(r[k]) === kind(rows[0][k])))
    .map(([k, example]) => ({ k, example, date: rows.every((r) => typeof r[k] === 'string' && YMD.test(r[k])) }));

export const readBackup = (raw: string, ownerId: string): { ws: Workspace } | { error: string } => {
  let d: unknown;
  try { d = JSON.parse(raw); } catch { return { error: 'This text is not valid backup data.' }; }
  if (!isObj(d) || d.version !== 1 || !Array.isArray(d.goals)) return { error: 'This is not a LifeOS backup.' };
  const base = emptyWorkspace(ownerId) as unknown as Obj;
  const samples = [buildSample(ownerId, 'owner'), buildSample(ownerId, 'subscriber')] as unknown as Obj[];
  for (const [k, want] of Object.entries(base)) {
    const got = d[k], bad = { error: `The backup has a problem in “${k}”. Nothing was changed.` };
    if (got === undefined) continue;
    if (kind(got) !== kind(want)) return bad;
    if (isObj(want)) for (const [f, v] of Object.entries(want)) if (kind((got as Obj)[f]) !== kind(v)) return bad;
    if (k === 'water' && Object.values(got as Obj).some((v) => typeof v !== 'number')) return bad;
    if (!Array.isArray(got) || k === 'readNotifications' || k === 'dismissedNotifications') continue;
    const shape = shapeOf(samples.flatMap((s) => s[k] as Obj[]));
    for (const r of got) {
      if (!isObj(r) || typeof r.id !== 'string') return bad;
      for (const { k: f, example, date } of shape) {
        if (kind(r[f]) !== kind(example)) return bad;
        if (date && r[f] !== '' && !YMD.test(r[f] as string)) return bad;
        if (k === 'bills' && f === 'months' && !Object.entries(r[f] as Obj).every(([m, x]) => /^\d{4}-\d{2}$/.test(m) && isObj(x) && typeof x.amount === 'number' && typeof x.notes === 'string')) return bad;
        if (Array.isArray(example) && isObj(example[0]) && !(r[f] as unknown[]).every(isObj)) return bad;
      }
    }
  }
  const ws = Object.fromEntries(Object.keys(base).map((k) => [k, d[k] ?? base[k]])) as unknown as Workspace;
  return { ws: { ...ws, ownerId } };
};
