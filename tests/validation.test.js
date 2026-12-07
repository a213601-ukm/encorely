import { describe, it, expect } from 'vitest'
import { validatePlan, validateAmount, validateActivities } from '../src/logic/validation.js'
import { createSamplePlan } from '../src/logic/sampleData.js'

function validPlan() {
  return createSamplePlan()
}

function expectErrorAt(errors, field) {
  expect(errors.some((e) => e.field === field)).toBe(true)
}

describe('validatePlan — happy paths', () => {
  it('accepts the complete sample plan', () => {
    const result = validatePlan(validPlan())
    expect(result.valid).toBe(true)
    expect(result.errors).toEqual([])
  })

  it('accepts RM 0 total budget and zero-cost expense lines', () => {
    const plan = validPlan()
    plan.budget.totalBudget = 0
    plan.budget.items = [
      { id: 'exp_1', category: 'food', label: 'Free water', amount: 0, paid: false },
      { id: 'exp_2', category: 'other', label: 'Walk there', amount: 0, paid: true },
    ]
    expect(validatePlan(plan).valid).toBe(true)
  })

  it('accepts zero-minute buffers (travel, queue, settle)', () => {
    const plan = validPlan()
    plan.transport.bufferMinutes = 0
    plan.timelinePrefs.entryQueueMinutes = 0
    plan.timelinePrefs.settleMinutes = 0
    expect(validatePlan(plan).valid).toBe(true)
  })

  it('accepts early-morning departures and past/hypothetical concert dates', () => {
    const plan = validPlan()
    plan.concert.gateOpenTime = '05:30'
    plan.concert.startTime = '07:00'
    plan.concert.date = '2020-01-01'
    expect(validatePlan(plan).valid).toBe(true)
  })

  it('accepts a custom arrival target with a non-negative minute count', () => {
    const plan = validPlan()
    plan.timelinePrefs.arrivalTarget = 'custom'
    plan.timelinePrefs.customSettledMinutesBeforeStart = 0
    expect(validatePlan(plan).valid).toBe(true)
  })
})

describe('validatePlan — concert details', () => {
  it('rejects invalid calendar dates (not real dates)', () => {
    const plan = validPlan()
    plan.concert.date = '2026-02-30'
    const { errors } = validatePlan(plan)
    expectErrorAt(errors, 'concert.date')
  })

  it('rejects malformed date strings', () => {
    for (const bad of ['18-12-2026', '2026/12/18', 'not-a-date', '']) {
      const plan = validPlan()
      plan.concert.date = bad
      expectErrorAt(validatePlan(plan).errors, 'concert.date')
    }
  })

  it('rejects invalid gate/start time strings', () => {
    const plan = validPlan()
    plan.concert.gateOpenTime = '6:30'
    expectErrorAt(validatePlan(plan).errors, 'concert.gateOpenTime')

    const plan2 = validPlan()
    plan2.concert.startTime = '25:00'
    expectErrorAt(validatePlan(plan2).errors, 'concert.startTime')
  })

  it('rejects gate opening after concert start (impossible fixed event)', () => {
    const plan = validPlan()
    plan.concert.gateOpenTime = '21:00'
    plan.concert.startTime = '20:30'
    const { errors } = validatePlan(plan)
    expectErrorAt(errors, 'concert.startTime')
    expect(errors.find((e) => e.field === 'concert.startTime').message).toMatch(/at or after gate/i)
  })

  it('accepts an overnight show (early-morning start after a late gate) — matches the scheduler', () => {
    // Overnight reading (start on the next day) is accepted ONLY for
    // early-morning starts; see the documented rule in validation.js.
    const plan = validPlan()
    plan.concert.gateOpenTime = '23:00'
    plan.concert.startTime = '00:30'
    expect(validatePlan(plan).valid).toBe(true)

    const plan2 = validPlan()
    plan2.concert.gateOpenTime = '22:00'
    plan2.concert.startTime = '01:30'
    expect(validatePlan(plan2).valid).toBe(true)
  })

  it('rejects same-evening start-before-gate (ambiguous input is NOT silently read as overnight)', () => {
    // gate 20:00 / start 19:00 looks like a same-evening typo, not a
    // post-midnight show — the overnight reading is never inferred here.
    const plan = validPlan()
    plan.concert.gateOpenTime = '20:00'
    plan.concert.startTime = '19:00'
    const { errors } = validatePlan(plan)
    expectErrorAt(errors, 'concert.startTime')
    expect(errors.find((e) => e.field === 'concert.startTime').message).toMatch(/overnight/i)
  })

  it('rejects missing required text fields', () => {
    const plan = validPlan()
    plan.concert.artist = '  '
    expectErrorAt(validatePlan(plan).errors, 'concert.artist')

    const plan2 = validPlan()
    plan2.concert.venue = undefined
    expectErrorAt(validatePlan(plan2).errors, 'concert.venue')
  })

  it('rejects invalid ticket type and indoor flag', () => {
    const plan = validPlan()
    plan.concert.ticketType = 'vip'
    expectErrorAt(validatePlan(plan).errors, 'concert.ticketType')

    const plan2 = validPlan()
    plan2.concert.indoor = 'yes'
    expectErrorAt(validatePlan(plan2).errors, 'concert.indoor')
  })
})

describe('validatePlan — timeline preferences and transport', () => {
  it('rejects invalid arrival targets and early-queue options', () => {
    const plan = validPlan()
    plan.timelinePrefs.arrivalTarget = 'early'
    expectErrorAt(validatePlan(plan).errors, 'timelinePrefs.arrivalTarget')

    const plan2 = validPlan()
    plan2.timelinePrefs.earlyQueue = 'maybe'
    expectErrorAt(validatePlan(plan2).errors, 'timelinePrefs.earlyQueue')
  })

  it('rejects a custom target that lands after the concert start', () => {
    const plan = validPlan()
    plan.timelinePrefs.arrivalTarget = 'custom'
    plan.timelinePrefs.customSettledMinutesBeforeStart = -10
    expectErrorAt(validatePlan(plan).errors, 'timelinePrefs.customSettledMinutesBeforeStart')
  })

  it('rejects NaN, Infinity, non-integer and negative queue/settle/buffer values', () => {
    for (const field of ['entryQueueMinutes', 'settleMinutes']) {
      for (const bad of [NaN, Infinity, -Infinity, -5, 12.5, '30']) {
        const plan = validPlan()
        plan.timelinePrefs[field] = bad
        expectErrorAt(validatePlan(plan).errors, `timelinePrefs.${field}`)
      }
    }
    for (const bad of [NaN, Infinity, -10, 7.5, '0']) {
      const plan = validPlan()
      plan.transport.bufferMinutes = bad
      expectErrorAt(validatePlan(plan).errors, 'transport.bufferMinutes')
    }
  })

  it('rejects non-positive travel duration', () => {
    for (const bad of [0, -45, NaN, Infinity, 30.5]) {
      const plan = validPlan()
      plan.transport.travelMinutes = bad
      expectErrorAt(validatePlan(plan).errors, 'transport.travelMinutes')
    }
  })

  it('rejects unknown transport methods', () => {
    const plan = validPlan()
    plan.transport.method = 'teleport'
    expectErrorAt(validatePlan(plan).errors, 'transport.method')
  })
})

describe('validateActivities', () => {
  it('rejects invalid durations (zero, negative, NaN, fractional)', () => {
    for (const bad of [0, -15, NaN, Infinity, 22.5]) {
      const plan = validPlan()
      plan.activities[0].durationMinutes = bad
      const { errors } = validatePlan(plan)
      expectErrorAt(errors, 'activities[0].durationMinutes')
    }
  })

  it('rejects minimum duration exceeding the planned duration', () => {
    const plan = validPlan()
    plan.activities[0].durationMinutes = 30
    plan.activities[0].minDurationMinutes = 45
    const { errors } = validatePlan(plan)
    expectErrorAt(errors, 'activities[0].minDurationMinutes')
    expect(errors.find((e) => e.field === 'activities[0].minDurationMinutes').message).toMatch(/cannot be longer/i)
  })

  it('rejects invalid activity locations', () => {
    const plan = validPlan()
    plan.activities[0].location = 'mall'
    expectErrorAt(validatePlan(plan).errors, 'activities[0].location')
  })

  it('rejects contradictory flags: essential but skippable / shortenable', () => {
    const plan = validPlan()
    plan.activities[4].canSkip = true // act_prayer is essential
    const { errors } = validatePlan(plan)
    expectErrorAt(errors, 'activities[4].canSkip')

    const plan2 = validPlan()
    plan2.activities[4].canShorten = true
    expectErrorAt(validatePlan(plan2).errors, 'activities[4].canShorten')
  })

  it('rejects non-boolean flags and invalid priorities/categories', () => {
    const plan = validPlan()
    plan.activities[0].preferred = 'yes'
    expectErrorAt(validatePlan(plan).errors, 'activities[0].preferred')

    const plan2 = validPlan()
    plan2.activities[0].priority = 'important'
    expectErrorAt(validatePlan(plan2).errors, 'activities[0].priority')

    const plan3 = validPlan()
    plan3.activities[0].category = 'shopping'
    expectErrorAt(validatePlan(plan3).errors, 'activities[0].category')
  })

  it('flags the activity by name in messages (user-friendly)', () => {
    const plan = validPlan()
    plan.activities[3].durationMinutes = 0
    const { errors } = validatePlan(plan)
    const message = errors.find((e) => e.field === 'activities[3].durationMinutes').message
    expect(message).toContain('Merch queue')
  })
})

describe('validateAmount (monetary validation)', () => {
  it('accepts zero, positive amounts, and reasonable decimals', () => {
    expect(validateAmount(0, 'Amount')).toBeNull()
    expect(validateAmount(12.5, 'Amount')).toBeNull()
    expect(validateAmount('12.50', 'Amount')).toBeNull()
  })

  it('rejects negative amounts', () => {
    expect(validateAmount(-5, 'Amount')).toMatch(/cannot be negative/i)
  })

  it('rejects NaN, Infinity, and non-numeric values', () => {
    expect(validateAmount(NaN, 'Amount')).toMatch(/number/i)
    expect(validateAmount(Infinity, 'Amount')).toMatch(/finite/i)
    expect(validateAmount('abc', 'Amount')).toMatch(/valid amount/i)
    expect(validateAmount('', 'Amount')).toMatch(/required/i)
    expect(validateAmount(null, 'Amount')).toMatch(/required/i)
    expect(validateAmount(true, 'Amount')).toMatch(/number/i)
  })
})

describe('validatePlan — budget block', () => {
  it('rejects negative and non-numeric budget values with field-level messages', () => {
    const plan = validPlan()
    plan.budget.totalBudget = -50
    expectErrorAt(validatePlan(plan).errors, 'budget.totalBudget')

    const plan2 = validPlan()
    plan2.budget.items[0].amount = NaN
    expectErrorAt(validatePlan(plan2).errors, 'budget.items[0].amount')

    const plan3 = validPlan()
    plan3.budget.items[1].amount = -0.5
    expectErrorAt(validatePlan(plan3).errors, 'budget.items[1].amount')
  })

  it('rejects items missing labels or with invalid paid flags', () => {
    const plan = validPlan()
    plan.budget.items[0].label = ''
    expectErrorAt(validatePlan(plan).errors, 'budget.items[0].label')

    const plan2 = validPlan()
    plan2.budget.items[0].paid = 'yes'
    expectErrorAt(validatePlan(plan2).errors, 'budget.items[0].paid')
  })

  it('accepts custom (non-standard) expense categories', () => {
    const plan = validPlan()
    plan.budget.items[0].category = 'gifts'
    // Custom categories are allowed per the budget engine (bucketed under other);
    // validation only rejects a known-bad shape, not custom strings.
    expect(validatePlan(plan).valid).toBe(true)
  })
})

describe('validatePlan — structural guards', () => {
  it('rejects non-object plans', () => {
    const result = validatePlan(null)
    expect(result.valid).toBe(false)
    const result2 = validatePlan('plan')
    expect(result2.valid).toBe(false)
    const result3 = validatePlan([])
    expect(result3.valid).toBe(false)
  })

  it('reports multiple independent errors at once', () => {
    const plan = validPlan()
    plan.concert.date = '2026-02-30'
    plan.transport.travelMinutes = 0
    plan.budget.totalBudget = -10
    const { errors } = validatePlan(plan)
    expect(errors.length).toBeGreaterThanOrEqual(3)
  })
})
