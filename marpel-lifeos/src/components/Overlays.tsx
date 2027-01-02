import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Plus, X } from 'lucide-react';
import { askConfirm, dropToast, useRoute, useUi, type Field, type FormSpec, type Values } from '@/state/ui';
import type { ChecklistItem } from '@/types';
import { readCover, readPicture } from '@/lib/books';
import { pictureOf } from '@/lib/wishes';
import { cx, uid } from '@/lib/util';
import { Chips, Levels, Moves } from './picks';
import { Button, IconButton } from './ui';

export const Dialog = ({ onClose, children, className, label }: { onClose: () => void; children: ReactNode; className?: string; label: string }) => {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const back = document.activeElement as HTMLElement | null;
    if (!el.open) el.showModal();
    return () => { el.close(); back?.focus?.(); };
  }, []);
  return (
    <dialog ref={ref} aria-label={label} className={cx('sheet', className ?? 'w-[min(640px,calc(100vw-32px))]')}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}>
      {children}
    </dialog>
  );
};

const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']] as const;

const ChecklistInput = ({ value, onChange, dated, label }: { value: ChecklistItem[]; onChange: (v: ChecklistItem[]) => void; dated?: boolean; label: string }) => {
  const set = (i: number, d: Partial<ChecklistItem>) => onChange(value.map((x, j) => (j === i ? { ...x, ...d } : x)));
  return (
    <div className="space-y-2">
      {value.map((it, i) => (
        <div key={it.id} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <input type="checkbox" className="h-5 w-5 flex-none" checked={it.done} aria-label={`${label} ${i + 1} done`} onChange={(e) => set(i, { done: e.target.checked })} />
          <input className="field flex-1 basis-40" value={it.title} placeholder="Describe it" aria-label={`${label} ${i + 1}`} autoFocus={!it.title} onChange={(e) => set(i, { title: e.target.value })} />
          {dated && <input type="date" className="field w-40!" value={it.date ?? ''} aria-label={`${label} ${i + 1} date`} onChange={(e) => set(i, { date: e.target.value })} />}
          <IconButton icon={X} label={`Remove ${label.toLowerCase()} ${i + 1}`} onClick={() => onChange(value.filter((_, j) => j !== i))} />
        </div>
      ))}
      <Button icon={Plus} onClick={() => onChange([...value, { id: uid(), title: '', done: false }])}>Add</Button>
    </div>
  );
};

const ImageInput = ({ id, value, set, link }: { id: string; value: string; set: (x: string) => void; link?: boolean }) => {
  const [note, setNote] = useState('');
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setNote('Preparing the picture…');
    try { set(await (link ? readPicture : readCover)(file)); setNote(''); } catch { setNote('This picture could not be opened. Try a JPG or PNG.'); }
  };
  return (
    <div className="flex items-center gap-4">
      {value && (!link || pictureOf(value)) && <img key={value} src={link ? pictureOf(value) : value} alt={link ? 'Chosen picture' : 'Chosen cover'} onLoad={() => link && setNote('')} onError={() => setNote('No picture was found at this address. Copy the address of the picture itself, not the page.')} className={link ? 'h-28 w-28 rounded-xl bg-white object-cover' : 'h-30 w-20 rounded object-cover'} />}
      <div className="flex-1"><div className="flex flex-wrap gap-2"><label className="btn btn-line relative focus-within:outline-2 focus-within:outline-gold">{value ? 'Change picture' : 'Upload picture'}<input id={id} type="file" accept="image/*" className="sr-only" onChange={pick} /></label>{value && <Button kind="text" onClick={() => { set(''); setNote(''); }}>Remove</Button>}</div>
        {link && !value.startsWith('data:') && <input type="url" className="field mt-2" aria-label="Picture address" placeholder="or paste a picture address" value={value} onChange={(e) => { setNote(''); set(e.target.value); }} />}
        <p role="status" className="mt-1.5 text-[13px] text-mute">{note}</p></div>
    </div>
  );
};

const Input = ({ f, v, set, id }: { f: Field; v: Values; set: (x: unknown) => void; id: string }) => {
  const val = v[f.name];
  switch (f.type) {
    case 'textarea': return <textarea id={id} className="field" rows={f.rows} value={val ?? ''} placeholder={f.placeholder} onChange={(e) => set(e.target.value)} />;
    case 'select': return <select id={id} className="field" value={val ?? ''} onChange={(e) => set(e.target.value)}>{f.options!.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>;
    case 'range': return <div className="flex items-center gap-4"><input id={id} type="range" min={f.min ?? 0} max={f.max ?? 100} step={f.step ?? 1} value={val ?? 0} onChange={(e) => set(+e.target.value)} /><output className="w-12 text-right font-medium">{val ?? 0}{(f.max ?? 100) === 100 ? '%' : ''}</output></div>;
    case 'toggle': return <label className="flex min-h-11 cursor-pointer items-center gap-3"><input id={id} type="checkbox" className="h-5 w-5 flex-none" checked={!!val} onChange={(e) => set(e.target.checked)} /><span>{f.label}</span></label>;
    case 'days': return (
      <div className="flex flex-wrap gap-1.5">{DAYS.map(([n, l]) => {
        const on = (val as number[]).includes(n);
        return <button key={n} type="button" aria-pressed={on} onClick={() => set(on ? val.filter((x: number) => x !== n) : [...val, n])} className={cx('min-h-11 rounded-lg border px-3 text-sm', on ? 'border-gold bg-gold/15 text-champagne' : 'border-edge text-soft')}>{l}</button>;
      })}</div>
    );
    case 'multi': return (
      <div className="grid gap-x-4 sm:grid-cols-2">{f.options!.map((o) => {
        const on = (val as string[]).includes(o.value);
        return <label key={o.value} className="flex min-h-10 cursor-pointer items-center gap-3"><input type="checkbox" className="h-5 w-5 flex-none" checked={on} onChange={() => set(on ? val.filter((x: string) => x !== o.value) : [...val, o.value])} />{o.label}</label>;
      })}</div>
    );
    case 'checklist': return <ChecklistInput value={val ?? []} onChange={set} dated={f.dated} label={f.label} />;
    case 'tags': return <input id={id} className="field" value={val ?? ''} placeholder={f.placeholder ?? 'Separate with commas'} onChange={(e) => set(e.target.value)} />;
    case 'number': case 'money': return <input id={id} className="field" type="number" inputMode="decimal" min={f.min ?? 0} max={f.max} step={f.step ?? 'any'} value={val ?? ''} placeholder={f.placeholder} onChange={(e) => set(e.target.value === '' ? '' : +e.target.value)} />;
    case 'image': return <ImageInput id={id} value={val ?? ''} set={set} link={f.link} />;
    case 'chips': return <Chips id={id} label={f.label} value={val} onChange={set} options={f.options!} />;
    case 'levels': return <Levels id={id} label={f.label} value={val} onChange={set} options={f.options!} />;
    case 'moves': return <Moves id={id} value={val} onChange={set} />;
    case 'note': return null;
    default: return <input id={id} className="field" type={f.type} value={val ?? ''} placeholder={f.placeholder} autoComplete={f.type === 'password' ? 'new-password' : 'off'} onChange={(e) => set(e.target.value)} />;
  }
};

const FormDialog = ({ form }: { form: FormSpec }) => {
  const [v, setV] = useState<Values>(form.values);
  const [error, setError] = useState('');
  const [bad, setBad] = useState('');
  const [busy, setBusy] = useState(false);
  const dirty = useRef(false);
  const close = () => useUi.setState({ form: null });
  const cancel = async () => {
    if (!dirty.current || (await askConfirm('Discard your changes?', 'What you typed in this form has not been saved.', 'Discard'))) close();
  };
  // Back on a phone closes the form. With unsaved text it returns to the form's page and asks first.
  const back = useRef(cancel);
  back.current = cancel;
  useEffect(() => {
    let returning = false;
    const onHash = () => {
      if (returning) { returning = false; return; }
      if (dirty.current) { returning = true; window.history.forward(); }
      back.current();
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const shown = form.fields.filter((f) => !f.show || f.show(v));
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    for (const f of shown) {
      const x = v[f.name];
      const fail = (m: string) => { setBad(f.name); setError(m); document.getElementById('f-' + f.name)?.focus(); };
      if (f.required && (x === '' || x === undefined || (typeof x === 'string' && !x.trim()) || (Array.isArray(x) && !x.length))) return fail(`Fill in “${f.label}”.`);
      if ((f.type === 'money' || f.type === 'number') && x !== '' && x !== undefined) {
        if (f.required && f.type === 'money' && x <= 0) return fail(`“${f.label}” must be more than zero.`);
        if (x < (f.min ?? 0) || (f.max !== undefined && x > f.max)) return fail(`“${f.label}” is out of range.`);
      }
    }
    const clean = { ...v };
    for (const f of form.fields) {
      if (f.type === 'checklist') clean[f.name] = (v[f.name] ?? []).filter((x: ChecklistItem) => x.title.trim());
      if (f.type === 'number' || f.type === 'money') clean[f.name] = v[f.name] === '' ? 0 : v[f.name];
      if (f.type === 'text' || f.type === 'email') clean[f.name] = (v[f.name] ?? '').trim();
    }
    const answer = form.onSubmit(clean);
    if (answer instanceof Promise) setBusy(true);
    const err = answer instanceof Promise ? await answer.finally(() => setBusy(false)) : answer;
    if (err) { setBad(''); setError(err); } else if (useUi.getState().form === form) close();
  };
  return (
    <Dialog onClose={cancel} label={form.title}>
      <form onSubmit={submit} noValidate className="flex max-h-[min(88dvh,860px)] flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-line py-3 pr-3 pl-5 sm:pl-6">
          <h2 className="font-display text-[22px] leading-tight">{form.title}</h2>
          <IconButton icon={X} label="Close" onClick={cancel} />
        </div>
        <div className="grid gap-x-4 gap-y-4 overflow-y-auto overscroll-contain p-5 sm:grid-cols-2 sm:p-6">
          {shown.map((f) => (
            <div key={f.name} className={cx(!f.half && 'sm:col-span-2')}>
              {f.type !== 'toggle' && <label htmlFor={'f-' + f.name} className="mb-1.5 block text-sm font-medium text-soft">{f.label}{!f.required && ['text', 'email', 'date', 'time'].includes(f.type) && <span className="font-normal text-mute"> (optional)</span>}</label>}
              <Input f={f} v={v} id={'f-' + f.name} set={(x) => { dirty.current = true; setError(''); setBad(''); setV((o) => ({ ...o, [f.name]: x })); }} />
              {f.help && <p className="mt-1.5 text-[13px] text-mute">{f.help}</p>}
              {bad === f.name && <p role="alert" className="mt-1.5 text-sm text-bad">{error}</p>}
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 pt-3.5 pb-[max(14px,env(safe-area-inset-bottom))] sm:px-6">
          {form.onDelete && <Button kind="text" className="text-bad!" onClick={form.onDelete}>Delete</Button>}
          {error && !bad && <p role="alert" className="text-sm text-bad">{error}</p>}
          <span className="flex-1" />
          <Button onClick={cancel}>Cancel</Button>
          <button type="submit" disabled={busy} className="btn btn-gold">{busy ? 'Saving…' : form.submit ?? 'Save'}</button>
        </div>
      </form>
    </Dialog>
  );
};

export const Overlays = () => {
  const { form, confirm, toasts } = useUi();
  const { page } = useRoute(), tones = page === 'workouts' ? 'workout-tones' : ['library', 'wishlist'].includes(page) && 'library-tones';
  const settle = (ok: boolean) => { useUi.setState({ confirm: null }); confirm?.resolve(ok); };
  return (
    <div className={tones || undefined}>
      {form && <FormDialog key={form.key} form={form} />}
      {confirm && (
        <Dialog key={confirm.title} onClose={() => settle(false)} label={confirm.title} className="w-[min(440px,calc(100vw-32px))]">
          <div className="p-6 pb-[max(24px,env(safe-area-inset-bottom))]">
            <h2 className="font-display text-[22px] leading-tight">{confirm.title}</h2>
            <p className="mt-2 text-soft">{confirm.body}</p>
            <div className="mt-6 flex justify-end gap-2">
              <Button onClick={() => settle(false)}>Cancel</Button>
              <Button kind={confirm.danger ? 'bad' : 'gold'} onClick={() => settle(true)}>{confirm.action}</Button>
            </div>
          </div>
        </Dialog>
      )}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-[calc(84px+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 px-4 md:bottom-6">
        {toasts.map((t) => (
          <div key={t.id} className="enter pointer-events-auto flex min-h-12 items-center gap-3 rounded-xl border border-gold/50 bg-raised pr-2 pl-4 shadow-2xl shadow-black">
            <span className="py-2 text-sm">{t.text}</span>
            {t.undo ? <Button kind="text" onClick={() => { t.undo!(); dropToast(t.id); }}>Undo</Button> : <IconButton icon={X} size={16} label="Dismiss" onClick={() => dropToast(t.id)} />}
          </div>
        ))}
      </div>
    </div>
  );
};
