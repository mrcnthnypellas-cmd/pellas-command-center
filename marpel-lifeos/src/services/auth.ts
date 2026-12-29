/**
 * SIMULATED AUTHENTICATION. Everything here runs in the browser and can be bypassed by anyone with
 * developer tools. `obscure` only keeps demo passwords from being readable at a glance; it is not a
 * password hash. Production needs server-side auth (see README, production roadmap).
 */
import type { User } from '@/types';

export const obscure = (password: string, email: string) => {
  const s = `${email.toLowerCase()}|marpel-prototype|${password}`;
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
};

export const passwordProblem = (p: string) =>
  p.length < 8 ? 'Use at least 8 characters.'
    : !/[a-z]/i.test(p) || !/\d/.test(p) ? 'Include at least one letter and one number.' : null;

export const emailProblem = (e: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim()) ? null : 'Enter a valid email address.';

/**
 * People whose account an administrator made sign in with a username. The sign-in server only knows email addresses, so
 * a username is stored as one under a domain that can never exist (.invalid is reserved), and never receives anything.
 */
const NO_MAIL = '@user.invalid';
export const loginEmail = (v: string) => { const x = v.trim().toLowerCase(); return x.includes('@') ? x : x + NO_MAIL; };
export const loginName = (email: string) => email.endsWith(NO_MAIL) ? email.slice(0, -NO_MAIL.length) : email;
export const usernameProblem = (v: string) => {
  const x = v.trim().toLowerCase();
  return x.length < 3 || x.length > 30 ? 'Use 3 to 30 characters for the username.'
    : !/^[a-z0-9]+([._-][a-z0-9]+)*$/.test(x) ? 'Use only letters and numbers in the username. A dot, dash or underscore may go between them.' : null;
};

export type LoginResult = { ok: true; user: User } | { ok: false; error: string };

export const checkLogin = (users: User[], email: string, password: string): LoginResult => {
  const user = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
  if (!user || user.passcode !== obscure(password, user.email))
    return { ok: false, error: 'That email and password do not match an account.' };
  if (user.status === 'suspended') return { ok: false, error: 'This account is suspended. Contact the administrator to restore access.' };
  if (user.status === 'inactive') return { ok: false, error: 'This account is not active yet. An administrator needs to activate it.' };
  return { ok: true, user };
};
