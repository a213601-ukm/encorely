/**
 * validation.js — Encorely plan validation engine (pure logic, zero React imports).
 *
 * Validates the shared plan schema (PROJECT_SPEC §5) and returns field-level,
 * user-friendly messages the UI can display directly. Pure and deterministic:
 * the same plan always produces the same errors.
 */

import { isValidTime, isValidDate } from './time.js'

export const ACTIVITY_LOCATIONS = ['home', 'nearVenue', 'insideVenue']
export const ACTIVITY_CATEGORIES = ['merch', 'meal', 'prayer', 'meetup', 'prep', 'charging', 'custom']
export const TRANSPORT_METHODS = ['drive', 'lrt', 'mrt', 'grab', 'bus', 'walk', 'other']
export const TICKET_TYPES = ['seated', 'standing']
export const ARRIVAL_TARGETS = ['firstIn', 'relaxed', 'atStart', 'custom']
export const EARLY_QUEUE_OPTIONS = ['ask', 'yes', 'no']
export const BUDGET_CATEGORIES = ['ticket', 'transport', 'food', 'merch', 'other', 'contingency']

const HUMAN_BUDGET_CATEGORIES = {
  ticket: 'Ticket',
  transport: 'Transportation',
  food: 'Food and drinks',
  merch: 'Merchandise',
  other: 'Other',
  contingency: 'Contingency',
}

/**
 * Check a numeric field for NaN/Infinity/type problems.
 * @returns {string|null} error message or null
 */
function numberError(value, { label, integer = false }) {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return `${label} must be a number.`
  }
  if (!Number.isFinite(value)) {
    return `${label} must be a finite number.`
  }
  if (integer && !Number.isInteger(value)) {
    return `${label} must be a whole number of minutes.`
  }
  return null
}

/**
 * Validate a monetary amount. RM 0 and zero-cost lines are valid; negative,
 * non-numeric, NaN and Infinity are rejected. No rounding here — 2-dp
 * handling belongs to the budget engine.
 *
 * @param {*} value
 * @param {string} label - field label used in the message
 * @returns {string|null} error message or null
 */
export function validateAmount(value, label = 'Amount') {
  if (value === null || value === undefined || value === '') {
    return `${label} is required.`
  }
  if (typeof value === 'boolean') {
    return `${label} must be a number.`
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (trimmed === '') return `${label} is required.`
    // Accept "12.50" strings; reject "abc", mixed, etc.
    if (!/^\d+(\.\d+)?$/.test(trimmed)) return `${label} must be a valid amount in RM.`
    return null
  }
  if (typeof value !== 'number') {
    return `${label} must be a number.`
  }
  if (Number.isNaN(value)) return `${label} must be a number (not NaN).`
  if (!Number.isFinite(value)) return `${label} must be a finite number.`
  if (value < 0) return `${label} cannot be negative.`
  return null
}

/**
 * Validate a whole-plan object against the shared schema.
 *
 * Allowed by design: RM 0 total budget, zero-cost expenses, zero-minute
 * buffers, early-morning departures, past and hypothetical concert plans.
 * Rejected: invalid calendar dates, invalid times, negative money,
 * NaN/Infinity, non-positive activity durations, min > planned duration,
 * contradictory activity flags, gate open after concert start.
 *
 * @param {object} plan - plan object following PROJECT_SPEC §5
 * @returns {{valid: boolean, errors: Array<{field: string, message: string}>}}
 *   errors is empty and valid is true when the plan passes.
 */
export function validatePlan(plan) {
  const errors = []

  if (plan === null || typeof plan !== 'object' || Array.isArray(plan)) {
    return { valid: false, errors: [{ field: 'plan', message: 'The plan must be an object.' }] }
  }

  validateConcert(plan.concert, errors)
  validateTimelinePrefs(plan.timelinePrefs, errors)
  validateTransport(plan.transport, errors)
  validateActivities(plan.activities, errors)
  validateBudget(plan.budget, errors)

  return { valid: errors.length === 0, errors }
}

/**
 * Validate the concert block.
 * @param {object|undefined} concert
 * @param {Array} errors - accumulator
 */
export function validateConcert(concert, errors = []) {
  if (concert === null || typeof concert !== 'object') {
    errors.push({ field: 'concert', message: 'Concert details are missing.' })
    return
  }

  requireText(concert.artist, 'concert.artist', 'Artist name', errors)
  requireText(concert.concertName, 'concert.concertName', 'Concert name', errors)
  requireText(concert.venue, 'concert.venue', 'Venue name', errors)
  requireText(concert.city, 'concert.city', 'City', errors)

  if (!isValidDate(concert.date)) {
    errors.push({
      field: 'concert.date',
      message: 'Enter a valid concert date in YYYY-MM-DD format (must be a real calendar date).',
    })
  }

  if (concert.indoor !== true && concert.indoor !== false) {
    errors.push({ field: 'concert.indoor', message: 'Choose whether the venue is indoor or outdoor.' })
  }

  if (!TICKET_TYPES.includes(concert.ticketType)) {
    errors.push({ field: 'concert.ticketType', message: 'Ticket type must be seated or standing.' })
  }

  const gate = gateStartCheck(concert.gateOpenTime, concert.startTime, errors)
  if (!gate.validTime) return // time-format errors already reported; skip semantics
}


function gateStartCheck(gateOpenTime, startTime, errors) {
  const gateValid = isValidTime(gateOpenTime)
  const startValid = isValidTime(startTime)
  if (!gateValid) {
    errors.push({ field: 'concert.gateOpenTime', message: 'Gate opening time must be in HH:MM format.' })
  }
  if (!startValid) {
    errors.push({ field: 'concert.startTime', message: 'Concert start time must be in HH:MM format.' })
  }
  if (gateValid && startValid) {
    // A start clock-time earlier than the gate clock-time can be read as an
    // overnight show (concert starts on the NEXT day). This is accepted only
    // within a bounded window: an early-morning start (before 06:00) after a
    // gate opening is the classic post-midnight show (e.g. gate 23:00 /
    // start 00:30). A start later in the day (e.g. gate 20:00 / start 19:00)
    // is far more likely a data-entry error, so it is rejected — Encorely
    // never silently infers an overnight event from genuinely ambiguous
    // input. DOCUMENTED ASSUMPTION, shared with schedule.parseEventTimes:
    // M2 should surface "starts after midnight" whenever start < gate, and
    // let the user correct the times if the overnight reading is wrong.
    const gate = gateMinutes(gateOpenTime)
    const start = gateMinutes(startTime)
    if (gate > start && start >= 360) {
      errors.push({
        field: 'concert.startTime',
        message: 'Concert start time must be at or after gate opening time (or before 6 AM for an overnight show).',
      })
    }
  }
  return { validTime: gateValid && startValid }
}

// gateStartCheck helper — simple HH:MM → minutes (only called on validated strings)
function gateMinutes(t) {
  return Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
}

/**
 * Validate timeline preferences (arrival target, early queue, queue minutes,
 * settle buffer, custom settled target).
 */
export function validateTimelinePrefs(prefs, errors = []) {
  if (prefs === null || typeof prefs !== 'object') {
    errors.push({ field: 'timelinePrefs', message: 'Timeline preferences are missing.' })
    return
  }

  if (!ARRIVAL_TARGETS.includes(prefs.arrivalTarget)) {
    errors.push({
      field: 'timelinePrefs.arrivalTarget',
      message: 'Preferred arrival target must be firstIn, relaxed, atStart, or custom.',
    })
  }

  if (prefs.arrivalTarget === 'custom') {
    const err = numberError(prefs.customSettledMinutesBeforeStart, {
      label: 'Custom settled-inside minutes before start',
      integer: true,
    })
    if (err) {
      errors.push({ field: 'timelinePrefs.customSettledMinutesBeforeStart', message: err })
    } else if (prefs.customSettledMinutesBeforeStart < 0) {
      errors.push({
        field: 'timelinePrefs.customSettledMinutesBeforeStart',
        message: 'Custom arrival target cannot be after the concert start.',
      })
    }
  }

  if (!EARLY_QUEUE_OPTIONS.includes(prefs.earlyQueue)) {
    errors.push({
      field: 'timelinePrefs.earlyQueue',
      message: 'Early queue preference must be ask, yes, or no.',
    })
  }

  const queueError = numberError(prefs.entryQueueMinutes, { label: 'Entry queue duration', integer: true })
  if (queueError) {
    errors.push({ field: 'timelinePrefs.entryQueueMinutes', message: queueError })
  } else if (prefs.entryQueueMinutes < 0) {
    errors.push({ field: 'timelinePrefs.entryQueueMinutes', message: 'Entry queue duration cannot be negative.' })
  }

  const settleError = numberError(prefs.settleMinutes, { label: 'Settling buffer', integer: true })
  if (settleError) {
    errors.push({ field: 'timelinePrefs.settleMinutes', message: settleError })
  } else if (prefs.settleMinutes < 0) {
    errors.push({ field: 'timelinePrefs.settleMinutes', message: 'Settling buffer cannot be negative.' })
  }
}

/**
 * Validate transport (method, travel minutes, travel buffer).
 */
export function validateTransport(transport, errors = []) {
  if (transport === null || typeof transport !== 'object') {
    errors.push({ field: 'transport', message: 'Transport details are missing.' })
    return
  }

  if (!TRANSPORT_METHODS.includes(transport.method)) {
    errors.push({ field: 'transport.method', message: 'Choose a valid transport method.' })
  }

  const travelError = numberError(transport.travelMinutes, { label: 'Travel duration', integer: true })
  if (travelError) {
    errors.push({ field: 'transport.travelMinutes', message: travelError })
  } else if (transport.travelMinutes <= 0) {
    errors.push({ field: 'transport.travelMinutes', message: 'Travel duration must be greater than zero minutes.' })
  }

  const bufferError = numberError(transport.bufferMinutes, { label: 'Travel buffer', integer: true })
  if (bufferError) {
    errors.push({ field: 'transport.bufferMinutes', message: bufferError })
  } else if (transport.bufferMinutes < 0) {
    errors.push({ field: 'transport.bufferMinutes', message: 'Travel buffer cannot be negative.' })
  }
}

/**
 * Validate the activities array: durations, min-duration floors, locations,
 * categories, priorities, shorten/skip/preferred flags and their
 * contradictions (e.g. an essential activity marked skippable, or
 * canShorten with minDurationMinutes > durationMinutes).
 */
export function validateActivities(activities, errors = []) {
  if (!Array.isArray(activities)) {
    errors.push({ field: 'activities', message: 'Activities must be a list.' })
    return
  }

  activities.forEach((activity, index) => {
    const prefix = `activities[${index}]`
    const label = activity && typeof activity.name === 'string' && activity.name.trim() !== ''
      ? `"${activity.name.trim()}"`
      : `Activity ${index + 1}`

    if (activity === null || typeof activity !== 'object') {
      errors.push({ field: prefix, message: `${label} is not a valid activity object.` })
      return
    }

    requireText(activity.name, `${prefix}.name`, `${label} name`, errors)

    if (!ACTIVITY_CATEGORIES.includes(activity.category)) {
      errors.push({ field: `${prefix}.category`, message: `${label} has an unknown category.` })
    }

    if (!ACTIVITY_LOCATIONS.includes(activity.location)) {
      errors.push({
        field: `${prefix}.location`,
        message: `${label} must be at home, near the venue, or inside the venue.`,
      })
    }

    if (activity.priority !== 'essential' && activity.priority !== 'optional') {
      errors.push({ field: `${prefix}.priority`, message: `${label} must be essential or optional.` })
    }

    const durationError = numberError(activity.durationMinutes, { label: `${label} duration`, integer: true })
    if (durationError) {
      errors.push({ field: `${prefix}.durationMinutes`, message: durationError })
    } else if (activity.durationMinutes <= 0) {
      errors.push({ field: `${prefix}.durationMinutes`, message: `${label} duration must be greater than zero minutes.` })
    }

    if (activity.minDurationMinutes !== null && activity.minDurationMinutes !== undefined) {
      const minError = numberError(activity.minDurationMinutes, { label: `${label} minimum duration`, integer: true })
      if (minError) {
        errors.push({ field: `${prefix}.minDurationMinutes`, message: minError })
      } else if (
        Number.isInteger(activity.durationMinutes) &&
        activity.minDurationMinutes > activity.durationMinutes
      ) {
        errors.push({
          field: `${prefix}.minDurationMinutes`,
          message: `${label} minimum duration cannot be longer than its planned duration.`,
        })
      }
    }

    // Flag contradictions: essential activities are never shortenable or
    // skippable — the late engine relies on this invariant.
    if (activity.priority === 'essential') {
      if (activity.canSkip === true) {
        errors.push({
          field: `${prefix}.canSkip`,
          message: `${label} is essential and cannot be marked as skippable.`,
        })
      }
      if (activity.canShorten === true) {
        errors.push({
          field: `${prefix}.canShorten`,
          message: `${label} is essential and cannot be marked as shortenable.`,
        })
      }
    }

    for (const flag of ['canShorten', 'canSkip', 'preferred']) {
      if (activity[flag] !== true && activity[flag] !== false) {
        errors.push({ field: `${prefix}.${flag}`, message: `${label} ${flag} flag must be true or false.` })
      }
    }
  })
}

/**
 * Validate the budget block (total + expense items).
 */
export function validateBudget(budget, errors = []) {
  if (budget === null || typeof budget !== 'object') {
    errors.push({ field: 'budget', message: 'Budget details are missing.' })
    return
  }

  const totalError = validateAmount(budget.totalBudget, 'Total budget')
  if (totalError) {
    errors.push({ field: 'budget.totalBudget', message: totalError })
  }

  if (!Array.isArray(budget.items)) {
    errors.push({ field: 'budget.items', message: 'Expenses must be a list.' })
    return
  }

  budget.items.forEach((item, index) => {
    const prefix = `budget.items[${index}]`
    if (item === null || typeof item !== 'object') {
      errors.push({ field: prefix, message: `Expense ${index + 1} is not a valid expense entry.` })
      return
    }
    requireText(item.label, `${prefix}.label`, `Expense ${index + 1} label`, errors)

    if (item.category !== undefined && item.category !== null && typeof item.category !== 'string') {
      errors.push({
        field: `${prefix}.category`,
        message: `Expense ${index + 1} category must be a short text label.`,
      })
    }
    // Standard categories are ticket/transport/food/merch/other/contingency;
    // custom category strings are supported (budget totals group them under
    // their own label). Empty/missing falls back to "other" downstream.

    const amountError = validateAmount(item.amount, `Expense ${index + 1} amount`)
    if (amountError) {
      errors.push({ field: `${prefix}.amount`, message: amountError })
    }

    if (item.paid !== true && item.paid !== false) {
      errors.push({ field: `${prefix}.paid`, message: `Expense ${index + 1} must be marked paid or unpaid.` })
    }
  })
}

function requireText(value, field, label, errors) {
  if (typeof value !== 'string' || value.trim() === '') {
    errors.push({ field, message: `${label} is required.` })
  }
}
