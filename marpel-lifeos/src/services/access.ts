import type { ModuleId, User } from '@/types';

export class AccessError extends Error {}

/** Role and permission rules in one place. In production these same checks must run on the server. */
export const canUseModule = (u: User, m: ModuleId) =>
  u.status === 'active' && (u.role === 'admin' || m === 'dashboard' || u.modules.includes(m));

export const isAdmin = (u: User | null | undefined): u is User => !!u && u.role === 'admin' && u.status === 'active';

export function requireAdmin(u: User | null | undefined): asserts u is User {
  if (!isAdmin(u)) throw new AccessError('Only a Super Admin can do this.');
}

/** Private records open for their owner only. Being an admin does not grant an exception. */
export function requireOwner(actor: User | null | undefined, ownerId: string): asserts actor is User {
  if (!actor || actor.id !== ownerId) throw new AccessError('These records belong to another account.');
}
