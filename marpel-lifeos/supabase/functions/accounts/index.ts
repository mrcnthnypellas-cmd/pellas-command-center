// Creates an account, or sets a new temporary password, for a Super Admin.
// It holds the only key that can do so. Whether the caller may is decided by the database, from the caller's own sign-in.

declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Promise<Response>): void };

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST' };
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const named = (list: string, single: string) => {
  try { const k = JSON.parse(Deno.env.get(list) ?? '{}').default; if (k) return k as string; } catch { /* older projects have only the single key */ }
  return Deno.env.get(single)!;
};
const URL_ = Deno.env.get('SUPABASE_URL')!;
const PUBLIC = named('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
const SECRET = named('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY');

// No letters or digits that look alike, since people read these to each other.
const LETTERS = 'abcdefghjkmnpqrstuvwxyz', DIGITS = '23456789';
const temporary = () => {
  const all = LETTERS + DIGITS;
  for (;;) {
    const p = Array.from(crypto.getRandomValues(new Uint32Array(12)), (n) => all[n % all.length]).join('');
    if (/[a-z]/.test(p) && /\d/.test(p)) return p.replace(/(.{4})(?=.)/g, '$1-');
  }
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  const auth = req.headers.get('Authorization');
  if (req.method !== 'POST' || !auth) return reply(401, { error: 'Sign in first.' });
  const b = await req.json().catch(() => null) as { action?: string; id?: unknown; email?: unknown; name?: unknown; modules?: unknown } | null;

  const ask = async (fn: string, args: unknown) => {
    const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: PUBLIC, Authorization: auth, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
    return r.ok ? null : { status: r.status, error: ((await r.json().catch(() => ({}))) as { message?: string }).message ?? 'Not allowed.' };
  };
  const admin = (path: string, method: string, body: unknown) => fetch(`${URL_}/auth/v1/admin/users${path}`, {
    method, headers: { apikey: SECRET, ...(SECRET.startsWith('sb_') ? {} : { Authorization: `Bearer ${SECRET}` }), 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });

  const password = temporary();
  let no, done, email = '', id: string | null = null;
  if (b?.action === 'create' && typeof b.email === 'string' && typeof b.name === 'string' && Array.isArray(b.modules)) {
    email = b.email.trim().toLowerCase();
    no = await ask('admin_prepare_account', { p_email: email, p_name: b.name, p_modules: b.modules });
    if (no) return reply(no.status, { error: no.error });
    done = await admin('', 'POST', { email, password, email_confirm: true, user_metadata: { name: b.name.trim() } }).catch(() => null);
  } else if (b?.action === 'reset' && typeof b.id === 'string' && /^[0-9a-f-]{36}$/.test(b.id)) {
    id = b.id;
    no = await ask('admin_prepare_reset', { p_id: id });
    if (no) return reply(no.status, { error: no.error });
    done = await admin('/' + id, 'PUT', { password }).catch(() => null);
  } else return reply(400, { error: 'That request is not complete.' });

  if (!done?.ok) {
    console.error('auth admin answered', done?.status, await done?.text().catch(() => ''));
    await ask('admin_abandon', { p_email: email, p_id: id });
    return reply(502, { error: id ? 'The password was not changed. Try again.' : 'The account was not created. Check the email and try again.' });
  }
  return reply(200, { password });
});
