# MARPEL LIFEOS (prototype)

Personal Life & Business Operating System. "Plan Your Life. Manage Your Business. Build Your Future."

This is an interactive prototype for review. It is **not** production software: sign-in is simulated and all data stays in one browser. It is a standalone app and does not share code, data or a build with the Pellas Command Center in the parent folder.

## Run it

Needs Node.js 20 or newer.

```bash
cd marpel-lifeos
npm install
npm run dev        # http://localhost:5173
```

`npm run dev` also prints a network address. Open that on an iPhone, iPad or Android device on the same Wi-Fi.

| Command | What it does |
|---|---|
| `npm run build` | Type-checks and builds a static site into `dist/` |
| `npm run preview` | Serves the build locally |
| `npm test` | Runs the logic tests (accounts, privacy, recurrence, finance, streaks) |

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Super Admin | `admin@marpel.demo` | `Admin@2026` |
| Subscriber | `user@marpel.demo` | `User@2026` |

The sign-in page has a button for each. Sample users in the admin list also use `User@2026`; try `grace@example.com` (suspended), `paolo@example.com` (inactive) or `daniel@example.com` (four modules only).

## Themes

Preferences offers four: Black & Gold (default), Rose Gold, Blush and Lavender. The choice belongs to one account and is saved with its workspace. Colours live in `src/themes.css`; the list is in `src/data/themes.ts`.

## Test it

1. **Accounts.** Sign in with a wrong password, then as each role. Register a new account. Use "Forgot password?"; the code appears on screen.
2. **Privacy.** Add a note as the subscriber, sign out, and sign in as admin. The note is not there. Under Users, open a person: the admin sees account details, not records. Counts show only if that user switched on sharing in Profile.
3. **Permissions.** As admin, open Users, choose a subscriber, then Module access, and remove Finance. Sign in as them: Finance is gone from the menu and its address is blocked.
4. **Dashboard.** Press Customize to move, resize, add or remove widgets. Refresh; the layout stays.
5. **Goals and habits.** Add a goal with milestones, move its progress, mark it complete, find it under Completed. Tick habits in the Today, Week and Month views.
6. **Planner.** Add a daily repeating task and complete it; the next one is created. Drag blocks in Day and Week.
7. **Business and projects.** Add a business, a project and an expense. Drag cards on the board, or use the menu on each card. Check List, Calendar and Timeline.
8. **Finance.** Record income, an expense and a debt payment. Charts, budgets and net worth follow.
9. **Vault, reviews, coach.** Search notes with Ctrl+K. Save a weekly and a monthly review. Ask the coach a suggested question and use its buttons.
10. **Start over.** Admin, Platform settings, Reset demo.

## Folder structure

```
marpel-lifeos/
  index.html, public/        Page shell, web app manifest, icons
  src/
    App.tsx, nav.ts          Routes with access checks; navigation
    types.ts                 Domain model
    modules/                 One file per screen, plus editors.ts (every form)
    components/              Shell, UI kit, dialogs, charts, calendar, day dial
    state/                   store.ts (accounts and records), ui.ts (dialogs, routing)
    services/                storage, auth, access rules, coach/ (simulated)
    lib/                     Dates, tasks, metrics, finance, notifications
    data/                    Options and sample records
    future/                  Types reserved for subscriptions (inactive)
  tests/                     Logic tests
```

## Limits of the prototype

- **No real security.** Accounts, roles and the admin privacy boundary are enforced by code in the browser. Anyone with developer tools on that device can read or change everything. Do not enter real passwords or sensitive records.
- **One browser, one device.** Nothing syncs. An account made on a PC does not exist on a phone, and admins see only accounts from the same browser. Clearing site data erases everything. Preferences has a manual backup and restore.
- **The coach is simulated.** It follows fixed rules over your records. No AI service is connected.
- **Notifications appear only inside the open app.** No email or push.
- **Documents are entries, not uploads.** The app stores a name and location.
- **Changing currency changes the symbol only.**
- **Installable, not offline.** The manifest and icons are ready, but there is no service worker. Installing needs a hosted HTTPS address.
- **Subscriptions are switched off.** The page describes planned features and collects nothing.

## Roadmap to production (after approval)

1. **Foundation.** Cloud database (PostgreSQL), server API, hosted environments, automated backups.
2. **Accounts.** Managed authentication, email verification, secure sessions, two-step sign-in for admins. Permissions and customer isolation enforced on the server and in the database (row-level security), with an audit log.
3. **Data.** Replace `services/storage.ts` with the API, import prototype backups, add file storage and device sync.
4. **Mobile.** Service worker, offline use, push notifications.
5. **AI coach.** Implement `CoachProvider` in `services/coach` on a server endpoint, with user consent and usage limits.
6. **Subscriptions.** Build on `future/subscription.ts` with a payment gateway and hosted billing portal.
7. **Launch.** Security review, privacy policy and terms, monitoring, accessibility and device testing.
