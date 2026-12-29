import { describe, expect, it } from 'vitest';
import { buildSample, emptyWorkspace } from '@/data/seed';
import { Sync, merge, same, type Item, type Result, type Row } from '@/cloud/sync';
import type { Note, Workspace } from '@/types';

/** Follows the rules of save_records in the database. */
class Server {
  rows = new Map<string, Row>();
  rev = 0;
  saves = 0;
  down = false;
  net = {
    pull: async (since: number) => {
      if (this.down) throw new Error('offline');
      return structuredClone([...this.rows.values()].filter((r) => r.rev > since && (since || !r.deleted)).sort((a, b) => a.rev - b.rev));
    },
    save: async (items: Item[]): Promise<Result[]> => {
      if (this.down) throw new Error('offline');
      this.saves++;
      return items.map((x) => {
        const k = x.c + '/' + x.i, old = this.rows.get(k);
        if (JSON.stringify(x.d).length > 262144) return { c: x.c, i: x.i, error: 'too_large' };
        if (old && old.rev !== x.b) return { c: x.c, i: x.i, conflict: true, d: old.data, p: old.pos, r: old.rev };
        if (!old && x.d === null) return { c: x.c, i: x.i, r: 0 };
        this.rows.set(k, { collection: x.c, id: x.i, data: x.d, pos: x.p, rev: ++this.rev, deleted: x.d === null });
        return { c: x.c, i: x.i, r: this.rev };
      });
    },
  };
}
const device = async (srv: Server) => {
  const d = {
    ws: emptyWorkspace('me'), sync: null as unknown as Sync,
    edit(fn: (w: Workspace) => Partial<Workspace>) { d.ws = { ...d.ws, ...fn(d.ws) }; d.sync.changed(d.ws); },
  };
  d.sync = new Sync(d.ws, srv.net, (w) => { d.ws = w; });
  await d.sync.load();
  return d;
};
const note = (id: string, x: Partial<Note> = {}): Note => ({ id, title: id, body: '', category: 'Ideas', tags: [], favorite: false, createdAt: '', updatedAt: '', ...x });
const ids = (w: Workspace) => w.notes.map((n) => n.id).join();

describe('sync', () => {
  it('compares and merges by field', () => {
    expect(same({ a: 1, b: undefined }, { a: 1 })).toBe(true);
    expect(merge({ a: 1, b: 1, log: {} }, { a: 2, b: 1, log: { mon: true } }, { a: 1, b: 3, log: { tue: true } })).toEqual({ a: 2, b: 3, log: { mon: true, tue: true } });
  });
  it('shows a whole workspace the same on a second device, in the same order', async () => {
    const srv = new Server(), a = await device(srv);
    a.edit(() => buildSample('me', 'owner'));
    await a.sync.run();
    const b = await device(srv);
    expect(same(b.ws, a.ws)).toBe(true);
    b.edit((w) => ({ notes: [note('new'), ...w.notes] }));
    const before = srv.rev;
    await b.sync.run(); await a.sync.run();
    expect(srv.rev).toBe(before + 1); // one new row, nothing re-saved
    expect(ids(a.ws)).toBe(ids(b.ws));
    expect(a.ws.notes[0].id).toBe('new');
  });
  it('keeps both edits when two devices change the same record', async () => {
    const srv = new Server(), a = await device(srv);
    a.edit(() => ({ notes: [note('n', { body: 'one' })] }));
    await a.sync.run();
    const b = await device(srv);
    a.edit((w) => ({ notes: w.notes.map((n) => ({ ...n, title: 'from A' })) }));
    b.edit((w) => ({ notes: w.notes.map((n) => ({ ...n, body: 'from B' })), currency: 'USD' }));
    await a.sync.run(); await b.sync.run(); await a.sync.run();
    expect(a.ws.notes[0]).toMatchObject({ title: 'from A', body: 'from B' });
    expect(same(a.ws, b.ws)).toBe(true);
    expect(a.ws.currency).toBe('USD');
  });
  it('carries deletions, and keeps a record that was edited elsewhere', async () => {
    const srv = new Server(), a = await device(srv);
    a.edit(() => ({ notes: [note('x'), note('y')] }));
    await a.sync.run();
    const b = await device(srv);
    a.edit((w) => ({ notes: w.notes.filter((n) => n.id !== 'x') }));
    await a.sync.run(); await b.sync.run();
    expect(ids(b.ws)).toBe('y');
    a.edit(() => ({ notes: [] }));
    b.edit((w) => ({ notes: w.notes.map((n) => ({ ...n, body: 'still needed' })) }));
    await a.sync.run(); await b.sync.run(); await a.sync.run();
    expect(a.ws.notes[0]?.body).toBe('still needed');
    b.edit((w) => ({ notes: [note('x', { body: 'undone' }), ...w.notes] })); // undo of a delete reuses the id
    await b.sync.run(); await a.sync.run();
    expect(ids(a.ws)).toBe('x,y');
  });
  it('keeps changes made while the server cannot be reached', async () => {
    const srv = new Server(), a = await device(srv);
    srv.down = true;
    a.edit(() => ({ notes: [note('late')] }));
    await expect(a.sync.run()).rejects.toThrow('offline');
    expect(a.sync.pending).toBe(1);
    a.edit((w) => ({ notes: [note('later'), ...w.notes] }));
    srv.down = false;
    await a.sync.run();
    expect(a.sync.pending).toBe(0);
    expect(ids((await device(srv)).ws)).toBe('later,late');
  });
  it('does not lose an edit made while a save is on its way', async () => {
    const srv = new Server(), a = await device(srv);
    a.edit(() => ({ notes: [note('n', { body: '1' })] }));
    const going = a.sync.run();
    await Promise.resolve();
    a.edit((w) => ({ notes: w.notes.map((n) => ({ ...n, body: '12' })) }));
    await going; await a.sync.run();
    expect((await device(srv)).ws.notes[0].body).toBe('12');
  });
  it('carries a new order', async () => {
    const srv = new Server(), a = await device(srv);
    a.edit(() => ({ notes: ['a', 'b', 'c'].map((x) => note(x)) }));
    await a.sync.run();
    a.edit((w) => ({ notes: [w.notes[2], w.notes[0], w.notes[1]] }));
    await a.sync.run();
    expect(ids((await device(srv)).ws)).toBe('c,a,b');
  });
  it('sends large workspaces in parts and sets aside a record that is too large', async () => {
    const srv = new Server(), a = await device(srv);
    a.edit(() => ({ notes: [note('huge', { body: 'x'.repeat(300_000) }), ...Array.from({ length: 900 }, (_, i) => note('n' + i, { body: '\0 \ud83d bad' }))] }));
    await a.sync.run();
    expect(srv.saves).toBeGreaterThan(4);
    expect(a.sync.tooLarge).toBe(1);
    expect(a.sync.pending).toBe(0);
    expect((await device(srv)).ws.notes).toHaveLength(900);
    a.edit((w) => ({ notes: w.notes.map((n) => (n.id === 'huge' ? { ...n, body: 'short' } : n)) }));
    await a.sync.run();
    expect(a.sync.tooLarge).toBe(0);
  });
  it('agrees after many random changes on three devices', async () => {
    let seed = 7;
    const rnd = (n: number) => ((seed = (seed * 16807) % 2147483647) % n);
    const srv = new Server(), ds = [await device(srv), await device(srv), await device(srv)];
    for (let step = 0; step < 3000; step++) {
      const d = ds[rnd(3)], id = 'n' + rnd(25), act = rnd(7);
      if (act < 3) d.edit((w) => ({ notes: w.notes.some((n) => n.id === id) ? w.notes.map((n) => (n.id === id ? { ...n, body: String(step) } : n)) : rnd(2) ? [note(id), ...w.notes] : [...w.notes, note(id)] }));
      else if (act === 3) d.edit((w) => ({ notes: w.notes.filter((n) => n.id !== id) }));
      else if (act === 4) d.edit((w) => ({ water: { ...w.water, ['d' + rnd(9)]: step } }));
      else { srv.down = rnd(5) === 0; await d.sync.run().catch(() => {}); srv.down = false; }
    }
    for (let i = 0; i < 3; i++) for (const d of ds) await d.sync.run();
    expect(ds.every((d) => d.sync.pending === 0)).toBe(true);
    expect(same(ds[0].ws, ds[1].ws) && same(ds[1].ws, ds[2].ws)).toBe(true);
    expect(same((await device(srv)).ws, ds[0].ws)).toBe(true);
  });
});
