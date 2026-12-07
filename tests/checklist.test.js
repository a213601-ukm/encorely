import { describe, it, expect } from 'vitest'
import {
  generateChecklistSuggestions,
  buildChecklist,
  makeCustomItem,
  nextCustomItemId,
} from '../src/logic/checklist.js'
import { createSamplePlan } from '../src/logic/sampleData.js'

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
