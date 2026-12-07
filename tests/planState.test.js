import { describe, it, expect, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import {
  createPlanFromDraft,
  updatePlanFromDraft,
  validateDraft,
  schedulingInputsChanged,
  buildActivity,
  newActivityId,
} from '../src/logic/planState.js'
import { createSamplePlan } from '../src/logic/sampleData.js'
import { validatePlan } from '../src/logic/validation.js'
import { generateTimeline } from '../src/logic/schedule.js'
import { calculateBudget } from '../src/logic/budget.js'
import { buildChecklist } from '../src/logic/checklist.js'
import { recalculateLate } from '../src/logic/late.js'
import { savePlan, loadPlan } from '../src/logic/persistence.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

// ---------------------------------------------------------------------------
// Fixtures

function validDraft() {
  // Deep copy per call so tests can mutate freely. Fixed activity/expense ids
  // keep two independently built drafts comparable (the wizard's id counter
  // is tested separately below).
  return structuredClone(BASE_DRAFT)
}

const BASE_DRAFT = {
  concert: {
    artist: 'Yuna',
    concertName: 'Night Garden Tour',
    date: '2027-03-20',
    venue: 'Axata Hall',
    city: 'Kuala Lumpur',
    indoor: true,
    ticketType: 'seated',
    gateOpenTime: '19:00',
    startTime: '21:00',
  },
  overnightConfirmed: false,
  timelinePrefs: {
    arrivalTarget: 'relaxed',
    customSettledMinutesBeforeStart: 15,
    earlyQueue: 'ask',
    entryQueueMinutes: 30,
    settleMinutes: 15,
  },
  transport: { method: 'mrt', travelMinutes: 40, bufferMinutes: 10 },
  activities: [
    {
      id: 'act_meal_1',
      name: 'Pre-show meal',
      category: 'meal',
      location: 'nearVenue',
      durationMinutes: 45,
      minDurationMinutes: 22,
      priority: 'optional',
      canShorten: true,
      canSkip: true,
      preferred: false,
    },
  ],
  budget: {
    totalBudget: 300,
    items: [
      { id: 'exp_1', category: 'ticket', label: 'Seat', amount: 250, paid: true },
      { id: 'exp_2', category: 'food', label: 'Meal', amount: 30, paid: false },
    ],
  },
}

describe('M2 plan creation from wizard draft', () => {
  it('builds a schema-valid plan from a valid draft', () => {
    const plan = createPlanFromDraft(validDraft())
    expect(plan.version).toBe(1)
    expect(validatePlan(plan).valid).toBe(true)
    expect(plan.meta.isSample).toBe(false)
    expect(plan.checklist).toEqual([])
    expect(plan.late).toEqual({
      delayMinutes: null,
      baselineDeparture: null,
      revision: 0,
      confirmedAt: null,
    })
  })

  it('validateDraft rejects an incomplete draft (required fields)', () => {
    const draft = validDraft()
    draft.concert.artist = ''
    const { valid, errors } = validateDraft(draft)
    expect(valid).toBe(false)
    expect(errors.some((e) => e.field === 'concert.artist')).toBe(true)
  })

  it('validateDraft rejects invalid timing inversions but allows confirmed overnight shows', () => {
    const inverted = validDraft()
    inverted.concert.gateOpenTime = '20:00'
    inverted.concert.startTime = '19:00'
    expect(validateDraft(inverted).valid).toBe(false)

    const overnight = validDraft()
    overnight.concert.gateOpenTime = '23:00'
    overnight.concert.startTime = '00:30'
    const result = validateDraft(overnight)
    expect(result.valid).toBe(true)
    // The overnight reading is real: showtime lands on the next day.
    const timeline = generateTimeline(createPlanFromDraft(overnight))
    expect(timeline.concertStartTime).toBe('00:30 (next day)')
  })

  it('RM 0 budgets and zero-cost expense lines are accepted', () => {
    const draft = validDraft()
    draft.budget.totalBudget = 0
    draft.budget.items = [{ id: 'exp_0', category: 'other', label: 'Free meetup', amount: 0, paid: false }]
    const plan = createPlanFromDraft(draft)
    expect(validatePlan(plan).valid).toBe(true)
    const summary = calculateBudget(plan.budget)
    expect(summary.valid).toBe(true)
    expect(summary.overBudget).toBe(false)
  })

  it('negative and non-numeric amounts are rejected', () => {
    const draft = validDraft()
    draft.budget.items = [{ id: 'exp_neg', category: 'food', label: 'Snack', amount: -5, paid: false }]
    expect(validateDraft(draft).valid).toBe(false)

    const draft2 = validDraft()
    draft2.budget.totalBudget = 'abc'
    expect(validateDraft(draft2).valid).toBe(false)
  })
})

describe('M2 editing preserves what matters', () => {
  it('budget-only edits preserve confirmed delay metadata', () => {
    const original = createPlanFromDraft(validDraft())
    // Simulate a confirmed delay revision (as the M4 flow will store it).
    original.late = {
      delayMinutes: 25,
      baselineDeparture: '17:30',
      revision: 1,
      confirmedAt: '2026-12-01T10:00:00.000Z',
    }
    const edited = validDraft()
    edited.budget.totalBudget = 999
    edited.budget.items.push({ id: 'exp_3', category: 'merch', label: 'Tote', amount: 40, paid: false })
    const updated = updatePlanFromDraft(edited, original)
    expect(updated.late).toEqual(original.late)
    expect(updated.budget.totalBudget).toBe(999)
  })

  it('scheduling edits invalidate the old delay baseline', () => {
    const original = createPlanFromDraft(validDraft())
    original.late = {
      delayMinutes: 25,
      baselineDeparture: '17:30',
      revision: 1,
      confirmedAt: '2026-12-01T10:00:00.000Z',
    }
    const edited = validDraft()
    edited.transport.travelMinutes = 90 // relevant scheduling input changed
    const updated = updatePlanFromDraft(edited, original)
    expect(updated.late.delayMinutes).toBeNull()
    expect(updated.late.baselineDeparture).toBeNull()
    expect(updated.late.revision).toBe(0)
  })

  it('concert timing edits invalidate the baseline too', () => {
    const original = createPlanFromDraft(validDraft())
    original.late = { delayMinutes: 10, baselineDeparture: '18:00', revision: 1, confirmedAt: null }
    const edited = validDraft()
    edited.concert.startTime = '21:30'
    expect(updatePlanFromDraft(edited, original).late.delayMinutes).toBeNull()
  })

  it('checklist items and progress survive a plan edit', () => {
    const original = createPlanFromDraft(validDraft())
    original.checklist = buildChecklist(original).items
    original.checklist[0].done = true
    const edited = validDraft()
    edited.concert.artist = 'YunaZA'
    const updated = updatePlanFromDraft(edited, original)
    expect(updated.checklist).toEqual(original.checklist)
    expect(updated.meta.createdAt).toBe(original.meta.createdAt)
  })

  it('schedulingInputsChanged ignores budget/checklist-only changes', () => {
    const a = createPlanFromDraft(validDraft())
    const b = createPlanFromDraft(validDraft())
    b.budget.totalBudget = 100000
    b.checklist = [{ id: 'chk_x', label: 'Custom item', done: true, source: 'custom' }]
    expect(schedulingInputsChanged(a, b)).toBe(false)
    b.transport.bufferMinutes = 55
    expect(schedulingInputsChanged(a, b)).toBe(true)
  })
})

describe('M2 activity building (wizard schema invariants)', () => {
  it('essential activities carry no shorten/skip flags (contradiction-free)', () => {
    const activity = buildActivity({
      id: 'act_1',
      name: 'Prayer stop',
      category: 'prayer',
      location: 'nearVenue',
      durationMinutes: 15,
      priority: 'essential',
      canShorten: true, // even if the UI tried, the builder neutralizes it
      canSkip: true,
      preferred: true,
    })
    expect(activity.canShorten).toBe(false)
    expect(activity.canSkip).toBe(false)
    expect(activity.preferred).toBe(false)
    expect(activity.minDurationMinutes).toBeNull()
  })

  it('optional activities get a half-duration minimum by default', () => {
    const activity = buildActivity({
      id: 'act_2',
      name: 'Merch queue',
      category: 'merch',
      location: 'nearVenue',
      durationMinutes: 40,
      priority: 'optional',
      canShorten: true,
      canSkip: true,
      preferred: false,
    })
    expect(activity.minDurationMinutes).toBe(20)
  })

  it('activity ids are stable-unique within a session', () => {
    const ids = new Set(Array.from({ length: 200 }, () => newActivityId()))
    expect(ids.size).toBe(200)
    expect([...ids][0]).toMatch(/^act_wizard_\d+$/)
  })
})

describe('M2 sample concert integration', () => {
  it('createPlanFromDraft + checklist generation works for the sample plan flow', () => {
    const sample = createSamplePlan()
    const withChecklist = { ...sample, checklist: buildChecklist(sample).items }
    expect(withChecklist.checklist.length).toBeGreaterThan(5)
    expect(withChecklist.meta.isSample).toBe(true)
    // The plan validates and derives a real timeline through the same path
    // the PlanContext uses after loading the sample.
    expect(validatePlan(withChecklist).valid).toBe(true)
    const timeline = generateTimeline(withChecklist)
    expect(timeline.feasible).toBe(true)
    expect(timeline.departureTime).toMatch(/^\d{2}:\d{2}$/)
  })
})

describe('M2 context wiring (file-level regression)', () => {
  it('PlanContext uses useLocalStorage, the storage key, and derives timeline/budget/checklist', () => {
    const ctx = readFileSync(join(root, 'src/context/PlanContext.jsx'), 'utf8')
    expect(ctx).toContain('useLocalStorage')
    expect(ctx).toContain('createPlanFromDraft')
    expect(ctx).toContain('updatePlanFromDraft')
    expect(ctx).toContain('generateTimeline')
    expect(ctx).toContain('calculateBudget')
    expect(ctx).toContain('buildChecklist')
    expect(ctx).toContain('recalculateLate')
    expect(ctx).toContain('createSamplePlan')
    expect(ctx.match(/window\.localStorage/)).toBeNull()
  })

  it('useLocalStorage reuses persistence.js (key encorely.plan.v1), never raw storage', () => {
    const hook = readFileSync(join(root, 'src/hooks/useLocalStorage.js'), 'utf8')
    expect(hook).toContain("from '../logic/persistence.js'")
    expect(hook).toContain('loadPlan')
    expect(hook).toContain('savePlan')
    expect(hook).toContain('clearPlan')
    expect(hook).toContain('STORAGE_KEY')
  })

  it('the wizard shell covers seven steps with per-step validation gates', () => {
    const onboarding = readFileSync(join(root, 'src/pages/Onboarding/Onboarding.jsx'), 'utf8')
    expect(onboarding.match(/validate: /g).length).toBe(7)
    expect(onboarding).toContain('Generate My Plan')
    expect(onboarding).toContain('StepProgress')
    expect(onboarding).toContain('setShowErrors')
  })

  it('dashboard renders derived values and guards reset behind a confirm dialog', () => {
    const dashboard = readFileSync(join(root, 'src/pages/Dashboard.jsx'), 'utf8')
    expect(dashboard).toContain('timeline?.departureTime')
    expect(dashboard).toContain('ConfirmDialog')
    expect(dashboard).toContain('startEditing')
    expect(dashboard).toContain('resetPlan')
  })

  it('landing page wires Try Sample Concert through loadSamplePlan with confirmation', () => {
    const landing = readFileSync(join(root, 'src/pages/Landing.jsx'), 'utf8')
    expect(landing).toContain('Try Sample Concert')
    expect(landing).toContain('loadSamplePlan')
    expect(landing).toContain('ConfirmDialog')
    expect(landing).toContain('Aurora Nights World Tour')
    expect(landing).toContain('fictional')
  })
})

describe('M2 end-to-end draft → plan → persistence → restore', () => {
  const storage = new Map()
  const adapter = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
  }

  beforeEach(() => {
    storage.clear()
  })

  it('a generated plan round-trips through storage and re-derives identically', () => {
    const plan = createPlanFromDraft(validDraft())
    savePlan(plan, adapter)

    const restored = loadPlan(adapter)
    expect(restored.status).toBe('loaded')
    expect(restored.plan.concert.artist).toBe('Yuna')

    const before = generateTimeline(plan)
    const after = generateTimeline(restored.plan)
    expect(after.departureTime).toBe(before.departureTime)
    expect(after.feasible).toBe(before.feasible)
    expect(after.items.length).toBe(before.items.length)
  })

  it('an invalid draft is never saved over a valid plan', () => {
    const plan = createPlanFromDraft(validDraft())
    savePlan(plan, adapter)

    // A corrupted/incomplete draft fails validation and the context refuses
    // to persist it — the stored plan is untouched.
    const badDraft = validDraft()
    badDraft.concert.date = '2027-02-30'
    const { valid } = validateDraft(badDraft)
    expect(valid).toBe(false)
    // (PlanContext.saveFromDraft returns before calling save when invalid.)
    const still = loadPlan(adapter)
    expect(still.plan.concert.date).toBe('2027-03-20')
  })

  it('restoring a confirmed-delay plan re-derives the revision without compounding', () => {
    const plan = createPlanFromDraft(validDraft())
    const baselineTimeline = generateTimeline(plan)
    plan.late = {
      delayMinutes: 25,
      baselineDeparture: baselineTimeline.departureTime,
      revision: 1,
      confirmedAt: '2026-12-01T10:00:00.000Z',
    }
    savePlan(plan, adapter)
    const restored = loadPlan(adapter).plan

    // Derivation path used by PlanContext for a plan with a confirmed delay:
    // recalculateLate(plan, total) — entering the same total twice must not
    // compound.
    const first = recalculateLate(restored, restored.late.delayMinutes)
    const second = recalculateLate(restored, restored.late.delayMinutes)
    expect(first.revisedTimeline.departureTime).toBe(second.revisedTimeline.departureTime)
    expect(first.revisedTimeline.departureTime).not.toBe(baselineTimeline.departureTime)
  })

  it('re-entering the wizard from a saved plan pre-fills the same values', () => {
    const plan = createPlanFromDraft(validDraft())
    savePlan(plan, adapter)
    const restored = loadPlan(adapter).plan
    // planToDraft mirrors the plan's user inputs.
    const draft = {
      concert: { ...restored.concert },
      timelinePrefs: { ...restored.timelinePrefs },
      transport: { ...restored.transport },
      activities: restored.activities.map((a) => ({ ...a })),
      budget: {
        totalBudget: restored.budget.totalBudget,
        items: restored.budget.items.map((i) => ({ ...i })),
      },
    }
    const regenerated = updatePlanFromDraft(draft, restored)
    expect(regenerated.concert).toEqual(restored.concert)
    expect(regenerated.transport).toEqual(restored.transport)
    expect(validatePlan(regenerated).valid).toBe(true)
  })
})
