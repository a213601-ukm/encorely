# Encorely

**Plan the night. Feel the music.**

Encorely is a personalized concert-day planning companion for Malaysian concertgoers, built especially with first-time attendees in mind. It turns scattered concert details — gate times, transport, merch queues, budgets — into one personalized, adaptable plan. Its differentiating feature, **I'm Running Late**, recalculates the whole schedule when you report a delay: essentials are preserved, minimum durations respected, and every adjustment explained.

> Encorely provides estimates only and does not guarantee arrival, entry, or admission. Always verify official organizer restrictions.

## Technology stack

| Layer | Choice |
|---|---|
| UI | React 18 + Vite 6 (JavaScript) |
| Routing | react-router-dom 6 with `HashRouter` (GitHub Pages safe) |
| Icons | lucide-react |
| Styling | Plain CSS with custom properties (`src/styles/`) — no CSS framework |
| Tests | Vitest (pure logic suites in `tests/`) |
| Hosting | GitHub Pages via official GitHub Actions workflow |

## Local development

Requires Node.js 18+ (LTS recommended).

```bash
npm install     # install dependencies
npm run dev     # start dev server → http://localhost:5173/
```

## Build & preview

```bash
npm run build    # production build to dist/ (base: './' — works at any Pages subpath)
npm run preview  # serve the production build locally → http://localhost:4173/
```

## Testing

```bash
npm run test     # Vitest, single run, exits — CI-suitable
```

The test suite covers the pure logic in `src/logic/`: the time engine (midnight rollover in both directions, Malaysia fixed-offset math), the backward-scheduling timeline generator (five-stage entry pipeline, gate-opening constraints, all four arrival targets), the Running Late recalculation (adjustment waterfall, delay idempotency, infeasible detection), budget arithmetic (integer-sen precision, paid/unpaid split, overspend), plan validation, and storage persistence (corrupt/missing/versioned-data fallbacks) through an injectable storage adapter.

## Deployment (GitHub Pages)

**Live site:** https://a213601-ukm.github.io/encorely/

Repository **Settings → Pages → Source: GitHub Actions** is configured. Every push to `main` runs `.github/workflows/deploy.yml`:
checkout → `npm ci` → `npm run test` → `npm run build` → `actions/upload-pages-artifact` → `actions/deploy-pages`.

## Third-party credits

- [React](https://react.dev) — MIT licence
- [Vite](https://vite.dev) — MIT licence
- [react-router-dom](https://reactrouter.com) — MIT licence
- [lucide-react](https://lucide.dev) — ISC licence (icon library; the only icon set used)
- [Vitest](https://vitest.dev) — MIT licence
- [Outfit](https://fonts.google.com/specimen/Outfit) and [Inter](https://fonts.google.com/specimen/Inter) — SIL Open Font License, loaded from Google Fonts with system fallbacks

The Encorely logo, wordmark, and ticket-inspired favicon in `public/` are original assets created for this project. No photographs or third-party imagery are used; concert-atmosphere visuals are CSS gradients.

## Current development status

**Milestone M0 — Scaffold & Deploy Pipeline: complete and deployed.**

- ✅ Project scaffold, routing shell (7 routes), approved design tokens, responsive nav structure, landing page, CI deploy workflow, foundation smoke tests
- ✅ GitHub repository (public, `a213601-ukm/encorely`), Pages configured with GitHub Actions source, first push, and verified live deployment

**Milestone M1 — Pure Logic & Full Test Suite: complete.**

- ✅ All business logic lives in pure, React-free functions under `src/logic/`: `time.js` (HH:MM ↔ minute conversion, midnight rollover both directions, Malaysia UTC+8 math), `validation.js` (full plan-schema validation with field-level messages), `schedule.js` (backward-scheduling timeline generator with the five-stage entry pipeline), `late.js` (the I'm Running Late recalculation engine with delay idempotency), `budget.js` (integer-sen money arithmetic), `checklist.js` (personalized suggestions), `sampleData.js` (the fictional "Aurora Nights World Tour" demo plan), and `persistence.js` (versioned storage utilities behind an injectable adapter)
- ✅ 179 automated tests across 7 logic suites, all green; production build verified

**Milestone M2 — Onboarding Wizard & Persistence: complete.**

- ✅ State management: `context/PlanContext.jsx` + `hooks/useLocalStorage.js` on the versioned key `encorely.plan.v1`, backed by `logic/persistence.js` and a new pure `logic/planState.js` (draft→plan creation, plan updating, delay-baseline invalidation rules). Wizard drafts are separate, never-persisted state, so an incomplete or invalid draft can never overwrite a saved plan. Timeline, budget, and checklist data are always derived (recomputed from inputs), never stored; a confirmed delay revision re-derives through the idempotent `recalculateLate` path.
- ✅ Seven-step onboarding wizard (`/onboarding`): concert details (real-calendar-date validation, past dates allowed with an advisory), event timings (overnight shows before 06:00 require explicit confirmation of the interpreted next-day date; same-evening inversions rejected), timeline preferences (all four arrival targets + early-queue choice with the organizer-permission note), transportation (7 methods, user-entered travel estimates — no addresses or live traffic), activities (8 suggested + custom, essential/nice-to-have with automatic flag protection and stable ids), budget (RM 0 valid, live totals and non-blocking overspend warnings), and a ticket-style review with real derived values. Per-step validation with inline errors; back navigation preserves inputs.
- ✅ Minimal functional dashboard (`/dashboard`): concert ticket card, actual calculated departure time, scheduling warnings, saved-plan status, Edit Plan (re-opens the wizard pre-filled), Reset Plan (confirmation dialog), and a useful empty state. The full dashboard (countdown, next activity, widgets, Running Late CTA) is M3.
- ✅ Try Sample Concert on the landing page (implemented early from M6.2 to ease testing): loads the fictional "Aurora Nights World Tour" with real calculations, is labelled as fictional data everywhere it appears, and asks for confirmation before replacing an existing saved plan.
- ✅ Testing: 23 new wizard/persistence integration tests (`tests/planState.test.js`) on top of the M1 suites — **202 automated tests across 9 suites, all green**; production build verified; the main flows were also exercised manually in a real browser (wizard completion, overnight confirmation, invalid-timing rejection, back-navigation input preservation, refresh restore, edit pre-fill, reset confirm/cancel, sample load + confirmation, mobile layout down to 320px with no horizontal overflow).

**Milestone M3 — Dashboard & Timeline: complete.**

- ✅ Full concert dashboard (`/dashboard`): ticket-shaped concert info card, live countdown to showtime (Malaysia-time anchored, host-timezone independent), prominent recommended departure, next planned activity derived from the timeline, checklist progress and budget summary widgets, the prominent pink I'm Running Late action, Edit Plan / Reset Plan (with confirmation), and advisory banners for past dates and infeasible schedules. Empty state when no plan exists.
- ✅ Smart Timeline page (`/timeline`): the generated chronological itinerary with the five-stage entry pipeline (arrival near venue → entry queue → admission → settled inside → concert start), fixed anchors (gate opening, showtime) rendered locked and never movable, inline duration editing for movable activities (minimum-duration floors respected), the Adjust Assumptions panel (entry queue, settling buffer, travel minutes + buffer, early-queue resolution — confirm-then-recompute), and the plain-language scheduling assumptions panel including the organizer-rules reminder.

**Milestone M4 — I'm Running Late: complete.**

- ✅ DelayModal flow: delay entry in whole minutes (stepper + quick chips; zero delay allowed), clear total-vs-additional delay semantics (after a confirmed revision the field asks for the additional delay on top), revised-timeline preview without touching the saved plan, original-vs-revised diff with plain-language reasons for every adjustment, recovered-time and settled-inside summaries, explicit infeasible "you may miss entry" state with the best-possible plan, confirm/reject (nothing persists until confirm), refresh persistence through stored late metadata, and idempotent re-derivation so repeated delay entries never compound. The interface states plainly that it is a departure-delay simulation from user-entered estimates — no GPS or live traffic.

**Milestone M5 — Budget, Checklist, Share: complete.**

- ✅ Budget page (`/budget`): editable total budget (RM 0 valid), expense add/edit/delete with categories and paid/unpaid, integer-sen totals to 2 dp, already-paid vs still-needed split, category breakdown, overspend warnings with suggestions, inline validation (negative/non-numeric rejected; zero-cost lines accepted).
- ✅ Checklist page (`/checklist`): personalized suggestions by venue type, ticket type, transport, and activities; grouped completion toggles with live progress; custom-item CRUD; reset-progress confirmation; persistent organizer-restriction reminder; custom items and progress preserved.
- ✅ Share page (`/share`): plain-text itinerary built from the actual saved plan (concert details, recommended departure, chronological itinerary with day-rollover labels, notes, optional budget block, fictional-data label for the sample plan), native share sheet where available, clipboard copy with "Copied!" feedback, and a manual select-and-copy fallback.
- ✅ Navigation: all routes enabled in both layouts (5-item bottom nav on mobile, sidebar on desktop ≥ 768px); every page has an empty state when no plan exists.

**Testing status:** 216 automated tests across 10 suites, all green (202 pre-existing tests preserved + 14 new integration tests covering the dashboard/timeline/late wiring). Production build verified. Manual browser pass of the new M3–M5 screens is pending — see the manual test script in TASKS.md.

**Not yet implemented (M6, final milestone):** landing-page polish pass, WCAG contrast spot-check, mobile/desktop responsive verification with D, manual script sign-off, final push/deploy, and README finalization. Stretch features remain deferred per spec §14.
