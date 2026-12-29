/** Dates are local 'YYYY-MM-DD' strings throughout; never derived from toISOString(). */
const p2 = (n: number) => String(n).padStart(2, '0');
export const toYmd = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const today = () => toYmd(new Date());
export const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
export const isYmd = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
export const addDays = (s: string, n: number) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return toYmd(d);
};
/** Adds calendar months and clamps to the month's last day (31 Jan + 1 = 28/29 Feb). */
export const addMonths = (s: string, n: number) => {
  const d = parse(s);
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
  return toYmd(new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last)));
};
export const diffDays = (a: string, b: string) =>
  Math.round((parse(a).getTime() - parse(b).getTime()) / 86400000);
export const weekday = (s: string) => parse(s).getDay();
/** Weeks start on Monday. */
export const startOfWeek = (s: string) => addDays(s, -((weekday(s) + 6) % 7));
export const monthKey = (s: string) => s.slice(0, 7);
export const monthStart = (m: string) => `${m}-01`;
export const monthEnd = (m: string) => addDays(addMonths(`${m}-01`, 1), -1);
export const shiftMonth = (m: string, n: number) => addMonths(`${m}-01`, n).slice(0, 7);
export const range = (from: string, to: string) => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};
const f = (s: string, o: Intl.DateTimeFormatOptions) => (s ? parse(s).toLocaleDateString('en-US', o) : '');
export const fmtDay = (s: string) => f(s, { month: 'short', day: 'numeric' });
export const fmtDate = (s: string) => f(s, { month: 'short', day: 'numeric', year: 'numeric' });
export const fmtLong = (s: string) => f(s, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
export const fmtWeekday = (s: string) => f(s, { weekday: 'short' });
export const fmtMonth = (m: string) => f(`${m}-01`, { month: 'long', year: 'numeric' });
export const fmtMonthShort = (m: string) => f(`${m}-01`, { month: 'short' });
export const fmtTime = (t: string) => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return `${h % 12 || 12}${m ? ':' + p2(m) : ''} ${h < 12 ? 'AM' : 'PM'}`;
};
export const toMinutes = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};
export const fromMinutes = (n: number) => `${p2(Math.floor(n / 60) % 24)}:${p2(n % 60)}`;
export const relDay = (s: string, now = today()) => {
  if (!s) return 'No date';
  const d = diffDays(s, now);
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d === -1) return 'Yesterday';
  if (d < 0) return `${-d} days ago`;
  if (d < 7) return f(s, { weekday: 'long' });
  return parse(s).getFullYear() === parse(now).getFullYear() ? fmtDay(s) : fmtDate(s);
};
/** relDay for use mid-sentence: 'today', '3 days ago', 'Jan 23'. */
export const relMid = (s: string, now = today()) => relDay(s, now).replace(/^(Today|Tomorrow|Yesterday|No)/, (w) => w.toLowerCase());
/** For ISO timestamps. */
export const fmtStamp = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Never';
export const stampDay = (iso: string) => toYmd(new Date(iso));

export const greetingAt = (hour: number) => hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
