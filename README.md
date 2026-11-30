# Harshith & Nidhi Wedding Portal

A responsive React + Vite wedding portal (guest information, ceremonies, Visual Memories gallery,
Royal Pangath, Sacred Rituals, games, live stream and an admin suite) backed by Firebase.

## Architecture

| Concern | Implementation |
| --- | --- |
| Hosting | Firebase Hosting (`firebase.json`, SPA rewrite). `render.yaml` still works as an alternative. |
| Sign-in | Firebase Authentication (e-mail/password). Guests use a username (mapped to `<username>@guests.harshith-nidhi-wedding.web.app`); admins use their e-mail. |
| Authorisation | Server-side Security Rules. Access requires a `members/{uid}` document written by an admin; admins are `role: "admin"` members or a verified e-mail listed in `ADMIN_EMAILS` at deploy time. |
| Data | Cloud Firestore (named database `database`, set by `VITE_FIRESTORE_DATABASE_ID` and `firebase.json`) with live listeners – every browser sees the same data. |
| Photos | Firebase Storage (`gallery/{photoId}/{file}`) + Firestore metadata; Google Drive / external links are also supported. |

### Firestore collections

| Collection | Contents | Read | Write |
| --- | --- | --- | --- |
| `site/details`, `site/teamBonuses`, `site/meta` | Wedding details, team bonus points, seeding info | members | admins |
| `events` | Ceremonies (ordered by `order`) | members | admins |
| `photos` | Gallery metadata (`source`: storage \| url \| drive \| drive-folder) | members | admins (validated) |
| `gameRounds` | Games & quizzes | members | admins |
| `players` | Leaderboard; one doc per guest (`players/{uid}`) | members | admins; a guest may add one quiz result per round to their own doc (≤100 pts) |
| `members` | Profile + role per Auth uid | self / admins | admins |
| `memberSecrets` | Initial guest passwords (for sharing credentials) | admins | admins |
| `invitees`, `finances` | Guest list, budget | admins | admins |
| `rsvps` | Historical RSVP responses (feature removed, data preserved) | admins | create-only (migration) |
| `migrations` | Audit log of data migrations | admins | admins |

Royal Pangath dishes and Sacred Rituals are static design content shipped with the site (`src/data/mockData.js`, images in `public/`); they are not admin-editable.

## Motion design (spells → interactions)

One signature spell per interaction type (`src/components/magic/`, styles in `src/index.css`):

| Interaction | Spell | Motion |
| --- | --- | --- |
| Admin ⇄ portal view switch | Apparition | View Transitions API: old view twists into the centre, new view snaps out |
| Portal appearing after sign-in | Floo Network | Emerald flame wipe with rising embers that parts upward |
| Opening photo / dish / upload / game overlays | Portkey | Brief tug on the clicked card, panel zooms out of the click point |
| Dark ⇄ light mode | Lumos / Nox | Lumos button: a stag patronus gallops across the screen, then light spreads from the button (clip-path circle); Nox draws it back in |
| Section reveals on scroll | Aparecium | Heading and divider soak in through an organic ink-bleed mask |
| "Read more" accordions | Alohomora | The lock icon clicks a quarter turn, then the story unfurls |
| Dismissing toasts, deleting photos | Evanesco | Upward blur-dissolve while the slot collapses |
| Card hover | Wingardium Leviosa | Lift, soft shadow and a slow float |
| Quiz points | Accio | The "+points" token flies along a curve into the team score, which pulses |
| Gallery photos loading | Reparo | Rotated tiles snap into a grid until the photo arrives |
| Failed sign-in, invalid input | Protego | Shimmer sweeps the border with a soft bounce-back |

Also: the Elder Wand cursor (fine pointers only), the Golden Snitch chased by a seeker on a broom every 25–45 s,
and the enchanted brass Muhurtham clock. Everything falls back to short cross-fades (or is hidden) under
`prefers-reduced-motion`.

## Guest accounts

* **Self-registration:** Admin Suite → User Master → *Guest self-registration*. Open registration, set an invitation
  code and share the invitation link (`/?invite=CODE`). Guests choose their own username and password; their profile
  (name, phone, side, username) is stored in Firestore `members`. Security Rules only accept registrations while
  registration is open and the code matches.
* **Admin-created logins** (User Master → Create User Account, or *Auto-generate* from the guest list) still work.

## Local development

```bash
cp .env.example .env.local   # fill in the Firebase Web App values
npm install
npm run dev
```

Against the emulators instead of the real project (requires Java 21):

```bash
npm run emulators            # terminal 1
npm run dev:emulators        # terminal 2 (VITE_USE_FIREBASE_EMULATORS=true)
```

## Tests

```bash
npm test             # unit + component tests (jsdom)
npm run test:rules   # Security Rules + service integration tests on the emulators
npm run test:e2e     # Playwright end-to-end (emulators + dev server)
npm run perf         # page speed / latency under phone throttling
npm run loadtest     # load, spike, registration rush, live fan-out, upload burst
npm run loadtest:soak  # 3-minute soak test
npm run live-check   # read-only smoke test of the live site (after deploying)
# full plan and latest results: docs/PRELAUNCH_TESTING.md
```

## Deployment

1. Put the Firebase Web App values, `VITE_FIRESTORE_DATABASE_ID=database` and `ADMIN_EMAILS=<your admin e-mail>` in `.env.local`.
2. `npx firebase login`
3. `npm run deploy` – generates the Security Rules (with your admin e-mail), builds, and deploys Hosting, Firestore rules and Storage rules.

Alternatively run the **Deploy to Firebase** GitHub Action (see `.github/workflows/deploy.yml` for the required secrets/variables).

### First administrator sign-in

Create the admin user in Firebase console → Authentication → Add user (same e-mail as `ADMIN_EMAILS`), then sign in on the site.
You will be asked to verify the e-mail address once; after that the admin profile is created automatically and the
default wedding content is published. Guest logins are created from **Admin Suite → User Master**.

### Migrating old browser data

The previous version stored everything in each browser's `localStorage`. Open **Admin Suite → Data & Migration** in the
browser that holds the old data (same website address), or export it there as JSON and import it elsewhere. Migration
never overwrites existing Firebase documents unless you tick *Overwrite*, can be re-run safely, verifies the result, and
only offers to remove the local copy after verification.
