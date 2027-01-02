import {
  BookOpen, Briefcase, Dumbbell, Heart, LibraryBig, CalendarDays, CheckCircle2, CreditCard, Gauge, HeartPulse, LayoutDashboard, Bell, MessageSquareText,
  Milestone, NotebookPen, ScrollText, Settings2, SlidersHorizontal, Target, UserRound, Users, Wallet, Workflow, type LucideIcon,
} from 'lucide-react';
import type { ModuleId } from '@/types';

export interface NavItem { id: string; label: string; icon: LucideIcon; module?: ModuleId; admin?: boolean; soon?: boolean }
export interface NavGroup { label: string; items: NavItem[] }

export const NAV: NavGroup[] = [
  { label: 'Platform', items: [
    { id: 'admin', label: 'Admin overview', icon: Gauge, admin: true },
    { id: 'users', label: 'Users', icon: Users, admin: true },
    { id: 'activity', label: 'Activity log', icon: ScrollText, admin: true },
    { id: 'platform', label: 'Platform settings', icon: SlidersHorizontal, admin: true },
  ] },
  { label: 'Life', items: [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, module: 'dashboard' },
    { id: 'planner', label: 'Planner', icon: CalendarDays, module: 'planner' },
    { id: 'goals', label: 'Goals', icon: Target, module: 'goals' },
    { id: 'habits', label: 'Habits', icon: CheckCircle2, module: 'habits' },
    // Shares Health's access and its exercise log. Health stays last, because the last item names the access.
    { id: 'workouts', label: 'Workouts', icon: Dumbbell, module: 'health' },
    { id: 'health', label: 'Health', icon: HeartPulse, module: 'health' },
    { id: 'reviews', label: 'Reviews', icon: NotebookPen, module: 'reviews' },
    { id: 'vision', label: 'Future vision', icon: Milestone, module: 'vision' },
    // Part of the vault's access, like the Library.
    { id: 'wishlist', label: 'Wishlist', icon: Heart, module: 'vault' },
  ] },
  { label: 'Business', items: [
    { id: 'business', label: 'Command center', icon: Briefcase, module: 'business' },
    { id: 'projects', label: 'Projects', icon: Workflow, module: 'projects' },
    { id: 'finance', label: 'Finance', icon: Wallet, module: 'finance' },
  ] },
  { label: 'Mind', items: [
    // Part of the vault's access, so everyone who has the vault has the Library.
    { id: 'library', label: 'Library', icon: LibraryBig, module: 'vault' },
    { id: 'vault', label: 'Knowledge vault', icon: BookOpen, module: 'vault' },
    { id: 'coach', label: 'Life coach', icon: MessageSquareText, module: 'coach' },
  ] },
  { label: 'Account', items: [
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'profile', label: 'Profile', icon: UserRound },
    { id: 'preferences', label: 'Preferences', icon: Settings2 },
    { id: 'subscription', label: 'Subscription', icon: CreditCard, soon: true },
  ] },
];
export const NAV_ITEMS = NAV.flatMap((g) => g.items);
export const MODULE_LABEL = Object.fromEntries(NAV_ITEMS.filter((i) => i.module).map((i) => [i.module!, i.label])) as Record<ModuleId, string>;
