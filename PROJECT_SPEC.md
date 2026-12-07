# PROJECT_SPEC.md — Encorely

**Tagline:** Plan the night. Feel the music.

**Project:** Personalized concert-day planning companion for Malaysian concertgoers (mobile-first web app).

**Context:** ILMUcode Jom Bina Hackathon submission. Two-person team: one technical implementer (ILMUcode workspace), one non-technical member (research, branding, content, user testing, demo video).

**Deadline:** 8 December 2026, 11:59 AM Malaysia time (MYT, Asia/Kuala_Lumpur).

**Status:** Approved specification (all seven revision areas incorporated). Implementation has not started.

---

## 1. Product Overview

### Problem

Concertgoers — especially first-time attendees — struggle to organize event timings, transportation, merchandise shopping, expenses, and essential preparations because the information is scattered across social media, ticketing platforms, messaging apps, and personal notes. Unexpected delays can cause attendees to miss important activities or arrive late.

### Solution

Encorely is a centralized concert planning application that transforms user-provided event details, preferences, and budget into a personalized, adaptable concert-day plan.

### Unique Selling Point

Encorely is not a static itinerary. The **I'm Running Late** feature recalculates the entire concert-day schedule when the user reports a delay — preserving essential activities, respecting minimum durations and user preferences, and explaining every adjustment — instead of showing a broken fixed plan.

### Non-Goals (hard constraints)

- No backend database, no authentication, no paid APIs, no external AI services.
- No sensitive personal information, identification documents, or ticket QR codes collected.
- No claims of guaranteed arrival or admission.
- All optional/stretch features (Section 14) are deferred until the MVP is complete.

---

## 2. Product Requirements (MVP)

Each feature carries acceptance criteria that define "done".

### 2.1 Landing Page

Premium, concert-inspired landing page containing:

- Tagline and a clear one-paragraph introduction to Encorely.
- **Start Planning** button → routes to onboarding wizard.
- **Try Sample Concert** button → loads the fictional sample concert plan and routes to the dashboard.
- Fictional sample data clearly labelled ("Sample concert — fictional data for demo") wherever sample data appears.
- Footer with disclaimer (estimates only; no guarantee of arrival or admission) and credits for third-party libraries.

**Acceptance:** both buttons work; the sample plan is visibly labelled; the disclaimer is visible on the landing page.

### 2.2 Concert Onboarding

A concise, beginner-friendly, multi-step wizard. Steps:

1. **Event** — artist name, concert name, date, venue name, city.
2. **Timings** — gate opening time, concert start time, indoor/outdoor, seated/standing ticket.
3. **Timeline preferences (simple)** — preferred arrival target (plain-language choice, see Section 7.1) and early queue preference ("I'm OK queuing before gates open" — yes/no/ask), each with sensible defaults.
4. **Transport** — method (drive / LRT / MRT / Grab / bus / walk / other), estimated travel minutes, travel buffer minutes.
5. **Activities** — pick from a suggested list (merch queue, meal near venue, prayer, meetup with friends, outfit prep, charge powerbank, custom) with durations; mark each **Must-do** (essential) or **Nice-to-have** (optional); optional simple flags for nice-to-have items: can be shortened, can be skipped, star (preferred). Sensible defaults for every flag.
6. **Budget** — total budget, estimated expense lines (ticket, transport, food, merch, other, contingency), each with label, amount, and paid/unpaid status.
7. **Review** — summary of inputs plus **Generate My Plan**.

Advanced scheduling inputs (entry queue duration, settling buffer, activity location, minimum durations) are **not** asked upfront. They receive sensible defaults (Section 5) and are editable later from the timeline page via an **Adjust assumptions** panel. This keeps the wizard concise and avoids overwhelming first-time users.

**Acceptance:** every step validates before advancing; back navigation retains input; the wizard is re-enterable from the dashboard with data pre-filled; generating a plan lands on the dashboard.

### 2.3 Smart Timeline Generator

- Backward scheduling from the user's preferred arrival target to compute a recommended departure time (Section 7).
- Personalized chronological itinerary covering home preparation, transportation, near-venue activities, entry queue, admission, settling-in, and the concert.
- Clearly distinguishes and labels **five stages**: arrival near venue → join entry queue → admission → settled inside → concert start.
- Users can customize durations of movable items.
- Fixed event times (gate opening, concert start) are visually locked and never moved by the scheduler.
- Handles schedules crossing midnight in either direction.
- A **Scheduling assumptions** panel explains every assumption in plain language (queue duration, buffers, arrival target, early-queue choice).
- Validates fixed timings and constraints (gate opening ≤ concert start; admission cannot precede gate opening).

**Acceptance:** departure time is derived, not stored, and always consistent with inputs; midnight-crossing plans render correctly with day-rollover labels; the assumptions panel is visible; fixed anchors are marked.

### 2.4 I'm Running Late (differentiating feature)

- User enters their expected delay in minutes.
- Revised departure time = original (baseline) departure time + reported delay.
- Schedule recalculated **forward** from the revised departure (Section 8).
- Preserves essential activities; respects minimum durations; suggests skipping only activities marked skippable; prioritizes preserving the user's preferred (starred) activities.
- Original versus revised timings shown side by side, with a plain-language explanation for every adjustment.
- User must **confirm or reject**; nothing changes until confirmation.
- Warning when the schedule is no longer feasible (even after all allowed adjustments, the settled-inside target would breach the concert start constraint).
- Confirmed adjustments persist after browser refresh.
- Repeated recalculations never apply the same delay twice (idempotent — Section 8.3).

**Acceptance:** a confirmed delay survives refresh and shows the revised timeline; entering the same delay again does not compound; rejecting keeps the original plan; infeasible scenarios produce a clear warning rather than a silently broken schedule.

### 2.5 Budget Planner

- Expense categories: ticket, transportation, food & drinks, merchandise, other, contingency.
- Total estimated spending, remaining budget, overspending warnings.
- Distinguishes **already paid** expenses from **money still needed on concert day**.
- Validation: a total budget of **RM 0 is allowed**; zero-cost expense lines are allowed; **negative, non-numeric, or otherwise invalid amounts are rejected** with clear field-level messages.
- All monetary values computed accurately to **two decimal places** (stored as numbers; displayed with `toFixed(2)`; comparisons use values rounded to 2 dp).

**Acceptance:** RM 0 budget and RM 0 expense lines are accepted; `-5`, `abc`, empty, and `NaN` amounts are rejected; totals match manual calculation to the cent.

### 2.6 Personalized Checklist

- Suggestions generated from venue type (indoor/outdoor), ticket type (seated/standing), transport method, and selected activities.
- Add, edit, delete, and complete items.
- Preparation progress display (n done / total, progress bar).
- Standing/queue-appropriate suggestions (comfortable shoes, water, powerbank) and venue-appropriate suggestions (raincoat for outdoor, warm layer for indoor air-conditioning).
- A persistent reminder to verify official organizer restrictions (bag policy, camera policy, prohibited items).

**Acceptance:** suggestions differ meaningfully between indoor/outdoor and seated/standing variants; all CRUD actions work; progress updates live.

### 2.7 Concert Dashboard

- Concert information card.
- Live countdown to concert start.
- Recommended departure time, prominently displayed.
- Next planned activity (derived from current time vs. the timeline).
- Checklist progress and budget summary widgets.
- Prominent **I'm Running Late** action.
- Edit plan and reset plan actions (reset asks for confirmation).

**Acceptance:** the countdown ticks correctly; after refresh, the dashboard restores from localStorage; every widget routes to its full page.

### 2.8 Data Persistence

- The full plan (concert, timeline preferences, transport, activities, budget, checklist, confirmed late revision, meta) persists in localStorage under a versioned key.
- Restored after browser refresh.
- Editable by re-entering onboarding; resettable with confirmation.

**Acceptance:** refresh restores all state including a confirmed Running Late revision; reset clears storage and returns to the landing page; the sample-data flag persists so sample plans remain labelled.

### 2.9 Sharing

- Copy the concert itinerary as formatted plain text (readable in any paste target, including dark-mode chat apps — no colour-dependent formatting).
- Native share sheet via `navigator.share` when available.
- Clipboard fallback with explicit "Copied!" feedback and a manual select-and-copy textarea as final fallback.

**Acceptance:** on a browser without `navigator.share`, the copy button works and shows feedback; shared text includes departure time, itinerary, budget summary, and the fictional-data label when sharing a sample plan.

---

## 3. User Flow

```
Landing
 ├─ Start Planning ───────────► Onboarding wizard (7 steps)
 │                                  └─ Generate My Plan ─► Dashboard
 └─ Try Sample Concert ────────► Dashboard (fictional plan, labelled)

Dashboard (hub; bottom nav on mobile / sidebar on desktop)
 ├─ Countdown, departure time, next activity, checklist %, budget summary
 ├─ I'm Running Late ─► DelayModal
 │      ├─ enter delay → preview diff (original vs revised, explanations)
 │      ├─ Confirm ─► revised plan persists (localStorage)
 │      └─ Reject ─► original plan unchanged
 ├─ Timeline ─► itinerary, edit durations, Adjust assumptions panel
 ├─ Budget ─► expense editor, paid/unpaid, warnings
 ├─ Checklist ─► CRUD + progress
 ├─ Share ─► formatted text, native share / clipboard
 └─ Edit plan (re-enter onboarding pre-filled) / Reset plan (confirm)
```

Edge flows:

- **Infeasible schedule:** a delay larger than the recoverable slack → warning screen showing the best-possible plan and an explicit "you may miss entry" message; the user can still confirm the best-possible plan or reject.
- **Past/hypothetical plans:** viewing a plan for a past date shows an informational note ("This concert date has passed") but does **not** block the plan; current-time checks are advisory warnings only (Section 9).

---

## 4. Application Architecture

- **React 18 + Vite + JavaScript**, `react-router-dom` with **HashRouter** (GitHub Pages safe), **lucide-react** icons, plain CSS with custom properties (no CSS framework).
- **Logic/UI separation:** all scheduling, Running Late recalculation, budget math, checklist suggestion, and validation logic live in pure functions under `src/logic/` with **zero React imports**. UI consumes them via a `PlanContext`.
- **Single source of truth:** one plan object in `PlanContext`, persisted to localStorage (key `encorely.plan.v1`) through a `useLocalStorage` hook. The timeline is **derived** (recomputed via `useMemo` from inputs), never stored — except the **baseline departure snapshot** and confirmed late-revision metadata, which are stored for the Running Late diff and idempotency.
- **Routing:** `/` landing, `/onboarding`, `/dashboard`, `/timeline`, `/budget`, `/checklist`, `/share` (hash routes).
- **Vite config:** `base: './'` so the build works at any GitHub Pages subpath.

---

## 5. Shared Data Schema (v1)

Stored as a single JSON object in localStorage. Times are `HH:MM` strings; all arithmetic converts to **minutes-from-midnight-of-concert-date integers** (negative or > 1440 allowed, so midnight rollover in either direction works naturally). Money is stored as plain numbers and handled to two decimal places.

```js
{
  version: 1,
  settings: {
    timezone: 'Asia/Kuala_Lumpur'   // default; used for display & current-time comparisons
  },
  concert: {
    artist: '',
    concertName: '',
    date: 'YYYY-MM-DD',
    venue: '',
    city: '',
    indoor: true,
    ticketType: 'seated' | 'standing',
    gateOpenTime: 'HH:MM',
    startTime: 'HH:MM'
  },
  timelinePrefs: {
    // Preferred arrival target — see Section 7.1. Beginner-friendly choice.
    arrivalTarget: 'firstIn' | 'relaxed' | 'atStart' | 'custom',
    customSettledMinutesBeforeStart: 15,     // used only when arrivalTarget = 'custom'
    earlyQueue: 'ask' | 'yes' | 'no',        // 'ask' default; resolved during scheduling
    // Advanced inputs (editable later via "Adjust assumptions", defaults shown):
    entryQueueMinutes: 30,                   // time spent in the entry queue
    settleMinutes: 15                        // admission → settled-inside buffer
  },
  transport: {
    method: 'drive' | 'lrt' | 'mrt' | 'grab' | 'bus' | 'walk' | 'other',
    travelMinutes: 60,                       // int > 0
    bufferMinutes: 15                        // travel buffer, int >= 0
  },
  activities: [{
    id: 'act_…',
    name: '',
    category: 'merch' | 'meal' | 'prayer' | 'meetup' | 'prep' | 'charging' | 'custom',
    location: 'home' | 'nearVenue' | 'insideVenue',   // scheduling stage anchor
    durationMinutes: 30,                     // planned duration, int > 0
    minDurationMinutes: 15,                  // floor for shortening (null = cannot shorten)
    priority: 'essential' | 'optional',
    canShorten: true,                        // editable preference
    canSkip: true,                           // essential activities default to false
    preferred: false                         // starred by user; preserved longest in late recalc
  }],
  budget: {
    totalBudget: 0,                          // RM; 0 is valid
    items: [{
      id: 'exp_…',
      category: 'ticket' | 'transport' | 'food' | 'merch' | 'other' | 'contingency',
      label: '',
      amount: 0,                             // RM; >= 0, two-decimal precision
      paid: false
    }]
  },
  checklist: [{
    id: 'chk_…',
    label: '',
    done: false,
    source: 'suggested' | 'custom'
  }],
  late: {
    delayMinutes: null,                      // cumulative confirmed delay
    baselineDeparture: null,                 // HH:MM snapshot BEFORE any delay applied
    revision: 0,                             // increments per CONFIRMED adjustment
    confirmedAt: null                        // ISO timestamp
  },
  meta: {
    createdAt: 'ISO-8601',
    updatedAt: 'ISO-8601',
    isSample: false
  }
}
```

**Beginner-friendly defaults:** every field has a valid default so the wizard never blocks on advanced inputs. The wizard asks only what Section 2.2 lists; everything else is edited later from the timeline's **Adjust assumptions** panel. Defaults: entry queue 30 min, settle buffer 15 min, travel buffer 15 min, early queue "ask", `minDurationMinutes` = half the planned duration (or the per-activity suggested floor), `canShorten` = true, `canSkip` = (priority ≠ essential).

---

## 6. Folder Structure & Component Structure

```
Encorely/
  index.html  vite.config.js  package.json
  PROJECT_SPEC.md  TASKS.md  README.md  .gitignore
  .github/workflows/deploy.yml
  public/ (favicon.svg, logo.svg)
  src/
    main.jsx  App.jsx
    pages/  Landing.jsx  Onboarding/  Dashboard.jsx  Timeline.jsx
            Budget.jsx  Checklist.jsx  Share.jsx
    components/  TicketCard.jsx  TimelineItem.jsx  Countdown.jsx
                 BottomNav.jsx  SidebarNav.jsx  StepProgress.jsx
                 NumberField.jsx  TimeField.jsx  DelayModal.jsx
                 AdjustAssumptionsPanel.jsx …
    logic/  time.js  schedule.js  late.js  budget.js
            checklist.js  validation.js  sampleData.js
    context/PlanContext.jsx
    hooks/  useLocalStorage.js  useCountdown.js
    styles/  tokens.css  base.css  components.css  responsive.css
  tests/  time.test.js  schedule.test.js  late.test.js
          budget.test.js  validation.test.js  persistence.test.js
```

Key components:

- `App.jsx` — HashRouter + `PlanProvider` + layout shell; nav switches at ≥ 768px (bottom nav → sidebar).
- `PlanContext` — plan state; `updatePlan`, `applyLateRevision`, `resetPlan`; derived timeline via `useMemo(generateTimeline)`.
- Onboarding steps — one component per step sharing a `StepShell`; inline per-field validation errors.
- `DelayModal` — Running Late flow: delay input → diff preview → confirm/reject → infeasible warning state.
- `AdjustAssumptionsPanel` — edits advanced scheduling inputs (queue duration, settle buffer, travel buffer) with defaults.
- `TimelineItem` — ticket-shaped card; fixed anchors rendered distinctly with a lock icon; movable items expose duration editing.

---

## 7. Scheduling Algorithm

### 7.1 Preferred arrival target (user intent, not ticket-type assumptions)

The scheduler **never assumes** standing ticket holders must arrive at gate opening. The user chooses a plain-language arrival target, which defines the **settled-inside** goal:

| Option | Meaning |
|---|---|
| `firstIn` | Be among the first in — admission as soon as gates open |
| `relaxed` (default) | Settled inside 15 minutes before concert start |
| `atStart` | Settled inside right at concert start |
| `custom` | Settled inside N minutes before start (user-set) |

### 7.2 Entry pipeline (five distinct stages)

```
arrival near venue → join entry queue → admission → settled inside → concert start
```

Rules:

1. **Queueing may begin before gate opening** if the user's early-queue preference allows it and the organizer permits pre-gate queuing (stated as a scheduling assumption in the assumptions panel, with the reminder to verify organizer rules). `queueJoin = admission − entryQueueMinutes`, which may be earlier than `gateOpen`.
2. **Admission can never occur before gate opening.** Hard constraint: `admission = max(admission, gateOpen)`. If early queuing is not chosen/allowed, `queueJoin = max(gateOpen, admission − entryQueueMinutes)` and `admission = queueJoin + entryQueueMinutes`.
3. `settled = admission + settleMinutes` (walk to spot, settle in).
4. The settled target derived from the arrival target (Section 7.1) is clamped so the plan stays consistent with the concert start.

### 7.3 Backward scheduling (plan generation)

`generateTimeline(plan) → { items, departureTime, feasible, warnings }`:

1. **Target settled time** from arrival target: e.g. `relaxed` → `start − 15`; `firstIn` → `gateOpen + settleMinutes` (admission at gate opening).
2. **Admission** = target settled − `settleMinutes`; clamp `admission = max(admission, gateOpen)` (hard constraint).
3. **Queue join** = admission − `entryQueueMinutes` (may precede `gateOpen` only when early queue is allowed; otherwise ≥ `gateOpen`).
4. **Near-venue activities** (meal near venue, external merch, meetup) scheduled backward immediately before queue join.
5. **Arrival near venue** = queue join − total near-venue activity time.
6. **Travel** = arrival − (`travelMinutes` + `bufferMinutes`).
7. **Departure** = start of travel block.
8. **Home activities** (outfit prep, charging, prayer at home) scheduled backward immediately before departure, latest-urgency-first.
9. **Structural feasibility:** verify `admission ≥ gateOpen`, `settled ≤ concertStart` (or ≤ an earlier target when chosen), and no activity with a negative absolute start time. Any breach → `feasible: false` + human-readable warning.
10. **Current-time advisory (separate from structural feasibility):** if the concert is today and the recommended departure is earlier than the current time, add a **warning** ("Recommended departure time has already passed") — do not block and do not silently alter the plan. Past and hypothetical plans remain fully reviewable.
11. **No wake-up or departure floor exists.** Early-morning departures (e.g. 04:30 for an out-of-state show) are valid and rendered normally.

### 7.4 Time representation

`time.js` converts `HH:MM` ↔ minutes-from-midnight-of-concert-date; supports negative values (activities starting before midnight of the listed date) and values > 1440 (post-midnight shows). `formatTime()` renders e.g. `23:45` and `00:20 (next day)` with day-rollover annotations.

---

## 8. Running Late Algorithm

`recalculateLate(plan, delayMinutes) → { revisedTimeline, adjustments, feasible, warnings }`

### 8.1 Principles

1. **Preserve essential activities** — never shortened, never skipped.
2. **Respect minimum durations** — an optional activity can be shortened only down to `minDurationMinutes`, never below.
3. **Skip only skippable activities** — items marked `canSkip: true`.
4. **Preserve preferred activities longest** — starred (`preferred: true`) optional items are adjusted last and skipped last.
5. **Revised departure = original departure + reported delay.** The original departure is the stored `baselineDeparture` snapshot (from before any delay was applied), never a previously revised time.
6. **Forward recalculation** from the revised departure: travel (+ buffer) → arrival near venue → near-venue activities → queue join → admission → settled, re-deriving every downstream stage.
7. **Revalidate all fixed constraints** after recalculation: `admission ≥ gateOpen`, `settled ≤ concertStart`, minimum durations intact, fixed anchors unmoved.
8. **Explain each adjustment** — every diff row carries a plain-language reason.
9. **Confirmation required** — nothing persists until the user confirms; rejecting keeps the original plan.
10. **Persistence** — a confirmed revision updates `late.delayMinutes`, `late.revision`, `late.confirmedAt` and is saved to localStorage; the timeline recomputes from the revised departure.

### 8.2 Adjustment waterfall (recover the lost time)

Applied in priority order until the settled target is restored or options are exhausted — **not** proportional shortening:

1. Shorten optional, `canShorten` activities — non-preferred first, preferred last — each only down to its `minDurationMinutes`.
2. Skip optional, `canSkip` activities — non-preferred first, preferred last.
3. If still infeasible: mark `feasible: false`, show the best-possible plan (all allowed adjustments applied) plus an explicit warning ("Even with all adjustable activities changed, you would miss entry — consider leaving earlier or reducing your travel buffer").

The travel buffer may be *suggested* as reducible (with an attached warning) but is never automatically removed. Essentials are never touched at any step.

### 8.3 Idempotency — never apply the same delay twice

- `late.baselineDeparture` is snapshotted once, before the first confirmed delay.
- Revised departure is always computed as `baselineDeparture + cumulativeConfirmedDelay`.
- Re-entering the Running Late flow previews **from the current cumulative state** (previous revisions already accounted for), so entering the same delay again never compounds; only a **new, additional** delay entered after a confirmed revision extends the cumulative total.
- Tests explicitly cover repeated and duplicate delay entries (Section 11).

### 8.4 Diff output

Each adjustment row: `{ itemId, name, action: 'shortened' | 'skipped' | 'unchanged', from, to, reason }`. The UI shows original vs. revised times side by side plus reasons; confirmation applies the revision.

---

## 9. Feasibility & Validation Rules

**Structural feasibility (defines plan validity):**
- `gateOpenTime ≤ startTime` (wizard rejects otherwise).
- `admission ≥ gateOpen` always (hard clamp).
- Settled target must not exceed concert start (else infeasible).
- Durations: positive integers for travel and planned durations; `minDurationMinutes ≤ durationMinutes`; buffers ≥ 0.

**Current-time checks (advisory only, never blocking):**
- Past concert date → informational note; plan remains viewable.
- Departure already in the past today → warning badge; the user may still plan and adjust.
- **No wake-up floor.** No hardcoded earliest departure or wake-up restriction of any kind; early-morning departures are valid.

**Budget validation:**
- `totalBudget ≥ 0` (0 valid), amounts ≥ 0 (0 valid), numeric only; reject negative / non-numeric / empty / NaN with field-level messages.
- Two-decimal accuracy in all sums, differences, and comparisons (round to 2 dp before comparing).

**Wizard & storage validation:** per-step inline errors; Next disabled until the step is valid; corrupt or incompatible localStorage data falls back to defaults with a warning.

---

## 10. Design System

**Palette (WCAG AA-checked on dark backgrounds):**

| Token | Value | Use |
|---|---|---|
| `--bg-midnight` | `#15111F` | Page background |
| `--bg-card` | `#271B38` | Card background |
| `--primary` | `#A78BFA` | Lavender primary, buttons, links |
| `--accent` | `#EC4899` | Pink accent, highlights, gradients |
| `--text-light` | `#F5F3FF` | Primary text |

- Bold expressive typography (display font for headings, comfortable body font; both open-licensed, credited in README).
- Concert-inspired gradients (lavender → pink) on the hero and primary CTAs.
- Ticket-shaped cards (rounded, notched edges via CSS) for itinerary items and the concert info card.
- Subtle animations: micro-interactions on confirm, countdown pulse; `prefers-reduced-motion` respected.
- Mobile-first: bottom navigation on mobile; sidebar navigation on desktop (≥ 768px).
- Visual hierarchy must avoid a generic admin-dashboard look: expressive hero, ticket motif, gradient accents, generous spacing.

---

## 11. Testing Strategy

**Automated (Vitest, pure logic only — fast, high value). Required coverage:**

| Suite | Covers |
|---|---|
| `time.test.js` | HH:MM ↔ minutes conversion, negative minutes, values > 1440, **midnight rollover** formatting in both directions |
| `schedule.test.js` | Backward scheduling, five-stage entry pipeline, departure derivation, **admission never before gate opening** (early-queue and no-early-queue variants), arrival-target variants, near-venue/home activity placement, advisory current-time warnings |
| `late.test.js` | **Revised scheduling forward from baseline + delay**, adjustment waterfall (min-duration floors, skip only skippable, preferred preserved longest, essentials untouched), **repeated delay adjustments never double-apply**, infeasible detection, diff explanation generation |
| `budget.test.js` | Sums to 2 dp, **zero-budget scenario**, zero-cost lines, paid vs still-needed, overspend detection, rejection of negative/non-numeric |
| `validation.test.js` | Gate ≤ start, duration bounds, min ≤ planned duration, date formats, activity flags |
| `persistence.test.js` | localStorage save/load round-trip of the full schema, **confirmed Running Late revision survives reload**, corrupt-storage fallback, sample flag persistence |

**Manual (scripted browser pass, mobile + desktop viewport widths):** wizard flow, sample concert, delay confirm/reject, refresh restore, share copy, navigation, contrast spot-check.

**Definition of tested:** all Vitest suites green; the manual script checklist signed off in TASKS.md before final deploy.

---

## 12. GitHub Pages Deployment

- Single GitHub repository, single local workspace (`C:\JomBina2026\Encorely`).
- **Official GitHub Actions Pages deployment only** — no secondary gh-pages branch method, no multiple deployment approaches:
  1. Workflow `.github/workflows/deploy.yml` on push to `main`: checkout → `npm ci` → `npm run test` → `npm run build` → `actions/upload-pages-artifact` → `actions/deploy-pages`.
  2. Workflow permissions: `pages: write`, `id-token: write`; environment `github-pages`.
  3. One-time manual step (documented in README): repo Settings → Pages → Source: **GitHub Actions**.
- Vite `base: './'` + HashRouter → no 404 rewrite, no path breakage.
- **Deploy-first strategy:** the skeleton deploys in Milestone M0 before feature build begins, proving the pipeline long before the deadline.

---

## 13. Privacy, Disclaimers, Credits

- Collect only concert-plan inputs. No names, IDs, documents, ticket QR codes, or contact info.
- Persistent disclaimer: plans are estimates; Encorely does not guarantee arrival, entry, or admission. Verify official organizer restrictions (shown in the checklist and assumptions panel).
- README credits: React, Vite, react-router-dom, lucide-react, Vitest, fonts and any assets used.

---

## 14. Deferred (post-MVP only)

Itinerary card download · Multiple saved concerts · Calendar export · Setlist preparation · Fandom colour customization.

Strictly out of scope until the MVP is complete, tested, and deployed.

---

## 15. Top Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Schedule overrun before deadline (8 Dec, 11:59 AM MYT) | Deploy-first (M0); feature freeze 2 h before deadline; stretch features deferred |
| Midnight/edge-case time math bugs | Dedicated time & schedule tests written before any UI consumes the logic |
| Running Late complexity (idempotency, min durations, preferences) | Fully specified algorithm (Section 8) + `late.test.js` written against these rules |
| GitHub Pages misconfiguration | Official Actions workflow deployed and verified in M0 |
| Dark-palette contrast failures | AA-checked tokens; contrast spot-check in the final milestone |

**Global acceptance criteria (MVP complete):** all Section 2 features demonstrably work in the deployed build; plans and confirmed late revisions survive refresh; delay recalculation preserves essentials, respects minimum durations, honours preferences, and never double-applies; invalid inputs rejected with clear messages; RM 0 budgets accepted; the sample concert is labelled; no console errors; all Vitest suites green.
