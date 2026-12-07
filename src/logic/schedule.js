/**
 * schedule.js — Encorely smart timeline generator (pure logic, zero React imports).
 *
 * generateTimeline(plan) implements backward scheduling per PROJECT_SPEC §7:
 * starting from the user's preferred arrival target (a settled-inside goal,
 * never a ticket-type assumption), it walks backward through the five-stage
 * entry pipeline and derives the recommended departure time.
 *
 * All internal times are integer minutes from midnight of the concert date
 * (negative = previous day, > 1440 = next day). Input plans are never
 * mutated.
 */

import {
  parseTimeStrict,
  formatTime,
  isConcertDatePast,
  isConcertDateToday,
  compareWithNow,
  currentMinutes,
} from './time.js'

/** Resolved early-queue rule: 'ask' resolves conservatively to "not allowed". */
export function resolveEarlyQueue(earlyQueue) {
  return earlyQueue === 'yes'
}

/**
 * Post-midnight shows: when the clock start is earlier than the clock gate
 * (e.g. gate 23:00, start 00:30), the concert is read as starting on the
 * NEXT day. The reading is accepted only for early-morning starts (before
 * 06:00) — the classic post-midnight show. A same-evening-looking start
 * after a later gate (e.g. gate 20:00 / start 19:00) is a data-entry error
 * and is rejected by validation.js (shared, DOCUMENTED rule). Encorely
 * never silently infers an overnight event from genuinely ambiguous input;
 * the UI can surface `overnight` (or the "(next day)" labels on times) so
 * users can confirm or correct the reading.
 *
 * @param {object} concert - concert block with gateOpenTime/startTime
 * @returns {{gateOpenMinutes: number, startMinutes: number, overnight: boolean}}
 * @throws {Error} on invalid time strings
 */
export function parseEventTimes(concert) {
  const gateOpenMinutes = parseTimeStrict(concert.gateOpenTime)
  let startMinutes = parseTimeStrict(concert.startTime)
  const overnight = startMinutes < gateOpenMinutes
  if (overnight) startMinutes += 1440
  return { gateOpenMinutes, startMinutes, overnight }
}

/** Overnight readings are accepted only for starts before 06:00 (matches validation.js). */
export const OVERNIGHT_START_CUTOFF_MINUTES = 360

/**
 * Compute the target "settled inside" minute from the arrival preference.
 *
 * @param {object} prefs - timelinePrefs
 * @param {number} startMinutes - concert start (minutes from concert-date midnight)
 * @param {number} gateOpenMinutes - gate opening (minutes)
 * @param {number} settleMinutes - settling buffer
 * @returns {number} target settled time
 */
export function targetSettledMinutes(prefs, startMinutes, gateOpenMinutes, settleMinutes) {
  switch (prefs.arrivalTarget) {
    case 'firstIn':
      // Admission as soon as gates open, then settle in.
      return gateOpenMinutes + settleMinutes
    case 'atStart':
      return startMinutes
    case 'custom':
      return startMinutes - (prefs.customSettledMinutesBeforeStart ?? 0)
    case 'relaxed':
    default:
      return startMinutes - 15
  }
}

/**
 * Compute the five-stage entry pipeline (admission, queue join, settled) from
 * a settled target, honouring the early-queue rules:
 *
 *  - Admission can NEVER occur before gate opening (hard clamp).
 *  - When early queuing is NOT allowed: queue join must be >= gate opening
 *    and admission = queue join + full queue duration.
 *  - When early queuing IS allowed: queue join may precede gate opening
 *    (queueJoin = admission − queueMinutes); admission still respects gate
 *    opening and full queue processing.
 *
 * Queue-duration assumption: entryQueueMinutes is the total time from joining
 * the queue to being admitted, counted once. It is never double-counted with
 * the settling buffer or the travel buffer.
 *
 * @param {number} targetSettled
 * @param {number} gateOpenMinutes
 * @param {number} queueMinutes
 * @param {number} settleMinutes
 * @param {boolean} earlyQueueAllowed
 * @returns {{admission: number, queueJoin: number, settled: number, clamped: boolean}}
 *   clamped = true when the settled target had to move later (preferred
 *   arrival target missed) because admission was clamped to gate opening.
 */
export function computeEntryPipeline(targetSettled, gateOpen, queueMinutes, settleMinutes, earlyQueueAllowed) {
  // Stage 4 → stage 3: admission must be at or after gate opening (hard rule).
  const admission = Math.max(targetSettled - settleMinutes, gateOpen)
  const clamped = admission > targetSettled - settleMinutes

  let queueJoin
  let admissionFinal = admission
  if (earlyQueueAllowed) {
    // Queue may start before gates open; admission happens once gates open
    // and the queue has fully processed.
    queueJoin = admission - queueMinutes
  } else {
    // Queue join at or after gate opening; admission follows the FULL queue
    // duration from queue join.
    queueJoin = Math.max(gateOpen, admission - queueMinutes)
    admissionFinal = queueJoin + queueMinutes
  }
  const settled = admissionFinal + settleMinutes
  return { admission: admissionFinal, queueJoin, settled, clamped }
}

/**
 * Generate a concert-day itinerary from a plan using backward scheduling.
 *
 * Timeline item shape: { kind, id, label, start, duration, fixed, ... }.
 * Activity items additionally carry scheduling metadata (location, priority,
 * flags, minDuration). `fixed: true` marks anchors that never move (gate
 * opening, admission-clamped events, concert start).
 *
 * @param {object} plan - plan following the shared schema (PROJECT_SPEC §5)
 * @param {Date} [now=new Date()] - injectable clock for advisory warnings
 * @returns {{
 *   items: Array<object>,
 *   departureTime: string,
 *   arrivalTime: string,
 *   queueJoinTime: string,
 *   admissionTime: string,
 *   settledTime: string,
 *   concertStartTime: string,
 *   feasible: boolean,
 *   assumptions: Array<string>,
 *   warnings: Array<{type: string, message: string}>,
 *   minutes: object
 * }} structured timeline result. `minutes` holds raw integer stage times
 *   (departure, arrival, queueJoin, admission, settled, start, gateOpen,
 *   earlyQueueAllowed) for consumption by late.js and tests.
 * @throws {Error} when plan times cannot be parsed (validation runs first in
 *   the app; generateTimeline trusts validated input)
 */
export function generateTimeline(plan, now = new Date()) {
  const concert = plan.concert
  const prefs = plan.timelinePrefs
  const transport = plan.transport
  const activities = Array.isArray(plan.activities) ? plan.activities : []

  const { gateOpenMinutes, startMinutes, overnight } = parseEventTimes(concert)
  const queueMinutes = prefs.entryQueueMinutes ?? 30
  const settleMinutes = prefs.settleMinutes ?? 15
  const travelMinutes = transport.travelMinutes
  const bufferMinutes = transport.bufferMinutes ?? 0

  const earlyQueueAllowed = resolveEarlyQueue(prefs.earlyQueue)

  const targetSettled = targetSettledMinutes(prefs, startMinutes, gateOpenMinutes, settleMinutes)
  const { admission, queueJoin, settled, clamped } = computeEntryPipeline(
    targetSettled, gateOpenMinutes, queueMinutes, settleMinutes, earlyQueueAllowed
  )

  // Stage 2 → near-venue activities before queue join.
  const nearVenue = activities.filter((a) => a.location === 'nearVenue')
  const nearVenueTotal = nearVenue.reduce((sum, a) => sum + a.durationMinutes, 0)
  const arrivalNearVenue = queueJoin - nearVenueTotal

  // Stage 1 → travel: arrival after travel + buffer. The buffer is part of
  // the travel block (counted once, never reused as slack elsewhere).
  const travelTotal = travelMinutes + bufferMinutes
  const departure = arrivalNearVenue - travelTotal

  // At-home activities must end by departure.
  const home = activities.filter((a) => a.location === 'home')
  const homeTotal = home.reduce((sum, a) => sum + a.durationMinutes, 0)
  const homeStart = departure - homeTotal

  const inside = activities.filter((a) => a.location === 'insideVenue')
  const insideTotal = inside.reduce((sum, a) => sum + a.durationMinutes, 0)

  // --- Feasibility checks -------------------------------------------------
  const warnings = []
  let feasible = true

  if (settled > startMinutes) {
    feasible = false
    warnings.push({
      type: 'structural',
      message: `Settling inside would happen at ${formatTime(settled)}, after the concert start at ${formatTime(startMinutes)}. Consider leaving earlier or choosing a relaxed arrival target.`,
    })
  }
  if (homeStart < 0) {
    feasible = false
    warnings.push({
      type: 'structural',
      message: `Your at-home activities would need to start at ${formatTime(homeStart)}, before midnight of the concert date. Reduce at-home activity time or travel duration.`,
    })
  }
  if (clamped || settled > targetSettled) {
    // Preferred settled target could not be achieved: report explicitly
    // rather than silently changing it. Earliest achievable settled time
    // depends on the early-queue rule.
    const earliestSettled = earlyQueueAllowed
      ? gateOpenMinutes + settleMinutes
      : gateOpenMinutes + queueMinutes + settleMinutes
    warnings.push({
      type: 'targetMissed',
      message: `Your preferred arrival target cannot be met: gates open at ${formatTime(gateOpenMinutes)}${earlyQueueAllowed ? '' : ' and queueing starts only then'}, so the earliest you can be settled inside is ${formatTime(earliestSettled)}.`,
    })
  }
  // Inside-venue activities must fit between settled and concert start.
  // ESSENTIAL ones can never be shortened or skipped, so an overrun of any
  // essential item is structurally infeasible — reported explicitly, never
  // silently shortened or removed. Optional overruns remain advisory (the
  // user can shorten those themselves).
  if (settled + insideTotal > startMinutes) {
    const overrun = settled + insideTotal - startMinutes
    const essentialInside = inside.filter((a) => a.priority === 'essential')
    // The essential part of the overrun: how far essential activities alone
    // push past the start.
    const essentialEnd = settled + essentialInside.reduce((sum, a) => sum + a.durationMinutes, 0)
    if (essentialEnd > startMinutes) {
      feasible = false
      warnings.push({
        type: 'structural',
        message: `Your essential inside-venue activities cannot finish before the concert start — they would run until ${formatTime(essentialEnd)}, ${essentialEnd - startMinutes} minutes past showtime. Essential activities are never shortened or removed, so choose an earlier arrival target or reduce their durations yourself.`,
      })
    } else {
      warnings.push({
        type: 'advisory',
        message: `Your inside-venue activities (${insideTotal} minutes) would run ${overrun} minutes past the concert start — shorten the optional ones or choose an earlier arrival target.`,
      })
    }
  }
  if (queueJoin < gateOpenMinutes && earlyQueueAllowed) {
    warnings.push({
      type: 'advisory',
      message: `Queueing would begin at ${formatTime(queueJoin)}, before gates open at ${formatTime(gateOpenMinutes)} — verify your organizer's pre-gate queuing rules.`,
    })
  }

  // --- Advisory current-time warnings (never blocking) --------------------
  if (isConcertDatePast(concert.date, now)) {
    warnings.push({
      type: 'advisory',
      message: 'This concert date has passed — this plan is shown for reference only.',
    })
  } else if (isConcertDateToday(concert.date, now) && compareWithNow(concert.date, departure, now) <= 0) {
    warnings.push({
      type: 'advisory',
      message: 'Recommended departure time has already passed — consider leaving now or using I\u2019m Running Late.',
    })
  }

  // --- Build timeline items (chronological) -------------------------------
  const items = []

  // Home activities run back-to-back ending at departure. Items are emitted
  // in planned order with the LAST home activity ending at departure.
  let cursor = departure
  for (const activity of [...home].reverse()) {
    const start = cursor - activity.durationMinutes
    items.push(activityItem(activity, start, 'home'))
    cursor = start
  }

  items.push({
    kind: 'travel',
    id: 'travel',
    label: `Travel to venue (${transport.method})`,
    start: departure,
    duration: travelTotal,
    fixed: false,
    essential: true,
  })
  items.push({
    kind: 'arrival',
    id: 'arrival',
    label: 'Arrival near venue',
    start: departure + travelTotal,
    duration: 0,
    fixed: false,
    stage: 'arrival',
  })

  let nearCursor = arrivalNearVenue
  for (const activity of nearVenue) {
    items.push(activityItem(activity, nearCursor, 'nearVenue'))
    nearCursor += activity.durationMinutes
  }

  items.push({
    kind: 'gateOpen',
    id: 'gateOpen',
    label: 'Gates open (organizer time)',
    start: gateOpenMinutes,
    duration: 0,
    fixed: true,
    stage: 'gate',
  })
  items.push({
    kind: 'queue',
    id: 'queue',
    label: 'Join entry queue',
    start: queueJoin,
    duration: queueMinutes,
    fixed: false,
    stage: 'queue',
  })
  items.push({
    kind: 'admission',
    id: 'admission',
    label: 'Estimated admission (entry into venue)',
    start: admission,
    duration: 0,
    fixed: false,
    stage: 'admission',
  })
  // Settling buffer: admission → settled inside (counted once).
  items.push({
    kind: 'settle',
    id: 'settle',
    label: 'Settle in at your spot',
    start: admission,
    duration: settleMinutes,
    fixed: false,
    stage: 'settled',
  })

  // Inside-venue activities occur after the settled time, in planned order.
  let insideCursor = settled
  for (const activity of inside) {
    items.push(activityItem(activity, insideCursor, 'insideVenue'))
    insideCursor += activity.durationMinutes
  }

  items.push({
    kind: 'concertStart',
    id: 'concertStart',
    label: `${concert.artist} — concert start`,
    start: startMinutes,
    duration: 0,
    fixed: true,
    stage: 'start',
  })

  items.sort((a, b) => a.start - b.start)

  return {
    items,
    departureTime: formatTime(departure),
    arrivalTime: formatTime(departure + travelTotal),
    queueJoinTime: formatTime(queueJoin),
    admissionTime: formatTime(admission),
    settledTime: formatTime(settled),
    concertStartTime: formatTime(startMinutes),
    feasible,
    assumptions: buildAssumptions(prefs, transport, queueMinutes, settleMinutes, earlyQueueAllowed, overnight),
    warnings,
    minutes: {
      departure,
      arrivalNearVenue,
      travelTotal,
      queueJoin,
      admission,
      settled,
      start: startMinutes,
      gateOpen: gateOpenMinutes,
      earlyQueueAllowed,
      homeStart,
    },
  }
}

/**
 * The current-or-next timeline item for the dashboard's "Next planned
 * activity" widget (spec §2.7): the first item that has not yet ended
 * (start + duration in the future), or the last item when the whole day has
 * passed. Advisory only — works for past and future concert dates alike.
 *
 * @param {object} timeline - a generateTimeline (or recalculateLate) result
 * @param {string} concertDate - "YYYY-MM-DD"
 * @param {Date} [now]
 * @returns {object|null} timeline item plus an `isDone` flag for the day
 */
export function nextPlannedActivity(timeline, concertDate, now = new Date()) {
  const items = timeline?.items
  if (!Array.isArray(items) || items.length === 0) return null
  let nowMinutes
  try {
    nowMinutes = currentMinutes(concertDate, now)
  } catch {
    return null
  }
  for (const item of items) {
    if (item.start + (item.duration || 0) > nowMinutes) {
      return { ...item, isDone: false }
    }
  }
  return { ...items[items.length - 1], isDone: true }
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
  }
}

function buildAssumptions(prefs, transport, queueMinutes, settleMinutes, earlyQueueAllowed, overnight) {
  const targetDescriptions = {
    firstIn: 'Admission as soon as gates open — be among the first in.',
    relaxed: 'Settled inside 15 minutes before the concert starts.',
    atStart: 'Settled inside right at the concert start.',
    custom: `Settled inside ${prefs.customSettledMinutesBeforeStart ?? 0} minutes before the concert starts.`,
  }
  return [
    `Entry queue duration is estimated at ${queueMinutes} minutes from joining the queue to admission.`,
    `Settling buffer (admission → settled inside) is ${settleMinutes} minutes.`,
    `Travel by ${transport.method} takes ${transport.travelMinutes} minutes plus a ${transport.bufferMinutes ?? 0}-minute buffer for delays.`,
    earlyQueueAllowed
      ? 'You are OK queuing before gates open; admission still waits for gate opening and full queue processing.'
      : 'Queueing starts only at or after gate opening — no pre-gate queuing.',
    `Arrival target: ${targetDescriptions[prefs.arrivalTarget] || 'Settled inside before the concert starts.'}`,
    ...(overnight
      ? ['This concert starts after midnight (the next calendar day) based on your gate and start times — check that this is correct.']
      : []),
    'Verify your organizer\u2019s rules — some venues don\u2019t allow queuing before gates open, and bag, camera, and prohibited-item policies vary.',
  ]
}
