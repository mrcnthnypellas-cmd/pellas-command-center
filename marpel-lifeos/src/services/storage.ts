/**
 * Persistence boundary. The whole app reads and writes through this adapter, so production can
 * replace it with an API client without touching a screen.
 *
 * LocalStorage is NOT secure or multi-user: anyone with this browser profile can read every key.
 */
export interface StorageAdapter {
  read<T>(key: string): T | null;
  /** Returns false when the browser refused the write (private mode, quota). */
  write(key: string, value: unknown): boolean;
  remove(key: string): void;
  keys(): string[];
}

const PREFIX = 'marpel.lifeos.v1.';

const memory = new Map<string, string>();
const memoryStore = {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, v),
  removeItem: (k: string) => void memory.delete(k),
  allKeys: () => [...memory.keys()],
};

const pick = (get: () => Storage) => {
  try {
    const s = get();
    s.setItem(PREFIX + 'probe', '1');
    s.removeItem(PREFIX + 'probe');
    return { getItem: (k: string) => s.getItem(k), setItem: (k: string, v: string) => s.setItem(k, v), removeItem: (k: string) => s.removeItem(k), allKeys: () => Object.keys(s), durable: true };
  } catch {
    return { ...memoryStore, durable: false };
  }
};

const make = (s: ReturnType<typeof pick>): StorageAdapter => ({
  read<T>(key: string) {
    try {
      const raw = s.getItem(PREFIX + key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  },
  write(key, value) {
    try {
      s.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },
  remove: (key) => s.removeItem(PREFIX + key),
  keys: () => s.allKeys().filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length)),
});

const local = pick(() => globalThis.localStorage);
export const isDurable = local.durable;
export const storage = make(local);
/** Used for sign-ins that should end with the browser tab. */
export const tabStorage = make(pick(() => globalThis.sessionStorage));
export const STORAGE_PREFIX = PREFIX;
