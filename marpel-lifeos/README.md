# MARPEL LIFEOS

Personal Life & Business Operating System. "Plan Your Life. Manage Your Business. Build Your Future."

The app builds in two ways from the same screens. **Prototype** (the default): sign-in is simulated and all data stays in one browser. **Cloud**: real sign-in and a real database, tested against a local server, with a hosted copy for the owner to try. It is a standalone app and does not share code, data or a build with the Pellas Command Center in the parent folder.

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
| `npm test` | Runs the logic tests (accounts, privacy, recurrence, finance, streaks, sync) |

## Cloud version

Needs Docker. Everything runs on your own computer and costs nothing.

```bash
npm run db:start     # local Supabase: database, sign-in, test mailbox
npm run dev:cloud    # http://localhost:5173, connected to it (settings in .env.cloud)
npm run test:cloud   # privacy and account tests against the local server
npm run db:stop
```

Emails do not leave the computer. Read the sign-up and reset codes at http://127.0.0.1:54324. Right after `db:start`, wait about ten seconds: until then emails use a default text without the code.

Register an account, then make it the first Super Admin in the database: `select private.make_admin('you@example.com');`

| Where | What |
|---|---|
| `supabase/migrations/` | Tables, access rules, and every function that may change data |
| `supabase/config.jsonc`, `supabase/templates/` | Sign-in rules and the emails with codes |
| `supabase/functions/accounts/` | Creates accounts and temporary passwords for a Super Admin. The only code that uses the secret key, which stays on the server |
| `src/cloud/sync.ts` | Saves changed records, reads newer ones, merges two devices |
| `src/cloud/start.ts` | Replaces the prototype's sign-in and admin actions with server calls |
| `tests/sync.test.ts`, `tests/cloud/` | Sync tests; attempts to read or change someone else's data |

What holds, enforced in the database and not only in the app:

- People read and write only their own records. A Super Admin is not an exception, and gets counts only from people who switch sharing on.
- There is no direct write access to any table. Roles and status change only through admin functions, and one active admin always remains.
- A suspended account loses access at once. Deleting an account removes its records and its name from the activity log.
- The person who proves an email address sets the password, even if someone else registered that address first.
- An account made by a Super Admin, or whose password they reset, opens nothing until its owner chooses a new password. A reset signs the person out, is written in the activity log, and its date shows in their profile.

### Accounts made by the administrator

Users, Create user: LifeOS shows a temporary password once, to send to the person. The person signs in with a username (stored as `name@user.invalid`, which can never receive mail) and that password, and must then choose their own. If it is lost or a password is forgotten, open the person and choose Reset password. To stop everyone else from registering, switch off "Allow new registrations" in Platform settings.

What to know:

- **A reset gives the administrator a way in.** Until the person signs in and changes it, whoever has the temporary password can take over the account. That is why it is logged and shown to them.
- **Whoever holds the hosting account can read the database.** Records are protected from users and app admins, not encrypted against the project owner. The privacy policy has to say so.
- **Module access hides screens.** It does not yet block a subscriber from storing their own records of that kind through the API. Enforce it on the server before modules are sold separately.
- **Offline.** Changes made while disconnected are kept while the page stays open, and are lost if it is closed first. LifeOS warns about it.
- **Two devices.** Different fields of one record are merged. For the same field, or a list inside a record such as milestones, the later save wins.
- **Changes from another device** arrive within 30 seconds, or when the app is opened again.

Before hosting it: create a separate Supabase organization, apply the migrations, deploy the `accounts` function, copy the sign-in settings and both email templates (they must show the code), set up an email sender, set rate limits, and add two-step sign-in for admins.

### Hosted test copy

Supabase project `marpel-lifeos` (free plan, Singapore) and Vercel project `marpel-lifeos` (free plan, root directory `marpel-lifeos`, settings in its environment variables). For the owner's own testing, not for customers: free Vercel is for non-commercial use, and free Supabase stops after about a week without use and keeps no downloadable backups.

- `VITE_EMAIL_LINKS=1`: free Supabase projects cannot change the email text, so emails carry a link instead of a code. Remove it once the project has its own email sender and the two templates.
- The built-in sender writes only to members of the Supabase organization, a few emails per hour. So registration is switched off and the administrator creates the accounts.
- In Supabase, Authentication, URL Configuration, the Site URL must be the address of the site, or the links open the wrong page.
- `vercel.json` allows connections only to this Supabase project. Change it there when the project changes.

## Demo accounts (prototype)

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
8. **Finance.** Record income, an expense and a debt payment. Charts, budgets and net worth follow. In Bills, add a monthly bill and mark it paid; in Shopping, add an order. Paid ones appear in Transactions by themselves; orders to pay or refunded do not count.
   **Library** (under Mind, part of Knowledge vault access). Continue a book, save a page, move it between shelves, add one with a picture. Covers are shrunk on the device before saving.
   **Workouts** (under Life, part of Health access). Plan the week, tick a day, log a workout with sets, add a goal, a weight and checklist ticks. Workouts and Health's exercise log are the same records. There is no timer.
   **Wishlist** (under Life, part of Knowledge vault access). Add an item with a picture or a picture address, update its savings, tap Bought It!, then undo it. Totals are kept per currency, because there are no exchange rates. A purchase in the currency Finance uses is recorded there as one Shopping expense, which follows later edits, undo and deletion.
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
    cloud/                   Server connection and sync (cloud build only)
    lib/                     Dates, tasks, metrics, finance, notifications
    data/                    Options and sample records
    future/                  Types reserved for subscriptions (inactive)
  supabase/                  Database, access rules, sign-in settings, email templates
  tests/                     Logic, sync and server tests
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

1. **Foundation. Built and tested locally.** Database, email verification, customer isolation, audit log, device sync, prototype backups can be restored into an account.
2. **Hosting.** Hosted database and site, web address, email sender, automated backups with a restore test, two-step sign-in for admins.
3. **Data.** File storage.
4. **Mobile.** Service worker, offline use, push notifications.
5. **AI coach.** Implement `CoachProvider` in `services/coach` on a server endpoint, with user consent and usage limits.
6. **Subscriptions.** Build on `future/subscription.ts` with a payment gateway and hosted billing portal.
7. **Launch.** Security review, privacy policy and terms, monitoring, accessibility and device testing.
