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

One signature spell per interaction type (`src/components/magic/spells.js`, styles in `src/index.css`):

| Interaction | Spell | Motion |
| --- | --- | --- |
| Admin ⇄ portal view switch, sign-in arrival | Apparition | View Transitions API: old view twists into the centre (220 ms), new view snaps out (300 ms) |
| Section reveals on scroll | Aparecium | Heading + divider soak in through an organic ink-bleed mask; content lifts in |
| Opening photo / dish / upload overlays | Portkey | Brief tug on the clicked card, panel zooms out of the click point |
| Card hover (events, memories, pangath, rituals) | Wingardium Leviosa | Lift + soft shadow, slow float loop |
| Dismissing toasts, deleting photos | Evanesco | Upward blur-dissolve, slot collapses |
| Failed sign-in, invalid uploads | Protego | Shimmer sweeps the border with a soft bounce-back |

Durations stay ≤ 550 ms (micro-interactions ≤ 250 ms), mostly transform/opacity/clip-path/mask, and every spell
downgrades to a short cross-fade under `prefers-reduced-motion`. The Elder Wand cursor is CSS-based (fine pointers only).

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
npm run loadtest     # isolated load test (emulators + vite preview), 10/25/50/100 users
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
