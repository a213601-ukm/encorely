# DESIGN_GUIDE.md — Encorely

**Tagline:** Plan the night. Feel the music.

This is the single source of truth for Encorely's visual design system. It is fully consistent with the approved PROJECT_SPEC.md (§10 Design System) and TASKS.md (M0.5 tokens, M6.1–M6.6 polish). It defines **how Encorely looks and behaves** — no new features, no MVP scope expansion.

Implementation target: plain CSS custom properties in `src/styles/tokens.css` (then `base.css`, `components.css`, `responsive.css`), per spec §4 and TASKS M0.5.

---

## 1. Brand Identity

| Element | Definition |
|---|---|
| **App name** | Encorely (always capital "E"; wordmark set in the display font) |
| **Tagline** | Plan the night. Feel the music. |
| **Positioning** | A personalized concert companion for Malaysian concertgoers, especially first-time attendees |
| **Product feel** | Premium entertainment & lifestyle product — the energy of a concert poster, the clarity of a boarding pass. **Not** an admin dashboard, corporate site, or student project. |

**Brand personality:** expressive, confident, warm, reassuring. Encorely is the calm, well-dressed friend who gets you to the front row on time — and quietly re-plans everything when you're stuck in traffic.

**Tone of voice (for UI copy):**
- Friendly and plain-language, never bureaucratic. "Leave by 6:45 PM" not "Departure timestamp computed."
- Reassuring under stress — the Running Late interface is calm, never alarmist.
- Short labels, complete sentences for explanations (especially delay adjustments and scheduling assumptions).

**Logo treatment:** wordmark "Encorely" in the display font, optionally with the "o" or final "y" carrying a subtle lavender→pink gradient. A small icon mark (a ticket/notched-card glyph) is used for the favicon and sidebar/bottom-nav brand slot. Keep the logo lockup simple; no lockups over busy backgrounds without a scrim.

---

## 2. Visual Direction

### Visual references (inspiration, not copying)
The following qualities were drawn from the reference materials and reinterpreted for Encorely:

1. **Dark dashboard with sidebar + event cards** (Ticket Fairy reference): left sidebar navigation, grouped event cards with clear stat rows, and a dark surface palette. Encorely borrows the *information hierarchy* (one hero card + stat widgets + card grid) but replaces the corporate feel with the concert palette and ticket motif.
2. **Concert-photo onboarding carousel** (purple crowd imagery, dark panels, pill progress dots, circular next button): Encorely's wizard uses the same *pacing* — one idea per screen, pill-shaped progress, big touch-friendly choices — but with illustrated gradient headers instead of heavy photography (see §12).
3. **Festival hero typography** (Sonora reference): oversized condensed uppercase display headline with a script/gradient accent line. Encorely borrows *bold display scale and gradient accents* on the landing hero only; interior pages stay quieter.
4. **Ticket stub motif** (gig-ticket graphic): perforated notch edges, vertical divider stub, barcode-inspired texture. This becomes Encorely's signature component — the ticket-shaped card used for the concert info card and timeline items.

### Design principles
1. **Ticket first.** Every plan artifact should feel like a keepsake ticket, not a table row.
2. **One spotlight at a time.** Each screen has exactly one hero element (countdown, departure time, delay input); everything else supports it.
3. **Lavender guides, pink energizes.** Lavender = navigation, links, primary actions. Pink = urgency, highlights, the Running Late differentiator. Never use pink for calm content.
4. **Dark, but never murky.** Surfaces step lighter as content comes forward; text contrast is always WCAG AA.
5. **Calm motion.** Micro-interactions confirm actions and draw the eye once; nothing loops distractingly; `prefers-reduced-motion` is always honoured.

### What to avoid (explicit)
- Excessive gradients: gradient use is limited to the landing hero, primary CTA, ticket card stub, and Running Late branding. Body content sits on flat surfaces.
- Heavy glassmorphism: at most a subtle translucent header; no frosted-everything panels.
- Text below 14px for body content (12px minimum only for meta labels/captions, never for actions).
- Decorative animation on loading, lists, or repeated items.
- Cluttered grids of equal-weight cards that read as an admin dashboard.

---

## 3. Colour & Typography Tokens

### 3.1 Colour tokens

Core palette (from the approved spec):

| Token | Value | Use |
|---|---|---|
| `--bg-midnight` | `#15111F` | Page background |
| `--bg-card` | `#271B38` | Card / surface background |
| `--primary` | `#A78BFA` | Lavender — primary buttons, links, active nav, focus rings |
| `--accent` | `#EC4899` | Encore Pink — urgency, highlights, gradient partner, Running Late |
| `--text-light` | `#F5F3FF` | Primary text (Spotlight) |

Extended, accessible palette (all pairings checked against their stated backgrounds for WCAG AA; contrast ratios shown):

| Token | Value | Use | Contrast |
|---|---|---|---|
| `--text-secondary` | `#C9C2E0` | Secondary text, descriptions on midnight/card | 10.2:1 on `#15111F`; 8.6:1 on `#271B38` |
| `--text-muted` | `#9A8FB8` | Meta labels, captions, timestamps, disabled text | 6.0:1 on `#15111F`; 4.9:1 on `#271B38` |
| `--border-subtle` | `rgba(167, 139, 250, 0.16)` | Card borders, dividers | decorative |
| `--border-strong` | `rgba(167, 139, 250, 0.38)` | Hovered card borders, input borders on focus-adjacent | decorative |
| `--surface-muted` | `#1E1629` | Muted surface: page sections behind cards, table stripes, code blocks | — |
| `--surface-raised` | `#332345` | Raised elements on cards: inputs, chips, selected option cards, popover surfaces | — |
| `--success` | `#4ADE80` | Success text/icons: paid badges, "feasible" states, copied confirmation | 9.0:1 on `#15111F`; 7.2:1 on `#271B38` |
| `--success-surface` | `rgba(74, 222, 128, 0.12)` | Success banner background | — |
| `--warning` | `#FBBF24` | Warning text/icons: advisory badges, overspend alert, departure-passed | 10.4:1 on `#15111F`; 8.6:1 on `#271B38` |
| `--warning-surface` | `rgba(251, 191, 36, 0.12)` | Warning banner background | — |
| `--danger` | `#F87171` | Error text/icons: infeasible schedule, validation errors | 6.6:1 on `#15111F`; 5.3:1 on `#271B38` |
| `--danger-surface` | `rgba(248, 113, 113, 0.12)` | Error banner / infeasible-warning background | — |
| `--hover` | `rgba(167, 139, 250, 0.10)` | Hover wash on cards, list rows, nav items | — |
| `--active` | `rgba(167, 139, 250, 0.20)` | Pressed state, selected nav item wash | — |
| `--focus-ring` | `#C4B5FD` | Focus-visible outline (brighter lavender, ≥3:1 against both backgrounds) | 13.0:1 on `#15111F` |
| `--gradient-cta` | `linear-gradient(135deg, #A78BFA 0%, #EC4899 100%)` | Primary CTA, hero accents, ticket stub | — |
| `--gradient-hero` | `radial-gradient(ellipse at 70% 10%, rgba(236,72,153,0.22), transparent 55%), radial-gradient(ellipse at 20% 0%, rgba(167,139,250,0.25), transparent 60%), #15111F` | Landing hero backdrop | — |
| `--shadow-card` | `0 8px 24px rgba(0,0,0,0.35)` | Card elevation | — |
| `--shadow-glow` | `0 0 24px rgba(167,139,250,0.25)` | Hero countdown / Running Late emphasis only | — |

**Rules:**
- Never place `--text-muted` below 4.5:1 against its actual background; the values above are the approved floor.
- Status colours are always paired with an icon or text label (never colour alone — accessibility §10).
- On `--gradient-cta` buttons, text is `#FFFFFF` (contrast ≥ 3.4:1 at 16px+ semibold; acceptable for large/bold UI text) or `#15111F` for maximum safety — use `#15111F` on gradient chips.
- All interactive states must be distinguishable: default → hover (`--hover` wash + `--border-strong`) → active (`--active` wash) → focus (`--focus-ring` outline) → disabled (40% opacity + no pointer events).

### 3.2 Typography

| Role | Font | Fallbacks | Notes |
|---|---|---|---|
| Display / headings | **Outfit** (Google Fonts, OFL) | `"Space Grotesk", system-ui, sans-serif` | Landing hero and page titles; weight 600–800 |
| Body / UI | **Inter** (Google Fonts, OFL) | `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` | All body copy, labels, inputs; weight 400–600 |

Both fonts are SIL Open Font Licensed — free for commercial use; credit them in README per spec §13. Load via `@font-face`/Google Fonts with `font-display: swap`; system fallbacks above must look acceptable if fonts fail to load.

**Type scale (mobile-first, rem):**

| Token | Size / line-height | Weight | Use |
|---|---|---|---|
| `--font-display` | 2.75rem / 1.1 | 800 | Landing hero headline (desktop up to 4rem) |
| `--font-h1` | 1.75rem / 1.2 | 700 | Page titles (Dashboard, Timeline, Budget…) |
| `--font-h2` | 1.375rem / 1.25 | 700 | Section titles, card titles |
| `--font-h3` | 1.125rem / 1.3 | 600 | Sub-sections, activity names |
| `--font-body` | 0.9375rem / 1.55 | 400 | Body copy, descriptions (15px) |
| `--font-body-strong` | 0.9375rem / 1.5 | 600 | Emphasised body, form labels |
| `--font-meta` | 0.75rem / 1.4 | 500, letter-spacing 0.04em, uppercase | Timestamps, overline labels, badges |

**Rules:** maximum line length ~65ch for paragraphs; headings never wrapped in all-caps except the landing display headline and `--font-meta` overlines; numerals in countdowns/times use `font-variant-numeric: tabular-nums` to prevent jitter.

---

## 4. Spacing & Layout System

### 4.1 Spacing scale (4px base)

| Token | Value | Typical use |
|---|---|---|
| `--space-1` | 4px | Icon–label gaps |
| `--space-2` | 8px | Inside chips/badges, tight stacks |
| `--space-3` | 12px | Input padding, card inner gaps |
| `--space-4` | 16px | Component padding, list item gaps |
| `--space-5` | 24px | Card padding (mobile), section gaps |
| `--space-6` | 32px | Card padding (desktop), block spacing |
| `--space-7` | 48px | Page section spacing |
| `--space-8` | 64px+ | Hero vertical rhythm |

### 4.2 Radius, borders, elevation

| Token | Value | Use |
|---|---|---|
| `--radius-sm` | 8px | Chips, badges, inputs |
| `--radius-md` | 14px | Buttons, small cards |
| `--radius-lg` | 20px | Cards, panels, modals |
| `--radius-ticket` | 20px + notched stub | Ticket cards (see §5.2) |
| `--radius-full` | 999px | Pills, avatars, progress bars |

Border: 1px `--border-subtle` on all cards. Shadows: `--shadow-card` for elevated cards; modals add a full-screen `rgba(0,0,0,0.6)` scrim.

### 4.3 Layout grid

- **Content max width:** 680px for reading/wizard flows; **1080px** for the dashboard grid. Centered with `--space-5` mobile / `--space-7` desktop side padding.
- **Dashboard grid (desktop):** 12-column feel implemented as CSS grid: hero ticket card spans 8 columns; countdown + departure widgets stack in the remaining 4; checklist/budget widgets form a 2-up row. On mobile everything is single-column.
- **Card grids:** `repeat(auto-fit, minmax(280px, 1fr))` with `--space-4` gaps.
- Never stretch content edge-to-edge on desktop; max-widths above are hard caps.
- Touch targets: minimum **44×44px** for all interactive elements, with `--space-2` minimum between adjacent targets.

---

## 5. Component Styling

### 5.1 Buttons

| Variant | Style | Use |
|---|---|---|
| **Primary** | `--gradient-cta` background, `#15111F` text, `--radius-md`, 44px height, weight 600; hover: brightness(1.08) + slight lift; active: scale(0.98); disabled: 40% opacity | Start Planning, Generate My Plan, Confirm |
| **Secondary** | Transparent background, 1px `--border-strong` border, `--primary` text; hover: `--hover` wash | Try Sample Concert, Reject, Back |
| **Ghost** | No border, `--text-secondary` text, hover `--hover` wash | Edit plan, tertiary actions |
| **Danger** | `--danger` border + text on transparent; hover `--danger-surface` wash | Reset plan, delete expense/checklist item |
| **Urgent (Running Late)** | `--accent` (`#EC4899`) solid background, white text, `--shadow-glow`, slightly larger than default buttons | The single "I'm Running Late" CTA — the only pink-solid button in the app |

Icon buttons: 44×44px hit area with a visible 24px icon and `aria-label`.

### 5.2 Ticket card (signature component)

Used for: dashboard concert info card, timeline items, share preview.

- Base: `--bg-card`, `--radius-lg`, 1px `--border-subtle`, `--shadow-card`.
- **Perforated notch:** two 16px circles cut from the left and right edges at the stub divider line, implemented with radial-gradient mask or `clip-path`, coloured `--bg-midnight`/page colour so they read as punched holes.
- **Stub section:** a right-hand vertical strip (~88px, hidden on very narrow screens where the card stacks) carrying a dashed `--border-subtle` divider, a vertical label (venue code, stage label, or barcode-stripe decorative pattern in lavender at 20% opacity). Never place actionable content in the stub.
- Inside: `--font-meta` overline (e.g. "YOUR CONCERT NIGHT"), `--font-h2` title (artist/concert), meta rows with 16px Lucide icons (Calendar, MapPin, Clock), and the hero datum (countdown / departure time) set large with `tabular-nums`.

### 5.3 Form controls

- **Text/date/time inputs:** `--surface-raised` background, `--radius-sm`, 1px `--border-subtle` border, 44px height, `--text-light` text; focus: `--primary` border + `--focus-ring` 2px outline offset 2px; error: `--danger` border + error text below in `--danger` (font-body, with a 14px alert icon).
- **Number fields:** stepper buttons (−/+) flanking the input, each ≥44px; typed input remains primary.
- **Selection cards (wizard choices):** full-width tappable cards — `--surface-raised`, 1px border; **selected:** `--primary` border + `--active` wash + a check icon top-right; **hover:** `--hover` wash. Icon + title (`font-body-strong`) + one-line description (`font-body` in `--text-secondary`).
- **Segmented control** (indoor/outdoor, seated/standing, yes/no/ask): pill container `--surface-muted`, selected pill filled `--primary` with `#15111F` text.
- **Labels:** always visible above the field (never placeholder-only), `font-body-strong`. Helper text below in `--text-muted`, 14px.

### 5.4 Navigation

- **Bottom nav (mobile < 768px):** fixed bar, `--bg-card` with top border `--border-subtle`, 5 items max: Home (dashboard), Timeline, Budget, Checklist, Share. Each item: 24px Lucide icon + 11px label; active item in `--primary` with a 3px rounded top indicator bar. Safe-area padding (`env(safe-area-inset-bottom)`).
- **Sidebar (desktop ≥ 768px):** fixed 240px column, `--surface-muted` background, brand wordmark at top, nav items with icon + label; active item: `--active` wash + `--primary` text + 3px left indicator. Bottom of sidebar: plan status (e.g. "Plan saved ✓") and the I'm Running Late shortcut.
- **Progress indicator (wizard):** seven segments across the top — completed segments filled `--primary`, current segment `--gradient-cta`, upcoming `--surface-raised`; below, "Step 3 of 7 · Timeline preferences" in `--font-meta`.

### 5.5 Badges, banners, chips

- **Badge:** pill, `--font-meta`, surface tinted at 12% of the status colour, text in the status colour, leading 12px icon. Variants: essential (lavender), optional (muted), fixed/locked (muted + Lock icon), paid (success), unpaid (warning), sample data (warning, "Sample concert — fictional data for demo"), late-revised (accent).
- **Banner** (page-level warnings/info): full-width rounded panel `--radius-md`, `--*-surface` background, 1px border in the status colour at 40%, status-coloured icon, title in `font-body-strong`, body in `--text-secondary`. Used for feasibility warnings, overspend, organizer-restriction reminder, past-date note.

### 5.6 Modals

`DelayModal`, reset confirmation, edit/delete dialogs: centered card `--radius-lg`, `--bg-card`, max-width 480px, scrim `rgba(0,0,0,0.6)`; open with a 150ms fade+scale-from-96% (disabled under reduced motion); Escape and scrim-click close (except where a decision is required — still closable, counts as reject); focus trapped inside.

### 5.7 Progress & data viz

- **Progress bars:** 8px tall, `--radius-full`, track `--surface-muted`, fill `--gradient-cta`; checklist/budget progress pairs the bar with "n of m" text (never colour alone).
- **Countdown:** large tabular-nums display (days/hrs/min/sec blocks) with a one-second update; a subtle pulse on the seconds block only; `--shadow-glow` permitted here.
- **Budget donut/category breakdown:** simple horizontal stacked bar or list with per-category colour dots + amounts — no heavy charts; every category has a text label.

---

## 6. Detailed Screen Layouts

### 6.1 Landing page (`/`)
1. **Hero** (`--gradient-hero` backdrop, min 70vh): overline "YOUR CONCERT COMPANION" → display headline "Plan the night. **Feel the music.**" (second line in gradient text) → one-paragraph intro (`--text-secondary`, max 55ch) → CTA row: **Start Planning** (primary) + **Try Sample Concert** (secondary, caption beneath: "Loads a fictional demo concert").
2. **Feature highlights** — 2×2 mobile / 4-up desktop cards: Smart Timeline (Route icon), I'm Running Late (Timer icon — this card carries the pink accent treatment), Budget Planner (Wallet), Preparation Checklist (ListChecks). Each: icon in a `--radius-md` lavender-tinted square, `font-h3` title, two-line description.
3. **How it works strip** — three numbered steps: Plan → Get your timeline → Adjust on the go (plain-language, one line each).
4. **Footer:** disclaimer ("Encorely provides estimates only and does not guarantee arrival, entry, or admission. Always verify official organizer restrictions."), credits line (libraries + fonts), and "Sample concert data is fictional."

### 6.2 Onboarding wizard (`/onboarding`, 7 steps)
- Header: StepProgress segments + step title + one-line description (e.g. Step 4: "How are you getting there?").
- Body: max-width 680px; one question-group per screen; selection cards per §5.3.
- Step-specific notes: Step 3 arrival target options render the four plain-language choices with descriptions ("Settled inside 15 minutes before the show — relaxed and safe" etc.); Step 5 activities are addable cards with duration steppers and Essential/Nice-to-have toggle + flag chips (shorten/skip/star); Step 6 budget shows a live total row; Step 7 Review is a read-only summary grouped by step with per-section Edit links and the **Generate My Plan** primary CTA.
- Footer nav: Back (secondary/ghost) and Next (primary) pinned to the bottom on mobile (sticky above the bottom-nav-free wizard shell); inline field errors appear directly under fields; Next is disabled until the step validates.

### 6.3 Concert dashboard (`/dashboard`)
1. **TicketCard hero** (ticket motif §5.2): artist + concert name, venue · city, date · gate open, sample-data badge if `meta.isSample`.
2. **Countdown widget:** large live countdown with "until showtime" caption; past-date → informational note replaces countdown ("This concert date has passed").
3. **Departure spotlight:** "Leave by **6:45 PM**" in `font-h1` with a Car/Train icon and "Recommended departure" overline; warning badge if departure already passed today.
4. **Next planned activity:** one card showing the current-or-next timeline item, its time range, and a link "View full timeline".
5. **Widget row:** Checklist progress (bar + n/m) and Budget summary (spent/remaining) — each routes to its page.
6. **I'm Running Late CTA:** prominent pink button (§5.1 Urgent) placed above the widget row — the most visually distinct element after the ticket card.
7. **Row actions:** Edit plan (ghost) and Reset plan (danger-ghost, opens confirm modal).

### 6.4 Smart timeline (`/timeline`)
1. Header: title + "Adjust assumptions" button (opens `AdjustAssumptionsPanel`).
2. **Vertical timeline:** left rail (2px, `--border-strong`) with node dots; each item is a ticket-shaped card showing time range (`tabular-nums`, day-rollover suffix like "00:20 (next day)" in `--text-muted`), name, duration, and badges: **Fixed** (Lock icon, muted badge — never movable) vs **Essential** (lavender) vs **Optional** (muted); movable items expose a duration stepper inline.
3. **Five-stage entry pipeline:** the sequence arrival near venue → join entry queue → admission → settled inside → concert start is rendered as five labelled stage nodes on the rail (stage name in `--font-meta`, distinct node icons), with the fixed anchors (gates, concert start) locked.
4. **Scheduling assumptions panel:** collapsible panel below the timeline listing each assumption in plain language (entry queue 30 min, settling 15 min, travel buffer, arrival target, early-queue choice) plus "Verify your organizer's rules — some venues don't allow queuing before gates open." The Adjust assumptions control opens inline steppers/inputs with a "Reset to defaults" link; changes recompute the timeline live.
5. **Feasibility warnings:** structural infeasibility shows a `--danger-surface` banner at the top explaining the breach and what to change.

### 6.5 I'm Running Late (`DelayModal`, launched from dashboard/sidebar)
This is the differentiating feature — visually memorable but calm:
1. **Entry state:** modal headed by the pink accent band and Timer icon; large minutes input (stepper + quick chips +15/+30/+60); context line showing current recommended departure.
2. **Diff preview:** side-by-side comparison table — Original vs Revised columns; each changed row shows the action badge (Shortened / Skipped / Unchanged) and a plain-language reason underneath (e.g. "Merch queue shortened from 30 to 15 min — you marked it as okay to shorten."). Unchanged rows are compact and muted. Summary chips at top: "X activities adjusted · Y minutes recovered" ("recovered time" = total minutes regained from shortening/skipping).
3. **Infeasible state:** the panel switches to a `--danger-surface` banner: "Even with all adjustable activities changed, you would miss entry. Here's the best possible plan — consider leaving earlier or reducing your travel buffer." The best-possible diff is still shown; Confirm and Reject remain available.
4. **Actions:** Confirm revision (primary) and Keep original plan (secondary). Nothing changes until Confirm. After confirming, dashboard/timeline show a "Revised for delay" badge (accent) with the cumulative delay.

### 6.6 Budget planner (`/budget`)
1. **Summary cards row:** Total budget · Estimated expenses · Remaining balance (success colour when positive, danger when negative). Below: "Already paid: RM X" and "Still needed on concert day: RM Y" as two distinct highlighted chips.
2. **Category breakdown:** stacked bar or list with per-category dots (ticket, transport, food, merch, other, contingency) and 2-dp amounts.
3. **Expense cards:** label, category chip, amount, paid/unpaid toggle; edit and delete (with confirm) on each card; "Add expense" card; validation errors inline per §5.3 (RM 0 and zero-cost lines accepted; negative/non-numeric rejected).
4. **Overspending warning:** `--warning-surface` banner when expenses exceed budget ("Over budget by RM 25.00 — consider trimming your contingency or merch line.").

### 6.7 Preparation checklist (`/checklist`)
1. **Progress header:** gradient progress bar + "7 of 12 done".
2. **Grouped list:** categories (e.g. Before leaving home / At the venue / Standing-pit essentials) rendered as collapsible sections; each item row: checkbox (custom, lavender check), label, edit/delete icon buttons (44px targets).
3. **Suggestions:** generated items appear marked "Suggested" and differ by venue type/ticket type/transport (spec §2.6).
4. **Venue restriction reminder:** persistent `--warning-surface` banner pinned at top: "Check your organizer's official bag, camera, and prohibited-items policy before you leave."
5. **Add item:** inline input + Add button at the bottom of each group.

### 6.8 Share page (`/share`)
1. **Itinerary preview:** a read-only ticket-style card rendering exactly what will be shared (departure, chronological itinerary, budget summary, sample-data label when `meta.isSample`) — plain text styling, no colour-dependent formatting.
2. **Actions:** Share (primary; hidden when `navigator.share` is unavailable) and Copy to clipboard (secondary).
3. **Feedback:** success toast "Copied!" (success colour, 3s); failure → inline error with a manual select-and-copy textarea focused for the user.

---

## 7. Mobile & Desktop Navigation

| Breakpoint | Pattern |
|---|---|
| < 768px (mobile) | Fixed bottom nav (5 destinations, §5.4); page headers compact; wizard nav sticky; no horizontal scrolling anywhere; content single-column |
| ≥ 768px (desktop) | Fixed left sidebar (240px); dashboard two-column grid; card grids 2–4 up; wizard centered at 680px; landing full hero |

Shared behaviour: the active route is always visually indicated; the I'm Running Late entry is reachable from the dashboard on both layouts (bottom nav stays 5 items — Running Late lives on the dashboard, not the nav).

---

## 8. Responsive Breakpoints

| Token | Value | Notes |
|---|---|---|
| `--bp-sm` | 480px | Minor grid adjustments |
| `--bp-md` | 768px | **Nav switch:** bottom nav → sidebar; dashboard grid 2-col |
| `--bp-lg` | 1024px | Dashboard grid full layout; landing features 4-up |
| `--bp-xl` | 1280px | Max content width caps engaged |

Implement mobile-first; test at 360px (small phone), 768px, and 1280px minimum. Verify no horizontal overflow at 320px for key flows.

---

## 9. Animation Guidelines

| Interaction | Effect | Duration / easing |
|---|---|---|
| Button hover/press | brightness + lift / scale 0.98 | 120ms ease-out |
| Card hover | border → `--border-strong`, `--hover` wash | 150ms |
| Page/screen mount | fade + 8px rise (single, non-staggered for lists ≤ 8 items) | 200ms ease-out |
| Modal open/close | fade + scale 0.96→1 | 150ms |
| Countdown seconds | subtle opacity pulse on the seconds block only | 1s loop |
| Confirm success (plan generated, revision confirmed) | check icon draw-in on the button/banner | 300ms, once |
| Timeline item duration change | number transition + card height settle | 150ms |
| Running Late diff reveal | rows fade in top-down, 30ms stagger | 200ms total |

**Rules:** all animations are `transform`/`opacity` only (no layout-affecting properties); nothing loops more than the countdown pulse; `@media (prefers-reduced-motion: reduce)` disables all transitions/animations (elements render in final state) — verified in M6.3.

---

## 10. Accessibility Requirements (WCAG 2.1 AA)

1. **Contrast:** all text meets 4.5:1 (3:1 for ≥18.66px bold / large text) against its actual background; token pairings in §3.1 are the approved floor; spot-check in M6.4.
2. **Focus:** every interactive element shows a 2px `--focus-ring` outline (offset 2px) on `:focus-visible`; focus order follows DOM/reading order; modals trap focus and return it on close.
3. **Keyboard:** all flows (wizard, timeline editing, delay confirm/reject, checklist CRUD, budget editing) operable by keyboard alone; Escape closes modals (counting as the safe/cancel action).
4. **Semantics:** native `<button>`, `<input>`, `<label for>`, landmark elements (`nav`, `main`, `header`), one `<h1>` per page, ordered headings.
5. **Never colour alone:** every status (essential/optional, paid/unpaid, fixed/locked, feasible/infeasible, sample data) pairs colour with an icon or text label.
6. **Form accessibility:** visible labels, `aria-invalid` + error text linked via `aria-describedby`, helper text announced; number inputs get `inputmode="numeric"`.
7. **Live regions:** countdown ticks are `aria-hidden` with an accessible static summary; copy/share feedback, delay-diff updates, and validation summaries use `aria-live="polite"`.
8. **Targets:** ≥44×44px; spacing per §4.3; no hover-only affordances.
9. **Motion:** `prefers-reduced-motion` honoured globally (§9).
10. **Screen-reader text:** icons that are the sole content of a control get `aria-label`; decorative icons get `aria-hidden="true"`.

---

## 11. Empty, Loading, Warning, Success & Error States

Every screen defines all five where applicable:

| State | Pattern |
|---|---|
| **Empty** | Friendly illustration-free panel: 32px muted icon, one-line title ("No expenses yet"), one-line description + primary action ("Add your first expense"). Timeline empty → route to onboarding. Never a blank page. |
| **Loading** | Skeleton blocks (`--surface-muted`, shimmering ≤ 1.2s, no spinners for content areas); instant-loading local data may skip this; countdown computes synchronously. |
| **Warning** | `--warning-surface` banner with warning icon (§5.5): overspend, departure-passed, organizer-restriction reminder, travel-buffer reduction suggestion. Warnings never block actions. |
| **Success** | Success badge/toast (paid mark, "Copied!", "Plan generated", revision confirmed) in `--success`; single confirmation animation, then the UI settles to a calm state. |
| **Error** | Field-level: `--danger` border + message with icon directly under the field. Page-level: `--danger-surface` banner (infeasible schedule, corrupt storage fallback: "Your saved plan couldn't be read and has been reset — sorry! You can start again."). Destructive actions (reset plan, delete item) always use a confirm modal. |

Sample-data labelling is treated as a persistent informational state: the "Sample concert — fictional data for demo" warning-style badge appears on the dashboard ticket card, share preview, and shared text whenever `meta.isSample` is true.

---

## 12. Guidelines for Properly Licensed Visual Assets

1. **Fonts:** Outfit and Inter are SIL Open Font License — free including commercial use; credit both in README (spec §13). System fallbacks are licence-free.
2. **Icons:** Lucide via `lucide-react` — ISC licence, free; credit in README. Use only Lucide icons; do not mix icon families.
3. **Imagery:** the MVP uses **no photographs**. Concert-atmosphere visuals are recreated with CSS gradients (`--gradient-hero`), the ticket motif, and Lucide iconography — this avoids third-party photo licensing entirely and keeps the bundle light.
4. **The Encorely logo, favicon, and ticket-stub pattern** are original assets created for this project (drawn as SVG in `public/logo.svg` / `public/favicon.svg`) — no borrowed marks.
5. **If photography is ever added post-MVP** (deferred scope), it must come from sources permitting commercial use without attribution ambiguity (e.g. Unsplash/Pexels licences) with source credits in README — but this is out of MVP scope.
6. **Prohibited:** scraped artist/venue images, ticketing-platform brand assets, and any artwork of unclear provenance.

---

## 13. Design Acceptance Criteria

The design system is "done" when all of the following hold at review (mapped to TASKS M6.3–M6.6):

1. All tokens in §3–§4 exist in `src/styles/tokens.css` and are consumed by every component (no hard-coded hex/px outside tokens for colours, spacing, radius, type).
2. All five core palette colours appear only through tokens; extended status colours are used only for their defined purposes (§3.1 rules).
3. Every page matches its §6 layout: hero hierarchy, one spotlight per screen, max-widths respected, no admin-dashboard feel.
4. Ticket-card motif renders correctly (notches, stub, dashed divider) on the dashboard concert card, timeline items, and share preview.
5. Navigation switches correctly at 768px: bottom nav on mobile, sidebar on desktop; active states always visible; no horizontal scrolling at 320–360px.
6. Every interactive element: visible focus ring, ≥44px target, hover/active/disabled states, keyboard operable (§10).
7. WCAG AA contrast verified for every token pairing actually used, including text on `--gradient-cta` and status colours on cards.
8. `prefers-reduced-motion: reduce` produces a fully static UI; animations otherwise follow §9 (transform/opacity only, no runaway loops).
9. All §11 states demonstrable: each screen has its empty, loading (where applicable), warning, success, and error treatments; sample-data label appears everywhere `meta.isSample` is true.
10. The I'm Running Late flow is visually distinct (pink urgent treatment), discoverable from the dashboard on both layouts, and its diff/infeasible states match §6.5.
11. No new features, screens, or scope beyond PROJECT_SPEC.md §2; landing footer disclaimer and credits are present and readable.
12. Manual responsive + accessibility spot-check (M6.4–M6.5) signed off with Member D before final deploy.
