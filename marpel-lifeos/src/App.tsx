import { useEffect, useLayoutEffect, type ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { applyTheme } from '@/data/themes';
import { MODULE_LABEL } from '@/nav';
import type { ModuleId } from '@/types';
import { store, useMe, useStore } from '@/state/store';
import { canUseModule, isAdmin } from '@/services/access';
import { useRoute } from '@/state/ui';
import { Overlays } from '@/components/Overlays';
import { Shell } from '@/components/Shell';
import { Button, Empty, Page, Panel, Wordmark } from '@/components/ui';
import { Auth } from '@/modules/Auth';
import { Dashboard } from '@/modules/Dashboard';
import { Planner } from '@/modules/Planner';
import { GoalDetail, Goals } from '@/modules/Goals';
import { Habits } from '@/modules/Habits';
import { Health } from '@/modules/Health';
import { Reviews } from '@/modules/Reviews';
import { Vision } from '@/modules/Vision';
import { BusinessHome, BusinessProfile } from '@/modules/Business';
import { ProjectDetail, Projects } from '@/modules/Projects';
import { Finance } from '@/modules/Finance';
import { Library } from '@/modules/Library';
import { Wishlist } from '@/modules/Wishlist';
import { Workouts } from '@/modules/Workouts';
import { Vault } from '@/modules/Vault';
import { Coach } from '@/modules/Coach';
import { Notifications, Preferences, Profile, Subscription } from '@/modules/Account';
import { AdminActivity, AdminHome, AdminPlatform, AdminUsers } from '@/modules/Admin';

interface Route { module?: ModuleId; admin?: boolean; view: (id: string) => ReactNode }
const ROUTES: Record<string, Route> = {
  dashboard: { module: 'dashboard', view: () => <Dashboard /> },
  planner: { module: 'planner', view: () => <Planner /> },
  goals: { module: 'goals', view: () => <Goals /> },
  goal: { module: 'goals', view: (id) => <GoalDetail id={id} /> },
  habits: { module: 'habits', view: () => <Habits /> },
  health: { module: 'health', view: () => <Health /> },
  workouts: { module: 'health', view: (id) => <Workouts section={id} /> },
  reviews: { module: 'reviews', view: () => <Reviews /> },
  vision: { module: 'vision', view: () => <Vision /> },
  business: { module: 'business', view: () => <BusinessHome /> },
  'business-profile': { module: 'business', view: (id) => <BusinessProfile id={id} /> },
  projects: { module: 'projects', view: () => <Projects /> },
  project: { module: 'projects', view: (id) => <ProjectDetail id={id} /> },
  finance: { module: 'finance', view: (id) => <Finance section={id} /> },
  vault: { module: 'vault', view: () => <Vault /> },
  library: { module: 'vault', view: (id) => <Library id={id} /> },
  wishlist: { module: 'vault', view: () => <Wishlist /> },
  coach: { module: 'coach', view: () => <Coach /> },
  notifications: { view: () => <Notifications /> },
  profile: { view: () => <Profile /> },
  preferences: { view: () => <Preferences /> },
  subscription: { view: () => <Subscription /> },
  admin: { admin: true, view: () => <AdminHome /> },
  users: { admin: true, view: () => <AdminUsers /> },
  activity: { admin: true, view: () => <AdminActivity /> },
  platform: { admin: true, view: () => <AdminPlatform /> },
};

const Denied = ({ body }: { body: string }) => <Page title="No access"><Panel><Empty icon={Lock} title="You cannot open this page" body={body} action={<a href="#dashboard" className="btn btn-line">Go to dashboard</a>} /></Panel></Page>;

const Starting = ({ offline }: { offline: boolean }) => (
  <div className="grid min-h-full place-items-center p-6 text-center"><div role="status"><div className="flex justify-center"><Wordmark size={42} /></div>
    {offline ? <><p className="mt-6 text-soft">Cannot reach LifeOS right now. Check your connection.</p><Button kind="gold" className="mt-4" onClick={() => store().retry()}>Try again</Button></> : <p className="mt-6 text-soft">Opening LifeOS…</p>}</div></div>
);

export const App = () => {
  const me = useMe(), ready = useStore((s) => !!s.ws);
  const theme = useStore((s) => s.ws?.theme);
  useLayoutEffect(() => applyTheme(theme), [theme]);
  const { page, id } = useRoute();
  const signedIn = me && ready, boot = useStore((s) => s.boot);
  const key = ROUTES[page] ? page : 'dashboard', r = ROUTES[key];
  useEffect(() => { document.title = signedIn && key !== 'dashboard' ? `${key[0].toUpperCase()}${key.slice(1).replace('-', ' ')} | MARPEL LIFEOS` : 'MARPEL LIFEOS'; }, [key, signedIn]);
  return (
    <>
      {boot !== 'ready' && !signedIn ? <Starting offline={boot === 'offline'} /> : !signedIn ? <Auth /> : (
        <Shell>
          {r.admin && !isAdmin(me) ? <Denied body="Only a Super Admin can manage the platform." />
            : r.module && !canUseModule(me, r.module) ? <Denied body={`${MODULE_LABEL[r.module]} is not part of your access. Ask the administrator to enable it.`} />
            : r.view(id)}
        </Shell>
      )}
      <Overlays />
    </>
  );
};
