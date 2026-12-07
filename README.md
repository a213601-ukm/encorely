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

**Not yet implemented (upcoming milestones):** the full dashboard (countdown, next activity, checklist/budget widgets), timeline page with duration editing and the Adjust assumptions panel, the I'm Running Late UI (M4), and the budget/checklist/share pages — their routes still show an explicit "under development" placeholder. Single saved plan only (per approved MVP scope).
