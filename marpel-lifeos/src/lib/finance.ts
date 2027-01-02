import type { Bill, Obligation, Order, SavingsGoal, Transaction, TxType, Wish, Workspace } from '@/types';
import { addDays, monthEnd, monthKey, shiftMonth, today } from './dates';
import { sum } from './util';

export const CASH_IN: TxType[] = ['income', 'collection', 'borrowed', 'from-savings'];
export const isCashIn = (t: Transaction) => CASH_IN.includes(t.type);
const total = (txs: Transaction[], ...types: TxType[]) => sum(txs.filter((t) => types.includes(t.type)), (t) => t.amount);

export const summary = (txs: Transaction[]) => {
  const cashIn = sum(txs.filter(isCashIn), (t) => t.amount);
  const cashOut = sum(txs.filter((t) => !isCashIn(t)), (t) => t.amount);
  return {
    cashIn, cashOut, net: cashIn - cashOut,
    income: total(txs, 'income'),
    expenses: total(txs, 'expense'),
    saved: total(txs, 'to-savings') - total(txs, 'from-savings'),
  };
};
export const inMonth = (ws: Workspace, m: string) => ws.transactions.filter((t) => monthKey(t.date) === m);

export const settled = (ws: Workspace, o: Obligation) =>
  o.openingPaid + sum(ws.transactions.filter((t) => t.obligationId === o.id && (t.type === 'debt-payment' || t.type === 'collection')), (t) => t.amount);
export const outstanding = (ws: Workspace, o: Obligation) => Math.max(0, o.total - settled(ws, o));
export const savedFor = (ws: Workspace, g: SavingsGoal) =>
  g.opening + sum(ws.transactions.filter((t) => t.savingsGoalId === g.id),
    (t) => (t.type === 'from-savings' ? -t.amount : t.amount));

/** Every figure is derived from records, so editing or deleting a transaction can never leave a stale balance. */
export const netWorth = (ws: Workspace) => {
  const s = summary(ws.transactions);
  const cash = ws.openingCash + s.net;
  const savings = sum(ws.savingsGoals, (g) => g.opening) + s.saved;
  const receivables = sum(ws.obligations.filter((o) => o.kind === 'receivable'), (o) => outstanding(ws, o));
  const payables = sum(ws.obligations.filter((o) => o.kind === 'payable'), (o) => outstanding(ws, o));
  const assets = sum(ws.assets.filter((a) => a.kind === 'asset'), (a) => a.value);
  const liabilities = sum(ws.assets.filter((a) => a.kind === 'liability'), (a) => a.value);
  return { cash, savings, receivables, payables, assets, liabilities,
    total: cash + savings + receivables + assets - payables - liabilities };
};
export const monthlySeries = (ws: Workspace, end: string, n: number) =>
  Array.from({ length: n }, (_, i) => {
    const month = shiftMonth(end, i - n + 1);
    return { month, ...summary(inMonth(ws, month)) };
  });
export const byCategory = (txs: Transaction[]) => {
  const m = new Map<string, number>();
  txs.filter((t) => t.type === 'expense').forEach((t) => m.set(t.category, (m.get(t.category) ?? 0) + t.amount));
  return [...m].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount);
};

/* ---- monthly bills: what was paid always comes from the transactions, never from a separate tick ---- */
export type BillStatus = 'none' | 'unset' | 'unpaid' | 'partial' | 'paid';
export interface BillMonth { bill: Bill; month: string; amount: number; paid: number; left: number; due: string; status: BillStatus; notes: string }
export const runsIn = (b: Bill, m: string) => b.start <= m && (!b.until || m <= b.until);
export const billMonth = (ws: Workspace, b: Bill, m: string): BillMonth => {
  const own = b.months[m], amount = own ? own.amount : b.amount;
  const paid = sum(ws.transactions.filter((t) => t.type === 'expense' && t.billId === b.id && t.billMonth === m), (t) => t.amount);
  const left = Math.max(0, Math.round((amount - paid) * 100) / 100), last = monthEnd(m), day = `${m}-${String(b.dueDay).padStart(2, '0')}`;
  return {
    bill: b, month: m, amount, paid, left, due: day > last ? last : day, notes: own?.notes ?? '',
    status: !amount && !paid ? (own ? 'none' : 'unset') : !left ? 'paid' : paid ? 'partial' : 'unpaid',
  };
};
export const billsIn = (ws: Workspace, m: string) =>
  ws.bills.filter((b) => runsIn(b, m)).map((b) => billMonth(ws, b, m)).sort((a, b) => a.due.localeCompare(b.due) || a.bill.name.localeCompare(b.bill.name));
export const isSettled = (x: BillMonth) => x.status === 'paid' || x.status === 'none';
/** Bills past due or due within the given days, up to a year back. */
export const billsDue = (ws: Workspace, now = today(), days = 7) => {
  const by = addDays(now, days), out: BillMonth[] = [];
  for (let m = shiftMonth(monthKey(now), -12); m <= monthKey(by); m = shiftMonth(m, 1))
    out.push(...billsIn(ws, m).filter((x) => !isSettled(x) && x.due <= by));
  return out;
};
/** Past months keep the amount they had when the usual amount changes. */
export const keepPast = (b: Bill, now = monthKey(today())): Bill['months'] => {
  const months = { ...b.months };
  if (b.amount) for (let m = b.start; m < now; m = shiftMonth(m, 1)) if (runsIn(b, m)) months[m] ??= { amount: b.amount, notes: '' };
  return months;
};

/* ---- online orders: a paid order owns one expense; an order to pay or refunded owns none ---- */
export const orderMonth = (o: Order) => monthKey(o.status === 'paid' ? o.paidOn : o.date);
export const orderTotal = (rows: Order[], status: Order['status']) => sum(rows.filter((o) => o.status === status), (o) => o.amount);
const place = <T extends { id: string }>(xs: T[], key: string, rec: T | null) =>
  !rec ? xs.filter((x) => x.id !== key) : xs.some((x) => x.id === key) ? xs.map((x) => (x.id === key ? rec : x)) : [rec, ...xs];
const orderTx = (id: string) => `order-${id}`;
export const withOrder = (ws: Workspace, o: Order | null, id: string): Pick<Workspace, 'orders' | 'transactions'> => {
  const tx: Transaction | null = o?.status === 'paid'
    ? { id: orderTx(id), type: 'expense', amount: o.amount, category: 'Shopping', description: `${o.item}, ${o.app}`, date: o.paidOn, obligationId: '', savingsGoalId: '', orderId: id }
    : null;
  return { orders: place(ws.orders, id, o), transactions: place(ws.transactions, orderTx(id), tx) };
};

/* ---- wishlist purchases: one expense each, when Finance uses the same currency. There are no exchange rates. ---- */
const wishTx = (id: string) => `wish-${id}`;
export const countsInFinance = (w: Wish, currency: string) => w.status === 'purchased' && w.actual > 0 && w.currency === currency;
export const withWish = (ws: Workspace, w: Wish | null, id: string): Pick<Workspace, 'wishes' | 'transactions'> => {
  const key = wishTx(id), had = ws.transactions.some((t) => t.id === key);
  const tx: Transaction | null = w && countsInFinance(w, ws.currency)
    ? { id: key, type: 'expense', amount: w.actual, category: 'Shopping', description: w.store ? `${w.name}, ${w.store}` : w.name, date: w.purchasedOn, obligationId: '', savingsGoalId: '', wishId: id }
    : null;
  return { wishes: place(ws.wishes, id, w), transactions: tx || had ? place(ws.transactions, key, tx) : ws.transactions };
};
