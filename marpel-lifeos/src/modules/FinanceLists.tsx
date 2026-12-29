/** The two everyday lists in Finance: monthly bills and online orders. */
import { useState } from 'react';
import { CalendarClock, Check, Pencil, ShoppingBag } from 'lucide-react';
import type { OrderStatus } from '@/types';
import { ORDER_CATEGORIES, ORDER_STATUSES, SHOPPING, labelOf } from '@/data/options';
import { fmtDay, fmtMonth, fmtMonthShort, monthKey, relMid, shiftMonth, today } from '@/lib/dates';
import { billsIn, byCategory, inMonth, isSettled, orderMonth, orderTotal, type BillStatus } from '@/lib/finance';
import { cx, money, moneyShort, plural, sum } from '@/lib/util';
import { useWs } from '@/state/store';
import { ChartPanel, RankBars } from '@/components/charts';
import { Bar, Button, Empty, Figures, IconButton, Panel, SearchBox, Select, Tag, opts, type Tone } from '@/components/ui';
import { editBill, editBillMonth, editOrder, editShoppingBudget, markBillPaid, markOrderPaid } from './editors';

const back = (m: string, n: number) => Array.from({ length: n }, (_, i) => shiftMonth(m, i - n + 1));
const BILL: Record<BillStatus, [string, Tone]> = { none: ['No bill', 'neutral'], unset: ['Enter amount', 'warn'], unpaid: ['Unpaid', 'warn'], partial: ['Partially paid', 'warn'], paid: ['Paid', 'good'] };

export const Bills = ({ m }: { m: string }) => {
  const ws = useWs(), cur = ws.currency, rows = billsIn(ws, m), T = today();
  if (!ws.bills.length) return <Panel><Empty icon={CalendarClock} title="Keep every monthly bill in one place" body="Add electricity, water, WiFi or rent once. Each month appears by itself, with a reminder before it is due." action={<Button onClick={() => editBill()}>Add bill</Button>} /></Panel>;
  const total = sum(rows, (x) => x.amount), left = sum(rows, (x) => x.left), open = rows.filter((x) => !isSettled(x)), late = open.filter((x) => x.due < T).length;
  const months = back(m, 6), year = m.slice(0, 4), sofar = back(m, +m.slice(5)).map((k) => billsIn(ws, k)).filter((x) => x.length);
  const yearly = ws.bills.map((b) => ({ label: b.name, value: sum(sofar.flat().filter((x) => x.bill.id === b.id), (x) => x.amount) })).filter((x) => x.value).sort((a, b) => b.value - a.value);
  return (<>
    <Figures items={[
      { label: 'Bills this month', value: money(total, cur), note: plural(rows.filter((x) => x.status !== 'none').length, 'bill') },
      { label: 'Paid', value: money(sum(rows, (x) => x.paid), cur) },
      { label: 'Left to pay', value: money(left, cur), note: late ? `${late} past due` : open[0] ? `Next due ${relMid(open[0].due)}` : rows.length ? 'All paid' : undefined, tone: late ? 'bad' : open.length ? undefined : 'good' },
    ]} />
    <Panel flush title={fmtMonth(m)}>
      {rows.length ? <ul>{rows.map((x) => { const over = !isSettled(x) && x.due < T, [label, tone] = BILL[x.status]; return (
        <li key={x.bill.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-5 py-3">
          <button type="button" onClick={() => editBillMonth(x)} className="min-w-0 flex-1 basis-48 rounded-lg text-left leading-snug hover:text-champagne">
            <span className="flex flex-wrap items-center gap-2 font-medium">{x.bill.name}<Tag tone={over ? 'bad' : tone}>{over && x.status !== 'unset' ? `${label}, past due` : label}</Tag></span>
            <span className={cx('block text-[13px]', over ? 'text-bad' : 'text-mute')}>{x.status === 'none' ? 'Nothing due' : `Due ${x.status === 'paid' ? fmtDay(x.due) : relMid(x.due)}`}{x.notes && <span className="text-mute"> · {x.notes}</span>}</span>
          </button>
          <span className="text-right font-medium whitespace-nowrap">{x.amount ? money(x.amount, cur) : '–'}{x.status === 'partial' && <span className="block text-[13px] font-normal text-mute">{money(x.left, cur)} left</span>}</span>
          <span className="flex items-center gap-1">
            {x.status === 'unset' ? <Button onClick={() => editBillMonth(x)}>Enter amount</Button> : !isSettled(x) && <Button icon={Check} aria-label={`Mark ${x.bill.name} as paid`} onClick={() => markBillPaid(x)}>Mark paid</Button>}
            <IconButton icon={Pencil} size={16} label={`Edit ${x.bill.name} for ${fmtMonth(m)}`} onClick={() => editBillMonth(x)} />
          </span>
        </li>); })}</ul> : <p className="px-5 py-4 text-sm text-mute">No bills run in this month.</p>}
    </Panel>
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <ChartPanel title="Total bills by month" kind="bar" labels={months.map(fmtMonthShort)} fmt={(n) => moneyShort(n, cur)} series={[{ name: 'Bills', color: 'var(--color-s1)', values: months.map((k) => sum(billsIn(ws, k), (x) => x.amount)) }]} />
      <Panel title={`${year} by bill`}>
        <p className="mb-4 text-sm text-soft">{sofar.filter((x) => x.every(isSettled)).length} of {plural(sofar.length, 'month')} fully paid, {money(sum(yearly, (x) => x.value), cur)} in all.</p>
        {yearly.length ? <RankBars rows={yearly} fmt={(n) => money(n, cur)} /> : <p className="text-sm text-mute">No amounts yet.</p>}
      </Panel>
    </div>
    <Panel flush title="Your bills">
      <ul>{ws.bills.map((b) => <li key={b.id}><button type="button" onClick={() => editBill({ rec: b })} className="row-hover flex min-h-12 w-full items-center gap-4 border-t border-line px-5 py-2.5 text-left"><span className="flex-1">{b.name}<span className="block text-[13px] text-mute">Due every {b.dueDay}{b.dueDay > 3 && b.dueDay < 21 ? 'th' : ['th', 'st', 'nd', 'rd'][b.dueDay % 10] ?? 'th'}{b.until && `, until ${fmtMonth(b.until)}`}</span></span><span className="text-soft">{b.amount ? money(b.amount, cur) : 'Amount varies'}</span><Pencil size={16} className="text-mute" /></button></li>)}</ul>
    </Panel>
  </>);
};

const ORDER: Record<OrderStatus, Tone> = { 'to-pay': 'warn', paid: 'good', refunded: 'neutral' };

export const Shopping = ({ m }: { m: string }) => {
  const ws = useWs(), cur = ws.currency;
  const [q, setQ] = useState(''), [app, setApp] = useState(''), [status, setStatus] = useState(''), [span, setSpan] = useState('month'), [n, setN] = useState(30);
  if (!ws.orders.length) return <Panel><Empty icon={ShoppingBag} title="See where your online shopping goes" body="Log each order from Shopee, TikTok, SHEIN and others. Paid orders are added to your expenses for you." action={<Button onClick={() => editOrder()}>Add order</Button>} /></Panel>;
  const month = ws.orders.filter((x) => orderMonth(x) === m), paid = month.filter((x) => x.status === 'paid'), spent = orderTotal(month, 'paid');
  const waiting = ws.orders.filter((x) => x.status === 'to-pay'), refunded = month.filter((x) => x.status === 'refunded');
  // The budget is the same one shown in Overview, so it also counts shopping typed in as a transaction.
  const budget = ws.budgets.find((b) => b.category === SHOPPING), used = byCategory(inMonth(ws, m)).find((c) => c.category === SHOPPING)?.amount ?? 0, room = (budget?.limit ?? 0) - used;
  const rows = ws.orders.filter((x) => (span === 'all' || orderMonth(x) === m || (x.status === 'to-pay' && m === monthKey(today()))) && (!app || x.app === app) && (!status || x.status === status) && `${x.item} ${x.app} ${x.category} ${x.notes}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => (b.paidOn || b.date).localeCompare(a.paidOn || a.date));
  const by = (key: 'app' | 'category', names: string[]) => names.map((label) => ({ label, value: sum(paid.filter((x) => x[key] === label), (x) => x.amount) })).filter((x) => x.value).sort((a, b) => b.value - a.value);
  const apps = [...new Set(ws.orders.map((x) => x.app))].sort(), months = back(m, 6);
  const share = (v: number) => `${money(v, cur)}, ${Math.round((v / spent) * 100)}%`;
  return (<>
    <Figures items={[
      { label: 'Spent this month', value: money(spent, cur), note: plural(paid.length, 'paid order') },
      { label: 'Still to pay', value: money(orderTotal(waiting, 'to-pay'), cur), note: `${plural(waiting.length, 'order')}, not counted as spent` },
      { label: 'Refunded', value: money(orderTotal(refunded, 'refunded'), cur), note: 'Not counted as spent' },
      budget ? { label: room < 0 ? 'Over budget' : 'Budget left', value: money(Math.abs(room), cur), note: `of ${money(budget.limit, cur)}`, tone: room < 0 ? 'bad' as const : undefined, onClick: editShoppingBudget } : { label: 'Monthly budget', value: 'Not set', note: 'Set a limit', onClick: editShoppingBudget },
    ]} />
    {budget && <Bar thick value={(used / budget.limit) * 100} color={room < 0 ? 'var(--color-s3)' : 'var(--color-s1)'} label="Shopping budget used" />}
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2"><SearchBox value={q} onChange={setQ} placeholder="Search orders" /><Select label="App" value={app} onChange={setApp} options={[{ value: '', label: 'All apps' }, ...opts(apps)]} /><Select label="Status" value={status} onChange={setStatus} options={[{ value: '', label: 'All statuses' }, ...ORDER_STATUSES]} /><Select label="Period" value={span} onChange={setSpan} options={[{ value: 'month', label: fmtMonth(m) }, { value: 'all', label: 'All time' }]} /></div>
      <Panel flush title={plural(rows.length, 'order')}>
        {rows.length ? <ul>{rows.slice(0, n).map((x) => (
          <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-5 py-3">
            <button type="button" onClick={() => editOrder({ rec: x })} className="min-w-0 flex-1 basis-48 rounded-lg text-left leading-snug hover:text-champagne">
              <span className="flex flex-wrap items-center gap-2 font-medium">{x.item}<Tag tone={ORDER[x.status]}>{labelOf(ORDER_STATUSES, x.status)}</Tag></span>
              <span className="block text-[13px] text-mute">{fmtDay(x.date)} · {x.app}, {x.category}{x.paidOn && x.paidOn !== x.date && ` · Paid ${fmtDay(x.paidOn)}`}{x.notes && ` · ${x.notes}`}</span>
            </button>
            <span className={cx('font-medium whitespace-nowrap', x.status === 'refunded' && 'text-mute line-through')}>{money(x.amount, cur)}</span>
            {x.status === 'to-pay' && <Button icon={Check} aria-label={`Mark ${x.item} as paid`} onClick={() => markOrderPaid(x)}>Mark paid</Button>}
          </li>))}</ul> : <Empty icon={ShoppingBag} title="No orders here" body="Try another month or filter." />}
        {rows.length > n && <div className="px-5 py-3"><Button onClick={() => setN(n + 50)}>Show more</Button></div>}
      </Panel>
    </div>
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <Panel title={`${fmtMonth(m).split(' ')[0]} by app`}>{spent ? <RankBars rows={by('app', apps)} fmt={share} /> : <p className="text-sm text-mute">No paid orders in this month.</p>}</Panel>
      <Panel title={`${fmtMonth(m).split(' ')[0]} by category`}>{spent ? <RankBars rows={by('category', ORDER_CATEGORIES)} fmt={share} /> : <p className="text-sm text-mute">No paid orders in this month.</p>}</Panel>
      <ChartPanel className="lg:col-span-2" title="Spent on orders by month" kind="bar" labels={months.map(fmtMonthShort)} fmt={(v) => moneyShort(v, cur)} series={[{ name: 'Spent', color: 'var(--color-s1)', values: months.map((k) => orderTotal(ws.orders.filter((x) => orderMonth(x) === k), 'paid')) }]} />
    </div>
  </>);
};
