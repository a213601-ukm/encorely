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
- ✅ 179 automated tests across 8 suites (7 logic suites + the M0 foundation suite), all green; production build verified

**Not yet implemented (upcoming milestones):** the onboarding wizard, dashboard, timeline/budget/checklist/share pages, and the Running Late UI — their routes still show an explicit "under development" placeholder. The logic layer is complete and tested, but no screen consumes it yet.
