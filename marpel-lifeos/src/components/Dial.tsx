import { useEffect, useState } from 'react';
import type { Task } from '@/types';
import { fmtTime, toMinutes, fromMinutes } from '@/lib/dates';
import { Moon } from 'lucide-react';

export const useMinute = () => {
  const [n, set] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => set(new Date()), 15000); return () => clearInterval(t); }, []);
  return n.getHours() * 60 + n.getMinutes();
};

const C = 200;
/** Noon sits at the top and midnight at the bottom, so the working day reads across the upper half. */
const at = (min: number, r: number) => {
  const a = ((min - 720) / 1440) * 2 * Math.PI - Math.PI / 2;
  return [C + r * Math.cos(a), C + r * Math.sin(a)] as const;
};
const arc = (from: number, to: number, r: number) => {
  const [x1, y1] = at(from, r), [x2, y2] = at(to, r);
  return `M${x1} ${y1}A${r} ${r} 0 ${to - from > 720 ? 1 : 0} 1 ${x2} ${y2}`;
};

/** The day as a 24-hour watch face: time blocks are arcs, the hand is now. */
export const Dial = ({ tasks, now, onPick, children }: { tasks: Task[]; now: number; onPick?: (t: Task) => void; children?: React.ReactNode }) => {
  const blocks = tasks.filter((t) => t.startTime).map((t) => ({ t, a: toMinutes(t.startTime), b: Math.min(1439, toMinutes(t.startTime) + Math.max(20, t.duration)) })).sort((x, y) => x.a - y.a);
  const lanes: number[] = [];
  const placed = blocks.map((b) => {
    let l = lanes.findIndex((end) => end <= b.a);
    if (l < 0) l = lanes.length < 3 ? lanes.length : 2;
    lanes[l] = b.b;
    return { ...b, lane: l };
  });
  const [hx, hy] = at(now, 178), [ix, iy] = at(now, 112);
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[430px]">
      <svg viewBox="0 0 400 400" className="h-full w-full" role="group" aria-label="Your day as a 24-hour dial">
        <defs>
          <radialGradient id="face" cx=".5" cy=".32" r=".75"><stop offset="0" stopColor="var(--color-face1)" /><stop offset=".6" stopColor="var(--color-face2)" /><stop offset="1" stopColor="var(--color-face3)" /></radialGradient>
          <linearGradient id="bezel" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--color-bezel1)" /><stop offset=".35" stopColor="var(--color-bezel2)" /><stop offset=".6" stopColor="var(--color-bezel1)" /><stop offset="1" stopColor="var(--color-bezel2)" /></linearGradient>
        </defs>
        <circle cx={C} cy={C} r="196" fill="url(#face)" stroke="url(#bezel)" strokeWidth="3" />
        <path d={arc(1320, 1440 + 300, 158)} fill="none" stroke="var(--color-night)" strokeWidth="44" />
        {Array.from({ length: 96 }, (_, i) => {
          const m = i * 15, hour = i % 4 === 0, major = i % 12 === 0;
          const [x1, y1] = at(m, 190), [x2, y2] = at(m, major ? 0 : hour ? 182 : 186);
          return !major && <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={hour ? 'var(--color-gold)' : 'var(--color-edge)'} strokeWidth={hour ? 1.8 : 1} />;
        })}
        {[0, 180, 360, 540, 720, 900, 1080, 1260].map((m) => {
          const [x, y] = at(m, 184);
          return <text key={m} x={x} y={y + 5} textAnchor="middle" fontSize="14" fill="var(--color-champagne)" fontFamily="var(--font-display)">{m === 0 ? '24' : m / 60}</text>;
        })}
        <circle cx={C} cy={C} r="158" fill="none" stroke="var(--color-line)" strokeWidth="1" />
        {placed.map(({ t, a, b, lane }) => {
          const done = t.stage === 'done', past = !done && b < now;
          return (
            <path key={t.id} d={arc(a + 2, Math.max(a + 4, b - 2), 164 - lane * 16)} fill="none" strokeWidth="13"
              stroke={done ? 'var(--color-dialdone)' : t.priority === 'critical' ? 'var(--color-bad)' : t.kind === 'event' ? 'var(--color-dialevent)' : 'var(--color-gold)'} opacity={past ? 0.55 : 1}
              tabIndex={onPick ? 0 : undefined} role={onPick ? 'button' : undefined} className={onPick ? 'cursor-pointer transition-opacity hover:opacity-80' : undefined}
              aria-label={`${t.title}, ${fmtTime(t.startTime)}${done ? ', done' : ''}`}
              onClick={() => onPick?.(t)} onKeyDown={(e) => { if (e.key === 'Enter') onPick?.(t); }}>
              <title>{`${t.title}, ${fmtTime(t.startTime)} to ${fmtTime(fromMinutes(b))}`}</title>
            </path>
          );
        })}
        <line x1={ix} y1={iy} x2={hx} y2={hy} stroke="var(--color-hand)" strokeWidth="2.4" strokeLinecap="round" />
        <circle cx={ix} cy={iy} r="4" fill="var(--color-hand)" />
      </svg>
      <div className="pointer-events-none absolute inset-[25%] grid place-items-center content-center text-center">
        {children ?? <Moon />}
      </div>
    </div>
  );
};
