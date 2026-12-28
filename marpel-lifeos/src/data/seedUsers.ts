import type { ActivityEntry, User } from '@/types';
import { MODULES } from '@/types';
import { obscure } from '@/services/auth';

export const DEMO = {
  admin: { email: 'admin@marpel.demo', password: 'Admin@2026' },
  subscriber: { email: 'user@marpel.demo', password: 'User@2026' },
};

const ago = (days: number, hours = 0) => new Date(Date.now() - days * 864e5 - hours * 36e5).toISOString();

export const seedUsers = (): User[] => {
  const mk = (id: string, name: string, email: string, d: Partial<User>, password = DEMO.subscriber.password): User => ({
    id, name, email, passcode: obscure(password, email), role: 'subscriber', status: 'active', modules: [...MODULES],
    phone: '', location: '', headline: '', bio: '', createdAt: ago(60), lastActiveAt: ago(1), shareUsage: false, ...d,
  });
  return [
    mk('u-admin', 'Marpel Owner', DEMO.admin.email, {
      role: 'admin', createdAt: ago(210), lastActiveAt: ago(0, 9), location: 'Metro Manila', phone: '+63 900 555 0100',
      headline: 'Founder and owner', bio: 'Building technology and tools businesses, one disciplined week at a time.',
    }, DEMO.admin.password),
    mk('u-demo', 'Elena Cruz', DEMO.subscriber.email, {
      createdAt: ago(120), lastActiveAt: ago(0, 5), location: 'Quezon City', phone: '+63 900 555 0142',
      headline: 'Café owner and part-time MBA student', bio: 'Growing a neighborhood café while finishing my degree.', shareUsage: true,
    }),
    mk('u-3', 'Ramon Dela Vega', 'ramon@example.com', { createdAt: ago(95), lastActiveAt: ago(0, 20), location: 'Cebu City' }),
    mk('u-4', 'Aisha Rahman', 'aisha@example.com', { createdAt: ago(71), lastActiveAt: ago(2), location: 'Davao City' }),
    mk('u-5', 'Paolo Santiago', 'paolo@example.com', { createdAt: ago(48), lastActiveAt: ago(34), status: 'inactive', location: 'Makati' }),
    mk('u-6', 'Grace Lim', 'grace@example.com', { createdAt: ago(40), lastActiveAt: ago(16), status: 'suspended', location: 'Iloilo City' }),
    mk('u-7', 'Daniel Ocampo', 'daniel@example.com', { createdAt: ago(18), lastActiveAt: ago(3), modules: ['dashboard', 'planner', 'goals', 'habits'], location: 'Baguio' }),
    mk('u-8', 'Mika Tan', 'mika@example.com', { createdAt: ago(6), lastActiveAt: ago(1), location: 'Pasig' }),
    mk('u-9', 'Joel Navarro', 'joel@example.com', { createdAt: ago(2), lastActiveAt: null, status: 'inactive', location: 'Taguig' }),
  ];
};

export const seedActivity = (users: User[]): ActivityEntry[] => {
  const n = (id: string) => users.find((u) => u.id === id)!.name;
  const row = (at: string, actorId: string, kind: ActivityEntry['kind'], message: string, target?: string): ActivityEntry =>
    ({ id: 'a-' + at, at, actorId, actorName: n(actorId), kind, message, targetName: target && n(target) });
  return [
    row(ago(0, 5), 'u-demo', 'auth', 'Signed in'),
    row(ago(0, 9), 'u-admin', 'auth', 'Signed in'),
    row(ago(0, 20), 'u-3', 'auth', 'Signed in'),
    row(ago(1, 2), 'u-8', 'auth', 'Signed in'),
    row(ago(2), 'u-9', 'account', 'Registered, waiting for approval'),
    row(ago(6), 'u-8', 'account', 'Registered a new account'),
    row(ago(15, 4), 'u-admin', 'account', 'Suspended account', 'u-6'),
    row(ago(17), 'u-admin', 'permission', 'Limited modules to Planner, Goals and Habits', 'u-7'),
    row(ago(18), 'u-7', 'account', 'Registered a new account'),
    row(ago(33), 'u-admin', 'account', 'Deactivated account', 'u-5'),
  ];
};
