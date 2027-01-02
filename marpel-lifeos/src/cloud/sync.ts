/**
 * Keeps one person's workspace the same on every device. Screens keep changing the workspace in memory;
 * this sends the records that changed and takes in the ones that changed elsewhere.
 *
 * Every record carries the server's revision. A save names the revision it started from, so the server refuses
 * to overwrite a newer copy, and the two versions are merged here field by field. When both devices changed the
 * same field, the later save wins. When one device deleted a record and another edited it, the edit is kept.
 */
import type { Workspace } from '@/types';

export interface Row { collection: string; id: string; data: unknown; pos: number; rev: number; deleted: boolean }
export interface Item { c: string; i: string; d: unknown; p: number; b: number }
export type Result = { c: string; i: string } & ({ r: number; conflict?: false; error?: undefined } | { conflict: true; d: unknown; p: number; r: number; error?: undefined } | { error: string; conflict?: false });
export interface Transport { pull(since: number): Promise<Row[]>; save(items: Item[]): Promise<Result[]> }

const SETTINGS = ['openingCash', 'water', 'wellness', 'fitness', 'visionStatements', 'widgets', 'readNotifications', 'dismissedNotifications', 'currency', 'theme'] as const;
const LISTS = ['goals', 'tasks', 'habits', 'businesses', 'projects', 'transactions', 'obligations', 'savingsGoals', 'assets', 'budgets', 'bills', 'orders', 'books', 'wishes', 'wishCategories', 'notes', 'exercises', 'workoutPlan', 'workoutCategories', 'fitnessGoals', 'weights', 'fitnessDays', 'sleep', 'dayActivities', 'routines', 'reviews', 'visionItems', 'coach'] as const;
type List = (typeof LISTS)[number];
type Rec = { id: string };
type Bag = Record<string, unknown>;

const isBag = (x: unknown): x is Bag => !!x && typeof x === 'object' && !Array.isArray(x);
/** Equal as stored: key order does not matter, and a missing field equals an undefined one. */
export const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (!isBag(a) || !isBag(b)) return false;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => same(a[k], b[k]));
};
export const merge = (base: unknown, mine: unknown, theirs: unknown): unknown => {
  if (!isBag(mine) || !isBag(theirs)) return same(mine, base) ? theirs : mine;
  const b = isBag(base) ? base : {}, out: Bag = {};
  for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const v = merge(b[k], mine[k], theirs[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
};
/** The database refuses the NUL character and broken emoji halves, which a paste can contain. */
const storable = (x: unknown) =>
  JSON.parse(JSON.stringify(x, (_k, v) => (typeof v === 'string' ? v.replace(/\0|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '') : v)));

const SEP = '\n';
const MAX_ITEMS = 200, MAX_CHARS = 700_000;

export class Sync {
  private known = new Map<string, { rev: number; pos: number; data: unknown }>();
  private pos = new Map<string, number>();
  private dirty = new Set<string>();
  private refused = new Set<string>();
  private since = 0;
  private sending = 0;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private ws: Workspace, private net: Transport, private publish: (ws: Workspace) => void) {}

  get current() { return this.ws; }
  /** Changes the server has not confirmed yet. */
  get pending() { return this.dirty.size + this.sending; }
  get tooLarge() { return this.refused.size; }

  /** Call after every local change. */
  changed(next: Workspace) {
    const prev = this.ws;
    this.ws = next;
    for (const k of SETTINGS) if (prev[k] !== next[k]) this.touch('settings', k);
    for (const c of LISTS) {
      if (prev[c] === next[c]) continue;
      const before = new Map((prev[c] as Rec[]).map((r) => [r.id, r]));
      let last = -1;
      const order = new Map((prev[c] as Rec[]).map((r, i) => [r.id, i]));
      for (const r of next[c] as Rec[]) {
        const at = order.get(r.id);
        if (before.get(r.id) !== r || (at !== undefined && at < last)) this.touch(c, r.id);
        if (at !== undefined) last = Math.max(last, at);
        before.delete(r.id);
      }
      for (const id of before.keys()) this.touch(c, id);
    }
  }
  private touch(c: string, id: string) {
    this.dirty.add(c + SEP + id);
    this.refused.delete(c + SEP + id);
  }

  /** Saves, then reads what is new. Calls run one after another. */
  run(): Promise<void> {
    const job = this.queue.then(async () => { await this.save(); await this.pull(); if (this.dirty.size) await this.save(); });
    this.queue = job.catch(() => {});
    return job;
  }
  load(): Promise<void> {
    const job = this.queue.then(() => this.pull());
    this.queue = job.catch(() => {});
    return job;
  }

  private async pull() {
    const rows = await this.net.pull(this.since);
    this.absorb(rows);
    for (const r of rows) this.since = Math.max(this.since, r.rev);
  }

  private async save() {
    for (let round = 0; this.dirty.size && round < 100; round++) {
      const lists = new Map<string, Map<string, unknown>>();
      for (const key of this.dirty) {
        const c = key.slice(0, key.indexOf(SEP));
        if (c === 'settings' || lists.has(c)) continue;
        this.place(c as List);
        lists.set(c, new Map((this.ws[c as List] as Rec[]).map((r) => [r.id, r])));
      }
      const items: Item[] = [];
      let chars = 0;
      for (const key of [...this.dirty]) {
        const cut = key.indexOf(SEP), c = key.slice(0, cut), i = key.slice(cut + 1), known = this.known.get(key);
        const v = c === 'settings' ? this.ws[i as keyof Workspace] : lists.get(c)?.get(i);
        const d = v === undefined ? null : storable(v), p = this.pos.get(key) ?? 0;
        if (d === null ? !known || known.data === null : known && known.data !== null && known.pos === p && same(known.data, d)) { this.dirty.delete(key); continue; }
        const size = JSON.stringify(d).length;
        if (items.length && (items.length >= MAX_ITEMS || chars + size > MAX_CHARS)) break;
        chars += size;
        items.push({ c, i, d, p, b: known?.rev ?? 0 });
      }
      if (!items.length) continue;
      const keys = items.map((x) => x.c + SEP + x.i);
      keys.forEach((k) => this.dirty.delete(k));
      let results: Result[];
      this.sending = items.length;
      try { results = await this.net.save(items); } catch (e) { keys.forEach((k) => this.dirty.add(k)); throw e; } finally { this.sending = 0; }
      const newer: Row[] = [];
      results.forEach((r, n) => {
        const key = keys[n];
        if (r.error !== undefined) this.refused.add(key);
        else if (r.conflict) { this.dirty.add(key); newer.push({ collection: r.c, id: r.i, data: r.d, pos: r.p, rev: r.r, deleted: r.d === null }); }
        else this.known.set(key, { rev: r.r, pos: items[n].p, data: items[n].d });
      });
      if (newer.length) this.absorb(newer);
    }
  }

  /** Takes rows from the server into the workspace, merging any that also changed here. */
  private absorb(rows: Row[]) {
    const patch: Bag = {}, lists = new Map<List, Map<string, Rec>>();
    for (const row of rows) {
      const { collection: c, id } = row, key = c + SEP + id, known = this.known.get(key);
      if (known && row.rev <= known.rev) continue;
      const theirs = row.deleted ? undefined : row.data ?? undefined;
      if (c === 'settings') {
        if (!(SETTINGS as readonly string[]).includes(id)) continue;
        const mine = (id in patch ? patch : (this.ws as unknown as Bag))[id];
        const v = this.dirty.has(key) ? merge(known?.data ?? undefined, mine, theirs) : theirs;
        if (v !== undefined) patch[id] = v;
      } else {
        if (!(LISTS as readonly string[]).includes(c)) continue;
        let m = lists.get(c as List);
        if (!m) {
          this.place(c as List);
          m = new Map((this.ws[c as List] as Rec[]).map((r) => [r.id, r]));
          lists.set(c as List, m);
        }
        const mine = m.get(id), dirty = this.dirty.has(key);
        const v = !dirty || mine === undefined ? theirs : theirs === undefined ? mine : merge(known?.data ?? undefined, mine, theirs);
        if (v === undefined) m.delete(id); else m.set(id, v as Rec);
        if (theirs !== undefined || !dirty) this.pos.set(key, row.pos);
        if (dirty && mine === undefined) this.dirty.delete(key);
      }
      this.known.set(key, { rev: row.rev, pos: row.pos, data: row.deleted ? null : row.data });
    }
    for (const [c, m] of lists) {
      const at = (r: Rec) => this.pos.get(c + SEP + r.id) ?? 0;
      patch[c] = [...m.values()].sort((a, b) => at(a) - at(b) || (a.id < b.id ? -1 : 1));
    }
    if (!Object.keys(patch).length) return;
    this.ws = { ...this.ws, ...patch } as Workspace;
    this.publish(this.ws);
  }

  /** Gives new records a position between their neighbours, so other devices show the same order without re-saving the list. */
  private place(c: List) {
    const list = this.ws[c] as Rec[], key = (r: Rec) => c + SEP + r.id;
    const p = list.map((r) => this.pos.get(key(r)));
    for (let i = 0; i < p.length; i++) {
      if (p[i] !== undefined) continue;
      let j = i;
      while (j < p.length && p[j] === undefined) j++;
      const left = i ? p[i - 1] : undefined, right = p[j], n = j - i;
      for (let k = 0; k < n; k++)
        p[i + k] = left !== undefined && right !== undefined ? left + ((right - left) * (k + 1)) / (n + 1) : right !== undefined ? right - n + k : (left ?? 0) + k + 1;
      i = j - 1;
    }
    const ordered = p.every((x, i) => !i || p[i - 1]! < x! || (p[i - 1] === x && list[i - 1].id < list[i].id));
    list.forEach((r, i) => {
      const x = ordered ? p[i]! : i + 1;
      if (this.pos.get(key(r)) !== x && this.known.has(key(r))) this.dirty.add(key(r));
      this.pos.set(key(r), x);
    });
  }
}
