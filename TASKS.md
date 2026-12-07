# TASKS.md — Encorely

Checkbox task backlog for the approved MVP, organized by milestone.

**Team:** Member T (technical — ILMUcode workspace: implementation, tests, GitHub, deployment) · Member D (non-technical — research, branding, content, user testing, documentation, demo video).

**Deadline:** 8 December 2026, 11:59 AM MYT. **Feature freeze:** 8 December 2026, 09:59 AM MYT (2 hours before deadline).

**Working agreement:** one GitHub repository, one local workspace (`C:\JomBina2026\Encorely`), official GitHub Actions Pages deployment only, deploy-first strategy (M0), stretch features strictly deferred until the MVP is complete.

**Spec reference:** every task below traces to PROJECT_SPEC.md — features (§2), schema (§5), scheduling (§7), Running Late (§8), validation (§9), testing (§11), deployment (§12).

---

## Milestone M0 — Scaffold & Deploy Pipeline (deploy-first)

**Owner: T. DoD: skeleton reachable at the GitHub Pages URL.**

- [x] M0.1 Create GitHub repository (single repo for the whole project) — public repo `a213601-ukm/encorely`, connected to the existing local repo, history preserved
- [x] M0.7a First push to `origin/main` (tests + production build verified before push; no force-push)
- [x] M0.2 Scaffold Vite + React 18 + JavaScript project, with `vite.config.js` `base: './'` (scaffolded file-by-file to preserve docs; `npm create vite` skipped to avoid overwriting existing files)
- [x] M0.3 Install and verify dependencies: `react-router-dom`, `lucide-react`, `vitest` (+ react, react-dom, @vitejs/plugin-react, vite)
- [x] M0.4 Create HashRouter routing shell: `/`, `/onboarding`, `/dashboard`, `/timeline`, `/budget`, `/checklist`, `/share` (unimplemented routes show an explicit "under development" placeholder; nav links hidden until implemented)
- [x] M0.5 Set up `styles/tokens.css` (approved palette + spacing/typography tokens; WCAG AA contrast of actual token pairings verified computationally) and `styles/base.css` (+ `components.css`, `responsive.css` with bottom-nav/sidebar switch at 768px)
- [x] M0.6 Add `.gitignore`, `README.md` (credits per spec §13), `public/favicon.svg` (+ original `public/logo.svg`)
- [x] M0.7 Create `.github/workflows/deploy.yml`: checkout → `npm ci` → `npm run test` → `npm run build` → `actions/upload-pages-artifact` → `actions/deploy-pages`, permissions `pages: write` + `id-token: write`, environment `github-pages` (Node.js 22 LTS in CI)
- [x] M0.8 Configure repo Settings → Pages → Source: **GitHub Actions** (one-time manual step)
- [x] M0.9 Push to `main`, verify the deployed skeleton URL loads — **pipeline proven before feature work begins** (live: https://a213601-ukm.github.io/encorely/ — HTML, JS, CSS, favicon all 200 at the `/encorely/` subpath; HashRouter deep-route 404 expected and safe)

## Milestone M1 — Pure Logic & Full Test Suite

**Owner: T. DoD: `npm run test` green; no React imports anywhere in `src/logic/`.**

- [x] M1.1 `logic/time.js` — HH:MM ↔ minutes-from-midnight-of-concert-date conversion; negative values; values > 1440; `formatTime()` with day-rollover labels; midnight rollover in both directions (Malaysia UTC+8 fixed-offset event math, injectable clock for advisory comparisons)
- [x] M1.2 `logic/validation.js` — gate ≤ start; positive durations; `minDurationMinutes ≤ durationMinutes`; buffers ≥ 0; date format; activity flags; budget amounts ≥ 0 and numeric (RM 0 total and zero-cost lines valid; negative/non-numeric/NaN rejected)
- [x] M1.3 `logic/schedule.js` — `generateTimeline(plan)`: preferred arrival targets (`firstIn`/`relaxed`/`atStart`/`custom`); five-stage pipeline (arrival near venue → queue join → admission → settled → start); early-queue-before-gate handling; hard clamp admission ≥ gateOpen; near-venue & home activity placement; departure derivation; structural feasibility flags; advisory current-time warnings (past date / departed-already), never blocking. Documented rule (validated in M1 review): a start clock-time earlier than the gate clock-time is read as an **overnight show** (start on the next day) only when the start is before 06:00 — same-evening-looking inputs are rejected, never silently reinterpreted; the reading is surfaced in the scheduling assumptions. Essential inside-venue activities that cannot finish before showtime make the plan structurally infeasible (explicit warning; never silently shortened)
- [x] M1.4 `logic/late.js` — `recalculateLate(plan, delayMinutes)`: revised departure = baseline + delay; forward recalculation; adjustment waterfall (essentials untouched → shorten to min duration, non-preferred first → skip only skippable, preferred last); revalidate all fixed constraints; per-adjustment reasons; infeasible detection with best-possible plan (+ `applyAdditionalDelay`, `snapshotBaseline`, `applyConfirmedRevision`, `invalidateBaseline` for the confirmed-revision lifecycle)
- [x] M1.5 `logic/budget.js` — totals to 2 decimal places, paid vs still-needed, remaining budget, overspend detection (round to 2 dp before comparing) — computed in integer sen to avoid floating-point drift; category totals incl. custom categories; overspend suggestions
- [x] M1.6 `logic/checklist.js` — suggestions by venue type (indoor/outdoor), ticket type (seated/standing), transport method, selected activities; organizer-restriction reminder; stable ids; custom-item and progress preservation on regeneration
- [x] M1.7 `logic/sampleData.js` — fictional sample concert ("Aurora Nights World Tour"), `meta.isSample: true`; demonstrates feasible baseline, recoverable 25-min delay, infeasible 120-min delay, paid+unpaid expenses, checklist generation
- [x] M1.8 `tests/time.test.js` — conversion, negative, > 1440, midnight rollover both directions, MYT fixed-offset epoch math, current-time comparisons
- [x] M1.9 `tests/schedule.test.js` — backward scheduling, five-stage pipeline, **admission never before gate opening** (early-queue and no-early-queue variants), arrival-target variants, activity placement, advisory warnings, purity
- [x] M1.10 `tests/late.test.js` — forward recalc from baseline + delay; waterfall rules; **repeated delay adjustments never double-apply (idempotency)**; explicit additional delay; infeasible detection; diff explanations; preview purity; confirmed-revision lifecycle
- [x] M1.11 `tests/budget.test.js` — 2 dp accuracy (incl. 0.1 + 0.2), **zero-budget scenario**, zero-cost lines, paid vs still-needed, overspend, invalid-amount rejection, custom categories
- [x] M1.12 `tests/validation.test.js` — all constraint rules incl. budget validation cases (invalid calendar dates, contradictory flags, min > planned, NaN/Infinity, essential-skip contradictions)
- [x] M1.13 `tests/persistence.test.js` — full-schema round-trip; **confirmed Running Late revision survives reload and re-derives without compounding**; corrupt-storage fallback to defaults; missing storage; unsupported schema version; sample flag persistence (storage via injectable adapter — React `PlanContext`/hooks deliberately deferred to M2)

## Milestone M2 — Onboarding Wizard & Persistence

**Owner: T. DoD: a full plan can be created, saved, and restored after refresh.**

- [x] M2.1 `context/PlanContext.jsx` + `hooks/useLocalStorage.js` — versioned key `encorely.plan.v1`; load/save; corrupt-data fallback; `updatePlan` / `resetPlan` (built on `logic/persistence.js` + a new pure `logic/planState.js` draft→plan/update layer; timeline/budget/checklist always derived via `generateTimeline` / `calculateBudget` / `buildChecklist`; confirmed delay re-derived through `recalculateLate` so it never double-applies; delay baseline invalidated only when concert/timeline/transport/activities change, budget/checklist edits preserve it; drafts are separate state and never persisted, so an invalid draft can never overwrite a saved plan)
- [x] M2.2 Wizard shell: 7 steps, `StepProgress`, back/next, per-step validation gate, inline field errors (`Onboarding.jsx` + `components/StepProgress.jsx` + `components/FormControls.jsx`)
- [x] M2.3 Step 1 Event — artist, concert name, date, venue, city (required-field + real-calendar-date validation; past dates allowed with an advisory banner)
- [x] M2.4 Step 2 Timings — gate open, start, indoor/outdoor, seated/standing. Verified overnight rule (matches `validation.js` / `schedule.parseEventTimes`): a start clock-time earlier than the gate clock-time is read as an **overnight show (start on the next calendar day) only when the start is before 06:00**; the wizard displays the interpreted date and **requires explicit confirmation** before continuing, and same-evening inversions (e.g. gate 20:00 / start 19:00) are rejected with a clear error — never silently reinterpreted
- [x] M2.5 Step 3 Timeline preferences (simple) — all four arrival targets in plain language (firstIn / relaxed / atStart / custom with minutes-before-start); early-queue yes/no/ask with the organizer-permission note; queue/settle defaults kept out of the wizard (Adjust assumptions panel owns them in M3)
- [x] M2.6 Step 4 Transport — method (drive/LRT/MRT/bus/e-hailing/walk/other), travel minutes, travel buffer (user-entered estimates; no addresses, no live traffic/GPS claims)
- [x] M2.7 Step 5 Activities — 8 suggested activities + custom; duration; essential/optional; shorten/skip/preferred flags with defaults; minimum-duration floor (half duration); stable unique ids (`act_wizard_N`); essential activities can never carry shorten/skip/preferred flags (contradiction-free by construction)
- [x] M2.8 Step 6 Budget — total budget (RM 0 valid) + expense lines with categories and paid/unpaid; live totals from `budget.js` (planned / paid / still needed / remaining, overspend warning as non-blocking advisory); negative and non-numeric amounts rejected inline
- [x] M2.9 Step 7 Review — ticket-style summary with per-section Edit links, real derived departure time (`generateTimeline`) and scheduling warnings; Generate My Plan validates (validatePlan) → saves → navigates to the dashboard
- [x] M2.10 Re-enterable editing: dashboard "Edit plan" pre-fills the wizard (draft built from the saved plan; checklist, meta, and confirmed delay metadata preserved on regeneration unless scheduling inputs changed)
- [x] M2.11 Reset plan with confirmation dialog (cancel keeps the plan; confirm clears storage and returns to the landing page)

**Early implementation (moved forward from M6.2 to ease testing; folded into M6.2 above):**
- [x] Sample concert button — loads `sampleData.js` via `createSamplePlan()` + `buildChecklist()`, routes to the dashboard, labelled "Sample concert — fictional data for demo" (dashboard badge + landing caption); requires confirmation before replacing an existing saved plan

## Milestone M3 — Dashboard & Timeline

**Owner: T. DoD: dashboard shows derived data consistent with logic output.**

- [x] M3.1 `hooks/useCountdown.js` — live countdown to concert start (Malaysia-time epoch target via `time.toEpochMilliseconds`, host-timezone independent; ticking stops once the show has started)
- [x] M3.2 Dashboard: concert info card, countdown, prominent departure time, next planned activity (pure `schedule.nextPlannedActivity`), checklist %, budget summary, prominent pink I'm Running Late CTA, past-date note (advisory), structural + advisory warning banners, Edit Plan / Reset Plan actions
- [x] M3.3 Timeline page: chronological ticket-shaped items; five stages labelled (arrival → queue → admission → settled → concert start); fixed anchors visually locked (Lock badge) and never movable
- [x] M3.4 Timeline duration editing for movable items (inline stepper via pure `planState.setActivityDuration`; min-duration floors respected; edits invalidate the Running Late baseline because they change scheduling inputs, then the timeline re-derives and revalidates)
- [x] M3.5 `AdjustAssumptionsPanel` — entry queue minutes, settle buffer, travel minutes, travel buffer, early-queue resolution; confirm-then-recompute ("Apply and recalculate" + "Reset to defaults"); delay-baseline invalidation stated explicitly when a confirmed revision exists
- [x] M3.6 Scheduling assumptions panel — plain-language assumptions (from `generateTimeline.assumptions`) incl. "verify organizer rules" + fixed-anchor note
- [x] M3.7 Bottom nav (mobile) / sidebar nav (desktop ≥ 768px) — Timeline route enabled; desktop sidebar keeps the plan-status slot

## Milestone M4 — Running Late Flow

**Owner: T. DoD: confirmed delay persists correctly and is idempotent.**

- [x] M4.1 `DelayModal` — delay input (validated whole minutes ≥ 0; stepper + +15/+30/+60 quick chips; total-vs-additional delay distinction: when a revision is confirmed, the field asks for the ADDITIONAL delay and adds it to the confirmed total)
- [x] M4.2 Diff preview — original vs revised side by side; per-adjustment plain-language reasons (from `late.js` diff rows); five-stage recalc shown; summary chips (revised departure, total delay, recovered minutes, settled-inside time); explicit "planning simulation, no GPS/live traffic" language
- [x] M4.3 Confirm/reject — confirm applies `applyConfirmedRevision` via `PlanContext.applyLateRevision` and persists; reject/Back/Escape leaves the plan untouched; nothing changes until Confirm
- [x] M4.4 Baseline snapshot — `late.baselineDeparture` captured on confirm (`applyConfirmedRevision`); cumulative total stored; re-entering the same total never compounds (idempotent `recalculateLate(plan, plan.late.delayMinutes)` re-derivation in PlanContext)
- [x] M4.5 Infeasible state — best-possible plan + explicit "you may miss entry" danger banner; confirm-or-reject both remain available; travel-buffer suggestion shown as advice only, never auto-removed
- [x] M4.6 Re-verify M1.10 idempotency tests against the wired context — M1.10 late.test.js (31 tests) re-run green unchanged; new `tests/integration.test.js` covers context-level flows (assumption edits invalidate the confirmed baseline; budget/checklist edits preserve it; confirmed revision re-derives identically without compounding)

**M3/M4 verification:** 216 automated tests across 10 suites (202 preserved + 14 new integration tests) all green; `npm run build` succeeds. Dashboard and timeline values are pure derivations — no business logic in components. Browser GUI automation was halted at the user's instruction; the owner has since performed a manual browser pass (feedback recorded under M6).

## Milestone M5 — Budget, Checklist, Share

**Owner: T (with D reviewing copy). DoD: all three pages fully functional.**

- [x] M5.1 Budget page — categories, add/edit/delete lines (inline editor with validation; delete confirms), paid/unpaid toggle, totals, remaining, overspend warning with suggestions, "still needed on concert day" split (all 2 dp via the integer-sen budget engine); editable total budget (RM 0 valid); zero-cost expenses accepted; negative/non-numeric amounts rejected with field-level messages; changes persist via `updatePlan` (delay baseline preserved — budget edits never touch scheduling inputs)
- [x] M5.2 Checklist page — suggestions per venue/ticket/transport/activities (from `checklist.js`, labelled by category groups); completion toggles with live progress bar; custom-item add/edit/delete; reset-progress confirmation; persistent organizer-restriction warning banner; custom items and progress survive regeneration (buildChecklist merge semantics); dashboard progress derives from the same plan
- [x] M5.3 Share page — formatted plain-text itinerary built from the actual derived timeline/budget/warnings (departure, chronological items with day-rollover labels, notes, optional budget block); `navigator.share` when available; clipboard copy with "Copied!" feedback; manual select-and-copy textarea fallback; no sensitive data; explicit "no cross-device sync" note
- [x] M5.4 Sample-data label included in shared text when `meta.isSample` (plus preview badge)

**M5 verification:** 216 automated tests across 10 suites all green; `npm run build` succeeds; all routes enabled in both navigation layouts (5-item bottom nav on mobile, sidebar on desktop); every page has an empty state when no plan exists; UnderConstruction placeholder removed — no page uses it anymore.

**M5 notes:** all pages edit the plan through `PlanContext.updatePlan` with pure transforms (no business logic in components, no new schema). The owner's manual browser pass covered these screens (feedback recorded under M6).

## Milestone M6 — Landing, Polish & Final Deploy

**Owner: T (with D on design feedback). DoD: deployed, tested, demo-ready.**

- [x] M6.1 Landing page — hero (tagline + gradient), intro, **Start Planning** + **Try Sample Concert** CTAs (sample labelled fictional), footer disclaimer + credits (implemented with M0 scaffold; polished in M6.3)
- [x] M6.2 Sample concert button — loads `sampleData.js`, routes to dashboard, labelled everywhere it appears (implemented early with M2; deduplicated with M6.1)
- [x] M6.3 Polish pass — ticket-card motif, gradients, subtle animations, `prefers-reduced-motion`, spacing/hierarchy review (desktop grid balance, wider Running Late preview, balanced landing feature cards, WCAG-AA midnight text on the pink Running Late CTA, no admin-dashboard look)
- [x] M6.4 Accessibility — WCAG AA contrast spot-check on all token pairings (computed ratios for every used pairing, incl. badge-accent fix 3.79:1 → 7.36:1 and pink CTA → midnight 5.26:1), focus states, keyboard nav, semantic headings (source-level review done; final visual sign-off with D pending)
- [ ] M6.5 Mobile + desktop responsive verification (real device / emulator pass with D — pending; the owner's manual passes covered desktop and a 390px mobile viewport, but the dedicated device/emulator pass with D is still outstanding)
- [x] M6.6 Manual test script sign-off: wizard, sample, delay confirm/reject, refresh restore, share, navigation — owner's passes (2026-12-07 and 2026-12-08) exercised all flows; the post-fix regression re-verification passed all 11 checks (see the manual regression records below); D's formal initials still to be attached
- [x] M6.7 Full `npm run test` + build + push → final deployed release (243 tests green + build verified + push + Actions deployment verified — recorded in the final release notes below)
- [x] M6.8 README finalized — live URL, problem/users/solution/USP, usage, stack, algorithm summaries, deployment steps, credits, disclaimer, known limitations, ILMUcode/Jom Bina acknowledgement

**M6 bug fixes and improvements (from the owner's manual testing feedback):**

- [x] Suggested checklist items can now be permanently deleted: deleted suggestion ids persist in a backwards-compatible optional `checklistMeta.dismissed` field and are never regenerated (including after refresh, unrelated plan updates, or editing a suggested item); reset-progress clears completion only; fresh plans still generate full suggestions; custom items remain deletable
- [x] Custom checklist items get a category selector (Essentials / Clothing and comfort / Fan items / Transportation / Final preparation / Other) on both create and edit; the category persists after refresh; suggested items keep their generated categories; no new data model
- [x] "Restore original schedule" action (dashboard panel + timeline header) with confirmation whenever a confirmed delay exists — clears confirmed delay metadata, recomputes the baseline schedule from the original inputs, restores original durations and departure, removes revised badges, and persists; budget, checklist, and concert preferences are untouched
- [x] Confirmed-delay state is clearly communicated: total delay, original vs revised departure, and additional delay explicitly labelled as additional
- [x] Running Late modal fixes: current recommended departure shown immediately (was "—"), rescheduled vs shortened vs skipped vs unchanged labels corrected (display only — scheduling algorithm unchanged), wider desktop preview with cancel/back/confirm actions, clearer planning-simulation wording
- [x] Gate opening now appears as a clearly labelled fixed organizer anchor in the timeline; admission is labelled as an estimate (no longer badged fixed)
- [x] Shared itinerary improved: official/estimated stage tags, original departure shown alongside the revised one, clearer disclaimer; checklist ticket item reminds users to verify whether the original digital ticket or dynamic QR code is required (screenshots may not be accepted)
- [x] 23 regression tests added (216 preserved → 239 total); production build verified

**Manual test script sign-off (attach date/initials):**
- [ ] Wizard completes with valid inputs; blocks invalid inputs with clear messages
- [ ] RM 0 budget accepted; negative/non-numeric amounts rejected
- [ ] Confirmed delay persists after refresh; duplicate delay entry does not compound
- [ ] Midnight-crossing plan renders correctly
- [ ] Sample concert labelled as fictional data
- [ ] Share works without `navigator.share`; copy feedback visible
- [ ] No console errors on any page (mobile + desktop)

## Manual testing feedback record (owner's pass, 2026-12-07, pre-M6-fixes)

Exercised manually and working: sample concert dashboard; countdown and recommended departure; dashboard widgets and navigation; Smart Timeline; activity duration editing; Adjust Assumptions; Running Late preview; confirming a 30-minute delay (recovered by shortening optional activities while preserving the essential prayer activity); revised timeline display; budget expense management incl. paid/unpaid and overspending warnings; checklist completion/progress and custom items; copy itinerary into Notepad; budget inclusion in the shared itinerary; desktop layout; mobile viewport at 390px. Budget calculations and overspending warnings were correct in the tested scenarios.

Issues found and fixed in M6: suggested checklist items could not be permanently deleted (fixed); custom items always appeared under Essentials (fixed); no way to restore the original schedule after a confirmed delay (fixed); Running Late modal showed "—" for the current departure, mislabelled shifted activities as "unchanged", and was too narrow on desktop (fixed); gate opening was not shown as an explicit fixed anchor and admission was badged as fixed (fixed).

Pending re-verification after the M6 fixes: checklist deletion persistence after refresh, custom category persistence, restore-original-schedule flow, Running Late modal layout/labels, timeline gate-opening anchor, and the shared itinerary wording — all require a manual browser pass (owner) before final deploy.

## Manual regression testing record (owner's pass, 2026-12-08, post-M6-fixes)

10 of 11 checks passed: checklist deletion persistence (deleted suggestions stay deleted after refresh); custom checklist category selection and persistence; Running Late restoration (original schedule returns, unrelated budget/checklist data preserved, refresh persistence verified, a new delay applies cleanly afterwards); refresh persistence of confirmed delays; and the corrected Running Late modal behaviour.

One bug found and fixed (same day):
- [x] Changing the category of an existing SUGGESTED checklist item did not persist — `buildChecklist` always applied the generated default category, overriding the user's saved choice. Fixed: a saved category that matches the supported list now takes precedence over the generated default (invalid/missing values fall back to the default); applies to suggested and custom items; ids, completion status, and totals unchanged; no duplicates; deleted suggestions still stay deleted. 4 targeted regression tests added.

Verification after the fix: 243 automated tests across 10 suites all green (239 preserved + 4 new); `npm run build` succeeds. Local commit created; final push/deploy still pending.

## Final manual regression record (owner's pass, 2026-12-08, final release approval)

The final manual regression test passed: existing suggested checklist items can be moved between categories and the category changes persist correctly after refresh. **All 11 manual regression checks have now passed.** Encorely is approved for final MVP release.

Final release state: M0–M6 complete; 243 automated tests across 10 suites green; production build verified; commits pushed to `origin/main` and the GitHub Actions Pages deployment verified (run 47864811011 on `7695a9a`, success; HTML/JS/CSS/favicon all HTTP 200 at https://a213601-ukm.github.io/encorely/ with correct relative asset paths — M6.7 done). Real user testing (D4), the demo video (D6), and the submission checklist (D7) remain pending and are intentionally left unmarked — no evidence of external user testing exists yet.

## Feature Freeze — 8 Dec 2026, 09:59 AM MYT

After freeze: bug fixes, copy tweaks, and final deploy **only**. No new features.

## Stretch (post-MVP, only after M0–M6 are complete and deployed)

- [ ] S1 Downloadable itinerary card
- [ ] S2 Multiple saved concerts
- [ ] S3 Calendar export
- [ ] S4 Setlist preparation
- [ ] S5 Fandom colour customization

---

## Team Member D (non-technical) Track

Runs in parallel with milestones; not blocking deployment.

- [ ] D1 User research summary — 3–5 concertgoer interviews; validate problem & Running Late value
- [ ] D2 Branding — finalize name/tagline treatment, tone of voice, feedback on landing page (M6.1)
- [ ] D3 Content — activity suggestion list, checklist suggestions, plain-language microcopy review (wizard steps, assumptions panel, delay explanations)
- [ ] D4 Real user testing — 2–3 testers through the manual script; log issues for T to fix pre-freeze
- [ ] D5 Documentation — user guide / pitch write-up, demo script
- [ ] D6 Demo video — record walkthrough covering problem, solution, Running Late differentiator, sample concert
- [ ] D7 Submission checklist — deployed URL, repo access, video link, all deliverables packaged before 8 Dec 11:59 AM MYT
