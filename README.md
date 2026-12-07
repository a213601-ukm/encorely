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
- 🚧 Onboarding wizard, dashboard, timeline, budget, checklist, share, and the I'm Running Late flow are **not yet implemented** — their routes show an explicit "under development" placeholder, and no fake data or calculations are displayed
