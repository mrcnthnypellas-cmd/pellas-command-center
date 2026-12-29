import { afterAll, beforeAll, expect, it } from 'vitest';
import { PASSWORD, address, client, join, sql, type Client } from './helpers';

type P = Awaited<ReturnType<typeof join>>;
let boss: P, ana: P;
const run = async (c: Client, body: object) => {
  const { data, error } = await c.functions.invoke('accounts', { body });
  return error ? { status: (error.context as Response).status, ...(await (error.context as Response).json()) } as { status: number; error: string; password?: string } : { status: 200, ...(data as { password: string; error?: string }) };
};
const signIn = async (email: string, password: string) => { const c = client(); const { data, error } = await c.auth.signInWithPassword({ email, password }); return { c, id: data.user?.id ?? '', error }; };
const save = (p: { c: Client; id: string }) => p.c.rpc('save_records', { p_owner: p.id, p_items: [{ c: 'notes', i: 'n', d: { id: 'n' }, p: 0, b: 0 }] });
const mine = async (c: Client) => (await c.from('profiles').select('*').single()).data!;

beforeAll(async () => {
  sql('update public.platform set allow_registration = true, require_approval = true');
  [boss, ana] = await Promise.all([join('Boss'), join('Ana')]);
  sql(`select private.make_admin('${boss.email}')`);
  sql('update public.platform set allow_registration = false');
  sql(`update public.profiles set status = 'active' where id = '${ana.id}'`);
});
afterAll(() => { sql("delete from auth.users where email like '%@test.local'"); sql("delete from public.invites where email like '%@test.local'"); sql('update public.platform set allow_registration = true, require_approval = false'); });

it('only an admin can create accounts or reset passwords', async () => {
  for (const c of [client(), ana.c]) for (const body of [{ action: 'create', email: address('x'), name: 'X', modules: [] }, { action: 'reset', id: boss.id }]) {
    const r = await run(c, body);
    expect(r.status).not.toBe(200);
    expect(r.password).toBeUndefined();
  }
  expect((await ana.c.rpc('admin_prepare_reset', { p_id: boss.id })).error?.code).toBe('42501');
  expect((await signIn(boss.email, PASSWORD)).error).toBeNull();
});

it('a new account opens nothing until its owner chooses a password, then is private', async () => {
  const email = address('jamee');
  const r = await run(boss.c, { action: 'create', email: email.toUpperCase(), name: 'Jamee', modules: ['planner'] });
  expect(r.password).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
  const j = await signIn(email, r.password!);
  expect(await mine(j.c)).toMatchObject({ name: 'Jamee', role: 'subscriber', status: 'active', modules: ['dashboard', 'planner'], must_change_password: true });
  expect((await save(j)).error?.code).toBe('42501');
  expect((await j.c.rpc('delete_my_account')).error).not.toBeNull();
  expect((await j.c.rpc('update_my_profile', { p_name: 'x', p_phone: '', p_location: '', p_headline: '', p_bio: '', p_share: true })).error).not.toBeNull();
  expect((await j.c.from('profiles').update({ must_change_password: false } as never).eq('id', j.id)).error).not.toBeNull();
  expect((await j.c.auth.updateUser({ password: r.password! })).error?.code).toBe('same_password');
  expect((await mine(j.c)).must_change_password).toBe(true);
  expect((await j.c.auth.updateUser({ password: 'MyOwn1234' })).error).toBeNull();
  expect((await save(j)).error).toBeNull();
  expect((await signIn(email, r.password!)).error?.code).toBe('invalid_credentials');
  expect((await boss.c.from('records').select('*').eq('owner_id', j.id)).data).toEqual([]);
});

it('a reset locks the account at once, keeps its records, and is visible to the person', async () => {
  const email = address('jon'), first = await run(boss.c, { action: 'create', email, name: 'Jon', modules: [] });
  const old = await signIn(email, first.password!);
  await old.c.auth.updateUser({ password: 'MyOwn1234' });
  await save(old);
  expect((await mine(old.c)).password_reset_at).toBeNull();
  const again = await run(boss.c, { action: 'reset', id: old.id });
  expect((await old.c.from('records').select('*')).data ?? []).toEqual([]);
  expect((await old.c.auth.refreshSession()).error).not.toBeNull();
  expect((await signIn(email, 'MyOwn1234')).error).not.toBeNull();
  const back = await signIn(email, again.password!);
  expect((await back.c.from('records').select('*')).data).toEqual([]);
  await back.c.auth.updateUser({ password: 'Newer12345' });
  expect((await back.c.from('records').select('id')).data).toEqual([{ id: 'n' }]);
  expect((await mine(back.c)).password_reset_at).not.toBeNull();
  expect((await boss.c.from('activity').select('message').eq('target_id', old.id)).data).toContainEqual({ message: 'Reset the password' });
  // Their own later change is not mistaken for another reset.
  await back.c.auth.updateUser({ password: 'Newest12345' });
  expect((await mine(back.c)).must_change_password).toBe(false);
});

it('refuses duplicates and bad requests, and leaves nothing behind when creating fails', async () => {
  expect((await run(boss.c, { action: 'create', email: ana.email, name: 'Copy', modules: [] })).error).toMatch(/already exists/);
  expect((await run(boss.c, { action: 'create', email: 'not an email', name: 'Bad', modules: [] })).status).toBe(502);
  expect(sql("select count(*) from public.invites where email = 'not an email'")).toBe('0');
  expect((await run(boss.c, { action: 'reset', id: boss.id })).error).toMatch(/your own/);
  expect((await run(boss.c, { action: 'reset', id: '../../x' })).status).toBe(400);
  expect((await run(boss.c, {})).status).toBe(400);
  expect((await client().auth.signUp({ email: address('late'), password: PASSWORD })).error).not.toBeNull();
});
