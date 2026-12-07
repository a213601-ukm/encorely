/**
 * planState.js — Encorely wizard draft + plan-update helpers (pure logic,
 * zero React imports).
 *
 * These functions back the M2 PlanContext: they know how to turn a validated
 * wizard draft into a stored plan, how to open an existing plan for editing,
 * and how to preserve confirmed delay metadata when only budget/checklist
 * fields change. All existing business rules (validation, scheduling, budget,
 * checklist) live in their own modules and are reused here — no duplicated
 * business logic.
 */

import { validatePlan } from './validation.js'
import { invalidateBaseline } from './late.js'

/** Fields that define the delay baseline. Only changes here invalidate late state. */
export const SCHEDULING_INPUT_FIELDS = [
  'concert',
  'timelinePrefs',
  'transport',
  'activities',
]

let activityCounter = 0

/**
 * Stable unique activity id. Wizard-created activities get deterministic
 * "act_wizard_N" ids (N unique within this app session); custom activities
 * created later on the checklist page use their own scheme.
 *
 * @returns {string}
 */
export function newActivityId() {
  activityCounter += 1
  return `act_wizard_${activityCounter}`
}

let expenseCounter = 0

/**
 * Stable unique expense id ("exp_wizard_N").
 * @returns {string}
 */
export function newExpenseId() {
  expenseCounter += 1
  return `exp_wizard_${expenseCounter}`
}

/**
 * Build an activity object in the shared schema from wizard inputs.
 *
 * Defaults per spec §5: minDurationMinutes = half the planned duration
 * (or 0 for very short activities), canShorten/canSkip/preferred only apply
 * to optional activities; essential activities are never shortenable or
 * skippable (validation invariant).
 *
 * @param {object} input - {id, name, category, location, durationMinutes, priority, canShorten, canSkip, preferred, minDurationMinutes}
 * @returns {object} schema-conformant activity
 */
export function buildActivity(input) {
  const duration = input.durationMinutes
  const suggestedMin = Math.floor(duration / 2)
  const minDuration =
    input.minDurationMinutes !== undefined && input.minDurationMinutes !== null
      ? input.minDurationMinutes
      : suggestedMin
  const isEssential = input.priority === 'essential'
  return {
    id: input.id,
    name: input.name,
    category: input.category,
    location: input.location,
    durationMinutes: duration,
    minDurationMinutes: isEssential ? null : minDuration,
    priority: input.priority,
    canShorten: isEssential ? false : input.canShorten !== false,
    canSkip: isEssential ? false : input.canSkip === true,
    preferred: isEssential ? false : input.preferred === true,
  }
}

/**
 * Create a plan object from a validated wizard draft.
 *
 * The timeline is NEVER stored (it is always derived); only the baseline
 * departure snapshot exists in the late block when a delay has been
 * confirmed. A fresh generation starts with a clean late state.
 *
 * @param {object} draft - full wizard draft (concert, timelinePrefs, transport, activities, budget)
 * @param {object} [options] - { existing (plan to preserve meta/checklist/late from) }
 * @returns {object} plan conforming to PROJECT_SPEC §5
 */
export function createPlanFromDraft(draft, options = {}) {
  const existing = options.existing || null
  const nowIso = new Date().toISOString()
  const late = existing?.late?.delayMinutes != null
    ? existing.late
    : { delayMinutes: null, baselineDeparture: null, revision: 0, confirmedAt: null }
  return {
    version: 1,
    settings: {
      timezone: existing?.settings?.timezone || 'Asia/Kuala_Lumpur',
    },
    concert: { ...draft.concert },
    timelinePrefs: { ...draft.timelinePrefs },
    transport: { ...draft.transport },
    activities: draft.activities.map((a) => ({ ...a })),
    budget: {
      totalBudget: draft.budget.totalBudget,
      items: draft.budget.items.map((item) => ({ ...item })),
    },
    checklist: existing ? (Array.isArray(existing.checklist) ? existing.checklist.map((c) => ({ ...c })) : []) : [],
    late,
    meta: {
      createdAt: existing?.meta?.createdAt || nowIso,
      updatedAt: nowIso,
      isSample: existing?.meta?.isSample === true,
    },
  }
}

/**
 * Check whether two plans differ in any delay-baseline-relevant scheduling
 * input (concert timings, timeline preferences, transport, activities).
 * Budget and checklist changes are deliberately excluded — they must never
 * invalidate a confirmed delay revision.
 *
 * @param {object} a - plan A
 * @param {object} b - plan B
 * @returns {boolean} true when the scheduling inputs differ
 */
export function schedulingInputsChanged(a, b) {
  for (const field of SCHEDULING_INPUT_FIELDS) {
    if (JSON.stringify(a?.[field]) !== JSON.stringify(b?.[field])) {
      return true
    }
  }
  return false
}

/**
 * Update a stored plan from an edited wizard draft, preserving:
 *   - checklist items and progress,
 *   - meta (createdAt, isSample),
 *   - confirmed delay metadata (late) when only budget/checklist fields
 *     changed — and clearing it (invalidateBaseline) when relevant scheduling
 *     inputs changed, so the next generation recalculates from scratch.
 *
 * @param {object} draft - edited wizard draft (validated)
 * @param {object} previousPlan - the plan as currently stored
 * @returns {object} updated plan
 */
export function updatePlanFromDraft(draft, previousPlan) {
  const candidate = createPlanFromDraft(draft, { existing: previousPlan })
  if (schedulingInputsChanged(previousPlan, candidate)) {
    return invalidateBaseline(candidate)
  }
  return candidate
}

/**
 * A draft is submittable only when it passes full plan validation.
 * The caller (wizard) refuses to overwrite a saved plan otherwise.
 *
 * @param {object} draft
 * @returns {{valid: boolean, errors: Array<{field: string, message: string}>}}
 */
export function validateDraft(draft) {
  return validatePlan(createPlanFromDraft(draft))
}

// ---------------------------------------------------------------------------
// M3 plan-update helpers (timeline duration editing + assumption edits).
// All are pure: they return a NEW plan and never mutate the input.

/**
 * Change a single activity's planned duration on a saved plan (timeline
 * duration editing, spec §2.3). Guards the schema invariants: duration is a
 * whole number >= 1, and minDurationMinutes never exceeds the new duration.
 * Returns the input plan unchanged when the guard fails (callers validate
 * first in the UI so an invalid edit can never be saved).
 *
 * @param {object} plan
 * @param {string} activityId
 * @param {number} durationMinutes
 * @returns {object} new plan
 */
export function setActivityDuration(plan, activityId, durationMinutes) {
  if (
    typeof durationMinutes !== 'number' ||
    !Number.isInteger(durationMinutes) ||
    durationMinutes < 1
  ) {
    return plan
  }
  const activities = (plan.activities || []).map((activity) => {
    if (activity.id !== activityId) return activity
    const next = { ...activity, durationMinutes }
    if (
      typeof activity.minDurationMinutes === 'number' &&
      activity.minDurationMinutes > durationMinutes
    ) {
      next.minDurationMinutes = durationMinutes
    }
    return next
  })
  return { ...plan, activities }
}

/**
 * Edit advanced scheduling inputs (Adjust Assumptions panel, spec §2.3):
 * entry queue minutes, settling buffer, travel minutes, travel buffer, and
 * the early-queue resolution ('ask' resolves to a concrete choice here
 * because the panel's options are explicit). Returns a NEW plan; invalid
 * values are ignored (the UI validates first). Delay-baseline invalidation
 * is NOT applied here — updatePlan handles it via schedulingInputsChanged.
 *
 * @param {object} plan
 * @param {object} patch - { entryQueueMinutes?, settleMinutes?, travelMinutes?, bufferMinutes?, earlyQueue? }
 * @returns {object} new plan
 */
export function applyAssumptionPatch(plan, patch) {
  const clampInt = (value, min) =>
    typeof value === 'number' && Number.isInteger(value) && value >= min ? value : null
  const timelinePrefs = { ...plan.timelinePrefs }
  if (clampInt(patch.entryQueueMinutes, 0) !== null) {
    timelinePrefs.entryQueueMinutes = clampInt(patch.entryQueueMinutes, 0)
  }
  if (clampInt(patch.settleMinutes, 0) !== null) {
    timelinePrefs.settleMinutes = clampInt(patch.settleMinutes, 0)
  }
  const transport = { ...plan.transport }
  if (clampInt(patch.travelMinutes, 1) !== null) {
    transport.travelMinutes = clampInt(patch.travelMinutes, 1)
  }
  if (clampInt(patch.bufferMinutes, 0) !== null) {
    transport.bufferMinutes = clampInt(patch.bufferMinutes, 0)
  }
  if (patch.earlyQueue === 'yes' || patch.earlyQueue === 'no' || patch.earlyQueue === 'ask') {
    timelinePrefs.earlyQueue = patch.earlyQueue
  }
  return { ...plan, timelinePrefs, transport }
}

/**
 * True when the wizard should show the past-date advisory.
 * @param {object} draft
 * @param {Date} [now]
 * @returns {boolean}
 */
export function isDraftDatePast(draft, now = new Date()) {
  const date = draft?.concert?.date
  if (typeof date !== 'string') return false
  return daysBetweenLocal(date, toLocalDateKey(now)) > 0
}

// Local helpers (avoid importing time.js's MYT-based "now" — the past-date
// advisory in the wizard is a soft UI hint, and generateTimeline's authoritative
// advisory uses the Malaysia clock).
function toLocalDateKey(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function daysBetweenLocal(from, to) {
  const a = Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1, Number(from.slice(8, 10)))
  const b = Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 1, Number(to.slice(8, 10)))
  return Math.round((b - a) / 86400000)
}
