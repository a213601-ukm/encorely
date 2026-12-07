/**
 * time.js — Encorely time engine (pure logic, zero React imports).
 *
 * Canonical representation: all schedule times are integers of
 * MINUTES FROM MIDNIGHT OF THE CONCERT DATE. Negative values mean the day
 * before the concert date; values >= 1440 mean subsequent days. This makes
 * midnight rollover in either direction work with plain integer arithmetic.
 *
 * Malaysia (Asia/Kuala_Lumpur) is UTC+8 with no daylight saving, so event
 * date/time math uses a fixed +08:00 offset and NEVER the host machine's
 * local timezone.
 */

/** Malaysia's fixed UTC offset in minutes (no DST since 1982). */
export const MALAYSIA_UTC_OFFSET_MINUTES = 480;

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const MS_PER_MINUTE = 60000;
const MINUTES_PER_DAY = 1440;

/**
 * Parse an "HH:MM" 24-hour clock string into minutes from midnight.
 *
 * @param {string} timeString - e.g. "07:30", "23:45". Must match HH:MM exactly.
 * @returns {number|null} integer 0–1439, or null when the string is not a
 *   valid HH:MM time. Null (rather than throwing) keeps validation-friendly.
 */
export function parseTime(timeString) {
  if (typeof timeString !== 'string') return null
  const match = TIME_PATTERN.exec(timeString)
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

/**
 * Strict parse used by the scheduling engines: like parseTime but throws a
 * descriptive error for invalid input (schedule generation treats invalid
 * plan times as a programming/validation error upstream).
 *
 * @param {string} timeString
 * @returns {number} minutes 0–1439
 * @throws {Error} when timeString is not valid HH:MM
 */
export function parseTimeStrict(timeString) {
  const minutes = parseTime(timeString)
  if (minutes === null) {
    throw new Error(`Invalid time string: ${JSON.stringify(timeString)} (expected "HH:MM")`)
  }
  return minutes
}

/**
 * @param {string} timeString
 * @returns {boolean} true when timeString is a valid "HH:MM" time.
 */
export function isValidTime(timeString) {
  return parseTime(timeString) !== null
}

/**
 * Format minutes-from-midnight as a bare "HH:MM" clock string.
 * Negative minutes and values above 1439 wrap onto the clock face; use
 * formatTime() when the day-rollover context matters.
 *
 * @param {number} minutes - any integer minute offset (negative or > 1440 ok)
 * @returns {string} "HH:MM" (e.g. -30 → "23:30")
 */
export function formatClock(minutes) {
  const clock = ((minutes % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY
  const h = Math.floor(clock / 60)
  const m = clock % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/**
 * Day offset of a minute value relative to the concert date.
 * @param {number} minutes
 * @returns {number} 0 for the concert day, -1 previous day, 1 next day, …
 */
export function dayOffset(minutes) {
  return Math.floor(minutes / MINUTES_PER_DAY)
}

/**
 * Human-readable day-rollover label for a minute offset.
 * @param {number} minutes
 * @returns {string} "" (concert day), " (previous day)", " (next day)",
 *   " (+2 days)" etc.
 */
export function dayRolloverLabel(minutes) {
  const offset = dayOffset(minutes)
  if (offset === 0) return ''
  if (offset === 1) return ' (next day)'
  if (offset === -1) return ' (previous day)'
  return offset > 0 ? ` (+${offset} days)` : ` (${offset} days)`
}

/**
 * Format minutes-from-midnight-of-concert-date with a day-rollover label.
 *
 * @param {number} minutes - any integer (e.g. 1445 → "00:05 (next day)",
 *   -30 → "23:30 (previous day)", 990 → "16:30").
 * @returns {string}
 */
export function formatTime(minutes) {
  if (!Number.isInteger(minutes)) {
    throw new Error(`formatTime expects an integer minute offset, got ${JSON.stringify(minutes)}`)
  }
  return `${formatClock(minutes)}${dayRolloverLabel(minutes)}`
}

/**
 * Validate a "YYYY-MM-DD" date string AND check it is a real calendar date
 * (e.g. 2026-02-30 and 2026-13-01 are rejected).
 *
 * @param {string} dateKey
 * @returns {boolean}
 */
export function isValidDate(dateKey) {
  if (typeof dateKey !== 'string') return false
  const match = DATE_PATTERN.exec(dateKey)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const probe = new Date(Date.UTC(year, month - 1, day))
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  )
}

/**
 * Convert a concert date + minute offset into an absolute epoch timestamp
 * interpreted in Asia/Kuala_Lumpur (UTC+8), independent of the host timezone.
 *
 * @param {string} concertDate - "YYYY-MM-DD" (the concert date)
 * @param {number} minutes - minutes from midnight of that date (any integer)
 * @returns {number} epoch milliseconds
 * @throws {Error} when concertDate is invalid or minutes is not an integer
 */
export function toEpochMilliseconds(concertDate, minutes) {
  if (!isValidDate(concertDate)) {
    throw new Error(`Invalid concert date: ${JSON.stringify(concertDate)} (expected "YYYY-MM-DD")`)
  }
  if (!Number.isInteger(minutes)) {
    throw new Error(`toEpochMilliseconds expects integer minutes, got ${JSON.stringify(minutes)}`)
  }
  const match = DATE_PATTERN.exec(concertDate)
  const y = Number(match[1])
  const m = Number(match[2])
  const d = Number(match[3])
  // Midnight of the concert date in Malaysia = concert-date UTC midnight − 8h.
  const concertMidnightUtcMs = Date.UTC(y, m - 1, d) - MALAYSIA_UTC_OFFSET_MINUTES * MS_PER_MINUTE
  return concertMidnightUtcMs + minutes * MS_PER_MINUTE
}

/**
 * Current date and clock time in Malaysia (UTC+8), computed from a Date
 * object without trusting the host machine's local timezone.
 *
 * @param {Date} [now=new Date()] - injectable for deterministic tests
 * @returns {{dateKey: string, minutes: number}} MYT calendar date ("YYYY-MM-DD")
 *   and minutes from MYT midnight (0–1439)
 */
export function nowInMalaysia(now = new Date()) {
  const utcMinutes = Math.floor(now.getTime() / MS_PER_MINUTE)
  const mytMinutes = utcMinutes + MALAYSIA_UTC_OFFSET_MINUTES
  const days = Math.floor(mytMinutes / MINUTES_PER_DAY)
  // Day 0 of the proleptic Gregorian epoch in this arithmetic is 1970-01-01.
  const dayMs = days * MINUTES_PER_DAY * MS_PER_MINUTE
  const date = new Date(dayMs) // pure UTC interpretation of that calendar day
  const dateKey = date.toISOString().slice(0, 10)
  return {
    dateKey,
    minutes: mytMinutes - days * MINUTES_PER_DAY,
  }
}

/**
 * Days between two "YYYY-MM-DD" calendar dates (to − from), both treated as
 * UTC calendar dates.
 *
 * @param {string} from
 * @param {string} to
 * @returns {number} to − from in whole days
 * @throws {Error} when either date is invalid
 */
export function daysBetween(from, to) {
  if (!isValidDate(from) || !isValidDate(to)) {
    throw new Error('daysBetween expects two valid "YYYY-MM-DD" dates')
  }
  const fromMs = Date.UTC(Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1, Number(from.slice(8, 10)))
  const toMs = Date.UTC(Number(to.slice(0, 4)), Number(to.slice(5, 7)) - 1, Number(to.slice(8, 10)))
  return Math.round((toMs - fromMs) / (MINUTES_PER_DAY * MS_PER_MINUTE))
}

/**
 * The current moment expressed as minutes from midnight of the CONCERT DATE
 * (the same coordinate system the scheduler uses). Negative when "now" is
 * before the concert day; > 1440 after it ends. Computed in Malaysia time.
 *
 * @param {string} concertDate - "YYYY-MM-DD"
 * @param {Date} [now=new Date()] - injectable for deterministic tests
 * @returns {number} integer minutes; e.g. 1400 = 23:20 on concert day
 */
export function currentMinutes(concertDate, now = new Date()) {
  const malaysia = nowInMalaysia(now)
  const days = daysBetween(concertDate, malaysia.dateKey)
  return days * MINUTES_PER_DAY + malaysia.minutes
}

/**
 * True when the concert date is strictly before today's Malaysia date.
 * Advisory only — past plans remain fully valid and reviewable.
 *
 * @param {string} concertDate
 * @param {Date} [now]
 * @returns {boolean}
 */
export function isConcertDatePast(concertDate, now = new Date()) {
  // Concert is past when today is LATER than the concert date:
  // daysBetween(concertDate, today) > 0.
  return daysBetween(concertDate, nowInMalaysia(now).dateKey) > 0
}

/**
 * True when the concert date is today's Malaysia date.
 * @param {string} concertDate
 * @param {Date} [now]
 * @returns {boolean}
 */
export function isConcertDateToday(concertDate, now = new Date()) {
  return daysBetween(concertDate, nowInMalaysia(now).dateKey) === 0
}

/**
 * Compare a schedule minute offset against the current Malaysia time.
 * @param {string} concertDate
 * @param {number} minutes - minutes from midnight of concert date
 * @param {Date} [now]
 * @returns {number} negative when minutes is in the past, 0 when now, positive when future
 */
export function compareWithNow(concertDate, minutes, now = new Date()) {
  return minutes - currentMinutes(concertDate, now)
}
