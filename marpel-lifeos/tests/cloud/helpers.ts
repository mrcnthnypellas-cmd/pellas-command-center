import { execFileSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

const env = Object.fromEntries(execFileSync('npx', ['supabase', 'status', '-o', 'env'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  .split('\n').map((l) => l.match(/^(\w+)="(.*)"$/)).filter((m) => m !== null).map((m) => [m[1], m[2]]));
export const URL_ = env.API_URL as string, KEY = env.PUBLISHABLE_KEY as string;
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(URL_ ?? '')) throw new Error('Start the local database first: npm run db:start');

/** Runs SQL as the project owner, like the SQL editor of a hosted project. */
export const sql = (q: string) => execFileSync('docker', ['exec', '-i', 'supabase_db_marpel-lifeos', 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qtAc', q], { encoding: 'utf8' }).trim();
export const client = () => createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
export type Client = ReturnType<typeof client>;
export const PASSWORD = 'Testing123';
export const address = (who: string) => `${who.toLowerCase().replace(/\W/g, '')}.${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}@test.local`;

/** The 6-digit code from the newest email to an address, read from the local mailbox. */
export const mailCode = async (to: string, nth = 1) => {
  for (let i = 0; i < 50; i++) {
    const { messages } = await (await fetch(`http://127.0.0.1:54324/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json();
    if (messages.length >= nth) {
      const m = await (await fetch(`http://127.0.0.1:54324/api/v1/message/${messages[0].ID}`)).json();
      return { code: /\b(\d{6})\b/.exec(m.Text)![1], subject: m.Subject as string };
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('No email arrived for ' + to);
};
export const join = async (who: string, meta: Record<string, unknown> = {}) => {
  const c = client(), email = address(who);
  const up = await c.auth.signUp({ email, password: PASSWORD, options: { data: { name: who, ...meta } } });
  if (up.error) throw up.error;
  const v = await c.auth.verifyOtp({ email, token: (await mailCode(email)).code, type: 'signup' });
  if (v.error) throw v.error;
  return { c, email, id: v.data.user!.id };
};
