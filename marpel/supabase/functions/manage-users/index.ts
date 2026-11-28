// Staff account management for the Marpel admin.
// Only an active Super Administrator may call it. The service-role key is read
// from the function's environment and never leaves the server.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const ROLES = ['super_admin', 'admin', 'staff'];
const clean = (v: unknown, max = 200) => String(v ?? '').trim().slice(0, max);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  // Who is calling?
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: who } = await admin.auth.getUser(jwt);
  if (!who?.user) return json({ error: 'Please sign in again.' }, 401);
  const { data: me } = await admin.from('profiles').select('id,name,role,active').eq('id', who.user.id).maybeSingle();
  if (!me || !me.active || me.role !== 'super_admin') return json({ error: 'Only the Super Administrator can manage accounts.' }, 403);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Invalid request.' }, 400);
  }
  const password = clean(body.password, 200);
  if (password.length < 10) return json({ error: 'Password must be at least 10 characters.' }, 400);

  const audit = (action: string, target: string) =>
    admin.from('records').insert({ collection: 'audit', id: crypto.randomUUID(), data: { id: crypto.randomUUID(), at: new Date().toISOString(), user: me.name, role: me.role, action, target } });

  if (body.action === 'create') {
    const email = clean(body.email).toLowerCase();
    const name = clean(body.name, 120);
    const role = ROLES.includes(String(body.role)) ? String(body.role) : 'staff';
    const username = clean(body.username, 60).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Enter a valid email.' }, 400);
    if (name.length < 2) return json({ error: 'Name is required.' }, 400);
    if (!/^[a-z0-9._-]{3,}$/.test(username)) return json({ error: 'Username: 3+ lowercase letters, numbers, . _ -' }, 400);
    const { data: taken } = await admin.from('profiles').select('id').eq('username', username).maybeSingle();
    if (taken) return json({ error: 'Username already taken.' }, 400);
    const { data: created, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name }, app_metadata: { created_by: me.id } });
    if (error || !created.user) return json({ error: error?.message.includes('already') ? 'An account with this email already exists.' : (error?.message ?? 'Could not create the account.') }, 400);
    const { data: profile, error: pe } = await admin
      .from('profiles')
      .update({ name, username, role, title: clean(body.title, 120), phone: clean(body.phone, 40), active: body.active !== false, must_change_password: true })
      .eq('id', created.user.id)
      .select('*')
      .single();
    if (pe) return json({ error: pe.message }, 400);
    await audit(`Created user (${role})`, name);
    return json({ profile });
  }

  if (body.action === 'set_password') {
    const id = clean(body.id, 60);
    const { data: target } = await admin.from('profiles').select('id,name').eq('id', id).maybeSingle();
    if (!target) return json({ error: 'User not found.' }, 404);
    const { error } = await admin.auth.admin.updateUserById(id, { password });
    if (error) return json({ error: error.message }, 400);
    if (id !== me.id) await admin.from('profiles').update({ must_change_password: true }).eq('id', id);
    await audit('Reset user password', target.name);
    return json({ ok: true });
  }

  return json({ error: 'Unknown action.' }, 400);
});
