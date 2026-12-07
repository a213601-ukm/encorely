import { describe, it, expect } from 'vitest'
import {
  generateChecklistSuggestions,
  buildChecklist,
  makeCustomItem,
  nextCustomItemId,
  deleteChecklistItem,
  updateChecklistItem,
  toggleChecklistItem,
  normalizeChecklistCategory,
} from '../src/logic/checklist.js'
import { createSamplePlan } from '../src/logic/sampleData.js'
import { createPlanFromDraft, schedulingInputsChanged } from '../src/logic/planState.js'
import { roundTripPlan } from '../src/logic/persistence.js'

describe('generateChecklistSuggestions — venue and ticket variants', () => {
  it('generates outdoor-specific items (rain gear) for outdoor venues', () => {
    const plan = createSamplePlan() // outdoor, standing
    const labels = generateChecklistSuggestions(plan).map((i) => i.label)
    expect(labels.some((l) => /raincoat|poncho/i.test(l))).toBe(true)
    expect(labels.some((l) => /sunscreen/i.test(l))).toBe(true)
  })

  it('generates indoor-specific items (warm layer) and no rain gear', () => {
    const plan = createSamplePlan()
    plan.concert.indoor = true
    const labels = generateChecklistSuggestions(plan).map((i) => i.label)
    expect(labels.some((l) => /warm layer/i.test(l))).toBe(true)
    expect(labels.some((l) => /raincoat|poncho/i.test(l))).toBe(false)
  })

  it('suggestions differ meaningfully between indoor and outdoor variants', () => {
    const outdoor = generateChecklistSuggestions(createSamplePlan())
    const indoorPlan = createSamplePlan()
    indoorPlan.concert.indoor = true
    const indoor = generateChecklistSuggestions(indoorPlan)
    const outdoorIds = new Set(outdoor.map((i) => i.id))
    const indoorIds = new Set(indoor.map((i) => i.id))
    expect([...indoorIds].some((id) => !outdoorIds.has(id))).toBe(true)
    expect([...outdoorIds].some((id) => !indoorIds.has(id))).toBe(true)
  })

  it('always includes core essentials regardless of venue/ticket/transport', () => {
    for (const indoor of [true, false]) {
      for (const ticketType of ['seated', 'standing']) {
        const plan = createSamplePlan()
        plan.concert.indoor = indoor
        plan.concert.ticketType = ticketType
        const ids = new Set(generateChecklistSuggestions(plan).map((i) => i.id))
        for (const id of ['chk_ticket', 'chk_id', 'chk_phone_charged', 'chk_cash_card', 'chk_shoes']) {
          expect(ids.has(id)).toBe(true)
        }
      }
    }
  })
})

describe('generateChecklistSuggestions — transport method variants', () => {
  it('LRT/MRT/bus suggestions include transit payment and last-train checks', () => {
    for (const method of ['lrt', 'mrt', 'bus']) {
      const plan = createSamplePlan()
      plan.transport.method = method
      const ids = new Set(generateChecklistSuggestions(plan).map((i) => i.id))
      expect(ids.has('chk_transit_card')).toBe(true)
      expect(ids.has('chk_last_train')).toBe(true)
    }
  })

  it('driving suggestions include parking; Grab includes pick-up point', () => {
    const drive = createSamplePlan()
    drive.transport.method = 'drive'
    const driveIds = new Set(generateChecklistSuggestions(drive).map((i) => i.id))
    expect(driveIds.has('chk_parking')).toBe(true)
    expect(driveIds.has('chk_transit_card')).toBe(false)

    const grab = createSamplePlan()
    grab.transport.method = 'grab'
    const grabIds = new Set(generateChecklistSuggestions(grab).map((i) => i.id))
    expect(grabIds.has('chk_grab_pickup')).toBe(true)
    expect(grabIds.has('chk_parking')).toBe(false)
  })
})

describe('generateChecklistSuggestions — selected activities', () => {
  it('merch activities add merch-list and merch-bag items', () => {
    const plan = createSamplePlan() // has merch activity
    const ids = new Set(generateChecklistSuggestions(plan).map((i) => i.id))
    expect(ids.has('chk_merch_list')).toBe(true)
    expect(ids.has('chk_merch_bag')).toBe(true)
  })

  it('charging activity adds a cables item; removing activities removes theirs', () => {
    const plan = createSamplePlan()
    let ids = new Set(generateChecklistSuggestions(plan).map((i) => i.id))
    expect(ids.has('chk_cables')).toBe(true)

    plan.activities = plan.activities.filter((a) => a.category !== 'charging')
    ids = new Set(generateChecklistSuggestions(plan).map((i) => i.id))
    expect(ids.has('chk_cables')).toBe(false)
  })

  it('meetup activity adds a meetup-plan item', () => {
    const plan = createSamplePlan()
    const ids = new Set(generateChecklistSuggestions(plan).map((i) => i.id))
    expect(ids.has('chk_meetup_plan')).toBe(true)
  })
})

describe('checklist suggestions — organizer restrictions and non-guarantees', () => {
  it('includes a persistent organizer-restriction reminder', () => {
    const { reminder } = buildChecklist(createSamplePlan())
    expect(reminder).toMatch(/official organizer restrictions/i)
    expect(reminder).toMatch(/bag policies|bag policy/i)
    expect(reminder).toMatch(/power banks/i)
  })

  it('never implies items are universally permitted (verify wording)', () => {
    const items = generateChecklistSuggestions(createSamplePlan())
    for (const id of ['chk_powerbank', 'chk_lightstick', 'chk_water', 'chk_merch_bag']) {
      const item = items.find((i) => i.id === id)
      expect(item).toBeDefined()
      // Either the label or the reason must carry verify/check wording.
      expect(/verify|check/i.test(`${item.label} ${item.reason}`)).toBe(true)
    }
  })

  it('suggestion ids are unique and stable across regenerations', () => {
    const plan = createSamplePlan()
    const first = generateChecklistSuggestions(plan)
    const second = generateChecklistSuggestions(createSamplePlan())
    expect(first.map((i) => i.id)).toEqual(second.map((i) => i.id))
    expect(new Set(first.map((i) => i.id)).size).toBe(first.length)
  })

  it('every suggestion carries one of the approved categories', () => {
    const approved = ['Essentials', 'Clothing and comfort', 'Fan items', 'Transportation', 'Final preparation']
    for (const item of generateChecklistSuggestions(createSamplePlan())) {
      expect(approved).toContain(item.category)
    }
  })
})

describe('buildChecklist — custom items and progress preservation', () => {
  it('preserves custom items and completion progress when regenerating suggestions', () => {
    const plan = createSamplePlan()
    plan.checklist = [
      { id: 'chk_ticket', label: 'Ticket (physical copy or e-ticket screenshot)', done: true, source: 'suggested' },
      { id: 'chk_custom_1', label: 'Bring earplugs', done: false, source: 'custom' },
    ]

    // Simulate a regeneration after the venue type changed.
    const before = buildChecklist(plan)
    const earplugs = before.items.find((i) => i.id === 'chk_custom_1')
    expect(earplugs).toBeDefined()
    expect(earplugs.source).toBe('custom')
    expect(before.items.find((i) => i.id === 'chk_ticket').done).toBe(true)
    expect(before.progress.done).toBe(1)

    plan.concert.indoor = true
    const after = buildChecklist(plan)
    expect(after.items.find((i) => i.id === 'chk_custom_1').label).toBe('Bring earplugs')
    expect(after.items.find((i) => i.id === 'chk_ticket').done).toBe(true)
    // The outdoor raincoat item disappears; progress reflects only live items.
    expect(after.items.some((i) => i.id === 'chk_raincoat')).toBe(false)
  })

  it('preserves edited labels on suggested items', () => {
    const plan = createSamplePlan()
    plan.checklist = [
      { id: 'chk_water', label: 'MY OWN custom water label', done: true, source: 'suggested' },
    ]
    const result = buildChecklist(plan)
    expect(result.items.find((i) => i.id === 'chk_water').label).toBe('MY OWN custom water label')
  })

  it('progress counts done vs total correctly', () => {
    const plan = createSamplePlan()
    plan.checklist = []
    const result = buildChecklist(plan)
    expect(result.progress.done).toBe(0)
    expect(result.progress.total).toBe(result.items.length)
    expect(result.progress.total).toBeGreaterThan(8)
  })
})

describe('buildChecklist — deletion persistence (M6 regression)', () => {
  function planWithGeneratedChecklist() {
    const plan = createSamplePlan()
    plan.checklist = buildChecklist(plan).items
    return plan
  }

  it('a deleted suggested item is not regenerated', () => {
    const plan = planWithGeneratedChecklist()
    const after = deleteChecklistItem(plan, 'chk_powerbank')
    expect(after.checklist.some((i) => i.id === 'chk_powerbank')).toBe(false)
    const rebuilt = buildChecklist(after)
    expect(rebuilt.items.some((i) => i.id === 'chk_powerbank')).toBe(false)
    expect(rebuilt.progress.total).toBe(buildChecklist(plan).progress.total - 1)
  })

  it('deleted suggestions stay deleted after a persistence round-trip (refresh)', () => {
    const plan = planWithGeneratedChecklist()
    const deleted = deleteChecklistItem(plan, 'chk_raincoat')
    const reloaded = JSON.parse(JSON.stringify(deleted)) // storage round-trip
    const rebuilt = buildChecklist(reloaded)
    expect(rebuilt.items.some((i) => i.id === 'chk_raincoat')).toBe(false)
  })

  it('deleted suggestions are not recreated during unrelated plan updates (budget/checklist edits)', () => {
    const plan = planWithGeneratedChecklist()
    const deleted = deleteChecklistItem(plan, 'chk_shoes')
    const unrelated = {
      ...deleted,
      budget: { ...deleted.budget, totalBudget: 800 },
      checklist: deleted.checklist.map((i) => ({ ...i, done: true })),
    }
    const rebuilt = buildChecklist(unrelated)
    expect(rebuilt.items.some((i) => i.id === 'chk_shoes')).toBe(false)
  })

  it('existing completion progress on other items remains intact after a deletion', () => {
    const plan = planWithGeneratedChecklist()
    plan.checklist = plan.checklist.map((i) => (i.id === 'chk_ticket' ? { ...i, done: true } : i))
    const deleted = deleteChecklistItem(plan, 'chk_id')
    const rebuilt = buildChecklist(deleted)
    expect(rebuilt.items.find((i) => i.id === 'chk_ticket').done).toBe(true)
    expect(rebuilt.progress.done).toBe(1)
  })

  it('editing a suggested item does not recreate its original version', () => {
    const plan = planWithGeneratedChecklist()
    const edited = updateChecklistItem(plan, 'chk_water', { label: 'My filtered bottle' })
    const rebuilt = buildChecklist(edited)
    const water = rebuilt.items.find((i) => i.id === 'chk_water')
    expect(water.label).toBe('My filtered bottle')
    expect(rebuilt.items.filter((i) => i.id === 'chk_water')).toHaveLength(1)
  })

  it('reset progress clears completion only — deleted items are not restored', () => {
    const plan = planWithGeneratedChecklist()
    plan.checklist = plan.checklist.map((i) => ({ ...i, done: true }))
    const deleted = deleteChecklistItem(plan, 'chk_lightstick')
    const reset = {
      ...deleted,
      checklist: deleted.checklist.map((i) => ({ ...i, done: false })),
    }
    const rebuilt = buildChecklist(reset)
    expect(rebuilt.items.some((i) => i.id === 'chk_lightstick')).toBe(false)
    expect(rebuilt.progress.done).toBe(0)
    expect(rebuilt.progress.total).toBeGreaterThan(0)
  })

  it('a brand-new plan (no checklistMeta) still generates fresh suggestions', () => {
    const plan = createSamplePlan() // checklistMeta is absent — v1 backwards-compat
    const fresh = buildChecklist(plan)
    expect(fresh.items.some((i) => i.id === 'chk_powerbank')).toBe(true)
    expect(fresh.progress.total).toBeGreaterThan(8)
  })

  it('custom items can be deleted and do not leave a dismissed record', () => {
    const plan = planWithGeneratedChecklist()
    plan.checklist.push(makeCustomItem('chk_custom_1', 'Bring earplugs'))
    const after = deleteChecklistItem(plan, 'chk_custom_1')
    expect(after.checklist.some((i) => i.id === 'chk_custom_1')).toBe(false)
    expect(after.checklistMeta).toBeUndefined()
  })

  it('deleteChecklistItem and updateChecklistItem are pure (input plan not mutated)', () => {
    const plan = planWithGeneratedChecklist()
    const snapshot = JSON.stringify(plan)
    deleteChecklistItem(plan, 'chk_shoes')
    updateChecklistItem(plan, 'chk_water', { label: 'x', category: 'Fan items' })
    expect(JSON.stringify(plan)).toBe(snapshot)
  })
})

describe('custom item categories (M6 regression)', () => {
  it('makeCustomItem accepts and stores a selected category', () => {
    const item = makeCustomItem('chk_custom_1', 'Fan banner', false, 'Fan items')
    expect(item.category).toBe('Fan items')
  })

  it('invalid categories normalize to Other', () => {
    expect(makeCustomItem('chk_custom_1', 'X', false, 'Nonsense').category).toBe('Other')
    expect(normalizeChecklistCategory(undefined)).toBe('Other')
    expect(normalizeChecklistCategory('Transportation')).toBe('Transportation')
  })

  it('a custom item keeps its category after a storage round-trip and regeneration', () => {
    const plan = createSamplePlan()
    plan.checklist = [makeCustomItem('chk_custom_1', 'Fan banner', false, 'Fan items')]
    const reloaded = JSON.parse(JSON.stringify(plan))
    const rebuilt = buildChecklist(reloaded)
    const item = rebuilt.items.find((i) => i.id === 'chk_custom_1')
    expect(item.category).toBe('Fan items')
    expect(item.source).toBe('custom')
  })

  it('updateChecklistItem moves an item to a new category', () => {
    const plan = createSamplePlan()
    plan.checklist = [makeCustomItem('chk_custom_1', 'Fan banner', false, 'Essentials')]
    const edited = updateChecklistItem(plan, 'chk_custom_1', { category: 'Transportation' })
    expect(edited.checklist.find((i) => i.id === 'chk_custom_1').category).toBe('Transportation')
  })

  it('a user-selected category on a SUGGESTED item survives regeneration (M6 manual-testing regression)', () => {
    // Reported bug: editing chk_ticket (default "Essentials") to
    // "Clothing and comfort" reverted to Essentials after save + refresh,
    // because buildChecklist always used the generated default category.
    const plan = createSamplePlan()
    plan.checklist = buildChecklist(plan).items
    const doneBefore = buildChecklist(plan).progress.done
    const moved = updateChecklistItem(plan, 'chk_ticket', { category: 'Clothing and comfort' })
    const rebuilt = buildChecklist(moved)
    const ticket = rebuilt.items.find((i) => i.id === 'chk_ticket')
    expect(ticket.category).toBe('Clothing and comfort')
    // No duplicates, id and completion status preserved, totals unchanged.
    expect(rebuilt.items.filter((i) => i.id === 'chk_ticket')).toHaveLength(1)
    expect(rebuilt.progress.total).toBe(buildChecklist(plan).progress.total)
    expect(rebuilt.progress.done).toBe(doneBefore)
    // Untouched suggestions keep their generated categories.
    expect(rebuilt.items.find((i) => i.id === 'chk_powerbank').category).toBe('Final preparation')
  })

  it('a user-selected category on a CUSTOM item survives regeneration', () => {
    const plan = createSamplePlan()
    plan.checklist = [makeCustomItem('chk_custom_1', 'Fan banner', true, 'Essentials')]
    const moved = updateChecklistItem(plan, 'chk_custom_1', { category: 'Fan items' })
    const rebuilt = buildChecklist(moved)
    const item = rebuilt.items.find((i) => i.id === 'chk_custom_1')
    expect(item.category).toBe('Fan items')
    expect(item.done).toBe(true)
    expect(item.source).toBe('custom')
    expect(rebuilt.items.filter((i) => i.id === 'chk_custom_1')).toHaveLength(1)
  })

  it('category change persists after a storage round-trip and does not resurrect deleted suggestions', () => {
    const plan = createSamplePlan()
    plan.checklist = buildChecklist(plan).items
    const moved = updateChecklistItem(plan, 'chk_ticket', { category: 'Clothing and comfort' })
    const deleted = deleteChecklistItem(moved, 'chk_raincoat')
    const reloaded = JSON.parse(JSON.stringify(deleted)) // simulate refresh
    const rebuilt = buildChecklist(reloaded)
    expect(rebuilt.items.find((i) => i.id === 'chk_ticket').category).toBe('Clothing and comfort')
    expect(rebuilt.items.some((i) => i.id === 'chk_raincoat')).toBe(false)
  })

  it('an invalid saved category falls back to the generated default', () => {
    const plan = createSamplePlan()
    plan.checklist = [
      { id: 'chk_ticket', label: 'Ticket', done: false, source: 'suggested', category: 'Nonsense' },
    ]
    const rebuilt = buildChecklist(plan)
    const generated = generateChecklistSuggestions(plan).find((i) => i.id === 'chk_ticket')
    expect(rebuilt.items.find((i) => i.id === 'chk_ticket').category).toBe(generated.category)
  })

  it('the ticket suggestion reminds users to verify original digital tickets / dynamic QR codes', () => {
    const ticket = generateChecklistSuggestions(createSamplePlan()).find((i) => i.id === 'chk_ticket')
    expect(/original|dynamic QR|screenshot may not/i.test(`${ticket.label} ${ticket.reason}`)).toBe(true)
  })
})

describe('custom item helpers', () => {
  it('makeCustomItem creates a well-formed custom item', () => {
    const item = makeCustomItem('chk_custom_1', 'Earplugs')
    expect(item).toEqual({ id: 'chk_custom_1', label: 'Earplugs', done: false, source: 'custom', category: 'Essentials' })
  })

  it('nextCustomItemId avoids collisions with existing ids', () => {
    const plan = createSamplePlan()
    plan.checklist = [
      { id: 'chk_custom_1', label: 'a', done: false, source: 'custom' },
      { id: 'chk_custom_2', label: 'b', done: false, source: 'custom' },
    ]
    expect(nextCustomItemId(plan)).toBe('chk_custom_3')
    expect(nextCustomItemId(createSamplePlan())).toBe('chk_custom_1')
  })
})

describe('purity', () => {
  it('buildChecklist does not mutate the input plan', () => {
    const plan = createSamplePlan()
    const snapshot = JSON.stringify(plan)
    buildChecklist(plan)
    generateChecklistSuggestions(plan)
    expect(JSON.stringify(plan)).toBe(snapshot)
  })
})

// ---------------------------------------------------------------------------
// Post-release bug regression: generated checklist items could not be
// toggled, edited, or deleted on a plan created through the wizard.
//
// Root cause: createPlanFromDraft saves a fresh plan with checklist: [] —
// the suggestions the UI shows are DERIVED by buildChecklist. The old toggle/
// edit/delete helpers only mutated plan.checklist, so on a fresh plan every
// operation was a no-op (custom items worked because they ARE stored in
// plan.checklist). The sample plan worked because loadSamplePlan materializes
// buildChecklist(sample).items into plan.checklist before saving.

describe('fresh wizard plan — generated items are operable (post-release regression)', () => {
  // A plan exactly as the wizard saves it: empty stored checklist.
  function freshWizardPlan() {
    const draft = wizardDraft()
    const plan = createPlanFromDraft(draft)
    expect(plan.checklist).toEqual([])
    return plan
  }

  it('toggleChecklistItem checks and unchecks a generated item on a fresh plan', () => {
    const plan = freshWizardPlan()
    const derivedIds = buildChecklist(plan).items.map((i) => i.id)
    expect(derivedIds).toContain('chk_ticket')

    const checked = toggleChecklistItem(plan, 'chk_ticket')
    // Visible state flips immediately (dashboard/progress derive from this).
    expect(buildChecklist(checked).items.find((i) => i.id === 'chk_ticket').done).toBe(true)
    expect(buildChecklist(checked).progress.done).toBe(1)

    const unchecked = toggleChecklistItem(checked, 'chk_ticket')
    expect(buildChecklist(unchecked).items.find((i) => i.id === 'chk_ticket').done).toBe(false)
    expect(buildChecklist(unchecked).progress.done).toBe(0)
  })

  it('toggle survives a storage round-trip (refresh) and creates no duplicates', () => {
    const plan = freshWizardPlan()
    const checked = toggleChecklistItem(plan, 'chk_phone_charged')
    const { ok, plan: reloaded } = roundTripPlan(checked)
    expect(ok).toBe(true)
    const rebuilt = buildChecklist(reloaded)
    expect(rebuilt.items.find((i) => i.id === 'chk_phone_charged').done).toBe(true)
    expect(rebuilt.items.filter((i) => i.id === 'chk_phone_charged')).toHaveLength(1)
    expect(rebuilt.progress.done).toBe(1)
  })

  it('deleteChecklistItem permanently removes a generated item on a fresh plan', () => {
    const plan = freshWizardPlan()
    const totalBefore = buildChecklist(plan).progress.total
    const deleted = deleteChecklistItem(plan, 'chk_ticket')
    expect(buildChecklist(deleted).items.some((i) => i.id === 'chk_ticket')).toBe(false)
    expect(buildChecklist(deleted).progress.total).toBe(totalBefore - 1)
    // The dismissed id is recorded so regeneration never recreates it.
    expect(deleted.checklistMeta.dismissed).toContain('chk_ticket')
  })

  it('deleted suggestions stay deleted after a storage round-trip on a fresh plan', () => {
    const plan = freshWizardPlan()
    const deleted = deleteChecklistItem(plan, 'chk_powerbank')
    const { ok, plan: reloaded } = roundTripPlan(deleted)
    expect(ok).toBe(true)
    const rebuilt = buildChecklist(reloaded)
    expect(rebuilt.items.some((i) => i.id === 'chk_powerbank')).toBe(false)
    expect(rebuilt.progress.total).toBe(buildChecklist(plan).progress.total - 1)
  })

  it('editing a generated item on a fresh plan persists label and category', () => {
    const plan = freshWizardPlan()
    const edited = updateChecklistItem(plan, 'chk_ticket', {
      label: 'Printed ticket from organizer email',
      category: 'Transportation',
    })
    const { ok, plan: reloaded } = roundTripPlan(edited)
    expect(ok).toBe(true)
    const ticket = buildChecklist(reloaded).items.find((i) => i.id === 'chk_ticket')
    expect(ticket.label).toBe('Printed ticket from organizer email')
    expect(ticket.category).toBe('Transportation')
    expect(buildChecklist(reloaded).items.filter((i) => i.id === 'chk_ticket')).toHaveLength(1)
  })

  it('custom items still toggle and delete on a fresh plan', () => {
    let plan = freshWizardPlan()
    plan = {
      ...plan,
      checklist: [...plan.checklist, makeCustomItem('chk_custom_1', 'Fan banner', false, 'Fan items')],
    }
    const checked = toggleChecklistItem(plan, 'chk_custom_1')
    expect(buildChecklist(checked).items.find((i) => i.id === 'chk_custom_1').done).toBe(true)

    const deleted = deleteChecklistItem(checked, 'chk_custom_1')
    const rebuilt = buildChecklist(deleted)
    expect(rebuilt.items.some((i) => i.id === 'chk_custom_1')).toBe(false)
    expect(deleted.checklistMeta?.dismissed ?? []).not.toContain('chk_custom_1')
  })

  it('dashboard progress reflects the full derived checklist and updates immediately', () => {
    // progressPercent in Dashboard.jsx computes round(done/total*100) from
    // checklist.progress — same derivation as buildChecklist.
    const plan = freshWizardPlan()
    const before = buildChecklist(plan).progress
    expect(before.done).toBe(0)
    expect(before.total).toBeGreaterThan(8)

    let progress = { p: 0 }
    for (const id of ['chk_ticket', 'chk_id']) {
      const next = toggleChecklistItem(plan, id)
      progress = buildChecklist(next).progress
    }
    // Recomputed against the final toggled state of the two known items.
    const twoToggled = toggleChecklistItem(toggleChecklistItem(plan, 'chk_ticket'), 'chk_id')
    const final = buildChecklist(twoToggled).progress
    expect(final.done).toBe(2)
    expect(final.total).toBe(before.total)
    expect(Math.round((final.done / final.total) * 100)).toBe(
      Math.round((2 / before.total) * 100)
    )
  })

  it('checklist operations leave budget, timeline inputs, and delay metadata unchanged', () => {
    const plan = freshWizardPlan()
    const budgetBefore = JSON.stringify(plan.budget)
    const activitiesBefore = JSON.stringify(plan.activities)
    const lateBefore = JSON.stringify(plan.late)

    const toggled = toggleChecklistItem(plan, 'chk_ticket')
    const edited = updateChecklistItem(toggled, 'chk_ticket', { label: 'My ticket' })
    const deleted = deleteChecklistItem(edited, 'chk_water')

    expect(JSON.stringify(deleted.budget)).toBe(budgetBefore)
    expect(JSON.stringify(deleted.activities)).toBe(activitiesBefore)
    expect(JSON.stringify(deleted.late)).toBe(lateBefore)
    // schedulingInputsChanged must stay false — a confirmed Running Late
    // revision survives checklist edits.
    expect(schedulingInputsChanged(plan, deleted)).toBe(false)
  })

  it('toggle/delete/update are pure on a fresh plan (input plan not mutated)', () => {
    const plan = freshWizardPlan()
    const snapshot = JSON.stringify(plan)
    toggleChecklistItem(plan, 'chk_ticket')
    deleteChecklistItem(plan, 'chk_water')
    updateChecklistItem(plan, 'chk_shoes', { label: 'x' })
    expect(JSON.stringify(plan)).toBe(snapshot)
  })

  it('unknown item ids are no-ops that still return a plan', () => {
    const plan = freshWizardPlan()
    const toggled = toggleChecklistItem(plan, 'chk_nonexistent')
    expect(toggled).not.toBeNull()
    expect(buildChecklist(toggled).progress.done).toBe(0)
    const deleted = deleteChecklistItem(plan, 'chk_nonexistent')
    expect(buildChecklist(deleted).items).toHaveLength(buildChecklist(plan).items.length)
  })
})

describe('sample concert plan — generated items remain operable', () => {
  // loadSamplePlan materializes suggestions into plan.checklist before saving,
  // so the sample always exercised the materialized path.
  function savedSamplePlan() {
    const sample = createSamplePlan()
    return { ...sample, checklist: buildChecklist(sample).items }
  }

  it('generated items toggle, persist through storage, and update progress', () => {
    const plan = savedSamplePlan()
    const totalBefore = buildChecklist(plan).progress.total
    const checked = toggleChecklistItem(plan, 'chk_ticket')
    expect(buildChecklist(checked).items.find((i) => i.id === 'chk_ticket').done).toBe(true)
    expect(buildChecklist(checked).progress.done).toBe(1)

    const { ok, plan: reloaded } = roundTripPlan(checked)
    expect(ok).toBe(true)
    const rebuilt = buildChecklist(reloaded)
    expect(rebuilt.items.find((i) => i.id === 'chk_ticket').done).toBe(true)
    expect(rebuilt.progress.done).toBe(1)
    expect(rebuilt.progress.total).toBe(totalBefore)
    expect(rebuilt.items.filter((i) => i.id === 'chk_ticket')).toHaveLength(1)
  })

  it('generated items delete permanently with the dismissed record', () => {
    const plan = savedSamplePlan()
    const deleted = deleteChecklistItem(plan, 'chk_shoes')
    const { ok, plan: reloaded } = roundTripPlan(deleted)
    expect(ok).toBe(true)
    const rebuilt = buildChecklist(reloaded)
    expect(rebuilt.items.some((i) => i.id === 'chk_shoes')).toBe(false)
    expect(reloaded.checklistMeta.dismissed).toContain('chk_shoes')
  })

  it('custom items on the sample plan keep working (toggle + delete)', () => {
    let plan = savedSamplePlan()
    plan = {
      ...plan,
      checklist: [...plan.checklist, makeCustomItem('chk_custom_1', 'Earplugs', false, 'Essentials')],
    }
    const checked = toggleChecklistItem(plan, 'chk_custom_1')
    expect(buildChecklist(checked).items.find((i) => i.id === 'chk_custom_1').done).toBe(true)
    const deleted = deleteChecklistItem(checked, 'chk_custom_1')
    expect(buildChecklist(deleted).items.some((i) => i.id === 'chk_custom_1')).toBe(false)
  })
})

describe('existing saved plan (pre-fix, v1) — materialized items stay compatible', () => {
  // Simulates a plan saved BEFORE this fix, but where the user had already
  // materialized some progress through the derived-view workaround path: a
  // v1 plan whose checklist holds a subset of the suggestions plus custom
  // items — the helpers must keep working identically (no duplicates).
  function legacySavedPlan() {
    const plan = createSamplePlan()
    plan.checklist = [
      { id: 'chk_ticket', label: 'Ticket', done: true, source: 'suggested', category: 'Essentials' },
      { id: 'chk_custom_1', label: 'Earplugs', done: false, source: 'custom', category: 'Essentials' },
    ]
    plan.checklistMeta = { dismissed: ['chk_water'] }
    return plan
  }

  it('a legacy materialized item toggles and persists without duplication', () => {
    const plan = legacySavedPlan()
    const unchecked = toggleChecklistItem(plan, 'chk_ticket')
    const rebuilt = buildChecklist(unchecked)
    expect(rebuilt.items.find((i) => i.id === 'chk_ticket').done).toBe(false)
    expect(rebuilt.items.filter((i) => i.id === 'chk_ticket')).toHaveLength(1)
    const { ok, plan: reloaded } = roundTripPlan(unchecked)
    expect(ok).toBe(true)
    expect(buildChecklist(reloaded).items.find((i) => i.id === 'chk_ticket').done).toBe(false)
  })

  it('a dismissed suggestion from a legacy plan is never recreated', () => {
    const plan = legacySavedPlan()
    const rebuilt = buildChecklist(plan)
    expect(rebuilt.items.some((i) => i.id === 'chk_water')).toBe(false)
    // Materializing that item via toggle must not resurrect it either.
    const toggled = toggleChecklistItem(plan, 'chk_water')
    expect(buildChecklist(toggled).items.some((i) => i.id === 'chk_water')).toBe(false)
  })

  it('legacy custom items toggle and delete as before', () => {
    const plan = legacySavedPlan()
    const checked = toggleChecklistItem(plan, 'chk_custom_1')
    expect(buildChecklist(checked).items.find((i) => i.id === 'chk_custom_1').done).toBe(true)
    const deleted = deleteChecklistItem(checked, 'chk_custom_1')
    expect(buildChecklist(deleted).items.some((i) => i.id === 'chk_custom_1')).toBe(false)
    // chk_water's dismissed record survives the custom deletion untouched.
    expect(deleted.checklistMeta.dismissed).toEqual(['chk_water'])
  })

  it('editing a legacy materialized item preserves its category choice', () => {
    const plan = legacySavedPlan()
    const edited = updateChecklistItem(plan, 'chk_ticket', { category: 'Clothing and comfort' })
    const rebuilt = buildChecklist(edited)
    expect(rebuilt.items.find((i) => i.id === 'chk_ticket').category).toBe('Clothing and comfort')
    expect(rebuilt.items.filter((i) => i.id === 'chk_ticket')).toHaveLength(1)
  })
})

// ---------------------------------------------------------------------------
// helpers for the regression suite above

function wizardDraft() {
  // Minimal valid draft (same shape planState tests use) that produces an
  // outdoor + LRT + merch plan with generated suggestions.
  return {
    concert: {
      artist: 'Yuna',
      concertName: 'Night Garden Tour',
      date: '2027-03-20',
      venue: 'Axata Hall',
      city: 'Kuala Lumpur',
      indoor: false,
      ticketType: 'seated',
      gateOpenTime: '19:00',
      startTime: '21:00',
    },
    timelinePrefs: {
      arrivalTarget: 'relaxed',
      customSettledMinutesBeforeStart: 15,
      earlyQueue: 'ask',
      entryQueueMinutes: 30,
      settleMinutes: 15,
    },
    transport: { method: 'lrt', travelMinutes: 40, bufferMinutes: 10 },
    activities: [
      {
        id: 'act_merch_1',
        name: 'Merch queue',
        category: 'merch',
        location: 'insideVenue',
        durationMinutes: 30,
        minDurationMinutes: 15,
        priority: 'optional',
        canShorten: true,
        canSkip: false,
        preferred: false,
      },
    ],
    budget: {
      totalBudget: 300,
      items: [{ id: 'exp_1', category: 'ticket', label: 'Seat', amount: 250, paid: true }],
    },
  }
}
