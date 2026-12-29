import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, Pencil, Wallet } from 'lucide-react';
import type { Obligation } from '@/types';
import { TX_TYPES, labelOf } from '@/data/options';
import { diffDays, fmtDate, fmtDay, fmtMonth, fmtMonthShort, monthKey, relMid, shiftMonth, today } from '@/lib/dates';
import { byCategory, inMonth, isCashIn, monthlySeries, netWorth, outstanding, savedFor, summary } from '@/lib/finance';
import { cx, money, moneyShort, netNote, pct, plural, sum } from '@/lib/util';
import { store, useWs } from '@/state/store';
import { go, openForm, toast } from '@/state/ui';
import { ChartPanel, RankBars } from '@/components/charts';
import { AddButton, Bar, Button, Empty, Figures, IconButton, Page, Panel, SearchBox, Select, Tabs } from '@/components/ui';
import { editAsset, editBill, editBudget, editObligation, editOrder, editSavingsGoal, editTx } from './editors';
import { Bills, Shopping } from './FinanceLists';

const Overview = ({ m }: { m: string }) => {
  const ws = useWs(), cur = ws.currency, s = summary(inMonth(ws, m)), prev = summary(inMonth(ws, shiftMonth(m, -1)));
  const series = monthlySeries(ws, m, 6), cats = byCategory(inMonth(ws, m));
  const limits = sum(ws.budgets, (b) => b.limit);
  return (<>
    <Figures items={[
      { label: 'Cash in', value: money(s.cashIn, cur), note: `${moneyShort(prev.cashIn, cur)} the month before` },
      { label: 'Cash out', value: money(s.cashOut, cur), note: `${moneyShort(prev.cashOut, cur)} the month before` },
      { label: 'Net cash', value: money(s.net, cur), ...netNote(s.net) },
      { label: 'Moved to savings', value: money(s.saved, cur), note: s.income ? `${pct(s.saved, s.income)}% of income` : undefined },
    ]} />
    <div className="grid gap-5 lg:grid-cols-2">
      <ChartPanel title="Cash in and cash out" kind="bar" labels={series.map((x) => fmtMonthShort(x.month))} fmt={(n) => moneyShort(n, cur)} series={[{ name: 'Cash in', color: 'var(--color-s1)', values: series.map((x) => x.cashIn) }, { name: 'Cash out', color: 'var(--color-s2)', values: series.map((x) => x.cashOut) }]} />
      <ChartPanel title="Income and expenses" labels={series.map((x) => fmtMonthShort(x.month))} fmt={(n) => moneyShort(n, cur)} series={[{ name: 'Income', color: 'var(--color-s1)', values: series.map((x) => x.income) }, { name: 'Expenses', color: 'var(--color-s2)', values: series.map((x) => x.expenses) }]} />
      <Panel title={`Where ${fmtMonth(m).split(' ')[0]} spending went`}>{cats.length ? <RankBars rows={cats.map((c) => ({ label: c.category, value: c.amount }))} fmt={(n) => money(n, cur)} /> : <p className="text-sm text-mute">No expenses in this month.</p>}</Panel>
      <Panel title="Monthly budget" action={<Button kind="text" onClick={() => editBudget()}>Add</Button>}>
        {ws.budgets.length ? <>
          <p className="mb-4 text-soft">{money(sum(ws.budgets, (b) => cats.find((c) => c.category === b.category)?.amount ?? 0), cur)} used of {money(limits, cur)}</p>
          <ul className="space-y-3">{ws.budgets.map((b) => { const used = cats.find((c) => c.category === b.category)?.amount ?? 0, over = used > b.limit; return (
            <li key={b.id}><button type="button" onClick={() => editBudget({ rec: b })} className="block w-full rounded-lg text-left hover:text-champagne"><span className="mb-1.5 flex justify-between gap-3 text-sm"><span>{b.category}</span><span className={over ? 'text-bad' : 'text-soft'}>{money(used, cur)} <span className="text-mute">of {money(b.limit, cur)}{over && ', over'}</span></span></span><Bar value={(used / b.limit) * 100} color={over ? 'var(--color-s3)' : 'var(--color-s1)'} label={`${b.category} budget used`} /></button></li>); })}</ul>
        </> : <p className="text-sm text-mute">Set a limit for the categories you want to control.</p>}
      </Panel>
    </div>
  </>);
};

const Transactions = ({ m }: { m: string }) => {
  const ws = useWs(), cur = ws.currency;
  const [q, setQ] = useState(''), [type, setType] = useState(''), [span, setSpan] = useState('month'), [n, setN] = useState(30);
  const rows = ws.transactions.filter((t) => (span === 'all' || monthKey(t.date) === m) && (!type || t.type === type) && `${t.description} ${t.category}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.date.localeCompare(a.date));
  const s = summary(rows);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2"><SearchBox value={q} onChange={setQ} placeholder="Search transactions" /><Select label="Type" value={type} onChange={setType} options={[{ value: '', label: 'All types' }, ...TX_TYPES]} /><Select label="Period" value={span} onChange={setSpan} options={[{ value: 'month', label: fmtMonth(m) }, { value: 'all', label: 'All time' }]} /></div>
      <Panel flush title={plural(rows.length, 'transaction')} action={<span className="text-sm text-soft">In {moneyShort(s.cashIn, cur)}, out {moneyShort(s.cashOut, cur)}</span>}>
        {rows.length ? <ul>{rows.slice(0, n).map((t) => { const inn = isCashIn(t); return (
          <li key={t.id}><button type="button" onClick={() => editTx({ rec: t })} className="row-hover flex min-h-14 w-full items-center gap-4 border-t border-line px-5 py-2 text-left">
            <span className={cx('grid h-9 w-9 flex-none place-items-center rounded-full', inn ? 'bg-good/15 text-good' : 'bg-raised text-soft')}>{inn ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}</span>
            <span className="flex-1 leading-snug">{t.description || t.category}<span className="block text-[13px] text-mute">{fmtDay(t.date)} · {labelOf(TX_TYPES, t.type)}{['income', 'expense'].includes(t.type) && `, ${t.category}`}</span></span>
            <span className={cx('font-medium whitespace-nowrap', inn && 'text-good')}>{inn ? '+' : '−'}{money(t.amount, cur)}</span>
          </button></li>); })}</ul> : <Empty icon={Wallet} title="No transactions here" body="Record money in and out to see your real position." action={<Button onClick={() => editTx()}>Add transaction</Button>} />}
        {rows.length > n && <div className="px-5 py-3"><Button onClick={() => setN(n + 50)}>Show more</Button></div>}
      </Panel>
    </div>
  );
};

const Debts = () => {
  const ws = useWs(), cur = ws.currency;
  const col = (kind: Obligation['kind']) => {
    const rows = ws.obligations.filter((o) => o.kind === kind).sort((a, b) => a.dueDate.localeCompare(b.dueDate)), pay = kind === 'payable';
    return (
      <Panel flush title={`${pay ? 'Debts payable' : 'Receivables'}, ${money(sum(rows, (o) => outstanding(ws, o)), cur)}`} action={<Button kind="text" onClick={() => editObligation({ preset: { kind } })}>Add</Button>}>
        {rows.length ? <ul>{rows.map((o) => { const left = outstanding(ws, o), late = left > 0 && diffDays(o.dueDate, today()) < 0; return (
          <li key={o.id} className="border-t border-line px-5 py-4"><div className="flex items-start gap-3"><div className="flex-1"><p className="font-medium">{o.party}</p><p className={cx('text-[13px]', late ? 'text-bad' : 'text-mute')}>{left ? `Due ${relMid(o.dueDate)}` : 'Settled'}{o.notes && ` · ${o.notes}`}</p></div><p className="text-right font-medium">{money(left, cur)}<span className="block text-[13px] font-normal text-mute">of {money(o.total, cur)}</span></p></div>
            <div className="mt-3 flex items-center gap-3"><Bar value={pct(o.total - left, o.total)} label={`${o.party} settled`} />{left > 0 && <Button onClick={() => editTx({ preset: { type: pay ? 'debt-payment' : 'collection', obligationId: o.id, description: pay ? `Payment to ${o.party}` : `Collection from ${o.party}` } })}>{pay ? 'Record payment' : 'Record collection'}</Button>}<IconButton icon={Pencil} size={16} label={`Edit ${o.party}`} onClick={() => editObligation({ rec: o })} /></div></li>); })}</ul> : <p className="px-5 py-4 text-sm text-mute">{pay ? 'You owe nothing here.' : 'No one owes you here.'}</p>}
      </Panel>
    );
  };
  return <div className="grid items-start gap-5 lg:grid-cols-2">{col('payable')}{col('receivable')}</div>;
};

const Savings = () => {
  const ws = useWs(), cur = ws.currency;
  return (
    <div className="grid gap-5 md:grid-cols-2">
      {ws.savingsGoals.map((g) => { const v = savedFor(ws, g), left = g.target - v, months = Math.max(1, Math.ceil(diffDays(g.targetDate, today()) / 30.4)); return (
        <Panel key={g.id} title={g.name} action={<IconButton icon={Pencil} size={16} label={`Edit ${g.name}`} onClick={() => editSavingsGoal({ rec: g })} />}>
          <p className="text-[27px] leading-tight font-medium">{money(v, cur)}</p><p className="mb-3 text-sm text-mute">{pct(v, g.target)}% of {money(g.target, cur)}</p><Bar thick value={(v / g.target) * 100} label={g.name} />
          <p className="mt-3 text-sm text-soft">{left > 0 ? `${money(Math.ceil(left / months), cur)} a month reaches it by ${fmtDate(g.targetDate)}.` : 'Target reached.'}</p>
          <div className="mt-4 flex gap-2"><Button onClick={() => editTx({ preset: { type: 'to-savings', savingsGoalId: g.id, description: g.name } })}>Add funds</Button><Button kind="text" onClick={() => editTx({ preset: { type: 'from-savings', savingsGoalId: g.id, description: g.name } })}>Withdraw</Button></div>
        </Panel>); })}
      <Panel><Empty icon={Wallet} title="Save toward something" body="A reserve, a purchase, or a family plan." action={<Button onClick={() => editSavingsGoal()}>Add savings goal</Button>} /></Panel>
    </div>
  );
};

const Worth = () => {
  const ws = useWs(), cur = ws.currency, n = netWorth(ws);
  const plus = [['Cash', n.cash], ['Savings', n.savings], ['Receivables', n.receivables], ['Other assets', n.assets]] as const, minus = [['Debts payable', n.payables], ['Other liabilities', n.liabilities]] as const;
  const opening = () => openForm({ title: 'Starting cash', values: { v: ws.openingCash }, fields: [{ name: 'v', label: 'Cash on hand before your first recorded transaction', type: 'number', min: -1e12, help: 'LifeOS adds every transaction to this amount to get your current cash.' }], onSubmit: (x) => { store().patch(() => ({ openingCash: x.v })); toast('Starting cash saved'); } });
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Panel title="Net worth" action={<Button kind="text" onClick={opening}>Starting cash</Button>}>
        <p className="mb-5 text-[38px] leading-tight font-medium text-champagne">{money(n.total, cur)}</p>
        <p className="mb-3 text-sm text-soft">What you own, {money(sum([...plus], (x) => x[1]), cur)}</p><RankBars rows={plus.map(([label, value]) => ({ label, value: Math.max(0, value) }))} fmt={(x) => money(x, cur)} max={Math.max(1, ...plus.map((x) => x[1]), ...minus.map((x) => x[1]))} />
        <p className="mt-6 mb-3 text-sm text-soft">What you owe, {money(sum([...minus], (x) => x[1]), cur)}</p><RankBars rows={minus.map(([label, value]) => ({ label, value }))} fmt={(x) => money(x, cur)} max={Math.max(1, ...plus.map((x) => x[1]), ...minus.map((x) => x[1]))} />
      </Panel>
      <Panel flush title="Other assets and liabilities" action={<Button kind="text" onClick={() => editAsset()}>Add</Button>}>
        {ws.assets.length ? <ul>{ws.assets.map((a) => <li key={a.id}><button type="button" onClick={() => editAsset({ rec: a })} className="row-hover flex min-h-12 w-full items-center gap-4 border-t border-line px-5 py-2.5 text-left"><span className="flex-1">{a.name}<span className="block text-[13px] text-mute">{a.kind === 'asset' ? 'Asset' : 'Liability'}</span></span>{a.kind === 'liability' && '−'}{money(a.value, cur)}</button></li>)}</ul> : <p className="px-5 py-4 text-sm text-mute">Add property, vehicles, equipment or card balances.</p>}
      </Panel>
    </div>
  );
};

const SECTIONS = [{ value: 'overview', label: 'Overview' }, { value: 'tx', label: 'Transactions' }, { value: 'bills', label: 'Bills' }, { value: 'shopping', label: 'Shopping' }, { value: 'debts', label: 'Debts and receivables' }, { value: 'savings', label: 'Savings' }, { value: 'worth', label: 'Net worth' }] as const;

export const Finance = ({ section }: { section: string }) => {
  const now = monthKey(today());
  const [month, setM] = useState(now);
  const tab = SECTIONS.find((x) => x.value === section)?.value ?? 'overview';
  // Bills can be planned ahead; the other sections stop at the current month.
  const last = tab === 'bills' ? shiftMonth(now, 12) : now, m = month > last ? last : month;
  return (
    <Page title="Finance" sub="A personal overview, not a replacement for accounting software." actions={tab === 'bills' ? <AddButton onClick={() => editBill()}>Add bill</AddButton> : tab === 'shopping' ? <AddButton onClick={() => editOrder()}>Add order</AddButton> : <AddButton onClick={() => editTx()}>Add transaction</AddButton>}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs label="Finance section" value={tab} onChange={(t) => go('finance--' + t)} options={SECTIONS} />
        {['overview', 'tx', 'bills', 'shopping'].includes(tab) && <div className="flex items-center"><IconButton icon={ChevronLeft} label="Previous month" onClick={() => setM(shiftMonth(m, -1))} /><span className="min-w-32 text-center text-sm">{fmtMonth(m)}</span><IconButton icon={ChevronRight} label="Next month" disabled={m >= last} onClick={() => setM(shiftMonth(m, 1))} /></div>}
      </div>
      {tab === 'overview' ? <Overview m={m} /> : tab === 'tx' ? <Transactions m={m} /> : tab === 'bills' ? <Bills m={m} /> : tab === 'shopping' ? <Shopping m={m} /> : tab === 'debts' ? <Debts /> : tab === 'savings' ? <Savings /> : <Worth />}
    </Page>
  );
};
