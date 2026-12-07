# Encorely

**Plan the night. Feel the music.**

Encorely is a personalized concert-day planning companion for Malaysian concertgoers, built especially with first-time attendees in mind. It turns scattered concert details — gate times, transport, merch queues, budgets — into one personalized, adaptable plan. Its differentiating feature, **I'm Running Late**, recalculates the whole schedule when you report a delay: essentials are preserved, minimum durations respected, and every adjustment explained.

> Encorely provides estimates only and does not guarantee arrival, entry, or admission. Always verify official organizer restrictions.

## Problem statement

Concertgoers — especially first-time attendees — struggle to organize event timings, transportation, merchandise shopping, expenses, and essential preparations because the information is scattered across social media, ticketing platforms, messaging apps, and personal notes. Unexpected delays can cause attendees to miss important activities or arrive late, and a static itinerary cannot help once the day starts going wrong.

## Target users

- **Primary:** first-time Malaysian concertgoers who are unsure how early to leave, what to prepare, and how much to budget.
- **Secondary:** seasoned attendees who want one place to plan the night and re-plan it quickly when delayed.

No sign-up, no personal data, no installs — a plan is saved privately in the browser.

## Proposed solution

Encorely turns user-provided event details, preferences, and budget into a personalized concert-day plan: a backward-scheduled smart timeline with a recommended departure time, a preparation checklist personalized to the venue/ticket/transport, a budget planner with paid/unpaid tracking, and a shareable plain-text itinerary.

## Unique selling point

Encorely is not a static itinerary. The **I'm Running Late** feature recalculates the entire concert-day schedule when the user reports a delay — preserving essential activities, respecting minimum durations and user preferences, and explaining every adjustment — instead of showing a broken fixed plan. A confirmed delay can be removed later with one click ("Restore original schedule"), and repeated delay entries never compound.

## Feature overview

- **Landing page** — Start Planning (7-step wizard) and Try Sample Concert (fictional, clearly labelled).
- **Concert onboarding wizard** — event details, timings, plain-language arrival targets, transport, activities (essential / nice-to-have with shorten / skip / star flags), budget, review.
- **Smart Timeline** — backward-scheduled chronological itinerary with the five-stage entry pipeline (arrival → entry queue → admission → settled inside → concert start), fixed organizer anchors (gate opening, showtime) locked, inline duration editing, and an Adjust Assumptions panel.
- **I'm Running Late** — delay preview with original-vs-revised side-by-side diff and plain-language reasons (Shortened / Skipped / Rescheduled / Unchanged), infeasibility warnings with a best-possible plan, confirm-or-reject semantics, idempotent persistence, and Restore original schedule.
- **Budget planner** — expense categories, paid vs still-needed split, remaining balance, overspend warnings, RM 0 accepted, 2-decimal integer-sen accuracy.
- **Preparation checklist** — personalized suggestions (venue / ticket / transport / activities), completion progress, custom items with selectable categories, permanent deletion of suggestions, and a persistent organizer-restriction reminder.
- **Concert dashboard** — ticket-style concert card, live countdown, recommended departure, next planned activity, checklist and budget widgets, prominent Running Late CTA.
- **Sharing** — plain-text itinerary (works in dark-mode chats), native share sheet where available, clipboard copy with feedback, and a manual copy fallback.

## Usage instructions

1. Open the [live site](https://a213601-ukm.github.io/encorely/) (or run it locally, below).
2. Click **Start Planning** and complete the 7-step wizard, or **Try Sample Concert** to explore with fictional data.
3. Review your dashboard: countdown, recommended departure, and widgets.
4. Fine-tune durations on the Timeline page or open **Adjust assumptions** for queue/settle/travel inputs.
5. On concert day, if you're delayed, tap **I'm Running Late**, enter your delay, review the diff, and confirm (or reject). Confirmed delays can later be removed with **Restore original schedule**.
6. Track expenses and check off your checklist; share the itinerary from the Share page.

Everything is stored only in your browser (localStorage) — there is no account and no cross-device sync.

## Technology stack

| Layer | Choice |
|---|---|
| UI | React 18 + Vite 6 (JavaScript) |
| Routing | react-router-dom 6 with `HashRouter` (GitHub Pages safe) |
| Icons | lucide-react |
| Styling | Plain CSS with custom properties (`src/styles/`) — no CSS framework |
| Tests | Vitest (pure logic suites in `tests/`) |
| Hosting | GitHub Pages via official GitHub Actions workflow |

## How the scheduling works

**Backward scheduling (plan generation).** From the user's preferred arrival target (first in / relaxed 15 min before start / at start / custom), Encorely computes a settled-inside goal, then walks the five-stage entry pipeline backwards: admission (never before gate opening — hard clamp), queue join (may precede gates only when the user allows early queuing), near-venue activities, travel (+ buffer), and finally the recommended departure time. At-home activities are scheduled immediately before departure. All times are integer minutes from midnight of the concert date, so midnight-crossing plans in either direction work naturally. The timeline is always derived, never stored.

**Preference-aware delay recalculation (I'm Running Late).** The revised departure equals the stored original baseline departure plus the reported total delay — never a previously revised time — so repeated entries are idempotent. From that revised departure the schedule is re-derived forward, and a waterfall recovers the lost time: optional `canShorten` activities are shortened (non-preferred first, preferred last, never below their minimum durations), then optional `canSkip` activities are skipped (same preference order). Essentials are never touched. If even the best-possible plan would miss entry, an explicit infeasibility warning is shown instead of a silently broken schedule. A confirmed revision stores only delay metadata; the plan's inputs keep their original values, which is what makes "Restore original schedule" a single, safe operation.

## Local development and testing

Requires Node.js 20 or newer (developed and tested on Node 26; CI uses Node 22 LTS).

```bash
npm install     # install dependencies
npm run dev     # start dev server → http://localhost:5173/
```

```bash
npm run test    # Vitest, single run, exits — CI-suitable
npm run build   # production build to dist/ (base: './' — any Pages subpath)
npm run preview # serve the production build → http://localhost:4173/
```

The test suite (239 tests across 10 suites) covers the pure logic in `src/logic/`: the time engine (midnight rollover in both directions, Malaysia fixed-offset math), the backward-scheduling timeline generator (five-stage pipeline, gate-opening constraints, all four arrival targets), the Running Late recalculation (adjustment waterfall, delay idempotency, restore-original-schedule lifecycle, infeasible detection), the checklist engine (suggestion variants, deletion persistence, custom categories), budget arithmetic (integer-sen precision, paid/unpaid split, overspend), plan validation, and storage persistence (corrupt/missing/versioned-data fallbacks) through an injectable storage adapter.

## Live website

**https://a213601-ukm.github.io/encorely/**

## Deployment (GitHub Pages)

Official GitHub Actions Pages deployment only (single method):

1. Repository **Settings → Pages → Source: GitHub Actions** (one-time, already configured).
2. Every push to `main` runs `.github/workflows/deploy.yml`:
   checkout → `npm ci` (Node 22) → `npm run test` → `npm run build` → `actions/upload-pages-artifact` → `actions/deploy-pages`.
3. Vite `base: './'` + `HashRouter` means no 404 rewrite is needed at the `/encorely/` subpath.

## Known limitations

- No backend, no accounts, no cross-device sync — plans live in one browser's localStorage only.
- Travel times and delays are **user-entered estimates**; Encorely does not track location or live traffic (by design — no GPS, no paid APIs).
- Admission times are estimates derived from the queue assumption, not official organizer times; only gate opening and showtime are treated as fixed.
- A single saved concert plan (multiple saved concerts is a deferred stretch feature).
- Itinerary download, calendar export, and setlist preparation are deferred post-MVP features (see PROJECT_SPEC §14).
- Real user testing with external testers is still pending (see TASKS.md) — the manual regression checks by the project owner all passed.

## Third-party credits

- [React](https://react.dev) — MIT licence
- [Vite](https://vite.dev) — MIT licence
- [react-router-dom](https://reactrouter.com) — MIT licence
- [lucide-react](https://lucide.dev) — ISC licence (the only icon set used)
- [Vitest](https://vitest.dev) — MIT licence
- [Outfit](https://fonts.google.com/specimen/Outfit) and [Inter](https://fonts.google.com/specimen/Inter) — SIL Open Font License, loaded from Google Fonts with system fallbacks

The Encorely logo, wordmark, and ticket-inspired favicon in `public/` are original assets created for this project. No photographs or third-party imagery are used; concert-atmosphere visuals are CSS gradients.

## Acknowledgement

Encorely was built using [ILMUcode](https://ilmu.ai) for the **Jom Bina Hackathon**.
