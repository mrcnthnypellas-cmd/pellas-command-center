let n = 0;
export const uid = () => Date.now().toString(36) + (n++).toString(36) + Math.random().toString(36).slice(2, 7);
export const clamp = (v: number, a = 0, b = 100) => Math.min(b, Math.max(a, v));
export const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
export const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0);
export const plural = (k: number, one: string, many = one + 's') => `${k} ${k === 1 ? one : many}`;
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

const sym: Record<string, string> = { PHP: '₱', USD: '$', EUR: '€', GBP: '£', SGD: 'S$', AED: 'AED ' };
export const CURRENCIES = Object.keys(sym).map((v) => ({ value: v, label: `${v} (${sym[v].trim()})` }));
export const money = (v: number, cur = 'PHP') =>
  `${v < 0 ? '−' : ''}${sym[cur] ?? cur + ' '}${Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
/** "Ma. Concepcion Cruz" greets as "Ma. Concepcion", not "Ma.". */
export const firstName = (name: string) => {
  const w = name.trim().split(/\s+/);
  return w[0].endsWith('.') && w[1] ? `${w[0]} ${w[1]}` : w[0];
};
export const netNote = (net: number): { note: string; tone?: 'good' | 'bad' } =>
  net > 0 ? { note: 'More in than out', tone: 'good' } : net < 0 ? { note: 'More out than in', tone: 'bad' } : { note: 'In and out are equal' };
export const moneyShort = (v: number, cur = 'PHP') => {
  const a = Math.abs(v);
  const s = a >= 999500 ? (a / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M'
    : a >= 9950 ? Math.round(a / 1e3) + 'K'
    : a >= 999.5 ? (a / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(Math.round(a));
  return `${v < 0 ? '−' : ''}${sym[cur] ?? cur + ' '}${s}`;
};
