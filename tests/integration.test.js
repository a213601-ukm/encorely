/**
 * integration.test.js — M3/M4/M5 wiring tests for the pure helpers the React
 * pages consume: schedule.nextPlannedActivity (dashboard widget),
 * planState.setActivityDuration / applyAssumptionPatch (timeline editing +
 * Adjust Assumptions), and the context-level update flows built on them
 * (scheduling-input change invalidates a confirmed delay baseline;
 * budget/checklist edits preserve it — reusing the planState semantics).
 */
import { describe, it, expect } from 'vitest'
import { generateTimeline, nextPlannedActivity } from '../src/logic/schedule.js'
import { setActivityDuration, applyAssumptionPatch, schedulingInputsChanged } from '../src/logic/planState.js'
import { createSamplePlan } from '../src/logic/sampleData.js'
import { recalculateLate, applyConfirmedRevision } from '../src/logic/late.js'
import { buildChecklist } from '../src/logic/checklist.js'
import { calculateBudget } from '../src/logic/budget.js'

const DAY = 1440

describe('nextPlannedActivity (dashboard widget)', () => {
  const sample = createSamplePlan()
  const timeline = generateTimeline(sample)

  it('returns null-safe results for an empty timeline', () => {
    expect(nextPlannedActivity(null, '2026-12-18')).toBeNull()
    expect(nextPlannedActivity({ items: [] }, '2026-12-18')).toBeNull()
  })

  it('returns the first item whose end is in the future on concert day', () => {
    const departure = timeline.minutes.departure
    const now = new Date(Date.UTC(2026, 11, 17, 12, 0 - 8 * 60)) // 12:00 MYT on the 17th
    // current minutes from midnight of the concert date:
    const nowMinutes = DAY - 720 // 17th 12:00 is 12h before concert-date midnight
    const next = nextPlannedActivity(timeline, sample.concert.date, now)
    expect(next).not.toBeNull()
    expect(next.start + (next.duration || 0)).toBeGreaterThan(nowMinutes)
    void departure
  })

  it('marks the day done when everything has passed', () => {
    const afterShow = new Date(Date.UTC(2026, 11, 19, 12, 0 - 8 * 60))
    const next = nextPlannedActivity(timeline, sample.concert.date, afterShow)
    expect(next).not.toBeNull()
    expect(next.isDone).toBe(true)
    expect(next.id).toBe(timeline.items[timeline.items.length - 1].id)
  })

  it('returns the first item before the concert day', () => {
    const wayBefore = new Date(Date.UTC(2026, 11, 1, 12, 0 - 8 * 60))
    const next = nextPlannedActivity(timeline, sample.concert.date, wayBefore)
    expect(next.isDone).toBe(false)
    const first = timeline.items[0]
    expect(next.id).toBe(first.id)
  })
})

describe('setActivityDuration (timeline duration editing)', () => {
  it('updates the duration of the target activity only', () => {
    const plan = createSamplePlan()
    const next = setActivityDuration(plan, 'act_merch', 45)
    expect(next.activities.find((a) => a.id === 'act_merch').durationMinutes).toBe(45)
    expect(next.activities.find((a) => a.id === 'act_meal').durationMinutes).toBe(45) // unchanged (was 45)
    expect(plan.activities.find((a) => a.id === 'act_merch').durationMinutes).toBe(30)
  })

  it('clamps min duration down when the new duration is below it', () => {
    const plan = createSamplePlan()
    const next = setActivityDuration(plan, 'act_meal', 15) // min was 20
    const meal = next.activities.find((a) => a.id === 'act_meal')
    expect(meal.durationMinutes).toBe(15)
    expect(meal.minDurationMinutes).toBe(15)
  })

  it('ignores invalid durations (returns the same plan object)', () => {
    const plan = createSamplePlan()
    expect(setActivityDuration(plan, 'act_merch', 0)).toBe(plan)
    expect(setActivityDuration(plan, 'act_merch', 2.5)).toBe(plan)
    expect(setActivityDuration(plan, 'act_merch', '30')).toBe(plan)
  })

  it('changing a duration changes the derived departure', () => {
    const plan = createSamplePlan()
    const before = generateTimeline(plan).departureTime
    const next = setActivityDuration(plan, 'act_meal', 90)
    const after = generateTimeline(next).departureTime
    expect(after).not.toBe(before)
  })
})

describe('applyAssumptionPatch (Adjust Assumptions panel)', () => {
  it('applies queue, settle, travel, buffer, and early-queue values', () => {
    const plan = createSamplePlan()
    const next = applyAssumptionPatch(plan, {
      entryQueueMinutes: 45,
      settleMinutes: 20,
      travelMinutes: 60,
      bufferMinutes: 25,
      earlyQueue: 'no',
    })
    expect(next.timelinePrefs.entryQueueMinutes).toBe(45)
    expect(next.timelinePrefs.settleMinutes).toBe(20)
    expect(next.transport.travelMinutes).toBe(60)
    expect(next.transport.bufferMinutes).toBe(25)
    expect(next.timelinePrefs.earlyQueue).toBe('no')
  })

  it('never mutates the input plan', () => {
    const plan = createSamplePlan()
    applyAssumptionPatch(plan, { entryQueueMinutes: 99, earlyQueue: 'no' })
    expect(plan.timelinePrefs.entryQueueMinutes).toBe(30)
    expect(plan.timelinePrefs.earlyQueue).toBe('yes')
  })

  it('ignores invalid values and unknown early-queue options', () => {
    const plan = createSamplePlan()
    const next = applyAssumptionPatch(plan, {
      entryQueueMinutes: -5,
      travelMinutes: 0,
      settleMinutes: 'x',
      earlyQueue: 'maybe',
    })
    expect(next.timelinePrefs.entryQueueMinutes).toBe(30)
    expect(next.transport.travelMinutes).toBe(45)
    expect(next.timelinePrefs.settleMinutes).toBe(15)
    expect(next.timelinePrefs.earlyQueue).toBe('yes')
  })

  it('recalculated plan re-derives with new assumptions (queue longer → departure earlier)', () => {
    const plan = createSamplePlan()
    const before = generateTimeline(plan).minutes.departure
    const next = applyAssumptionPatch(plan, { entryQueueMinutes: 60 })
    const after = generateTimeline(next).minutes.departure
    expect(after).toBeLessThan(before)
  })
})

describe('context-level update flows (delay baseline semantics)', () => {
  it('assumption changes invalidate a confirmed delay revision; budget/checklist edits do not', () => {
    const plan = createSamplePlan()
    const revision = recalculateLate(plan, 25)
    const confirmed = applyConfirmedRevision(plan, revision)

    // Assumption change → scheduling inputs changed.
    const afterAssumptions = applyAssumptionPatch(confirmed, { entryQueueMinutes: 60 })
    expect(schedulingInputsChanged(confirmed, afterAssumptions)).toBe(true)

    // Budget edit → scheduling inputs unchanged.
    const afterBudget = {
      ...confirmed,
      budget: { ...confirmed.budget, totalBudget: 600 },
    }
    expect(schedulingInputsChanged(confirmed, afterBudget)).toBe(false)

    // Checklist edit → scheduling inputs unchanged.
    const afterChecklist = { ...confirmed, checklist: buildChecklist(confirmed).items }
    expect(schedulingInputsChanged(confirmed, afterChecklist)).toBe(false)
  })

  it('a confirmed revision stays derivable and idempotent after a checklist regeneration', () => {
    const plan = createSamplePlan()
    const revision = recalculateLate(plan, 25)
    const confirmed = applyConfirmedRevision(plan, revision)
    // PlanContext re-derives the timeline via recalculateLate(plan, delay):
    const rederived = recalculateLate(confirmed, confirmed.late.delayMinutes)
    expect(rederived.revisedDeparture).toBe(revision.revisedDeparture)
    expect(rederived.feasible).toBe(revision.feasible)
    expect(buildChecklist(confirmed).progress.total).toBeGreaterThan(0)
    expect(calculateBudget(confirmed.budget).totalPlannedSen).toBe(54000)
  })
})
