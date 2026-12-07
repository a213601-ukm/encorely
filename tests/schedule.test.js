import { describe, it, expect } from 'vitest'
import { generateTimeline, parseEventTimes, OVERNIGHT_START_CUTOFF_MINUTES } from '../src/logic/schedule.js'
import { validatePlan } from '../src/logic/validation.js'
import { formatTime } from '../src/logic/time.js'
import { createSamplePlan } from '../src/logic/sampleData.js'

/**
 * Fixed reference clock: 2026-12-10 09:00 MYT — well before the sample
 * concert (2026-12-18), so no "departure passed" advisory fires by default.
 */
const NOW = new Date(Date.UTC(2026, 11, 10, 1, 0))

function samplePlan() {
  return createSamplePlan()
}

/**
 * Deterministic base scenario used across most tests:
 *   gate 18:30, start 20:30, relaxed target (settled = start − 15 = 20:15),
 *   early queue YES, queue 30, settle 15, travel 45 + buffer 15.
 */
describe('generateTimeline — normal feasible concert schedule', () => {
  const result = generateTimeline(samplePlan(), NOW)

  it('derives every five-stage time correctly (backward scheduling)', () => {
    // Settled target 20:15 → admission 20:00 → queue join 19:30 (early queue
    // allowed; admission ≥ gate 18:30 ok) → near-venue 45+30+15=90min →
    // arrival 18:00 → travel 60min → departure 17:00 → home 30+20=50min →
    // home start 16:10.
    expect(result.settledTime).toBe('20:15')
    expect(result.admissionTime).toBe('20:00')
    expect(result.queueJoinTime).toBe('19:30')
    expect(result.arrivalTime).toBe('18:00')
    expect(result.departureTime).toBe('17:00')
  })

  it('produces a feasible schedule with no warnings', () => {
    expect(result.feasible).toBe(true)
    expect(result.warnings).toEqual([])
  })

  it('returns the five-stage pipeline items in chronological order', () => {
    const stages = result.items.filter((i) => i.stage).map((i) => i.stage)
    expect(stages).toEqual(['arrival', 'gate', 'queue', 'admission', 'settled', 'start'])
    const starts = result.items.map((i) => i.start)
    for (let i = 1; i < starts.length; i++) {
      expect(starts[i]).toBeGreaterThanOrEqual(starts[i - 1])
    }
  })

  it('includes at-home, travel, near-venue, and inside-venue blocks in order', () => {
    const kinds = result.items.map((i) => i.kind)
    expect(kinds).toContain('travel')
    const homeItems = result.items.filter((i) => i.location === 'home')
    const travel = result.items.find((i) => i.kind === 'travel')
    expect(homeItems).toHaveLength(2)
    for (const item of homeItems) {
      expect(item.start + item.duration).toBeLessThanOrEqual(travel.start)
    }
    const nearItems = result.items.filter((i) => i.location === 'nearVenue')
    const queue = result.items.find((i) => i.kind === 'queue')
    for (const item of nearItems) {
      expect(item.start + item.duration).toBeLessThanOrEqual(queue.start)
    }
    const insideItems = result.items.filter((i) => i.location === 'insideVenue')
    expect(insideItems).toHaveLength(1)
    for (const item of insideItems) {
      expect(item.start).toBeGreaterThanOrEqual(result.minutes.settled)
    }
  })

  it('marks only organizer-provided anchors (gate opening, concert start) as fixed', () => {
    const startItem = result.items.find((i) => i.id === 'concertStart')
    expect(startItem.fixed).toBe(true)
    const gateItem = result.items.find((i) => i.id === 'gateOpen')
    expect(gateItem.fixed).toBe(true)
    expect(gateItem.start).toBe(result.minutes.gateOpen)
    // admission is an estimate derived from the queue assumption, not an
    // organizer-provided time — it must NOT carry the fixed/locked badge.
    const admissionItem = result.items.find((i) => i.id === 'admission')
    expect(admissionItem.fixed).toBe(false)
    // travel is movable-but-essential
    expect(result.items.find((i) => i.id === 'travel').fixed).toBe(false)
  })

  it('never double-counts queue duration, travel buffer, or settling buffer', () => {
    // total timeline span = last item start − first item start
    const first = result.items[0].start
    const last = result.items[result.items.length - 1].start
    // home 50 + travel 60 + near 90 + queue 30 + settle 15 + inside 15 = 260
    // span = 16:10 → 20:30 = 260. Verify no duplicated stage blocks:
    expect(result.items.filter((i) => i.kind === 'queue')).toHaveLength(1)
    expect(result.items.filter((i) => i.kind === 'settle')).toHaveLength(1)
    expect(result.items.filter((i) => i.kind === 'travel')).toHaveLength(1)
    expect(last - first).toBe(260)
  })

  it('documents scheduling assumptions in plain language', () => {
    expect(result.assumptions.length).toBeGreaterThanOrEqual(5)
    expect(result.assumptions.join(' ')).toMatch(/30 minutes/)
    expect(result.assumptions.join(' ')).toMatch(/15 minutes/)
    expect(result.assumptions.join(' ')).toMatch(/organizer/i)
  })
})

describe('generateTimeline — preferred arrival targets', () => {
  it('firstIn: admission as soon as gates open', () => {
    const plan = samplePlan()
    plan.timelinePrefs.arrivalTarget = 'firstIn'
    const result = generateTimeline(plan, NOW)
    // settled = gate 18:30 + 15 settle = 18:45; admission 18:30 (gate open)
    expect(result.admissionTime).toBe('18:30')
    expect(result.settledTime).toBe('18:45')
    expect(result.queueJoinTime).toBe('18:00')
    // arrival = queue join − 90 near-venue = 16:30; departure 15:30
    expect(result.departureTime).toBe('15:30')
    expect(result.feasible).toBe(true)
  })

  it('relaxed (default): settled 15 minutes before start', () => {
    const result = generateTimeline(samplePlan(), NOW)
    expect(result.settledTime).toBe('20:15')
  })

  it('atStart: settled right at concert start', () => {
    const plan = samplePlan()
    plan.timelinePrefs.arrivalTarget = 'atStart'
    const result = generateTimeline(plan, NOW)
    expect(result.settledTime).toBe('20:30')
    expect(result.admissionTime).toBe('20:15')
    expect(result.feasible).toBe(true)
  })

  it('custom: settled N minutes before start', () => {
    const plan = samplePlan()
    plan.timelinePrefs.arrivalTarget = 'custom'
    plan.timelinePrefs.customSettledMinutesBeforeStart = 45
    const result = generateTimeline(plan, NOW)
    expect(result.settledTime).toBe('19:45')
    expect(result.admissionTime).toBe('19:30')
  })
})

describe('generateTimeline — early queue rules and gate-opening constraint', () => {
  it('early queue NOT allowed: queue join at/after gate opening, full queue respected', () => {
    const plan = samplePlan()
    plan.timelinePrefs.earlyQueue = 'no'
    const result = generateTimeline(plan, NOW)
    // admission 20:00 − queue 30 = 19:30 ≥ gate 18:30, so unchanged…
    expect(result.queueJoinTime).toBe('19:30')
    expect(result.minutes.admission).toBe(result.minutes.queueJoin + 30)
  })

  it('early queue NOT allowed with firstIn: queue joins exactly at gate opening', () => {
    const plan = samplePlan()
    plan.timelinePrefs.arrivalTarget = 'firstIn'
    plan.timelinePrefs.earlyQueue = 'no'
    const result = generateTimeline(plan, NOW)
    // Target admission = gate open; queue must join at gate; admission =
    // gate + full 30 queue = 19:00; settled 19:15. Target missed (clamped).
    expect(result.queueJoinTime).toBe('18:30')
    expect(result.admissionTime).toBe('19:00')
    expect(result.settledTime).toBe('19:15')
    // Explicit target-missed warning, not a silent change.
    const targetWarning = result.warnings.find((w) => w.type === 'targetMissed')
    expect(targetWarning).toBeDefined()
    expect(targetWarning.message).toMatch(/cannot be met/i)
    expect(result.feasible).toBe(true) // still before concert start
  })

  it("early queue 'ask' (default) resolves conservatively: no pre-gate queueing", () => {
    const plan = samplePlan()
    plan.timelinePrefs.arrivalTarget = 'firstIn'
    plan.timelinePrefs.earlyQueue = 'ask'
    const result = generateTimeline(plan, NOW)
    expect(result.queueJoinTime).toBe('18:30')
  })

  it('admission NEVER occurs before gate opening, even with an aggressive target', () => {
    const plan = samplePlan()
    plan.timelinePrefs.arrivalTarget = 'custom'
    plan.timelinePrefs.customSettledMinutesBeforeStart = 180 // settle 2h early
    plan.timelinePrefs.earlyQueue = 'yes'
    const result = generateTimeline(plan, NOW)
    // Target settled 17:30 → admission 17:15 < gate 18:30 → clamped.
    expect(result.minutes.admission).toBeGreaterThanOrEqual(result.minutes.gateOpen)
    expect(result.admissionTime).toBe('18:30')
    expect(result.warnings.some((w) => w.type === 'targetMissed')).toBe(true)
  })

  it('early queue allowed: queue join may precede gate opening with an advisory', () => {
    const plan = samplePlan()
    plan.timelinePrefs.arrivalTarget = 'custom'
    plan.timelinePrefs.customSettledMinutesBeforeStart = 105 // settled 18:45
    const result = generateTimeline(plan, NOW)
    // admission = max(18:30, 18:45−15=18:30) = 18:30 → queue join 18:00 < gate
    expect(result.queueJoinTime).toBe('18:00')
    expect(result.minutes.queueJoin).toBeLessThan(result.minutes.gateOpen)
    expect(result.warnings.some((w) => w.type === 'advisory' && /before gates open/i.test(w.message))).toBe(true)
    // Admission still at gate opening, full queue after join.
    expect(result.admissionTime).toBe('18:30')
    expect(result.minutes.admission).toBe(result.minutes.queueJoin + 30)
  })
})

describe('generateTimeline — travel durations and buffers', () => {
  it('different travel durations shift the departure exactly', () => {
    const base = generateTimeline(samplePlan(), NOW)
    const plan = samplePlan()
    plan.transport.travelMinutes = 90
    const longer = generateTimeline(plan, NOW)
    expect(longer.minutes.departure).toBe(base.minutes.departure - 45)
    expect(longer.arrivalTime).toBe(base.arrivalTime) // arrival unchanged
  })

  it('travel buffer is included in the travel block exactly once', () => {
    const plan = samplePlan()
    plan.transport.bufferMinutes = 20
    const result = generateTimeline(plan, NOW)
    const travel = result.items.find((i) => i.kind === 'travel')
    expect(travel.duration).toBe(45 + 20)
    expect(result.minutes.arrivalNearVenue - result.minutes.departure).toBe(65)
  })

  it('zero travel buffer is valid', () => {
    const plan = samplePlan()
    plan.transport.bufferMinutes = 0
    const result = generateTimeline(plan, NOW)
    expect(result.minutes.arrivalNearVenue - result.minutes.departure).toBe(45)
    expect(result.feasible).toBe(true)
  })
})

describe('generateTimeline — activity placement', () => {
  it('at-home activities run before departure, back-to-back', () => {
    const result = generateTimeline(samplePlan(), NOW)
    const home = result.items.filter((i) => i.location === 'home')
    const [outfit, charge] = home // chronological order after sort
    expect(outfit.start).toBe(16 * 60 + 10)
    expect(outfit.duration).toBe(30)
    expect(charge.start).toBe(16 * 60 + 40)
    expect(charge.duration).toBe(20)
    expect(home.at(-1).start + home.at(-1).duration).toBe(result.minutes.departure)
  })

  it('near-venue activities run after arrival and before queue join', () => {
    const result = generateTimeline(samplePlan(), NOW)
    const near = result.items.filter((i) => i.location === 'nearVenue')
    const first = near[0]
    expect(first.start).toBe(result.minutes.arrivalNearVenue)
    expect(near.at(-1).start + near.at(-1).duration).toBe(result.minutes.queueJoin)
  })

  it('inside-venue activities run after the settled time', () => {
    const result = generateTimeline(samplePlan(), NOW)
    const inside = result.items.filter((i) => i.location === 'insideVenue')
    expect(inside[0].start).toBeGreaterThanOrEqual(result.minutes.settled)
    // and they must fit before concert start
    for (const item of inside) {
      expect(item.start + item.duration).toBeLessThanOrEqual(result.minutes.start)
    }
  })

  it('essential inside-venue overrun is structurally infeasible with an explicit warning (Area 3)', () => {
    const plan = samplePlan()
    plan.activities = plan.activities.filter((a) => a.location !== 'insideVenue')
    plan.activities.push({
      id: 'act_zone',
      name: 'Walk to my designated zone',
      category: 'custom',
      location: 'insideVenue',
      durationMinutes: 60, // settled 20:15 + 60 = 21:15 > start 20:30
      minDurationMinutes: 60,
      priority: 'essential',
      canShorten: false,
      canSkip: false,
      preferred: false,
    })
    const result = generateTimeline(plan, NOW)
    expect(result.feasible).toBe(false)
    const structural = result.warnings.find(
      (w) => w.type === 'structural' && /essential inside-venue/i.test(w.message)
    )
    expect(structural).toBeDefined()
    expect(structural.message).toMatch(/never shortened or removed/i)
    // The item is still rendered at full duration — never silently dropped.
    const zone = result.items.find((i) => i.id === 'act_zone')
    expect(zone.duration).toBe(60)
  })

  it('optional inside-venue overrun stays advisory (the user can shorten it themselves)', () => {
    const plan = samplePlan()
    plan.activities = plan.activities.filter((a) => a.location !== 'insideVenue')
    plan.activities.push({
      id: 'act_zone',
      name: 'Buy a drink inside',
      category: 'custom',
      location: 'insideVenue',
      durationMinutes: 60,
      minDurationMinutes: 15,
      priority: 'optional',
      canShorten: true,
      canSkip: true,
      preferred: false,
    })
    const result = generateTimeline(plan, NOW)
    expect(result.feasible).toBe(true)
    expect(result.warnings.some((w) => w.type === 'advisory' && /inside-venue/i.test(w.message))).toBe(true)
  })

  it('empty activity lists still produce a valid pipeline', () => {
    const plan = samplePlan()
    plan.activities = []
    const result = generateTimeline(plan, NOW)
    expect(result.feasible).toBe(true)
    // No near-venue activities → arrival == queue join (19:30), and
    // departure = 19:30 − 60 travel = 18:30.
    expect(result.arrivalTime).toBe(result.queueJoinTime)
    expect(result.queueJoinTime).toBe('19:30')
    expect(result.departureTime).toBe('18:30')
  })
})

describe('generateTimeline — midnight rollover', () => {
  it('previous-day items render with day-rollover labels; negative home start is flagged infeasible per spec §7.3.9', () => {
    const plan = samplePlan()
    plan.concert.gateOpenTime = '06:30'
    plan.concert.startTime = '08:30'
    plan.timelinePrefs.arrivalTarget = 'relaxed'
    plan.activities.push({
      id: 'act_late_pack',
      name: 'Pack bag',
      category: 'prep',
      location: 'home',
      durationMinutes: 300,
      minDurationMinutes: 150,
      priority: 'optional',
      canShorten: true,
      canSkip: true,
      preferred: false,
    })
    const crossed = generateTimeline(plan, NOW)
    // Home block (50 + 300 = 350 min) ending at the 05:00 departure would
    // start at 23:10 on the previous day → negative absolute start time.
    expect(crossed.departureTime).toBe('05:00')
    expect(crossed.items[0].start).toBeLessThan(0)
    expect(formatTime(crossed.items[0].start)).toMatch(/previous day/)
    // Spec §7.3.9: an activity with a negative absolute start time breaches
    // structural feasibility — flagged explicitly, never silently dropped.
    expect(crossed.feasible).toBe(false)
    expect(crossed.warnings.some((w) => w.type === 'structural' && /before midnight/i.test(w.message))).toBe(true)
    // The time engine still renders those items correctly (midnight rollover
    // in both directions is a time-formatting guarantee).
    expect(crossed.items[0].kind).toBe('activity')
  })

  it('feasible previous-day departure: early concert with a short home block', () => {
    const plan = samplePlan()
    plan.concert.gateOpenTime = '06:30'
    plan.concert.startTime = '08:30'
    plan.activities = plan.activities.filter((a) => a.location !== 'home')
    plan.activities.push({
      id: 'act_early_prep',
      name: 'Early prep',
      category: 'prep',
      location: 'home',
      durationMinutes: 20,
      minDurationMinutes: 10,
      priority: 'optional',
      canShorten: true,
      canSkip: true,
      preferred: false,
    })
    const result = generateTimeline(plan, NOW)
    // settled 08:15 → admission 08:00 → queue 07:30 → near 90 → arrival 06:00
    // → departure 05:00 → home 20 → home start 04:40 same day: feasible.
    expect(result.feasible).toBe(true)
    expect(result.departureTime).toBe('05:00')
    expect(result.items[0].start).toBe(4 * 60 + 40)
  })

  it('next-day minute offsets (post-midnight show) schedule correctly', () => {
    const plan = samplePlan()
    // Post-midnight concert: gate 23:00, start 00:30 next day = 1470 minutes.
    plan.concert.startTime = '00:30'
    plan.concert.gateOpenTime = '23:00'
    plan.timelinePrefs.arrivalTarget = 'relaxed'
    plan.timelinePrefs.earlyQueue = 'no'
    const result = generateTimeline(plan, NOW)
    expect(result.concertStartTime).toBe('00:30 (next day)')
    // settled 00:15 next day = 1455
    expect(result.settledTime).toBe('00:15 (next day)')
    expect(result.minutes.settled).toBe(1455)
    expect(result.admissionTime).toBe('00:00 (next day)')
    expect(result.queueJoinTime).toBe('23:30')
    expect(result.feasible).toBe(true)
  })

  it('overnight contract: validation and scheduling agree; the reading is surfaced, never silent', () => {
    const plan = samplePlan()
    plan.concert.gateOpenTime = '23:00'
    plan.concert.startTime = '00:30'
    // Validation accepts the same overnight reading the scheduler resolves…
    expect(validatePlan(plan).valid).toBe(true)
    const result = generateTimeline(plan, NOW)
    // …and the assumptions panel explains it so the user can confirm.
    expect(result.assumptions.some((a) => /after midnight/i.test(a))).toBe(true)
    expect(result.concertStartTime).toBe('00:30 (next day)')
    expect(result.feasible).toBe(true)
  })

  it('flags infeasibility when settling lands after concert start', () => {
    // Gate 17:45 + full 30-min queue → admission 18:15, settled 18:30 —
    // after the 18:00 start. Impossible to be settled in time.
    const plan = samplePlan()
    plan.concert.startTime = '18:00'
    plan.concert.gateOpenTime = '17:45'
    plan.timelinePrefs.arrivalTarget = 'atStart'
    plan.timelinePrefs.earlyQueue = 'no'
    const result = generateTimeline(plan, NOW)
    expect(result.feasible).toBe(false)
    expect(result.warnings.some((w) => w.type === 'structural' && /after the concert start/i.test(w.message))).toBe(true)
  })
})

describe('generateTimeline — infeasible arrival targets', () => {
  it('flags structural infeasibility when settling lands after start', () => {
    const plan = samplePlan()
    // firstIn with no early queue → clamped admission = gate + queue 30 = 19:00,
    // settled 19:15 — still feasible. Force a breach: late gate + atStart.
    plan.concert.gateOpenTime = '20:15'
    plan.concert.startTime = '20:30'
    plan.timelinePrefs.arrivalTarget = 'atStart'
    plan.timelinePrefs.earlyQueue = 'no'
    const result = generateTimeline(plan, NOW)
    // admission = max(20:15, 20:30−15=20:15) = 20:15; queue ≥ gate →
    // admission 20:45; settled 21:00 > start 20:30 → infeasible.
    expect(result.feasible).toBe(false)
    expect(result.warnings.some((w) => w.type === 'structural' && /after the concert start/i.test(w.message))).toBe(true)
  })
})

describe('generateTimeline — advisory current-time warnings (never blocking)', () => {
  it('warns (advisory) when the recommended departure already passed today', () => {
    const plan = samplePlan()
    plan.concert.date = '2026-12-10' // same date as NOW
    const result = generateTimeline(plan, NOW)
    // NOW is 09:00 MYT; departure 17:00 is later → no warning. Make the
    // departure earlier than now:
    const result2 = (plan => {
      plan.concert.gateOpenTime = '10:00'
      plan.concert.startTime = '12:00'
      plan.timelinePrefs.arrivalTarget = 'atStart'
      return generateTimeline(plan, NOW)
    })(samplePlan())
    // with concert back on 2026-12-10
    const plan3 = samplePlan()
    plan3.concert.date = '2026-12-10'
    plan3.concert.gateOpenTime = '10:00'
    plan3.concert.startTime = '12:00'
    plan3.timelinePrefs.arrivalTarget = 'atStart'
    const result3 = generateTimeline(plan3, NOW)
    expect(result3.warnings.some((w) => w.type === 'advisory' && /already passed/i.test(w.message))).toBe(true)
    expect(result3.feasible).toBe(true) // advisory never blocks
  })

  it('warns (advisory) for past concert dates but keeps the plan viewable', () => {
    const plan = samplePlan()
    plan.concert.date = '2020-06-01'
    const result = generateTimeline(plan, NOW)
    expect(result.warnings.some((w) => w.type === 'advisory' && /has passed/i.test(w.message))).toBe(true)
    expect(result.feasible).toBe(true)
  })
})

describe('generateTimeline — purity and invalid inputs', () => {
  it('does not mutate the input plan', () => {
    const plan = samplePlan()
    const snapshot = JSON.stringify(plan)
    generateTimeline(plan, NOW)
    expect(JSON.stringify(plan)).toBe(snapshot)
  })

  it('throws on invalid time strings (validation happens upstream)', () => {
    const plan = samplePlan()
    plan.concert.startTime = 'not-a-time'
    expect(() => generateTimeline(plan, NOW)).toThrow(/Invalid time string/)
  })
})
