# Load testing

`npm run loadtest` runs against the **local Firebase emulators** and a local copy of the built site, so it never
touches the live project or costs anything. Emulator timings show correctness under concurrency and the cost per
visit; they are slower than real Firebase and are not a production latency benchmark.

Options: `LOAD_LEVELS=50,100,250,500`, `LOAD_REGISTRATIONS=200`, `LOAD_LISTENERS=200`, `LOAD_UPLOADS=50`.

## Test cases

| # | Scenario | What it checks | Pass criteria |
| --- | --- | --- | --- |
| 1 | **Page-visit surge** at 50 / 100 / 250 / 500 concurrent guests: sign in, load details, events, photos, games, leaderboard, view 4 photos, submit one quiz answer | Auth, Firestore reads, Storage downloads, rule-validated writes under load | 0 errors; quiz writes stay fast |
| 2 | **Security under load**: every visitor also tries to read the private guest list | Rules still deny private data at peak | every attempt returns 403 |
| 3 | **Static site surge**: N concurrent connections hammering the built site for 8 s | Hosting / SPA delivery | 0 non-2xx, 0 errors |
| 4 | **Registration rush**: 200 guests self-register at the same moment, 1 in 10 with a wrong code | Auth sign-up + rule-checked member creation | 0 errors, no wrong-code account accepted |
| 5 | **Live broadcast**: 200 portals open with live listeners; admin edits a game | Real-time fan-out of admin changes | 200/200 receive the change |
| 6 | **Photo upload burst**: 50 guests upload 300 KB photos at once | Storage writes, upload rules, metadata writes | 0 errors |

Suggested manual checks on the live site (low volume, real devices):

| # | Scenario |
| --- | --- |
| 7 | 5–10 people on different phones/networks open the site at once and play the same quiz |
| 8 | Admin edits an event / game while guests have the page open – everyone sees it without refreshing |
| 9 | A guest on a slow 3G connection (Chrome DevTools throttling) opens the gallery and downloads a photo |
| 10 | Turn on Lumos / Nox repeatedly on an older Android phone – animation stays smooth |

## Latest results (emulators, this repository)

| Scenario | Result |
| --- | --- |
| 500 concurrent visits | 5,500 backend requests, 0 errors, ~188 documents read per visit |
| Static site, 500 connections | ~6,000 requests/s, 0 errors |
| Registration rush, 200 at once | 0.6 s total, 0 errors, 0 wrong codes accepted |
| Live broadcast, 200 listeners | 200/200 delivered in ≈0.4 s |
| Upload burst, 50 × 300 KB | 1.2 s total, 0 errors |

## Cost notes (Blaze plan)

* Each visit reads roughly (players + photos + events + games + 3) documents. The leaderboard (`players`) grows with
  guests, so 500 guests ≈ 550–600 reads per visit. 500 guests × 5 visits/day ≈ 1.5 M reads/day ≈ US$1/day at
  standard Firestore pricing (check the current rates for your region).
* Photo downloads are served from Storage; keep uploads reasonably sized (limit is 15 MB per photo).
