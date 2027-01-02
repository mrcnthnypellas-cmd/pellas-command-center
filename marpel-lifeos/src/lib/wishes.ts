/** The wishlist's rules: statuses, savings, totals and links. Amounts in different currencies are never added together. */
import type { Wish, WishCategory, WishPriority, WishStatus } from '@/types';
import { PRIORITY_RANK } from '@/data/options';
import { today } from './dates';
import { money, sum } from './util';

export const WISH_CATEGORIES = ['Beauty & Skincare', 'Fashion & Accessories', 'Technology & Gadgets', 'Books & Learning', 'Home & Lifestyle', 'Travel & Experiences', 'Health & Wellness', 'Personal Goals', 'Other'];
export const WISH_STATUSES: { value: WishStatus; label: string }[] = [
  { value: 'wanted', label: 'Wanted' }, { value: 'saving', label: 'Saving for' }, { value: 'purchased', label: 'Purchased' },
];
export const WISH_PRIORITIES: { value: WishPriority; label: string }[] = [{ value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' }];
export const WISH_SORTS = [
  { value: 'newest', label: 'Newest first' }, { value: 'oldest', label: 'Oldest first' }, { value: 'low', label: 'Price, low to high' }, { value: 'high', label: 'Price, high to low' },
  { value: 'priority', label: 'Priority' }, { value: 'target', label: 'Target date' },
] as const;
export type WishSort = (typeof WISH_SORTS)[number]['value'];

/** A wish names a standard category, or holds the id of a custom one. One whose custom category was deleted reads as Other. */
export const categoriesOf = (custom: WishCategory[]) => [...WISH_CATEGORIES.map((v) => ({ value: v, label: v })), ...custom.map((c) => ({ value: c.id, label: c.name }))];
export const categoryOf = (w: Wish, custom: WishCategory[]) => (WISH_CATEGORIES.includes(w.category) || custom.some((c) => c.id === w.category) ? w.category : 'Other');

/** Buying keeps everything the wish already had, and remembers where it was so the purchase can be undone. */
export const buy = (w: Wish, actual: number, on = today()): Wish => ({ ...w, status: 'purchased', before: w.status === 'purchased' ? w.before : w.status, actual, purchasedOn: on });
export const unbuy = (w: Wish): Wish => ({ ...w, status: w.before, actual: 0, purchasedOn: '' });

const cents = (n: number) => Math.round(n * 100) / 100;
/** Never shows 100% before the whole price is saved. */
export const savings = (w: Wish) => ({
  left: Math.max(0, cents(w.price - w.saved)),
  pct: w.price > 0 ? (w.saved >= w.price ? 100 : Math.min(99, Math.floor((w.saved / w.price) * 100))) : 0,
});

/** One total per currency, such as "₱25,000 + $40". */
export const totalOf = (xs: Wish[], of: (w: Wish) => number, base: string) => {
  const by = new Map<string, number>();
  for (const w of xs) if (of(w)) by.set(w.currency, cents((by.get(w.currency) ?? 0) + of(w)));
  return by.size ? [...by].sort(([a], [b]) => +(b === base) - +(a === base) || a.localeCompare(b)).map(([c, n]) => money(n, c)).join(' + ') : money(0, base);
};
export const wishStats = (xs: Wish[], base: string) => {
  const active = xs.filter((w) => w.status !== 'purchased'), bought = xs.filter((w) => w.status === 'purchased');
  return {
    active: active.length, value: totalOf(active, (w) => w.price, base), saving: sum(active, (w) => +(w.status === 'saving')),
    bought: bought.length, spent: totalOf(bought, (w) => w.actual, base), boughtValue: totalOf(bought, (w) => w.price, base),
  };
};
export const sortWishes = (xs: Wish[], by: WishSort, base: string) => {
  const newest = (a: Wish, b: Wish) => b.createdAt.localeCompare(a.createdAt);
  // Without exchange rates, prices only compare within a currency. Items without a price come last.
  const price = (dir: 1 | -1) => (a: Wish, b: Wish) => +!a.price - +!b.price || +(b.currency === base) - +(a.currency === base) || a.currency.localeCompare(b.currency) || dir * (a.price - b.price);
  const how = { newest, oldest: (a: Wish, b: Wish) => -newest(a, b), low: price(1), high: price(-1), priority: (a: Wish, b: Wish) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority], target: (a: Wish, b: Wish) => (a.targetDate || '9999').localeCompare(b.targetDate || '9999') }[by];
  return [...xs].sort((a, b) => how(a, b) || newest(a, b));
};

/** A web address ready to open, or empty when it is not one. Shop apps copy the link inside a sentence, so the link is picked out. */
export const webLink = (text: string) => {
  const t = text.trim(), found = t.match(/https?:\/\/\S+/i)?.[0] ?? (/^[^\s:@/]+\.[a-z]{2,}(\/\S*)?$/i.test(t) ? `https://${t}` : '');
  try { const u = new URL(found); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : ''; } catch { return ''; }
};
/** A picture made on this device, or an https address. Browsers block plain http pictures here. */
export const pictureOf = (text: string) => (/^data:image\/(jpeg|png|webp|gif);base64,[\w+/=]+$/.test(text) && text.length <= 200_000 ? text : webLink(text).replace(/^http:/, 'https:'));

const wish = (n: number, at: (days: number) => string, d: Partial<Wish> & Pick<Wish, 'name' | 'category' | 'price'>): Wish => ({
  id: `sample-wish-${n}`, currency: 'PHP', store: '', url: '', priority: 'medium', status: 'wanted', targetDate: '', notes: '', image: '', favorite: false, dream: false, saved: 0, actual: 0, purchasedOn: '', before: 'wanted',
  createdAt: `${at(-n * 4)}T09:00:00.000Z`, ...d,
});
export const sampleWishes = (at: (days: number) => string): Wish[] => [
  wish(1, at, { name: 'Dyson Airwrap', category: 'Beauty & Skincare', price: 25000, store: 'Dyson', priority: 'high', status: 'saving', saved: 10000, targetDate: at(90), favorite: true, dream: true, notes: 'The one with the long barrel. Wait for the midyear sale.' }),
  wish(2, at, { name: 'Blush palette', category: 'Beauty & Skincare', price: 2400, store: 'Sephora', favorite: true }),
  wish(3, at, { name: 'Five days in Kyoto', category: 'Travel & Experiences', price: 65000, priority: 'high', status: 'saving', saved: 18500, targetDate: at(300), dream: true, notes: 'Cherry blossom season, with Mama.' }),
  wish(4, at, { name: 'Leather tote', category: 'Fashion & Accessories', price: 8900, store: 'Local maker', dream: true }),
  wish(5, at, { name: 'E-reader', category: 'Technology & Gadgets', price: 120, currency: 'USD', store: 'Amazon', targetDate: at(45) }),
  wish(6, at, { name: 'Linen bedding set', category: 'Home & Lifestyle', price: 4200, priority: 'low' }),
  wish(7, at, { name: 'Pearl earrings', category: 'Fashion & Accessories', price: 1800, store: 'Market stall', status: 'purchased', actual: 1500, purchasedOn: at(-6), favorite: true }),
  wish(8, at, { name: 'Yoga mat', category: 'Health & Wellness', price: 1200, store: 'Decathlon', status: 'purchased', actual: 1250, purchasedOn: at(-20) }),
];
