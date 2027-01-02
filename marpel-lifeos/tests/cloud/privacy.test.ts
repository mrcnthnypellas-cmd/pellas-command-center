import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PASSWORD, address, client, join, mailCode, sql, type Client } from './helpers';

type P = Awaited<ReturnType<typeof join>>;
let ana: P, ben: P, boss: P;
const TABLES = ['profiles', 'platform', 'invites', 'activity', 'workspaces', 'records'];
const item = (id: string, d: unknown, b = 0, c = 'notes') => ({ c, i: id, d, p: 0, b });
const save = (p: P, items: unknown[], owner = p.id) => p.c.rpc('save_records', { p_owner: owner, p_items: items });
const set = (p: P, id: string, d: object) => p.c.rpc('admin_update_user', { p_id: id, p: d });

beforeAll(async () => {
  sql('update public.platform set allow_registration = true, require_approval = false');
  [ana, ben, boss] = await Promise.all([join('Ana'), join('Ben'), join('Boss')]);
  expect(sql(`select private.make_admin('${boss.email}')`)).toBe('Done');
  expect((await save(ana, [item('secret', { id: 'secret', body: 'Ana private' }), item('g', { id: 'g' }, 0, 'goals')])).error).toBeNull();
});
afterAll(() => { sql("delete from auth.users where email like '%@test.local'"); sql('update public.platform set allow_registration = true, require_approval = false'); });

const FITNESS = ['workoutPlan', 'workoutCategories', 'fitnessGoals', 'weights', 'fitnessDays'];

describe('private records', () => {
  it('open for their owner', async () => {
    const { data } = await ana.c.from('records').select('data').eq('id', 'secret');
    expect(data).toEqual([{ data: { id: 'secret', body: 'Ana private' } }]);
  });
  it('are invisible to another subscriber, to an admin and to a visitor', async () => {
    for (const c of [ben.c, boss.c]) {
      expect((await c.from('records').select('*').eq('owner_id', ana.id)).data).toEqual([]);
      expect((await c.from('records').select('*', { count: 'exact', head: true })).count).toBe(0);
    }
    expect((await client().from('records').select('*')).error).not.toBeNull();
  });
  it('cannot be written, replaced or deleted by anyone else', async () => {
    for (const p of [ben, boss]) expect((await save(p, [item('secret', null, 1)], ana.id)).error?.code).toBe('42501');
    expect((await client().rpc('save_records', { p_owner: ana.id, p_items: [] })).error).not.toBeNull();
    await save(ben, [item('secret', { id: 'secret', body: 'Ben own' })]); // same id, separate record
    expect((await ana.c.from('records').select('data').eq('id', 'secret')).data![0].data.body).toBe('Ana private');
  });
  it('have no direct write path to any table, even for an admin', async () => {
    for (const c of [client(), ana.c, boss.c]) for (const t of TABLES) {
      const key = t === 'platform' ? 'id' : t === 'invites' ? 'email' : t === 'records' || t === 'workspaces' ? 'owner_id' : 'id';
      expect((await c.from(t).insert({ [key]: ana.id } as never)).error, `insert ${t}`).not.toBeNull();
      expect((await c.from(t).delete().not(key, 'is', null)).error, `delete ${t}`).not.toBeNull();
    }
    expect((await ana.c.from('profiles').update({ role: 'admin' }).eq('id', ana.id)).error).not.toBeNull();
  });
  it('are not overwritten by a device holding an old copy', async () => {
    const first = (await save(ana, [item('doc', { id: 'doc', v: 1 })])).data[0].r;
    const second = (await save(ana, [item('doc', { id: 'doc', v: 2 }, first)])).data[0].r;
    expect((await save(ana, [item('doc', { id: 'doc', v: 'old' }, first)])).data[0]).toMatchObject({ conflict: true, d: { v: 2 }, r: second });
  });
  it('keep one order of changes when two devices save at the same moment', async () => {
    await Promise.all(Array.from({ length: 20 }, (_, n) => save(ana, Array.from({ length: 5 }, (_, i) => item(`p${n}-${i}`, { id: `p${n}-${i}` })))));
    const { data } = await ana.c.from('records').select('rev').like('id', 'p%-%');
    expect(new Set(data!.map((r) => r.rev)).size).toBe(100);
  });
  it('accept bills, orders, books, wishes and fitness records, private like the rest', async () => {
    const { data } = await save(ana, [item('w', { id: 'w', name: 'private' }, 0, 'bills'), item('o', { id: 'o', item: 'private' }, 0, 'orders'), item('k', { id: 'k', title: 'private' }, 0, 'books'), item('h', { id: 'h', name: 'private' }, 0, 'wishes'), item('hc', { id: 'hc', name: 'private' }, 0, 'wishCategories'), ...FITNESS.map((c) => item(c, { id: c, kg: 1 }, 0, c))]);
    expect(data.map((x: { error?: string }) => x.error)).toEqual(Array(10).fill(undefined));
    expect((await ana.c.from('records').select('id').in('collection', ['bills', 'orders', 'books', 'wishes', 'wishCategories', ...FITNESS])).data).toHaveLength(10);
    for (const p of [ben, boss]) expect((await p.c.from('records').select('id').in('collection', ['bills', 'orders', 'books', 'wishes', 'wishCategories', ...FITNESS])).data).toEqual([]);
  });
  it('refuse unknown kinds and oversized records without failing the rest', async () => {
    const { data } = await save(ana, [item('a', {}, 0, 'hack'), item('big', { t: 'x'.repeat(300_000) }), item('ok', { id: 'ok' })]);
    expect(data.map((x: { error?: string }) => x.error)).toEqual(['unknown', 'too_large', undefined]);
  });
});

describe('accounts', () => {
  it('cannot give themselves a role at sign-up', async () => {
    const eve = await join('Eve', { role: 'admin', status: 'active', modules: ['x'] });
    expect((await eve.c.from('profiles').select('role').single()).data?.role).toBe('subscriber');
    expect((await eve.c.from('profiles').select('id')).data).toHaveLength(1); // sees no one else
    expect((await eve.c.from('activity').select('id')).data).toEqual([]);
  });
  it('cannot use admin tools', async () => {
    const calls: [string, object][] = [['admin_update_user', { p_id: ana.id, p: { role: 'admin' } }], ['admin_delete_user', { p_id: ben.id }], ['admin_set_platform', { p: { allowRegistration: false } }], ['admin_invite', { p_email: 'a@b.c', p_name: 'A', p_modules: [] }], ['admin_cancel_invite', { p_email: 'a@b.c' }], ['admin_usage_counts', { p_id: ben.id }]];
    for (const [fn, args] of calls) for (const c of [client(), ana.c] as Client[]) expect((await c.rpc(fn, args)).error?.code, fn).toBe('42501');
    for (const fn of ['make_admin', 'erase_user', 'is_admin']) expect((await ana.c.rpc(fn, { p_email: ana.email })).error).not.toBeNull();
    expect((await ana.c.schema('private' as never).rpc('make_admin', { p_email: ana.email })).error).not.toBeNull();
  });
  it('need the emailed code, a correct password and a strong enough one', async () => {
    const c = client(), email = address('new');
    expect((await c.auth.signUp({ email, password: 'short1' })).error).not.toBeNull();
    expect((await c.auth.signUp({ email, password: 'lettersonly' })).error).not.toBeNull();
    await c.auth.signUp({ email, password: PASSWORD });
    expect((await c.auth.signInWithPassword({ email, password: PASSWORD })).error?.code).toBe('email_not_confirmed');
    expect((await c.auth.verifyOtp({ email, token: '000000', type: 'signup' })).error).not.toBeNull();
    expect((await c.auth.signInWithPassword({ email: ana.email, password: 'Wrong1234' })).error?.code).toBe('invalid_credentials');
    expect(sql(`select count(*) from public.profiles where email = '${email}'`)).toBe('0');
  });
  it('do not reveal whether an email is registered', async () => {
    const { data, error } = await client().auth.signUp({ email: ana.email, password: PASSWORD });
    expect(error).toBeNull();
    expect(data.session).toBeNull();
    expect((await client().auth.resetPasswordForEmail(address('nobody'))).error).toBeNull();
  });
  it('belong to whoever proves the email, not to whoever typed it first', async () => {
    const email = address('victim'), thief = client(), owner = client();
    await thief.auth.signUp({ email, password: 'Thief12345', options: { data: { name: 'Thief' } } });
    await new Promise((r) => setTimeout(r, 1200)); // one email per second
    expect((await owner.auth.signUp({ email, password: PASSWORD, options: { data: { name: 'Owner' } } })).error).toBeNull();
    expect((await owner.auth.verifyOtp({ email, token: (await mailCode(email, 2)).code, type: 'signup' })).error).toBeNull();
    await owner.auth.updateUser({ password: PASSWORD }); // the app does this in the same step, see verifyEmail
    expect((await client().auth.signInWithPassword({ email, password: 'Thief12345' })).error?.code).toBe('invalid_credentials');
    expect((await client().auth.signInWithPassword({ email, password: PASSWORD })).error).toBeNull();
  });
  it('lose access at once when suspended, with a sign-in that is still valid', async () => {
    await save(ben, [item('b1', { id: 'b1' })]);
    expect((await set(boss, ben.id, { status: 'suspended' })).error).toBeNull();
    expect((await ben.c.from('records').select('*')).data).toEqual([]);
    expect((await save(ben, [item('b2', { id: 'b2' })])).error?.code).toBe('42501');
    expect((await ben.c.from('profiles').select('status').single()).data?.status).toBe('suspended');
    await set(boss, ben.id, { status: 'active' });
    expect((await ben.c.from('records').select('id').eq('id', 'b1')).data).toHaveLength(1); // kept
  });
  it('wait for approval when the admin asks for it, unless invited', async () => {
    await boss.c.rpc('admin_set_platform', { p: { requireApproval: true } });
    const cara = await join('Cara');
    expect((await cara.c.from('profiles').select('status').single()).data?.status).toBe('inactive');
    expect((await save(cara, [item('x', { id: 'x' })])).error).not.toBeNull();
    await boss.c.rpc('admin_set_platform', { p: { requireApproval: false, allowRegistration: false } });
    expect((await client().auth.signUp({ email: address('late'), password: PASSWORD })).error).not.toBeNull();
    const email = address('dan'), c = client();
    await boss.c.rpc('admin_invite', { p_email: email.toUpperCase(), p_name: 'Dan', p_modules: ['planner'] });
    await c.auth.signUp({ email, password: PASSWORD });
    await c.auth.verifyOtp({ email, token: (await mailCode(email)).code, type: 'signup' });
    expect((await c.from('profiles').select('name,status,role,modules').single()).data).toEqual({ name: 'Dan', status: 'active', role: 'subscriber', modules: ['dashboard', 'planner'] });
    await boss.c.rpc('admin_set_platform', { p: { allowRegistration: true } });
  });
  it('always leave one active admin, even when two admins act at once', async () => {
    sql(`update public.profiles set role = 'subscriber' where role = 'admin' and id <> '${boss.id}'`);
    expect((await set(boss, boss.id, { role: 'subscriber' })).error?.message).toMatch(/At least one/);
    expect((await boss.c.rpc('delete_my_account')).error?.message).toMatch(/At least one/);
    await set(boss, ben.id, { role: 'admin' });
    const r = await Promise.all([set(boss, ben.id, { role: 'subscriber' }), set(ben, boss.id, { role: 'subscriber' })]);
    expect(r.filter((x) => x.error)).toHaveLength(1);
    expect(sql("select count(*) from public.profiles where role = 'admin' and status = 'active'")).toBe('1');
    sql(`update public.profiles set role = case when id = '${boss.id}' then 'admin' else 'subscriber' end`);
  });
  it('share counts only by choice, never contents', async () => {
    expect((await boss.c.rpc('admin_usage_counts', { p_id: ana.id })).data).toBeNull();
    await ana.c.rpc('update_my_profile', { p_name: 'Ana', p_phone: '', p_location: '', p_headline: '', p_bio: '', p_share: true });
    const { data } = await boss.c.rpc('admin_usage_counts', { p_id: ana.id });
    expect(data.Goals).toBe(1);
    expect(JSON.stringify(data)).not.toContain('private');
  });
  it('reset a forgotten password with a code and end other sessions', async () => {
    const fay = await join('Fay'), c = client();
    await c.auth.resetPasswordForEmail(fay.email);
    const mail = await mailCode(fay.email, 2);
    expect(mail.subject).toMatch(/Reset/);
    expect((await c.auth.verifyOtp({ email: fay.email, token: mail.code, type: 'recovery' })).error).toBeNull();
    expect((await c.auth.updateUser({ password: 'Changed456' })).error).toBeNull();
    await c.auth.signOut({ scope: 'global' });
    expect((await fay.c.auth.refreshSession()).error).not.toBeNull();
    expect((await client().auth.signInWithPassword({ email: fay.email, password: PASSWORD })).error).not.toBeNull();
    expect((await client().auth.signInWithPassword({ email: fay.email, password: 'Changed456' })).error).toBeNull();
  });
  it('delete everything about a person, by themselves or by an admin', async () => {
    for (const how of ['self', 'admin']) {
      const p = await join('Gone Person ' + how);
      await save(p, [item('z', { id: 'z' })]);
      const r = how === 'self' ? await p.c.rpc('delete_my_account') : await boss.c.rpc('admin_delete_user', { p_id: p.id });
      expect(r.error).toBeNull();
      expect(sql(`select (select count(*) from public.records where owner_id = '${p.id}') + (select count(*) from public.profiles where id = '${p.id}') + (select count(*) from auth.users where id = '${p.id}')`)).toBe('0');
      expect(sql(`select count(*) from public.activity where actor_name like 'Gone Person%' or target_name like 'Gone Person%' or message like '%Gone Person%'`)).toBe('0');
      expect((await save(p, [item('z', { id: 'z' })])).error).not.toBeNull();
    }
  });
});
