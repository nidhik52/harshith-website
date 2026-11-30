# Pre-launch test plan

Everything below except the live check runs against the **local Firebase emulators**
(no traffic to, or cost on, the real project). Emulator timings prove correctness under
concurrency; they are not production latency numbers.

| Command | Type of test |
| --- | --- |
| `npm test` | Unit & component tests (jsdom) |
| `npm run test:rules` | Security Rules + service integration tests |
| `npm run test:e2e` | End-to-end browser test incl. accessibility audit and offline test |
| `npm run perf` | Page-speed / latency under phone network + CPU throttling (production build) |
| `npm run loadtest` | Load, spike, registration rush, live fan-out, upload burst |
| `npm run loadtest:soak` | Soak: steady load for 3 minutes, watching for drift and errors |
| `npm run live-check` | Read-only smoke test of the **live** site (run after every deploy) |

## Test cases

| # | Type | Scenario | Pass criteria |
| --- | --- | --- | --- |
| 1 | Load | 50 / 100 / 250 / 500 guests open the portal at once (sign-in, all content, 4 photos, one quiz) | 0 errors |
| 2 | Security under load | Every visitor also tries to read the private guest list | always refused (403) |
| 3 | Spike / hosting | 500 connections hammer the built site for 8 s | 0 non-2xx / errors |
| 4 | Registration rush | 200 guests self-register at the same moment, 1 in 10 with a wrong code | 0 errors, no wrong code accepted |
| 5 | Real-time fan-out | 200 open portals; admin edits a game | 200/200 see it |
| 6 | Upload burst | 50 guests upload 300 KB photos at once | 0 errors |
| 7 | Soak | 50 guests browse continuously for 3 minutes | 0 errors, no latency drift |
| 8 | Latency (slow 4G phone) | Cold load of the login screen; sign-in → portal | LCP < 4 s, no layout shift |
| 9 | Latency (fast 4G / desktop) | Same | reported for comparison |
| 10 | Bundle budget | JS/CSS sizes after gzip | reported |
| 11 | Accessibility | axe-core WCAG 2 A/AA on login, portal (dark + light), admin | no critical issues |
| 12 | Offline | Network drops while browsing | offline banner, portal stays usable, recovers |
| 13 | Functional E2E | Sign-in, registration, uploads, downloads, games, Lumos, clock, snitch, maps … | all steps pass |
| 14 | Live smoke | Hosting, deep links, headers, caching, latency percentiles, anonymous access blocked | all checks pass |

## Latest results

| Test | Result |
| --- | --- |
| Load 50 → 500 concurrent | 0 errors at every level (5,500 backend requests at 500) |
| Spike, 500 connections | ~6,000 requests/s, 0 errors |
| Registration rush (200) | ~0.6–0.8 s total, 0 errors, 0 wrong codes accepted |
| Live fan-out (200 portals) | 200/200 delivered, ≈0.4 s |
| Upload burst (50 × 300 KB) | ≈1.2–1.6 s total, 0 errors |
| Soak (50 guests × 3 min) | ~67,000 requests, 0 errors, p95 stable at ~70–110 ms after warm-up |
| Slow 4G phone | login screen 2.7 s, LCP 2.4 s, sign-in → portal 2.6 s, CLS 0 |
| Fast 4G phone | login 0.7 s, sign-in → portal 1.1 s, CLS 0 |
| Desktop | login 0.3 s, sign-in → portal 0.7 s, CLS 0 |
| Bundles | main JS 331 KB gzip, CSS 21 KB gzip, admin JS 24 KB gzip (loaded by admins only) |
| Accessibility | 0 violations on all four views after fixes |
| Live check (security part, run from CI sandbox) | all anonymous reads/writes on the live project refused; email sign-in enabled |

## Manual checks before go-live

1. Run `npm run live-check` in Cloud Shell after deploying (hosting, latency, headers).
2. Open https://pagespeed.web.dev with the live URL (mobile + desktop) for real-device scores.
3. 5–10 people on different phones/networks: register with the invitation link, play a quiz, upload a photo.
4. Admin edits an event while guests are on the page – they see it without refreshing.
5. Try Lumos/Nox on an older Android phone and an iPhone (Safari) – animation stays smooth.

## Notes

* The security rules limit a guest to 50 quiz rounds; the soak test models real guests (occasional quizzes)
  accordingly. A first soak run that submitted a quiz on every page view correctly hit that limit.
* Cost: each visit reads roughly (players + photos + events + games) documents; ~500 guests × 5 visits/day ≈
  1.5 M reads/day ≈ US$1/day at standard Firestore pricing.
