/**
 * late.js — Encorely "I'm Running Late" engine (pure logic, zero React imports).
 *
 * recalculateLate(plan, delayMinutes) simulates a departure delay and produces
 * a revised forward-scheduled timeline, using the baseline-snapshot
 * idempotency strategy (PROJECT_SPEC §8).
 *
 * DELAY SEMANTICS (important):
 *   - recalculateLate(plan, delayMinutes): delayMinutes is the TOTAL delay
 *     relative to the ORIGINAL baseline departure — not an increment. It is
 *     always computed from the original plan and original activity durations,
 *     never from a previously revised state. Re-entering the same total delay
 *     (even on a plan with a confirmed revision) yields the identical result
 *     and never compounds.
 *   - applyAdditionalDelay(plan, extraMinutes): the EXPLICIT additional-delay
 *     operation. Only after a confirmed revision, it extends the confirmed
 *     cumulative total (new total = confirmed + extra) and recalculates.
 *
 * PERSISTENCE MODEL: a confirmed revision stores ONLY late metadata
 * (delayMinutes, baselineDeparture, revision, confirmedAt) — activity
 * durations in the plan are never overwritten. The revised timeline is
 * always re-derived via recalculateLate(plan, plan.late.delayMinutes), which
 * is what keeps repeated recalculations idempotent across browser refreshes.
 *
 * HARD GUARANTEES:
 *   - Essential activities are never shortened or skipped.
 *   - Only canShorten activities are shortened, never below
 *     minDurationMinutes. Only canSkip activities are skipped. Preferred
 *     (starred) activities are adjusted LAST.
 *   - Gate opening and concert start are fixed anchors and never move.
 *   - Admission can never occur before gate opening.
 *   - The input plan is never mutated; recalculateLate is a preview.
 *   - No claim of guaranteed admission — infeasible scenarios return the
 *     best-possible plan plus an explicit warning.
 *
 * RECOVERY MODEL: the revised departure (baseline + delay) is fixed — the
 * user cannot leave earlier than they said they will. Therefore only
 * NEAR-VENUE optional activities can recover time (they sit between arrival
 * and queue join). At-home activities are never adjusted to "recover" time
 * because shortening them cannot make the fixed revised departure earlier;
 * inside-venue activities happen after the settled target and cannot affect
 * it. The travel buffer may be SUGGESTED as reducible in warnings but is
 * never automatically removed.
 *
 * M1 scope: departure-delay planning simulation only. No GPS, no live
 * location, no assumptions about the user's actual position or which
 * activities are already completed.
 */

import {
  parseTimeStrict,
  formatTime,
  formatClock,
  isConcertDatePast,
  isConcertDateToday,
  compareWithNow,
} from './time.js'
import { generateTimeline, parseEventTimes } from './schedule.js'

const CLOCK_PATTERN = /^\d{2}:\d{2}$/

/**
 * Recalculate the concert-day schedule for a reported total delay.
 *
 * @param {object} plan - original plan (never mutated)
 * @param {number} delayMinutes - TOTAL delay vs the original baseline departure
 * @param {Date} [now=new Date()] - injectable clock for advisory warnings
 * @returns {{
 *   revisedTimeline: object,
 *   originalTimeline: object,
 *   baselineDeparture: string,
 *   baselineDepartureMinutes: number,
 *   revisedDeparture: string,
 *   delayMinutes: number,
 *   adjustments: Array<{itemId: string, name: string, action: string, from: string, to: string, fromDuration: number, toDuration: number, reason: string}>,
 *   feasible: boolean,
 *   arrivalTargetMet: boolean,
 *   recoveredMinutes: number,
 *   warnings: Array<{type: string, message: string}>,
 * }}
 * @throws {Error} when delayMinutes is negative, non-integer, or non-finite
 */
export function recalculateLate(plan, delayMinutes, now = new Date()) {
  validateDelay(delayMinutes)

  const originalTimeline = generateTimeline(plan, now)
  const baselineMinutes = resolveBaselineDepartureMinutes(plan, originalTimeline)
  const revisedDeparture = baselineMinutes + delayMinutes

  // The settled-inside goal is the ORIGINAL plan's settled time (the arrival
  // target the user committed to, after gate clamping).
  const targetSettled = originalTimeline.minutes.settled

  // Forward-compute the settled time with NO adjustments.
  const unadjusted = forwardStages(plan, revisedDeparture)
  const deficit = unadjusted.settled - targetSettled

  // Adjustment waterfall — recover the deficit from near-venue optional
  // activities only (see RECOVERY MODEL above).
  const { adjustments, overlays, recovered } = applyAdjustmentWaterfall(plan, Math.max(0, deficit))

  const revisedPlan = applyOverlays(plan, overlays)
  const revisedTimeline = buildForwardTimeline(revisedPlan, revisedDeparture, now)

  const settled = revisedTimeline.minutes.settled
  const arrivalTargetMet = settled <= targetSettled
  // Feasibility includes the essential inside-venue constraint computed in
  // buildForwardTimeline (settled ≤ start AND essential inside-venue items
  // finish before showtime).
  const feasible = revisedTimeline.feasible

  const warnings = []
  if (!feasible && settled > revisedTimeline.minutes.start) {
    warnings.push({
      type: 'infeasible',
      message: `Even with all adjustable activities changed, you would be settled inside at ${formatTime(settled)} — after the concert start at ${formatTime(revisedTimeline.minutes.start)}. You may miss entry — consider leaving earlier or reducing your travel buffer.`,
    })
    if (recovered > 0) {
      warnings.push({
        type: 'infeasible',
        message: `Best-possible plan shown: ${recovered} minutes were recovered by shortening or skipping optional activities, but the delay is too large to fully absorb. Essential activities were preserved.`,
      })
    }
  }
  // Carry infeasibility warnings computed inside buildForwardTimeline (e.g.
  // essential inside-venue overrun) into the top-level result, deduplicated
  // by message against warnings already added above.
  for (const w of revisedTimeline.warnings) {
    if (w.type === 'infeasible' && !warnings.some((existing) => existing.message === w.message)) {
      warnings.push(w)
    }
  }
  if (feasible && !arrivalTargetMet) {
    warnings.push({
      type: 'targetMissed',
      message: `Your original arrival target cannot be met: you would be settled inside at ${formatTime(settled)} instead of ${formatTime(targetSettled)}, though still before the concert starts.`,
    })
  }
  if (revisedTimeline.minutes.queueJoin < revisedTimeline.minutes.gateOpen) {
    warnings.push({
      type: 'advisory',
      message: `Queueing would begin at ${formatTime(revisedTimeline.minutes.queueJoin)}, before gates open at ${formatTime(revisedTimeline.minutes.gateOpen)} — verify your organizer's pre-gate queuing rules.`,
    })
  }
  if (!feasible || deficit > recovered) {
    warnings.push({
      type: 'advisory',
      message: 'You could also consider reducing your travel buffer — Encorely never removes it automatically.',
    })
  }

  const delayPhrase = delayMinutes === 0
    ? 'No delay reported.'
    : `You reported running ${delayMinutes} minutes late in total.`

  return {
    revisedTimeline,
    originalTimeline,
    baselineDeparture: formatTime(baselineMinutes),
    baselineDepartureMinutes: baselineMinutes,
    revisedDeparture: formatTime(revisedDeparture),
    delayMinutes,
    adjustments: buildDiffRows(plan, overlays, originalTimeline, revisedTimeline, delayPhrase),
    feasible,
    arrivalTargetMet,
    recoveredMinutes: recovered,
    warnings,
  }
}

/**
 * Explicit additional-delay operation: extends the CONFIRMED cumulative
 * delay total by extraMinutes, then recalculates from the original baseline.
 *
 * Use after a revision has been confirmed (plan.late.delayMinutes is set);
 * a plain recalculateLate(plan, total) call re-states the total instead.
 *
 * @param {object} plan
 * @param {number} extraMinutes - additional minutes on top of the confirmed delay
 * @param {Date} [now]
 * @returns {object} same shape as recalculateLate
 * @throws {Error} when extraMinutes is invalid
 */
export function applyAdditionalDelay(plan, extraMinutes, now = new Date()) {
  validateDelay(extraMinutes, 'Additional delay')
  const confirmed = plan?.late?.delayMinutes ?? 0
  return recalculateLate(plan, confirmed + extraMinutes, now)
}

/**
 * Snapshot the baseline departure for a plan (called once, before the first
 * confirmed delay). Returns a NEW plan object — never mutates the input.
 *
 * @param {object} plan
 * @returns {object} new plan with late.baselineDeparture set (HH:MM clock)
 */
export function snapshotBaseline(plan) {
  const timeline = generateTimeline(plan)
  return {
    ...plan,
    late: {
      ...plan.late,
      baselineDeparture: formatClock(timeline.minutes.departure),
    },
  }
}

/**
 * Produce the plan to persist after the user CONFIRMS a revision.
 *
 * Stores only late metadata (total delay, baseline snapshot, revision
 * counter, timestamp) — the plan's own inputs stay at their ORIGINAL values
 * so every future recalculation starts from the original baseline and
 * original activity durations (spec §8.3). Returns a new plan object.
 *
 * @param {object} plan - the plan the preview was based on
 * @param {object} revision - the CONFIRMED recalculateLate result
 * @returns {object} new plan carrying confirmed late metadata
 */
export function applyConfirmedRevision(plan, revision) {
  const nowIso = new Date().toISOString()
  return {
    ...plan,
    late: {
      delayMinutes: revision.delayMinutes,
      baselineDeparture: formatClock(revision.baselineDepartureMinutes),
      revision: (plan.late?.revision ?? 0) + 1,
      confirmedAt: nowIso,
    },
  }
}

/**
 * Rebuild the delay baseline when fundamental scheduling inputs change
 * (travel duration, activities, timings…). Clears all confirmed delay state
 * so the next plan generation recalculates from scratch. Returns a new plan.
 *
 * @param {object} plan
 * @returns {object} plan with late state reset
 */
export function invalidateBaseline(plan) {
  return {
    ...plan,
    late: {
      delayMinutes: null,
      baselineDeparture: null,
      revision: 0,
      confirmedAt: null,
    },
  }
}

// ---------------------------------------------------------------------------
// internals

function validateDelay(delayMinutes, label = 'Delay') {
  if (typeof delayMinutes !== 'number' || Number.isNaN(delayMinutes)) {
    throw new Error(`${label} must be a number of minutes.`)
  }
  if (!Number.isFinite(delayMinutes)) {
    throw new Error(`${label} must be a finite number of minutes.`)
  }
  if (!Number.isInteger(delayMinutes)) {
    throw new Error(`${label} must be a whole number of minutes.`)
  }
  if (delayMinutes < 0) {
    throw new Error(`${label} cannot be negative.`)
  }
}

/**
 * Resolve the baseline departure in minutes. When a clock-time snapshot
 * exists (late.baselineDeparture, "HH:MM"), align it to the day that makes
 * it closest to the freshly derived candidate departure — this keeps
 * previous-day and next-day baselines correct even though the stored
 * snapshot is a bare clock time.
 */
function resolveBaselineDepartureMinutes(plan, originalTimeline) {
  const stored = plan?.late?.baselineDeparture
  const candidate = originalTimeline.minutes.departure
  if (typeof stored !== 'string' || !CLOCK_PATTERN.test(stored)) {
    return candidate
  }
  const storedMinutes = parseTimeStrict(stored)
  let delta = (storedMinutes - candidate) % 1440
  if (delta > 720) delta -= 1440
  if (delta <= -720) delta += 1440
  return candidate + delta
}

/**
 * Forward-compute the entry stages from a revised departure with the plan's
 * CURRENT (possibly adjusted) activities. Fixed anchors (gate opening,
 * concert start) never move; admission is clamped to gate opening.
 */
function forwardStages(revisedPlan, revisedDeparture) {
  const prefs = revisedPlan.timelinePrefs
  const transport = revisedPlan.transport
  const queueMinutes = prefs.entryQueueMinutes ?? 30
  const settleMinutes = prefs.settleMinutes ?? 15
  const earlyQueueAllowed = prefs.earlyQueue === 'yes'
  // Shared overnight-aware resolver — same reading as generateTimeline.
  const { gateOpenMinutes: gateOpen, startMinutes: start } = parseEventTimes(revisedPlan.concert)

  const travelTotal = transport.travelMinutes + (transport.bufferMinutes ?? 0)
  const arrival = revisedDeparture + travelTotal
  const nearVenueTotal = revisedPlan.activities
    .filter((a) => a.location === 'nearVenue' && !a.skipped)
    .reduce((sum, a) => sum + a.durationMinutes, 0)
  const queueJoinRaw = arrival + nearVenueTotal

  let admission
  let queueJoin
  if (earlyQueueAllowed) {
    // Admission waits for gate opening AND full queue processing.
    admission = Math.max(queueJoinRaw + queueMinutes, gateOpen)
    queueJoin = admission - queueMinutes
  } else {
    // Queue joins at/after gate opening; admission = full queue after join.
    queueJoin = Math.max(gateOpen, queueJoinRaw)
    admission = queueJoin + queueMinutes
  }
  return {
    arrival,
    queueJoin,
    admission,
    settled: admission + settleMinutes,
    gateOpen,
    queueMinutes,
    settleMinutes,
    earlyQueueAllowed,
    travelTotal,
    start,
  }
}

/**
 * Adjustment waterfall (PROJECT_SPEC §8.2): recover up to `needed` minutes
 * from NEAR-VENUE optional activities without touching essentials. Order:
 *   1. Shorten optional canShorten activities — non-preferred first,
 *      preferred last — each only down to minDurationMinutes.
 *   2. Skip optional canSkip activities — non-preferred first, preferred last.
 * Nothing else is ever adjusted automatically (see RECOVERY MODEL).
 *
 * @returns {{adjustments: Array, overlays: Map<string, {durationMinutes: number, skipped: boolean}>, recovered: number}}
 */
function applyAdjustmentWaterfall(plan, needed) {
  const adjustments = []
  const overlays = new Map()
  let recovered = 0
  if (needed <= 0) return { adjustments, overlays, recovered }

  const nearVenueOptional = (plan.activities || []).filter(
    (a) => a.location === 'nearVenue' && a.priority !== 'essential'
  )
  // Adjust non-preferred before preferred.
  const byPreference = (a, b) => Number(a.preferred === true) - Number(b.preferred === true)

  for (const activity of nearVenueOptional.filter((a) => a.canShorten === true).sort(byPreference)) {
    if (recovered >= needed) break
    const minDuration = activity.minDurationMinutes ?? activity.durationMinutes
    const shortenBy = Math.min(activity.durationMinutes - minDuration, needed - recovered)
    if (shortenBy > 0) {
      recovered += shortenBy
      const to = activity.durationMinutes - shortenBy
      overlays.set(activity.id, { durationMinutes: to, skipped: false })
      adjustments.push({
        itemId: activity.id,
        name: activity.name,
        action: 'shortened',
        fromDuration: activity.durationMinutes,
        toDuration: to,
        reason: `Shortened from ${activity.durationMinutes} to ${to} minutes — you marked it as okay to shorten${activity.preferred ? ' (adjusted last because it is starred)' : ''}.`,
      })
    }
  }

  for (const activity of nearVenueOptional.filter((a) => a.canSkip === true).sort(byPreference)) {
    if (recovered >= needed) break
    const duration = overlays.has(activity.id)
      ? overlays.get(activity.id).durationMinutes
      : activity.durationMinutes
    if (duration <= 0) continue
    recovered += duration
    overlays.set(activity.id, { durationMinutes: 0, skipped: true })
    adjustments.push({
      itemId: activity.id,
      name: activity.name,
      action: 'skipped',
      fromDuration: duration,
      toDuration: 0,
      reason: `Skipped entirely — you marked it as okay to skip${activity.preferred ? ' (skipped last because it is starred)' : ''}.`,
    })
  }

  return { adjustments, overlays, recovered }
}

/** Apply waterfall overlays to a copy of the plan (input untouched). */
function applyOverlays(plan, overlays) {
  if (overlays.size === 0) return plan
  const activities = (plan.activities || []).map((activity) => {
    const overlay = overlays.get(activity.id)
    if (!overlay) return activity
    return { ...activity, durationMinutes: overlay.durationMinutes, skipped: overlay.skipped }
  })
  return { ...plan, activities }
}

/**
 * Build the full revised timeline (items + stage times) by forward scheduling
 * from the revised departure. Mirrors generateTimeline's item shape so the
 * UI can render both with the same components.
 */
function buildForwardTimeline(revisedPlan, revisedDeparture, now) {
  const stages = forwardStages(revisedPlan, revisedDeparture)
  const concert = revisedPlan.concert
  const transport = revisedPlan.transport
  const activities = revisedPlan.activities || []

  const home = activities.filter((a) => a.location === 'home' && !a.skipped)
  const nearVenue = activities.filter((a) => a.location === 'nearVenue' && !a.skipped)
  const inside = activities.filter((a) => a.location === 'insideVenue' && !a.skipped)

  const warnings = []
  let feasible = stages.settled <= stages.start
  if (!feasible) {
    warnings.push({
      type: 'infeasible',
      message: `Even with all adjustable activities changed, you would be settled inside at ${formatTime(stages.settled)} — after the concert start at ${formatTime(stages.start)}. You may miss entry — consider leaving earlier or reducing your travel buffer.`,
    })
  }
  // Essential inside-venue activities can never be shortened or skipped, so
  // if they cannot finish before showtime in the revised timeline the
  // revision is infeasible — reported explicitly, never silently adjusted.
  const essentialInside = inside.filter((a) => a.priority === 'essential')
  const essentialInsideEnd = stages.settled + essentialInside.reduce((sum, a) => sum + a.durationMinutes, 0)
  if (essentialInside.length > 0 && essentialInsideEnd > stages.start) {
    feasible = false
    warnings.push({
      type: 'infeasible',
      message: `Your essential inside-venue activities would run until ${formatTime(essentialInsideEnd)}, past the concert start at ${formatTime(stages.start)} — essential activities are never shortened or removed, so consider leaving earlier.`,
    })
  }
  if (isConcertDatePast(concert.date, now)) {
    warnings.push({
      type: 'advisory',
      message: 'This concert date has passed — this plan is shown for reference only.',
    })
  } else if (isConcertDateToday(concert.date, now) && compareWithNow(concert.date, revisedDeparture, now) <= 0) {
    warnings.push({
      type: 'advisory',
      message: 'Revised departure time has already passed — consider leaving now.',
    })
  }

  const items = []
  // Home activities run back-to-back ending at the revised departure.
  let cursor = revisedDeparture
  for (const activity of [...home].reverse()) {
    const start = cursor - activity.durationMinutes
    items.push(activityItem(activity, start, 'home'))
    cursor = start
  }
  items.push({
    kind: 'travel',
    id: 'travel',
    label: `Travel to venue (${transport.method})`,
    start: revisedDeparture,
    duration: stages.travelTotal,
    fixed: false,
    essential: true,
  })
  items.push({
    kind: 'arrival',
    id: 'arrival',
    label: 'Arrival near venue',
    start: stages.arrival,
    duration: 0,
    fixed: false,
    stage: 'arrival',
  })
  let nearCursor = stages.arrival
  for (const activity of nearVenue) {
    items.push(activityItem(activity, nearCursor, 'nearVenue'))
    nearCursor += activity.durationMinutes
  }
  items.push({
    kind: 'gateOpen',
    id: 'gateOpen',
    label: 'Gates open (organizer time)',
    start: stages.gateOpen,
    duration: 0,
    fixed: true,
    stage: 'gate',
  })
  items.push({
    kind: 'queue',
    id: 'queue',
    label: 'Join entry queue',
    start: stages.queueJoin,
    duration: stages.queueMinutes,
    fixed: false,
    stage: 'queue',
  })
  items.push({
    kind: 'admission',
    id: 'admission',
    label: 'Estimated admission (entry into venue)',
    start: stages.admission,
    duration: 0,
    fixed: false,
    stage: 'admission',
  })
  items.push({
    kind: 'settle',
    id: 'settle',
    label: 'Settle in at your spot',
    start: stages.admission,
    duration: stages.settleMinutes,
    fixed: false,
    stage: 'settled',
  })
  let insideCursor = stages.settled
  for (const activity of inside) {
    items.push(activityItem(activity, insideCursor, 'insideVenue'))
    insideCursor += activity.durationMinutes
  }
  items.push({
    kind: 'concertStart',
    id: 'concertStart',
    label: `${concert.artist} — concert start`,
    start: stages.start,
    duration: 0,
    fixed: true,
    stage: 'start',
  })
  items.sort((a, b) => a.start - b.start)

  return {
    items,
    departureTime: formatTime(revisedDeparture),
    arrivalTime: formatTime(stages.arrival),
    queueJoinTime: formatTime(stages.queueJoin),
    admissionTime: formatTime(stages.admission),
    settledTime: formatTime(stages.settled),
    concertStartTime: formatTime(stages.start),
    feasible,
    assumptions: [],
    warnings,
    minutes: {
      departure: revisedDeparture,
      arrivalNearVenue: stages.arrival,
      travelTotal: stages.travelTotal,
      queueJoin: stages.queueJoin,
      admission: stages.admission,
      settled: stages.settled,
      start: stages.start,
      gateOpen: stages.gateOpen,
      earlyQueueAllowed: stages.earlyQueueAllowed,
      queueDuration: stages.queueMinutes,
      settleMinutes: stages.settleMinutes,
    },
  }
}

function activityItem(activity, start, location) {
  return {
    kind: 'activity',
    id: activity.id,
    label: activity.name,
    start,
    duration: activity.durationMinutes,
    fixed: false,
    location,
    priority: activity.priority,
    canShorten: activity.canShorten,
    canSkip: activity.canSkip,
    preferred: activity.preferred,
    minDuration: activity.minDurationMinutes,
    skipped: activity.skipped === true,
  }
}

/**
 * Build one diff row per activity (spec §8.4): original vs revised start
 * times, durations, and a plain-language reason. Unchanged rows are included
 * so the UI can show the full side-by-side comparison.
 */
function buildDiffRows(plan, overlays, originalTimeline, revisedTimeline, delayPhrase) {
  const originalById = new Map(
    originalTimeline.items.filter((i) => i.kind === 'activity').map((i) => [i.id, i])
  )
  const revisedById = new Map(
    revisedTimeline.items.filter((i) => i.kind === 'activity').map((i) => [i.id, i])
  )
  const reasons = new Map()
  for (const adj of collectReasons(plan, overlays)) reasons.set(adj.itemId, adj.reason)

  const rows = []
  for (const activity of plan.activities || []) {
    const originalItem = originalById.get(activity.id)
    const revisedItem = revisedById.get(activity.id)
    const overlay = overlays.get(activity.id)
    const fromStart = originalItem ? originalItem.start : null
    const toStart = revisedItem ? revisedItem.start : null
    const startShifted =
      fromStart !== null && toStart !== null && fromStart !== toStart
    // Display-only action classification (spec §8.4 shape unchanged):
    //   skipped  — the activity was removed from the revised plan
    //   shortened — its duration was reduced by the waterfall
    //   rescheduled — timing changed, duration unchanged
    //   unchanged — timing AND duration unchanged
    const action = overlay
      ? (overlay.skipped ? 'skipped' : 'shortened')
      : revisedItem && startShifted
        ? 'rescheduled'
        : 'unchanged'
    let reason
    if (overlay && reasons.has(activity.id)) {
      reason = `${delayPhrase} ${reasons.get(activity.id)}`
    } else if (action === 'rescheduled') {
      reason = `${delayPhrase} Rescheduled (later start, same duration) — everything downstream of your delayed departure shifts by the delay${
        activity.priority === 'essential' ? '. Essential activities are never shortened or skipped.' : '.'
      }`
    } else if (activity.priority === 'essential') {
      reason = `${delayPhrase} Unchanged — essential activities are never shortened or skipped.`
    } else {
      reason = `${delayPhrase} Unchanged.`
    }
    rows.push({
      itemId: activity.id,
      name: activity.name,
      action,
      from: originalItem ? formatTime(originalItem.start) : '—',
      to: revisedItem ? formatTime(revisedItem.start) : 'skipped',
      fromDuration: activity.durationMinutes,
      toDuration: overlay ? overlay.durationMinutes : activity.durationMinutes,
      reason,
    })
  }
  return rows
}

// Reasons for adjusted activities, in the same wording the waterfall used.
function collectReasons(plan, overlays) {
  const rows = []
  for (const activity of plan.activities || []) {
    const overlay = overlays.get(activity.id)
    if (!overlay) continue
    if (overlay.skipped) {
      rows.push({
        itemId: activity.id,
        reason: `Skipped entirely — you marked it as okay to skip${activity.preferred ? ' (skipped last because it is starred)' : ''}.`,
      })
    } else {
      rows.push({
        itemId: activity.id,
        reason: `Shortened from ${activity.durationMinutes} to ${overlay.durationMinutes} minutes — you marked it as okay to shorten${activity.preferred ? ' (adjusted last because it is starred)' : ''}.`,
      })
    }
  }
  return rows
}
