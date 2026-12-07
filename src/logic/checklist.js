/**
 * checklist.js — Encorely checklist suggestion engine (pure logic, zero React imports).
 *
 * generateChecklistSuggestions(plan) produces deterministic, stable-ID
 * checklist items based on venue type (indoor/outdoor), ticket type
 * (seated/standing), transport method, and the plan's selected activities.
 *
 * IMPORTANT: item availability differs between venues and organizers. No
 * item implies power banks, bags, lightsticks, cameras, food or any other
 * item is universally permitted — every generated plan carries a
 * organizer-restriction reminder, and item labels use "check/verify" wording.
 */

const ORGANIZER_REMINDER =
  'Check the official organizer restrictions before you leave — bag policies, camera policies, and prohibited items (including power banks and outside food) vary by venue.'

/**
 * Generate checklist suggestions for a plan.
 *
 * @param {object} plan - plan following the shared schema
 * @returns {Array<{id: string, label: string, category: string, source: 'suggested', reason: string}>}
 *   deterministic order; ids are stable (same inputs → same ids) so
 *   regeneration preserves custom items and completion progress.
 */
export function generateChecklistSuggestions(plan) {
  const concert = plan.concert || {}
  const transport = plan.transport || {}
  const activities = Array.isArray(plan.activities) ? plan.activities : []

  const suggestions = [
    ...essentials(),
    ...clothingAndComfort(concert),
    ...fanItems(activities),
    ...transportation(transport),
    ...finalPreparation(transport, activities),
  ]
  return suggestions
}

/**
 * Full checklist generation: merge suggestions with the plan's existing
 * checklist, PRESERVING custom items, completion progress, and edits on
 * regenerated suggested items.
 *
 * @param {object} plan
 * @returns {{items: Array<{id, label, done, source, category}>, reminder: string, progress: {done: number, total: number}}}
 */
export function buildChecklist(plan) {
  const suggestions = generateChecklistSuggestions(plan)
  const existing = Array.isArray(plan.checklist) ? plan.checklist : []
  const existingById = new Map(existing.map((item) => [item.id, item]))

  const items = []
  for (const suggestion of suggestions) {
    const prior = existingById.get(suggestion.id)
    items.push({
      id: suggestion.id,
      label: prior && typeof prior.label === 'string' && prior.label.trim() !== ''
        ? prior.label
        : suggestion.label,
      done: prior ? prior.done === true : false,
      source: 'suggested',
      category: suggestion.category,
      reason: suggestion.reason,
    })
    existingById.delete(suggestion.id)
  }
  // Custom items (and any prior suggested item no longer generated, e.g.
  // after the user changed venue type) are preserved with their progress.
  for (const leftover of existingById.values()) {
    items.push({
      id: leftover.id,
      label: leftover.label,
      done: leftover.done === true,
      source: leftover.source === 'custom' ? 'custom' : 'suggested',
      category: leftover.category,
    })
  }

  const done = items.filter((item) => item.done).length
  return {
    items,
    reminder: ORGANIZER_REMINDER,
    progress: { done, total: items.length },
  }
}

/**
 * Create a new custom checklist item (id must be unique; caller supplies it
 * or uses the nextCustomItemId helper).
 */
export function makeCustomItem(id, label, done = false, category = 'Essentials') {
  return { id, label, done, source: 'custom', category }
}

/**
 * Stable custom-item id for a given plan ("chk_custom_1", …).
 * @param {object} plan
 * @returns {string}
 */
export function nextCustomItemId(plan) {
  const existing = Array.isArray(plan.checklist) ? plan.checklist : []
  let n = 0
  const used = new Set(existing.map((item) => item.id))
  do {
    n += 1
  } while (used.has(`chk_custom_${n}`))
  return `chk_custom_${n}`
}

// ---------------------------------------------------------------------------
// suggestion groups (categories per PROJECT_SPEC §2.6)

const CATEGORY_LABELS = {
  essentials: 'Essentials',
  clothing: 'Clothing and comfort',
  fan: 'Fan items',
  transport: 'Transportation',
  final: 'Final preparation',
}

function essentials() {
  return [
    {
      id: 'chk_ticket',
      label: 'Ticket (physical copy or e-ticket screenshot)',
      category: CATEGORY_LABELS.essentials,
      reason: 'You need your ticket to enter the venue.',
    },
    {
      id: 'chk_id',
      label: 'Identification matching the ticket name',
      category: CATEGORY_LABELS.essentials,
      reason: 'Many organizers verify ID at entry.',
    },
    {
      id: 'chk_phone_charged',
      label: 'Phone fully charged',
      category: CATEGORY_LABELS.essentials,
      reason: 'For ticket display, contact, and photos.',
    },
    {
      id: 'chk_cash_card',
      label: 'Cash and/or card for merch and food',
      category: CATEGORY_LABELS.essentials,
      reason: 'Some vendors are cash-only.',
    },
  ]
}

function clothingAndComfort(concert) {
  const items = [
    {
      id: 'chk_shoes',
      label: 'Comfortable shoes',
      category: CATEGORY_LABELS.clothing,
      reason: 'Expect standing and walking — verify if this suits your seat/zone.',
    },
  ]
  if (concert.indoor === true) {
    items.push({
      id: 'chk_warm_layer',
      label: 'Warm layer for air-conditioning',
      category: CATEGORY_LABELS.clothing,
      reason: 'Indoor venues can get very cold.',
    })
  }
  if (concert.indoor === false) {
    items.push({
      id: 'chk_raincoat',
      label: 'Compact raincoat or poncho (check the venue umbrella policy)',
      category: CATEGORY_LABELS.clothing,
      reason: 'Outdoor shows — rain happens, especially in Malaysia.',
    })
    items.push({
      id: 'chk_sunscreen',
      label: 'Sunscreen (if your entry queue is in the sun)',
      category: CATEGORY_LABELS.clothing,
      reason: 'Outdoor queueing in the afternoon sun.',
    })
  }
  return items
}

function fanItems(activities) {
  const items = []
  const hasMerch = activities.some((a) => a.category === 'merch')
  const hasMeetup = activities.some((a) => a.category === 'meetup')
  const fanCategory = CATEGORY_LABELS.fan

  if (hasMerch) {
    items.push({
      id: 'chk_merch_list',
      label: 'Merch wish-list with a budget cap',
      category: fanCategory,
      reason: 'Queue decisions are easier with a plan.',
    })
    items.push({
      id: 'chk_merch_bag',
      label: 'Foldable bag for merch (verify the venue bag policy first)',
      category: fanCategory,
      reason: 'Merch can be bulky — but bag rules vary, check first.',
    })
  }
  if (hasMeetup) {
    items.push({
      id: 'chk_meetup_plan',
      label: 'Share the meetup spot and time with your group',
      category: fanCategory,
      reason: 'Signal is unreliable inside crowded venues.',
    })
  }
  items.push({
    id: 'chk_lightstick',
    label: 'Lightstick (if you own one — verify the venue policy)',
    category: fanCategory,
    reason: 'Lightstick policies differ by show.',
  })
  return items
}

function transportation(transport) {
  const items = [
    {
      id: 'chk_route_plan',
      label: 'Route and back-up route planned',
      category: CATEGORY_LABELS.transport,
      reason: 'Know your alternative if your main route fails.',
    },
  ]
  switch (transport.method) {
    case 'lrt':
    case 'mrt':
    case 'bus':
      items.push({
        id: 'chk_transit_card',
        label: 'Touch n Go card / transit payment ready',
        category: CATEGORY_LABELS.transport,
        reason: 'Top up before concert day — station queues get long.',
      })
      items.push({
        id: 'chk_last_train',
        label: 'Check the last train/bus time home',
        category: CATEGORY_LABELS.transport,
        reason: 'Post-show timing matters for transit.',
      })
      break
    case 'grab':
      items.push({
        id: 'chk_grab_pickup',
        label: 'Plan your Grab pick-up point (and surge-buffer the fare)',
        category: CATEGORY_LABELS.transport,
        reason: 'Pick-up zones get crowded after shows.',
      })
      break
    case 'drive':
      items.push({
        id: 'chk_parking',
        label: 'Parking spot and back-up car park identified',
        category: CATEGORY_LABELS.transport,
        reason: 'Venue parking fills early.',
      })
      break
    case 'walk':
      items.push({
        id: 'chk_walk_route',
        label: 'Check the walking route and any uneven paths',
        category: CATEGORY_LABELS.transport,
        reason: 'Night walking routes near venues vary.',
      })
      break
    default:
      break
  }
  return items
}

function finalPreparation(transport, activities) {
  const items = [
    {
      id: 'chk_powerbank',
      label: 'Powerbank (verify the venue policy — some prohibit them)',
      category: CATEGORY_LABELS.final,
      reason: 'Long days drain batteries, but rules vary.',
    },
    {
      id: 'chk_water',
      label: 'Sealed water bottle (check the venue outside-food policy)',
      category: CATEGORY_LABELS.final,
      reason: 'Hydration matters; policies differ.',
    },
    {
      id: 'chk_medication',
      label: 'Personal medication (asthma inhaler, etc.)',
      category: CATEGORY_LABELS.final,
      reason: 'You know your needs.',
    },
  ]
  const hasCharging = activities.some((a) => a.category === 'charging')
  if (hasCharging) {
    items.push({
      id: 'chk_cables',
      label: 'Charging cables and wall adapter',
      category: CATEGORY_LABELS.final,
      reason: 'Your plan includes a phone-charging activity.',
    })
  }
  return items
}
