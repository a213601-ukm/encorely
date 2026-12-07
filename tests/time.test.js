import { describe, it, expect } from 'vitest'
import {
  parseTime,
  parseTimeStrict,
  isValidTime,
  formatClock,
  formatTime,
  dayOffset,
  dayRolloverLabel,
  isValidDate,
  toEpochMilliseconds,
  nowInMalaysia,
  currentMinutes,
  daysBetween,
  isConcertDatePast,
  isConcertDateToday,
  compareWithNow,
} from '../src/logic/time.js'

describe('parseTime / isValidTime', () => {
  it('parses valid HH:MM strings into minutes from midnight', () => {
    expect(parseTime('00:00')).toBe(0)
    expect(parseTime('07:30')).toBe(450)
    expect(parseTime('23:45')).toBe(1425)
    expect(parseTime('12:00')).toBe(720)
  })

  it('rejects invalid time strings with null', () => {
    for (const bad of ['24:00', '12:60', '7:30', '730', 'ab:cd', '', '12:5', null, undefined, 730]) {
      expect(parseTime(bad)).toBeNull()
    }
  })

  it('isValidTime mirrors parseTime', () => {
    expect(isValidTime('09:15')).toBe(true)
    expect(isValidTime('9:15')).toBe(false)
    expect(isValidTime('23:59')).toBe(true)
    expect(isValidTime('25:00')).toBe(false)
  })

  it('parseTimeStrict throws a descriptive error on invalid input', () => {
    expect(() => parseTimeStrict('nope')).toThrow(/Invalid time string/)
  })
})

describe('formatClock / formatTime (day rollover in both directions)', () => {
  it('formats ordinary clock times', () => {
    expect(formatClock(0)).toBe('00:00')
    expect(formatClock(450)).toBe('07:30')
    expect(formatClock(990)).toBe('16:30')
    expect(formatClock(1425)).toBe('23:45')
  })

  it('wraps negative minutes onto the previous day', () => {
    expect(formatClock(-30)).toBe('23:30')
    expect(formatTime(-30)).toBe('23:30 (previous day)')
    expect(formatTime(-1440)).toBe('00:00 (previous day)')
    expect(formatTime(-1425)).toBe('00:15 (previous day)')
  })

  it('labels minutes above 1440 as subsequent days', () => {
    expect(formatTime(1445)).toBe('00:05 (next day)')
    expect(formatTime(1500)).toBe('01:00 (next day)')
    expect(formatTime(2880)).toBe('00:00 (+2 days)')
    expect(formatTime(2965)).toBe('01:25 (+2 days)')
  })

  it('renders concert-day times without a rollover label', () => {
    expect(formatTime(0)).toBe('00:00')
    expect(formatTime(600)).toBe('10:00')
    expect(formatTime(1439)).toBe('23:59')
  })

  it('dayOffset and dayRolloverLabel agree', () => {
    expect(dayOffset(0)).toBe(0)
    expect(dayOffset(-1)).toBe(-1)
    expect(dayOffset(1439)).toBe(0)
    expect(dayOffset(1440)).toBe(1)
    expect(dayRolloverLabel(720)).toBe('')
    expect(dayRolloverLabel(-60)).toBe(' (previous day)')
    expect(dayRolloverLabel(1600)).toBe(' (next day)')
    expect(dayRolloverLabel(4320)).toBe(' (+3 days)')
  })

  it('rejects non-integer minutes in formatTime', () => {
    expect(() => formatTime(12.5)).toThrow()
    expect(() => formatTime('x')).toThrow()
  })
})

describe('calendar dates', () => {
  it('accepts real calendar dates only', () => {
    expect(isValidDate('2026-12-18')).toBe(true)
    expect(isValidDate('2024-02-29')).toBe(true) // leap year
    expect(isValidDate('2026-02-29')).toBe(false)
    expect(isValidDate('2026-02-30')).toBe(false)
    expect(isValidDate('2026-13-01')).toBe(false)
    expect(isValidDate('2026-00-10')).toBe(false)
    expect(isValidDate('18-12-2026')).toBe(false)
    expect(isValidDate('')).toBe(false)
    expect(isValidDate(null)).toBe(false)
  })

  it('daysBetween counts whole days between dates', () => {
    expect(daysBetween('2026-12-18', '2026-12-18')).toBe(0)
    expect(daysBetween('2026-12-17', '2026-12-18')).toBe(1)
    expect(daysBetween('2026-12-19', '2026-12-18')).toBe(-1)
    expect(daysBetween('2026-11-18', '2026-12-18')).toBe(30)
  })
})

describe('Malaysia timezone (Asia/Kuala_Lumpur, fixed UTC+8)', () => {
  it('converts concert date + minutes to an absolute epoch using +08:00, not the host timezone', () => {
    // 2026-12-18 20:30 MYT = 2026-12-18 12:30 UTC
    expect(toEpochMilliseconds('2026-12-18', 1230)).toBe(Date.UTC(2026, 11, 18, 12, 30))
    // 00:00 MYT is 16:00 UTC the previous day
    expect(toEpochMilliseconds('2026-12-18', 0)).toBe(Date.UTC(2026, 11, 17, 16, 0))
    // negative minutes: 23:30 on the previous day MYT = 15:30 UTC on the 16th
    expect(toEpochMilliseconds('2026-12-18', -30)).toBe(Date.UTC(2026, 11, 17, 15, 30))
  })

  it('nowInMalaysia computes MYT date and clock independent of host timezone', () => {
    // 2026-12-07 10:00 UTC = 18:00 MYT same day
    expect(nowInMalaysia(new Date(Date.UTC(2026, 11, 7, 10, 0)))).toEqual({
      dateKey: '2026-12-07',
      minutes: 1080,
    })
    // 2026-12-07 19:00 UTC = 2026-12-08 03:00 MYT — the date rolls over
    expect(nowInMalaysia(new Date(Date.UTC(2026, 11, 7, 19, 0)))).toEqual({
      dateKey: '2026-12-08',
      minutes: 180,
    })
  })

  it('currentMinutes places "now" in concert-date coordinates (previous day → negative)', () => {
    // Concert is 2026-12-18; now is 2026-12-17 22:00 MYT → -120
    const now = new Date(Date.UTC(2026, 11, 17, 14, 0))
    expect(currentMinutes('2026-12-18', now)).toBe(-120)
    // now is 2026-12-18 09:00 MYT → +540
    const now2 = new Date(Date.UTC(2026, 11, 18, 1, 0))
    expect(currentMinutes('2026-12-18', now2)).toBe(540)
    // now is the day after the concert: 2026-12-19 01:00 MYT → 1500
    const now3 = new Date(Date.UTC(2026, 11, 18, 17, 0))
    expect(currentMinutes('2026-12-18', now3)).toBe(1500)
  })
})

describe('current-time comparisons (advisory)', () => {
  const now = new Date(Date.UTC(2026, 11, 18, 9, 30)) // 2026-12-18 17:30 MYT

  it('isConcertDatePast / isConcertDateToday', () => {
    expect(isConcertDatePast('2026-12-18', now)).toBe(false)
    expect(isConcertDatePast('2026-12-17', now)).toBe(true)
    expect(isConcertDateToday('2026-12-18', now)).toBe(true)
    expect(isConcertDateToday('2026-12-19', now)).toBe(false)
  })

  it('compareWithNow: negative when the time has passed, positive in the future', () => {
    expect(compareWithNow('2026-12-18', 990, now)).toBeLessThan(0) // 16:30 passed
    expect(compareWithNow('2026-12-18', 1110, now)).toBeGreaterThan(0) // 18:30 upcoming
    expect(compareWithNow('2026-12-18', 1050, now)).toBe(0) // exactly 17:30
  })

  it('times before the concert date are always "past"', () => {
    expect(compareWithNow('2026-12-18', 1200, new Date(Date.UTC(2026, 11, 19, 2, 0)))).toBeLessThan(0)
  })
})
