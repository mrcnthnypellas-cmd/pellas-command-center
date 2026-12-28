import type { Obligation, SavingsGoal, Transaction, TxType, Workspace } from '@/types';
import { monthKey, shiftMonth } from './dates';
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
