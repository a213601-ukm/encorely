import { useEffect, useMemo, useState } from 'react'
import { isValidDate, toEpochMilliseconds } from '../logic/time.js'

const MS_MINUTE = 60000
const MS_HOUR = 60 * MS_MINUTE
const MS_DAY = 24 * MS_HOUR

/**
 * useCountdown — live countdown to a concert event time (spec §2.7).
 *
 * The target is computed as an epoch timestamp in Malaysia time
 * (Asia/Kuala_Lumpur, fixed UTC+8) via time.js, so the countdown is correct
 * regardless of the host machine's timezone. The interval stops once the
 * target has passed (no pointless ticking on past concerts).
 *
 * @param {string} concertDate - "YYYY-MM-DD"
 * @param {number} minutesFromMidnight - event time in the scheduler's minute
 *   coordinate system (may be negative or > 1440 for overnight shows)
 * @param {number} [intervalMs=1000]
 * @returns {{
 *   ready: boolean, isPast: boolean, totalMs: number,
 *   days: number, hours: number, minutes: number, seconds: number
 * }}
 */
export function useCountdown(concertDate, minutesFromMidnight, intervalMs = 1000) {
  const targetMs = useMemo(() => {
    if (typeof minutesFromMidnight !== 'number' || !Number.isFinite(minutesFromMidnight)) {
      return null
    }
    if (!isValidDate(concertDate)) return null
    try {
      return toEpochMilliseconds(concertDate, Math.round(minutesFromMidnight))
    } catch {
      return null
    }
  }, [concertDate, minutesFromMidnight])

  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    if (targetMs === null || targetMs <= Date.now()) return undefined
    const id = setInterval(() => setNowMs(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [targetMs, intervalMs])

  if (targetMs === null) {
    return { ready: false, isPast: false, totalMs: 0, days: 0, hours: 0, minutes: 0, seconds: 0 }
  }
  const totalMs = targetMs - nowMs
  const isPast = totalMs <= 0
  const abs = Math.abs(totalMs)
  return {
    ready: true,
    isPast,
    totalMs,
    days: Math.floor(abs / MS_DAY),
    hours: Math.floor((abs % MS_DAY) / MS_HOUR),
    minutes: Math.floor((abs % MS_HOUR) / MS_MINUTE),
    seconds: Math.floor((abs % MS_MINUTE) / 1000),
  }
}
