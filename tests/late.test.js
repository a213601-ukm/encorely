import { describe, it, expect } from 'vitest'
import {
  recalculateLate,
  applyAdditionalDelay,
  snapshotBaseline,
  applyConfirmedRevision,
  invalidateBaseline,
} from '../src/logic/late.js'
import { createSamplePlan } from '../src/logic/sampleData.js'
import { generateTimeline } from '../src/logic/schedule.js'
import { validatePlan } from '../src/logic/validation.js'

const NOW = new Date(Date.UTC(2026, 11, 10, 1, 0)) // 2026-12-10 09:00 MYT

function samplePlan() {
  return createSamplePlan()
}

/**
 * Baseline facts for the sample plan (verified in schedule.test.js):
 *   departure 17:00, arrival 18:00, queue join 19:30, admission 20:00,
 *   settled 20:15 (relaxed target), start 20:30.
 * Near-venue: meal 45 (preferred, shorten→20, skip), merch 30 (shorten→15,
 *   skip), prayer 15 (ESSENTIAL, never touched).
 */

describe('recalculateLate — zero delay', () => {
  it('returns the baseline unchanged with zero delay', () => {
    const result = recalculateLate(samplePlan(), 0, NOW)
    expect(result.baselineDeparture).toBe('17:00')
    expect(result.revisedDeparture).toBe('17:00')
    expect(result.feasible).toBe(true)
    expect(result.arrivalTargetMet).toBe(true)
    expect(result.adjustments.every((r) => r.action === 'unchanged' || r.fromDuration === r.toDuration)).toBe(true)
  })
})

describe('recalculateLate — recoverable delay (waterfall)', () => {
  it('recovers a small delay by shortening non-preferred optional activities first', () => {
    // Delay 10 min → unadjusted settled 20:25 vs target 20:15 → deficit 10.
    // Shorten merch (non-preferred, 30→20) by 10.
    const result = recalculateLate(samplePlan(), 10, NOW)
    expect(result.revisedDeparture).toBe('17:10')
    expect(result.feasible).toBe(true)
    expect(result.arrivalTargetMet).toBe(true)
    const merch = result.adjustments.find((r) => r.itemId === 'act_merch')
    expect(merch.action).toBe('shortened')
    expect(merch.toDuration).toBe(20)
    expect(merch.reason).toMatch(/okay to shorten/)
    // meal (preferred) untouched in duration; its start shifts with the
    // delay, so it is labelled "rescheduled" — duration unchanged.
    const meal = result.adjustments.find((r) => r.itemId === 'act_meal')
    expect(meal.action).toBe('rescheduled')
    expect(meal.fromDuration).toBe(meal.toDuration)
    expect(result.revisedTimeline.minutes.settled).toBe(20 * 60 + 15)
  })

  it('adjusts non-preferred activities before preferred ones', () => {
    // Delay 25 → deficit 25: shorten merch 30→15 (recover 15), then meal
    // (preferred) 45→35 (recover 10) — only after non-preferred exhausted.
    const result = recalculateLate(samplePlan(), 25, NOW)
    const merch = result.adjustments.find((r) => r.itemId === 'act_merch')
    expect(merch.toDuration).toBe(15) // hit its min duration
    const meal = result.adjustments.find((r) => r.itemId === 'act_meal')
    expect(meal.action).toBe('shortened')
    expect(meal.toDuration).toBe(35)
    expect(meal.reason).toMatch(/starred/)
    expect(result.arrivalTargetMet).toBe(true)
  })

  it('shortens only to the minimum duration and never below', () => {
    // Deficit 40: merch 30→15 (15), meal 45→20 (25) = 40 recovered.
    const result = recalculateLate(samplePlan(), 40, NOW)
    const merch = result.adjustments.find((r) => r.itemId === 'act_merch')
    const meal = result.adjustments.find((r) => r.itemId === 'act_meal')
    expect(merch.toDuration).toBe(15)
    expect(meal.toDuration).toBe(20)
    expect(result.recoveredMinutes).toBe(40)
    expect(result.arrivalTargetMet).toBe(true)
  })

  it('skips only skippable activities after shortening is exhausted', () => {
    // Deficit 85: shorten merch →15 (+15), meal →20 (+25) = 40; then skip
    // merch (15) and meal (20) = 35 more; total 75 < 85 → target missed but
    // plan still feasible (settled before start).
    const result = recalculateLate(samplePlan(), 85, NOW)
    const merch = result.adjustments.find((r) => r.itemId === 'act_merch')
    const meal = result.adjustments.find((r) => r.itemId === 'act_meal')
    expect(merch.action).toBe('skipped')
    expect(meal.action).toBe('skipped')
    expect(result.arrivalTargetMet).toBe(false)
    expect(result.feasible).toBe(true)
    expect(result.warnings.some((w) => w.type === 'targetMissed')).toBe(true)
  })

  it('protects essential activities from both shortening and skipping', () => {
    const result = recalculateLate(samplePlan(), 85, NOW)
    const prayer = result.adjustments.find((r) => r.itemId === 'act_prayer')
    // Duration is never touched; the start time shifting is "rescheduled".
    expect(prayer.action).toBe('rescheduled')
    expect(prayer.fromDuration).toBe(prayer.toDuration)
    expect(prayer.toDuration).toBe(15)
    expect(prayer.reason).toMatch(/essential/i)
    const revisedPrayer = result.revisedTimeline.items.find((i) => i.id === 'act_prayer')
    expect(revisedPrayer.duration).toBe(15)
  })

  it('protects non-skippable activities from skipping (even optional ones)', () => {
    // act_outfit: optional, canShorten, canSkip: false — at-home, so it is
    // never adjusted for recovery anyway; verify its duration stays intact
    // and its flags are honoured in the diff.
    const result = recalculateLate(samplePlan(), 85, NOW)
    const outfit = result.adjustments.find((r) => r.itemId === 'act_outfit')
    // At-home, start shifts with the revised departure → "rescheduled";
    // duration must be identical (never shortened or skipped).
    expect(['unchanged', 'rescheduled']).toContain(outfit.action)
    expect(outfit.fromDuration).toBe(outfit.toDuration)
  })

  it('preserves preferred activities longer than non-preferred (multiple adjustments)', () => {
    // Deficit 30: merch 30→15 (+15) then meal 45→30 (+15). Meal shortened
    // only after merch reached its floor.
    const result = recalculateLate(samplePlan(), 30, NOW)
    const merch = result.adjustments.find((r) => r.itemId === 'act_merch')
    expect(merch.toDuration).toBe(15)
    const meal = result.adjustments.find((r) => r.itemId === 'act_meal')
    expect(meal.toDuration).toBe(30)
  })

  it('skips non-preferred activities before preferred ones in the skip phase', () => {
    // Deficit 55: shorten merch →15 (+15) and meal →20 (+25) = 40, then the
    // skip phase must take the NON-preferred merch (15) BEFORE the preferred
    // meal (20). With 15 skip-budget left, merch is skipped and meal kept.
    const result = recalculateLate(samplePlan(), 55, NOW)
    const merch = result.adjustments.find((r) => r.itemId === 'act_merch')
    expect(merch.action).toBe('skipped')
    // Preferred meal still present (not yet fully consumed by the waterfall).
    const meal = result.adjustments.find((r) => r.itemId === 'act_meal')
    expect(meal.action).toBe('shortened')
    expect(meal.toDuration).toBe(20)
    expect(meal.reason).toMatch(/starred/)
  })
})

describe('recalculateLate — infeasible delay', () => {
  it('returns the best-possible plan and a clear infeasibility warning', () => {
    // Delay 120: even skipping everything skippable cannot absorb it.
    const result = recalculateLate(samplePlan(), 120, NOW)
    expect(result.revisedDeparture).toBe('19:00')
    expect(result.feasible).toBe(false)
    const infeasible = result.warnings.find((w) => w.type === 'infeasible')
    expect(infeasible).toBeDefined()
    expect(infeasible.message).toMatch(/miss entry|miss/i)
    // Best-possible plan: all adjustable near-venue activities removed.
    const merch = result.adjustments.find((r) => r.itemId === 'act_merch')
    const meal = result.adjustments.find((r) => r.itemId === 'act_meal')
    expect(merch.action).toBe('skipped')
    expect(meal.action).toBe('skipped')
    // Essential prayer still present in the revised timeline.
    const prayer = result.revisedTimeline.items.find((i) => i.id === 'act_prayer')
    expect(prayer).toBeDefined()
    expect(prayer.duration).toBe(15)
    // Settled after start → concert-start constraint breached.
    expect(result.revisedTimeline.minutes.settled).toBeGreaterThan(result.revisedTimeline.minutes.start)
  })

  it('keeps the original timeline in the result for comparison', () => {
    const result = recalculateLate(samplePlan(), 120, NOW)
    expect(result.originalTimeline.departureTime).toBe('17:00')
    expect(result.originalTimeline.minutes.settled).toBeLessThanOrEqual(
      result.originalTimeline.minutes.start
    )
  })
})

describe('recalculateLate — fixed anchors and hard constraints', () => {
  it('never moves gate opening or concert start', () => {
    const plan = samplePlan()
    plan.late.baselineDeparture = null
    const result = recalculateLate(plan, 200, NOW)
    expect(result.revisedTimeline.minutes.gateOpen).toBe(18 * 60 + 30)
    expect(result.revisedTimeline.minutes.start).toBe(20 * 60 + 30)
    expect(result.revisedTimeline.concertStartTime).toBe('20:30')
  })

  it('admission never occurs before gate opening in the revised timeline', () => {
    const result = recalculateLate(samplePlan(), 15, NOW)
    expect(result.revisedTimeline.minutes.admission).toBeGreaterThanOrEqual(
      result.revisedTimeline.minutes.gateOpen
    )
  })

  it('rejects negative, non-integer, NaN and infinite delay inputs', () => {
    for (const bad of [-5, 12.5, NaN, Infinity, -Infinity, '30', null]) {
      expect(() => recalculateLate(samplePlan(), bad, NOW)).toThrow()
    }
  })
})

describe('recalculateLate — purity', () => {
  it('preview does not mutate the original plan (deep compare)', () => {
    const plan = samplePlan()
    const snapshot = JSON.stringify(plan)
    recalculateLate(plan, 45, NOW)
    recalculateLate(plan, 120, NOW)
    expect(JSON.stringify(plan)).toBe(snapshot)
  })
})

describe('delay idempotency (baseline-snapshot strategy)', () => {
  it('repeated total delay of 30 minutes does not double-apply', () => {
    const plan = snapshotBaseline(samplePlan())
    const first = recalculateLate(plan, 30, NOW)
    const second = recalculateLate(plan, 30, NOW)
    expect(second.revisedDeparture).toBe('17:30')
    expect(first.revisedDeparture).toBe('17:30')
    expect(second.revisedTimeline.minutes.departure).toBe(first.revisedTimeline.minutes.departure)
  })

  it('changing the total delay recomputes from the original baseline', () => {
    const plan = snapshotBaseline(samplePlan())
    const r30 = recalculateLate(plan, 30, NOW)
    const r45 = recalculateLate(plan, 45, NOW)
    expect(r30.revisedDeparture).toBe('17:30')
    expect(r45.revisedDeparture).toBe('17:45')
    // 45 from 17:00 baseline, not 17:30 + 45.
    expect(r45.baselineDeparture).toBe('17:00')
  })

  it('confirmed revision: re-entering the same total still yields the same departure', () => {
    let plan = snapshotBaseline(samplePlan())
    const preview = recalculateLate(plan, 30, NOW)
    plan = applyConfirmedRevision(plan, preview)
    // The persisted plan still stores only late metadata; recomputing with
    // the confirmed total gives the same revised departure (no compounding).
    expect(plan.late.delayMinutes).toBe(30)
    expect(plan.activities.every((a) => a.durationMinutes === createSamplePlan().activities.find((s) => s.id === a.id).durationMinutes)).toBe(true)
    const re = recalculateLate(plan, 30, NOW)
    expect(re.revisedDeparture).toBe('17:30')
  })

  it('explicit additional delay of 15 after a confirmed 30 → total 45', () => {
    let plan = snapshotBaseline(samplePlan())
    plan = applyConfirmedRevision(plan, recalculateLate(plan, 30, NOW))
    const additional = applyAdditionalDelay(plan, 15, NOW)
    expect(additional.revisedDeparture).toBe('17:45')
    expect(additional.delayMinutes).toBe(45)
  })

  it('applyAdditionalDelay on an unconfirmed plan treats confirmed as 0', () => {
    const plan = samplePlan()
    const result = applyAdditionalDelay(plan, 20, NOW)
    expect(result.revisedDeparture).toBe('17:20')
  })

  it('a stale baseline is aligned to the current generation (day rollover safe)', () => {
    const plan = snapshotBaseline(samplePlan())
    // Keep the stored clock time but shift travel — baseline stays 17:00.
    plan.transport.travelMinutes = 25
    const result = recalculateLate(plan, 30, NOW)
    expect(result.baselineDeparture).toBe('17:00')
    expect(result.revisedDeparture).toBe('17:30')
  })
})

describe('confirmed revision lifecycle', () => {
  it('applyConfirmedRevision stores late metadata without touching plan inputs', () => {
    const plan = samplePlan()
    const before = JSON.stringify({ ...plan, late: undefined })
    const preview = recalculateLate(plan, 30, NOW)
    const confirmed = applyConfirmedRevision(plan, preview)
    expect(confirmed.late.delayMinutes).toBe(30)
    expect(confirmed.late.baselineDeparture).toBe('17:00')
    expect(confirmed.late.revision).toBe(1)
    expect(typeof confirmed.late.confirmedAt).toBe('string')
    // plan inputs untouched (compare with the late block removed)
    const { late: _l, ...restBefore } = plan
    const { late: _l2, ...restAfter } = confirmed
    expect(JSON.stringify(restAfter)).toBe(JSON.stringify(restBefore))
  })

  it('revision counter increments per confirmation', () => {
    let plan = samplePlan()
    plan = applyConfirmedRevision(plan, recalculateLate(plan, 30, NOW))
    plan = applyConfirmedRevision(plan, recalculateLate(plan, 45, NOW))
    expect(plan.late.revision).toBe(2)
    expect(plan.late.delayMinutes).toBe(45)
  })

  it('the confirmed plan still validates', () => {
    let plan = samplePlan()
    plan = applyConfirmedRevision(plan, recalculateLate(plan, 30, NOW))
    expect(validatePlan(plan).valid).toBe(true)
  })

  it('invalidateBaseline clears delay state for fundamental input changes', () => {
    let plan = samplePlan()
    plan = applyConfirmedRevision(plan, recalculateLate(plan, 30, NOW))
    const reset = invalidateBaseline(plan)
    expect(reset.late.delayMinutes).toBeNull()
    expect(reset.late.baselineDeparture).toBeNull()
    expect(reset.late.revision).toBe(0)
    expect(reset.late.confirmedAt).toBeNull()
  })
})

describe('recalculateLate — revised timeline integrity', () => {
  it('revised items are chronological and skipped activities are omitted', () => {
    const result = recalculateLate(samplePlan(), 85, NOW)
    const starts = result.revisedTimeline.items.map((i) => i.start)
    for (let i = 1; i < starts.length; i++) {
      expect(starts[i]).toBeGreaterThanOrEqual(starts[i - 1])
    }
    expect(result.revisedTimeline.items.some((i) => i.id === 'act_merch')).toBe(false)
    expect(result.revisedTimeline.items.some((i) => i.id === 'act_meal')).toBe(false)
  })

  it('home activities end exactly at the revised departure', () => {
    const result = recalculateLate(samplePlan(), 30, NOW)
    const home = result.revisedTimeline.items.filter((i) => i.location === 'home')
    expect(home.at(-1).start + home.at(-1).duration).toBe(result.revisedTimeline.minutes.departure)
  })

  it('the diff explains every adjustment and marks unchanged rows', () => {
    const result = recalculateLate(samplePlan(), 25, NOW)
    for (const row of result.adjustments) {
      expect(typeof row.reason).toBe('string')
      expect(row.reason.length).toBeGreaterThan(10)
      expect(row.reason).toMatch(/reported running|No delay reported/)
    }
    const unchanged = result.adjustments.filter((r) => r.action === 'unchanged')
    expect(unchanged.length).toBeGreaterThan(0)
    const essential = unchanged.find((r) => r.itemId === 'act_prayer')
    expect(essential.reason).toMatch(/essential/i)
  })
})

describe('recalculateLate — essential inside-venue activities (Area 3 regression)', () => {
  function planWithEssentialInside() {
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
    return plan
  }

  it('flags infeasible when essential inside-venue activities cannot finish before showtime', () => {
    const result = recalculateLate(planWithEssentialInside(), 10, NOW)
    expect(result.feasible).toBe(false)
    const infeasible = result.warnings.find(
      (w) => w.type === 'infeasible' && /essential inside-venue/i.test(w.message)
    )
    expect(infeasible).toBeDefined()
    expect(infeasible.message).toMatch(/never shortened or removed/)
    // The essential activity is never silently shortened or removed.
    const zone = result.adjustments.find((r) => r.itemId === 'act_zone')
    expect(zone.action).toBe('unchanged')
    expect(zone.toDuration).toBe(60)
    expect(result.revisedTimeline.items.find((i) => i.id === 'act_zone').duration).toBe(60)
  })

  it('keeps the same feasibility verdict as the baseline generator (no disagreement)', () => {
    const plan = planWithEssentialInside()
    const baseline = generateTimeline(plan, NOW)
    expect(baseline.feasible).toBe(false)
    const revised = recalculateLate(plan, 0, NOW)
    expect(revised.feasible).toBe(false)
  })
})

describe('recalculateLate — overnight shows (Area 1 regression)', () => {
  it('uses the same overnight reading as the scheduler, so revisions stay feasible', () => {
    const plan = samplePlan()
    plan.concert.gateOpenTime = '23:00'
    plan.concert.startTime = '00:30' // overnight: start = 1470 next day
    plan.timelinePrefs.arrivalTarget = 'relaxed'
    const result = recalculateLate(plan, 20, NOW)
    // Baseline departure 21:30 + 20 → 21:50; settled 00:15 (next day) —
    // before the 00:30 (next day) start, so the revision is feasible.
    expect(result.revisedTimeline.concertStartTime).toBe('00:30 (next day)')
    expect(result.revisedTimeline.minutes.start).toBe(1470)
    expect(result.feasible).toBe(true)
    expect(result.arrivalTargetMet).toBe(true)
  })
})

describe('restore original schedule (M6 regression)', () => {
  const NOW = new Date(Date.UTC(2026, 11, 10, 1, 0))

  function confirmedPlan(delay = 30) {
    const plan = samplePlan()
    const revision = recalculateLate(plan, delay, NOW)
    return applyConfirmedRevision(plan, revision)
  }

  it('confirm delay: the revised timeline and late metadata persist', () => {
    const plan = confirmedPlan(30)
    expect(plan.late.delayMinutes).toBe(30)
    expect(plan.late.baselineDeparture).toBe('17:00')
    expect(plan.late.revision).toBe(1)
    // Re-derivation (what PlanContext does) reproduces the revised departure.
    const rederived = recalculateLate(plan, plan.late.delayMinutes, NOW)
    expect(rederived.revisedDeparture).toBe('17:30')
  })

  it('restore: invalidateBaseline clears the confirmed delay and returns the baseline schedule', () => {
    const plan = confirmedPlan(30)
    const restored = invalidateBaseline(plan)
    expect(restored.late.delayMinutes).toBeNull()
    expect(restored.late.baselineDeparture).toBeNull()
    expect(restored.late.revision).toBe(0)
    expect(restored.late.confirmedAt).toBeNull()
    // The original departure is recomputed from the plan inputs (17:00).
    expect(generateTimeline(restored, NOW).departureTime).toBe('17:00')
  })

  it('restore preserves original activity durations (plan inputs were never overwritten)', () => {
    const original = samplePlan()
    const confirmed = confirmedPlan(85) // deep waterfall: shortens + skips
    // Confirmed revisions store metadata only — durations are intact.
    for (const activity of original.activities) {
      const after = confirmed.activities.find((a) => a.id === activity.id)
      expect(after.durationMinutes).toBe(activity.durationMinutes)
      expect(after.skipped).toBeUndefined()
    }
    const restored = invalidateBaseline(confirmed)
    const timeline = generateTimeline(restored, NOW)
    // All activities, including the ones the revision skipped, are back.
    for (const activity of original.activities) {
      expect(timeline.items.some((i) => i.id === activity.id)).toBe(true)
    }
  })

  it('restore survives a storage round-trip (reload after restoring)', () => {
    const plan = confirmedPlan(30)
    const restored = invalidateBaseline(plan)
    const reloaded = JSON.parse(JSON.stringify(restored))
    expect(reloaded.late.delayMinutes).toBeNull()
    expect(generateTimeline(reloaded, NOW).departureTime).toBe('17:00')
  })

  it('restore preserves budget and checklist changes (unrelated plan data untouched)', () => {
    const plan = confirmedPlan(30)
    plan.budget = { ...plan.budget, totalBudget: 999 }
    plan.checklist = [{ id: 'chk_custom_1', label: 'Earplugs', done: true, source: 'custom', category: 'Fan items' }]
    const restored = invalidateBaseline(plan)
    expect(restored.budget.totalBudget).toBe(999)
    expect(restored.checklist).toHaveLength(1)
    expect(restored.checklist[0].done).toBe(true)
    // Concert preferences unchanged too.
    expect(restored.concert.startTime).toBe(plan.concert.startTime)
    expect(restored.transport.travelMinutes).toBe(plan.transport.travelMinutes)
  })

  it('a new delay after restoring applies cleanly to the fresh baseline', () => {
    const plan = confirmedPlan(30)
    const restored = invalidateBaseline(plan)
    const newRevision = recalculateLate(restored, 45, NOW)
    expect(newRevision.revisedDeparture).toBe('17:45') // 17:00 baseline + 45
    const reconfirmed = applyConfirmedRevision(restored, newRevision)
    expect(reconfirmed.late.delayMinutes).toBe(45)
    expect(recalculateLate(reconfirmed, 45, NOW).revisedDeparture).toBe('17:45')
  })

  it('no accidental double application: repeated restore is a no-op for the schedule', () => {
    const plan = confirmedPlan(30)
    const once = invalidateBaseline(plan)
    const twice = invalidateBaseline(once)
    expect(JSON.stringify(twice)).toBe(JSON.stringify(once))
    expect(generateTimeline(twice, NOW).departureTime).toBe('17:00')
  })

  it('the delay diff labels shifted-but-untouched activities as rescheduled, not unchanged', () => {
    const result = recalculateLate(samplePlan(), 30, NOW)
    // Home activities shift with the revised departure: timing changed,
    // duration unchanged → "rescheduled", never "unchanged".
    const outfit = result.adjustments.find((r) => r.itemId === 'act_outfit')
    expect(outfit.action).toBe('rescheduled')
    expect(outfit.fromDuration).toBe(outfit.toDuration)
    expect(outfit.from).not.toBe(outfit.to)
    const charge = result.adjustments.find((r) => r.itemId === 'act_charge')
    expect(charge.action).toBe('rescheduled')
    // act_prayer is genuinely unchanged here: the delay is fully absorbed by
    // the near-venue shortening, so everything after queue join keeps its slot.
    const prayer = result.adjustments.find((r) => r.itemId === 'act_prayer')
    expect(prayer.action).toBe('unchanged')
    expect(prayer.from).toBe(prayer.to)
  })

  it('revised timeline includes the fixed gate-opening anchor and a non-fixed estimated admission', () => {
    const result = recalculateLate(samplePlan(), 30, NOW)
    const gate = result.revisedTimeline.items.find((i) => i.id === 'gateOpen')
    expect(gate).toBeDefined()
    expect(gate.fixed).toBe(true)
    expect(gate.start).toBe(result.revisedTimeline.minutes.gateOpen)
    const admission = result.revisedTimeline.items.find((i) => i.id === 'admission')
    expect(admission.fixed).toBe(false)
    // The hard admission ≥ gate-opening constraint still holds.
    expect(admission.start).toBeGreaterThanOrEqual(result.revisedTimeline.minutes.gateOpen)
  })
})
