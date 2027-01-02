import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import type { LucideIcon } from 'lucide-react';
import { uid } from '@/lib/util';

export type FieldType =
  | 'text' | 'email' | 'password' | 'textarea' | 'select' | 'date' | 'time' | 'month' | 'number' | 'money'
  | 'toggle' | 'range' | 'tags' | 'checklist' | 'days' | 'multi' | 'note' | 'image' | 'chips' | 'levels' | 'moves';
export interface Field {
  name: string;
  label: string;
  type: FieldType;
  options?: readonly { value: string; label: string; icon?: LucideIcon }[];
  required?: boolean;
  placeholder?: string;
  help?: string;
  /** Sits beside its neighbour on wide screens. */
  half?: boolean;
  min?: number;
  max?: number;
  step?: number;
  rows?: number;
  /** Checklist rows also carry a date. */
  dated?: boolean;
  /** A picture field that keeps the whole picture and also takes a web address. */
  link?: boolean;
  show?: (v: Values) => boolean;
}
// Form values are typed by each caller when it reads them back.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Values = Record<string, any>;
export interface FormSpec {
  title: string;
  fields: Field[];
  values: Values;
  submit?: string;
  /** Return a message to keep the form open and show it. */
  onSubmit: (v: Values) => string | null | void | Promise<string | null | void>;
  onDelete?: () => void | Promise<unknown>;
}
interface Confirm { title: string; body: string; action: string; danger: boolean; resolve: (ok: boolean) => void }
interface Toast { id: string; text: string; undo?: () => void }

interface Ui {
  form: (FormSpec & { key: string }) | null;
  confirm: Confirm | null;
  toasts: Toast[];
  palette: boolean;
  menu: boolean;
}
export const useUi = create<Ui>(() => ({ form: null, confirm: null, toasts: [], palette: false, menu: false }));

export const openForm = (f: FormSpec) => useUi.setState({ form: { ...f, key: uid() } });
export const askConfirm = (title: string, body: string, action = 'Delete', danger = true) =>
  new Promise<boolean>((resolve) => useUi.setState({ confirm: { title, body, action, danger, resolve } }));
export const toast = (text: string, undo?: () => void) => {
  const id = uid();
  useUi.setState((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, undo }] }));
  setTimeout(() => dropToast(id), undo ? 8000 : 3500);
};
export const dropToast = (id: string) => useUi.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));

/* ---- routing: plain #page or #page--id, so views can be bookmarked and work from any static host ---- */
const sub = (cb: () => void) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};
export const go = (route: string) => { window.location.hash = route; };
export const useRoute = () => {
  const h = useSyncExternalStore(sub, () => window.location.hash.slice(1));
  const [page, id = ''] = h.split('--');
  return { page, id };
};
