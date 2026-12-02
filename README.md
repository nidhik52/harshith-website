# Harshith & Nidhi Wedding Portal

A responsive React + Vite wedding portal (guest information, ceremonies, Visual Memories gallery,
Royal Pangath, Sacred Rituals, games, live stream and an admin suite) backed by Firebase.

## Architecture

| Concern | Implementation |
| --- | --- |
| Hosting | Firebase Hosting (`firebase.json`, SPA rewrite). `render.yaml` still works as an alternative. |
| Sign-in | Firebase Authentication (e-mail/password). Guests use a username (mapped to `<username>@guests.harshith-nidhi-wedding.web.app`); admins use their e-mail. |
| Authorisation | Server-side Security Rules. Access requires a `members/{uid}` document (written by an admin, or by self-registration with the invitation code); admins are `role: "admin"` members or a verified e-mail listed in `ADMIN_EMAILS` at deploy time. Storage rules read the same membership from the sign-in token (custom claims, see below). |
| Data | Cloud Firestore (named database `database`, set by `VITE_FIRESTORE_DATABASE_ID` and `firebase.json`) with live listeners – every browser sees the same data. |
| Photos, videos, audio | Firebase Storage (`gallery/{photoId}/{file}`) + Firestore metadata; Google Drive / external links are also supported. Photos ≤ 50 MB, videos ≤ 3 GB, audio ≤ 500 MB. |
| Cloud Function | `syncMemberClaims` (`functions/index.js`, Node 22, region `asia-south1`) copies guest-list membership onto each user's sign-in token so Storage rules can check it. Needs the Blaze plan. |

### Firestore collections

| Collection | Contents | Read | Write |
| --- | --- | --- | --- |
| `site/details`, `site/teamBonuses`, `site/meta` | Wedding details, team bonus points, seeding info | members | admins |
| `events` | Ceremonies (ordered by `order`) | members | admins |
| `photos` | Gallery metadata (`source`: storage \| url \| drive \| drive-folder; `mediaType`: image \| video \| audio) | members | admins; guests add / remove their own (validated) |
| `gameRounds` | Games & quizzes | members | admins |
| `players` | Leaderboard; one doc per guest (`players/{uid}`) | members | admins; a guest may add one quiz result per round to their own doc (≤100 pts) |
| `members` | Profile + role per Auth uid | self / admins | admins |
| `memberSecrets` | Initial guest passwords (for sharing credentials) | admins | admins |
| `invitees`, `finances` | Guest list, budget | admins | admins |
| `rsvps` | Historical RSVP responses (feature removed, data preserved) | admins | create-only (migration) |
| `migrations` | Audit log of data migrations | admins | admins |

Royal Pangath dishes and Sacred Rituals are static design content shipped with the site (`src/data/mockData.js`, images in `public/`); they are not admin-editable.

## Spells: what they do and how to cast them

Every effect has one job, lasts ≤ 550 ms unless it is a deliberate show-piece (Lumos), and falls back to a
short cross-fade, or is hidden, when the device asks for **reduced motion**
(Windows: Settings → Accessibility → Visual effects → Animation effects off;
macOS/iOS: Accessibility → Motion → Reduce Motion; Android: Remove animations).

| Spell | What you see | How to cast it on the site | Code |
| --- | --- | --- | --- |
| **Lumos** | A stag patronus of glowing blue mist gathers out of smoke in the middle of the screen, dips its antlers, stands in the light and slowly dissolves into rising motes (it keeps moving smoothly while the light spreads); light spreads out of the button and the portal turns to cream-and-gold parchment | Click **✦ Lumos** in the top bar (any signed-in page). The choice is remembered on that device | `magic/Lumos.jsx` |
| **Nox** | The light shrinks back into the button and the night returns | Click **☾ Nox** (the same button while in light mode) | `magic/Lumos.jsx` |
| **Apparition** | The page twists into the centre and the new view snaps out | Admins: click **View Portal** / **Admin Suite** in the top bar | `magic/spells.js` → `apparate()` |
| **Floo Network** | Emerald flames with rising embers sweep up and part | Sign in – it plays as the portal appears | `magic/spells.js` → `flooWipe()` |
| **Portkey** | The card you click gives a small tug, then the window zooms out of the exact spot you clicked | Click any **Visual Memories** photo, any **Royal Pangath** dish or the banner, **Add photos**, or **Create / Edit game** (admin) | `magic/spells.js` → `portkeyTug()`, `usePortkey()` |
| **Aparecium** | Section headings and gold dividers soak in like ink on parchment; the section lifts in | Scroll down the portal – each section reveals itself once | `magic/SpellEffects.jsx`, `.spell-reveal` |
| **Alohomora** | The lock icon clicks a quarter turn and the story unfurls | Click **Read more** under *Our love story* (either story); **Read less** closes it | `sections/OurLoveStory.jsx`, `.alohomora-icon` |
| **Wingardium Leviosa** | The card lifts, casts a soft shadow and floats gently | Hover any card in Ceremonies, Visual Memories, Royal Pangath or Sacred Rituals (mouse/trackpad) | `.leviosa` |
| **Accio** | A golden “+points” token flies along a curve into your team’s score, which pulses | Fun & Joy → pick a game with questions → answer → **Submit Answers & Claim Points** (counts once per game) | `magic/spells.js` → `accio()` |
| **Reparo** | Rotated tiles snap together into a grid while a photo loads | Open the gallery on a slow connection (or any photo that has not loaded yet) | `PhotoGallery.jsx`, `.reparo-tiles` |
| **Evanesco** | The item dissolves upward and its space closes | Click **×** on a notification, or **Remove** on a photo you shared (admins: any photo) | `magic/spells.js` → `evanesco()`, `.toast-slot` |
| **Protego** | A shimmer sweeps the border with a soft bounce-back | Sign in with a wrong password, submit an empty login, use a wrong invitation code, or add an unsupported file | `magic/spells.js` → `castProtego()` |

Always-on magic:

* **Elder Wand cursor** – the mouse pointer becomes the wand, with a faint sparkle trail (desktop/trackpad only;
  phones and tablets keep their normal touch behaviour).
* **Golden Snitch** – every 25–45 seconds the Snitch darts across the screen, hovers, and zips away with a seeker
  on a broom in pursuit. It never blocks clicks and pauses while a window is open.
* **Muhurtham clock** – the painted mother-of-pearl clock (`public/muhurtham-clock.webp`). Its blue hands tick to
  the current time in India (IST), and the countdown to **13 December 2026, 12:21 PM IST** runs live along both
  curved bands of the dial (editable: Admin Suite → Edit Portal Sections → Ceremonies).

## Story narration

Each story has its own **Listen** button. Harshith’s story plays `public/our-love-story.mp3`; Nidhi’s plays
`public/nidhi-story.mp3`, read by an open-source neural voice (Kokoro, voice `af_heart`). To use a different
recording, replace that file with another MP3 of the same name. Starting one story pauses the other.

## Analytics and performance

With `VITE_FIREBASE_MEASUREMENT_ID` (the `G-…` ID from Firebase → Project settings → your web app) set, the live site
runs **Google Analytics** and **Firebase Performance Monitoring**. Both load in the background after the page is up,
and are off in tests and against the emulators (`src/services/telemetry.js`).

* **Performance** (Firebase console → Performance): page-load times, latency of Firestore, Storage and the Cloud
  Function requests, by device, browser and country.
* **Analytics** (Firebase console → Analytics → Dashboard / Events / Realtime): visitors, pages and devices, plus these
  events: `memory_upload` (media type, size), `media_play` (video/audio), `story_listen`, `gallery_category`,
  `quiz_submit`, `lumos`, `nox`.
* **Cost** is not in Analytics: Google Cloud console → Billing → Reports, and Firebase console → Usage and billing.

The login screen notes that the site uses Google Analytics.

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

## Tests and test report

All suites except `live-check` run against the **local Firebase emulators** – no traffic to, or cost on, the
live project. Emulator timings prove correctness under concurrency; they are not production latency numbers.

```bash
npm test               # unit & component tests
npm run test:rules     # Security Rules + service integration tests (emulators)
npm run test:e2e       # end-to-end browser test, incl. accessibility audit & offline test
npm run perf           # page speed / latency under phone throttling (production build)
npm run loadtest       # load, spike, registration rush, live fan-out, upload burst
npm run loadtest:soak  # 3-minute soak test
npm run live-check     # read-only smoke test of the LIVE site (run after every deploy)
```

### Report (latest run: 1 December 2026, code on `main` at merge `cb2bbd3`)

| Suite | What it covers | Result |
| --- | --- | --- |
| **Unit & component** (40) | Photo, video & audio validation and Drive links, safe file names, hashing, migration planning & import/export, usernames, countdown maths (IST), game validation, map-link clean-up, story Read more, horizontal rails, RSVP removal | **40 / 40 pass** |
| **Security Rules** (27) | Anonymous & outsider access denied; guests read shared content only; guests upload/delete only their own photos; one quiz result per round, ≤ 100 pts; admins manage everything; invalid photo metadata and storage paths rejected; uploads limited to photos ≤ 50 MB, videos ≤ 3 GB and audio ≤ 500 MB, and immutable; Storage trusts only membership claims; self-registration only with the right invitation code and never as admin; invitation code private | **27 / 27 pass** |
| **Service integration** (20) | Real upload with progress → download → duplicate refused → delete removes file and record; Drive links; admin creates guest logins without losing their session; membership claims (outsiders refused, guests cannot change others, revoking withdraws); guest player profile & quiz; revoked guests lose access; migration skips existing data, is idempotent, overwrites only on request | **20 / 20 pass** |
| **End-to-end browser** (38 steps, desktop + phone) | Sign-in screen hides accounts; Protego on bad sign-in; **Create account** button; admin bootstrap & content publishing; User Master; self-registration via invite link (wrong code rolled back); admin & guest photo uploads, guest video + audio uploads that play in the gallery, one box per category under All Memories (category heading, cover, count), duplicates, file-type limits, downloads, credits, removal; data after refresh; story Read more + Alohomora; a Listen button per story (one pauses the other); four horizontal rails; Explore intact; Muhurtham clock: IST hands ticking & live countdown bands; ceremonies heading; Floo; clean map links; Golden Snitch; Aparecium, Leviosa, Portkey; Lumos (stag patronus + light circle) → cream light mode → Nox; Elder Wand cursor; guests cannot write via the API; live game edits reach guests; Accio; admin deletes, guest sees it vanish; phone layout without arrows; reduced-motion fallbacks; **accessibility audit**; **offline resilience**; no console errors | **38 / 38 pass** |
| **Accessibility** (axe-core, WCAG 2 A/AA) | Login, portal (dark and light), Admin Suite | **0 violations** (13 found and fixed: dish cards, unlabelled admin fields, contrast) |
| **Offline** | Network drops mid-visit | Offline banner, portal stays usable, recovers |
| **Load** | 50 / 100 / 250 / 500 guests at once (sign-in, all content, 4 photos, a quiz) | **0 errors** at every level (5,500 backend requests at 500, in 6.6 s) |
| **Security under load** | Every visitor also tries to read the private guest list | Always refused |
| **Spike** | 500 connections to the website for 8 s | ~7,000–7,250 requests/s, 0 errors |
| **Registration rush** | 200 guests sign up at once, 1 in 10 with a wrong code | 0.7–1.1 s, 0 errors, **no wrong code accepted** |
| **Real-time fan-out** | Admin edits a game while 200 portals are open | **200 / 200** updated in ≈ 0.3 s |
| **Upload burst** | 50 guests get their membership claims from the Cloud Function, then upload 300 KB photos at once | **0 errors**. ≈ 17–19 s in total locally, almost all of it the Functions emulator working through 50 simultaneous calls (a single warm call takes ≈ 20 ms; on the live site calls run in parallel and the claims are set at sign-in, before anyone uploads) |
| **Soak** | 50 guests browsing continuously for 3 minutes (~71,600 requests) | **0 errors**, no latency drift (p95 ≈ 13–18 ms after warm-up) |
| **Speed – slow 4G phone** (4× CPU throttle) | Cold login screen, sign-in → portal | Login 2.8 s (LCP 2.5 s), portal 2.5 s, **layout shift 0** |
| **Speed – fast 4G / desktop** | Same | Login 0.7 s / 0.2 s, portal 1.1 s / 0.5 s |
| **Bundle size** | Production build | Main JS 335 KB gzip, CSS 21 KB gzip, admin code 24 KB gzip (admins only) |
| **Live check** (production, read-only) | Anonymous reads of 6 private paths, anonymous write, storage listing, email sign-in | All blocked / enabled as expected at the last run (the live site is not reachable from the build environment; run `npm run live-check` from Cloud Shell after each deploy) |

Notes from testing:

* The first soak run submitted a quiz on every page view and correctly hit the rules' 50-rounds-per-guest limit;
  the soak now models real guests (occasional quizzes).
* Google's PageSpeed Insights API was over its shared free quota from the build environment – run
  https://pagespeed.web.dev on the live URL for real-device scores.
* Full test plan and manual go-live checklist: [docs/PRELAUNCH_TESTING.md](docs/PRELAUNCH_TESTING.md).

## Deployment

Always deploy with `npm run deploy` (never a bare `firebase deploy`): it generates the Security Rules and the
function settings from `.env.local`, builds the site, then deploys everything together.

**First time** (e.g. in Google Cloud Shell):

1. `git clone` the repository into `~/wedding-deploy` and put the Firebase Web App values,
   `VITE_FIRESTORE_DATABASE_ID=database` and `ADMIN_EMAILS=<your admin e-mail>` in `.env.local` there.
2. `npx firebase login` (not needed in Cloud Shell when signed in to the project's Google account).
3. `npm ci && npm run deploy` – deploys the Cloud Function, Hosting, Firestore rules and Storage rules.

**Every update** after a pull request is merged:

```bash
cd ~/wedding-deploy && git pull && npm ci && npm run deploy
```

Wait for **✔ Deploy complete!** – the new site version is released at the very end, so an unanswered prompt
holds it back. On the first function deploy the CLI asks how many days to keep container images; answer `1`.
Then reload the site with **Ctrl+Shift+R**; tabs opened before the deploy keep the old version until reloaded.

### Automatic merge and deploy (GitHub Actions)

* **Deploy from the fork** (`.github/workflows/deploy-from-fork.yml`, runs only in `nidhik52/harshith-website`): every
  15 minutes it compares the commit the live site was built from (`/version.json`) with the latest commit on
  `rpdeeksh/harshith-website` → `main`, and if they differ it tests, builds and deploys that commit. This needs no
  settings on the main repository, so a contributor can set it up.
* **Deploy from the main repository** (`.github/workflows/deploy.yml`): deploys on every push to `main` – only once the
  repository owner has added the settings below; until then it is skipped.
* **Auto-merge** (`.github/workflows/auto-merge.yml`, main repository): `claude/…` pull requests are merged
  automatically once CI passes (only the tested commit). Needs the owner to set *Workflow permissions* to
  **Read and write**; until then pull requests are merged by hand.
* Both deploys sign in to Google **without a stored key** (Workload Identity Federation, `main` branches of the two
  repositories only).

One-time setup:

1. **Google Cloud Shell:** `cd ~/wedding-deploy && git pull && bash scripts/setup-github-deploy.sh` – prints
   `GCP_WIF_PROVIDER` and `GCP_DEPLOY_SA`.
2. **Your fork** `nidhik52/harshith-website`: click **Sync fork** on its `main` branch; Settings → Secrets and
   variables → Actions → add the **Variables** `GCP_WIF_PROVIDER`, `GCP_DEPLOY_SA`, `VITE_FIREBASE_API_KEY`,
   `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`,
   `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIRESTORE_DATABASE_ID` and the **Secret**
   `ADMIN_EMAILS` (values from `.env.local`); Actions tab → enable workflows; run **Deploy from fork** once.
3. **Owner of the main repository (optional):** the same variables and secret there, and Settings → Actions → General →
   *Workflow permissions* → **Read and write** (turns on auto-merge and the main-repository deploy).

Deploying by hand from Cloud Shell keeps working as before.

The project needs the **Blaze (pay-as-you-go)** plan for the Cloud Function (Cloud Storage already requires it).
Normal wedding traffic stays well inside the free monthly allowance; large videos are the main cost to watch
(Storage is billed per GB stored and downloaded beyond the free tier). The first deploy enables the required Google
Cloud APIs automatically; answer **Yes** if the CLI asks.

### Photos, videos and audio

Under **All Memories**, Visual Memories shows one box per category – Card, Childhood Memories, Pre Wedding,
the Mehendi event, Haldi, Phool Muddi, Marriage, the Reception event and Lovely Memories – headed by the category
(the Mehendi and Reception categories always use the event names from Admin Suite → Event Details, and follow a
rename), with its
newest photo as the cover (a video frame if it only has videos) and a count of photos, videos and recordings.
Every category always shows the artwork it was set up with (the default gallery content; for the Mehendi and
Reception categories, that ceremony's picture from the Ceremonies section), even if the stored copy was removed.
These defaults are read-only; photos people add appear alongside them. Clicking a box, or a category button, shows everything in
that category.

Everyone on the guest list can add memories: photos (JPEG, PNG, WebP, GIF, HEIC, AVIF) up to **50 MB**, videos (MP4,
MOV, WebM, 3GP, MKV) up to **3 GB** and audio (MP3, M4A, AAC, WAV, OGG, FLAC, Opus) up to **500 MB** each. Videos and
audio play inside the gallery. Large uploads are resumable and show progress; keep the page open until they finish.
To change the limits, edit `MEDIA_LIMITS` in `src/services/photoService.js` and the matching numbers in
`firebase/storage.rules.template` and `firebase/firestore.rules.template`.

### Photo-upload permissions (membership claims)

Cloud Storage rules cannot read the portal's named Firestore database, so the `syncMemberClaims` Cloud Function
(`functions/index.js`, region `asia-south1`) copies each person's guest-list membership onto their sign-in token as
`{ member: true, role }`. Storage rules trust only those claims: accounts that are not on the guest list cannot upload
or view gallery files, and admins added in the Admin Suite get admin rights. The site syncs the claims automatically
after sign-in; removing a guest withdraws them and signs that guest out within an hour.

### First administrator sign-in

Create the admin user in Firebase console → Authentication → Add user (same e-mail as `ADMIN_EMAILS`), then sign in on the site.
You will be asked to verify the e-mail address once; after that the admin profile is created automatically and the
default wedding content is published. Guest logins are created from **Admin Suite → User Master**.

### Migrating old browser data

The previous version stored everything in each browser's `localStorage`. Open **Admin Suite → Data & Migration** in the
browser that holds the old data (same website address), or export it there as JSON and import it elsewhere. Migration
never overwrites existing Firebase documents unless you tick *Overwrite*, can be re-run safely, verifies the result, and
only offers to remove the local copy after verification.
