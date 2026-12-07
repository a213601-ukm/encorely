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

export const CHECKLIST_CATEGORIES = [
  'Essentials',
  'Clothing and comfort',
  'Fan items',
  'Transportation',
  'Final preparation',
  'Other',
]

/** Normalize a category value to a supported label ('Other' fallback). */
export function normalizeChecklistCategory(category) {
  return CHECKLIST_CATEGORIES.includes(category) ? category : 'Other'
}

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
 * Deletion persistence: suggestion ids listed in plan.checklistMeta.dismissed
 * (an optional, backwards-compatible v1 field) are NEVER regenerated — a
 * deleted suggestion stays deleted across refreshes and unrelated plan
 * updates. Reset progress only clears `done`; dismissed ids are untouched.
 *
 * @param {object} plan
 * @returns {{items: Array<{id, label, done, source, category}>, reminder: string, progress: {done: number, total: number}}}
 */
export function buildChecklist(plan) {
  const suggestions = generateChecklistSuggestions(plan)
  const existing = Array.isArray(plan.checklist) ? plan.checklist : []
  const dismissed = new Set(
    Array.isArray(plan.checklistMeta?.dismissed) ? plan.checklistMeta.dismissed : []
  )
  const existingById = new Map(existing.map((item) => [item.id, item]))

  const items = []
  for (const suggestion of suggestions) {
    if (dismissed.has(suggestion.id)) continue
    const prior = existingById.get(suggestion.id)
    items.push({
      id: suggestion.id,
      label: prior && typeof prior.label === 'string' && prior.label.trim() !== ''
        ? prior.label
        : suggestion.label,
      done: prior ? prior.done === true : false,
      source: 'suggested',
      // A user-chosen category (edit flow) takes precedence over the
      // generated default; missing/invalid values fall back to the default.
      category:
        prior && CHECKLIST_CATEGORIES.includes(prior.category)
          ? prior.category
          : suggestion.category,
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
 * or uses the nextCustomItemId helper). The category must be one of
 * CHECKLIST_CATEGORIES; invalid values fall back to 'Other'.
 */
export function makeCustomItem(id, label, done = false, category = 'Essentials') {
  return { id, label, done, source: 'custom', category: normalizeChecklistCategory(category) }
}

/**
 * Toggle a checklist item's completion state. Returns a NEW plan (pure).
 *
 * Works for both materialized items (already stored in plan.checklist) and
 * generated suggestions that exist only in the derived checklist: a plan
 * created from the wizard starts with an empty stored checklist, so toggling
 * a suggestion must first record it (with its toggled state) in the stored
 * checklist for the change to persist across refreshes.
 *
 * @param {object} plan
 * @param {string} itemId
 * @returns {object} new plan
 */
export function toggleChecklistItem(plan, itemId) {
  const checklist = Array.isArray(plan.checklist) ? plan.checklist : []
  if (checklist.some((item) => item.id === itemId)) {
    return {
      ...plan,
      checklist: checklist.map((item) => (item.id === itemId ? { ...item, done: !item.done } : item)),
    }
  }
  const derived = buildChecklist(plan).items.find((item) => item.id === itemId)
  if (!derived) return plan
  return {
    ...plan,
    checklist: [
      ...checklist,
      {
        id: derived.id,
        label: derived.label,
        done: derived.done !== true,
        source: derived.source,
        category: derived.category,
      },
    ],
  }
}

/**
 * Remove a checklist item from a plan, permanently. Custom items vanish with
 * their entry; SUGGESTED items are remembered in checklistMeta.dismissed so
 * regeneration never recreates them — including suggestions that were never
 * materialized in the stored checklist (a fresh plan derives them). Completion
 * progress on all other items is untouched. Returns a NEW plan (pure).
 *
 * @param {object} plan
 * @param {string} itemId - id of the checklist item to delete
 * @returns {object} new plan
 */
export function deleteChecklistItem(plan, itemId) {
  const checklist = (Array.isArray(plan.checklist) ? plan.checklist : []).filter(
    (item) => item.id !== itemId
  )
  const wasSuggested =
    (Array.isArray(plan.checklist) ? plan.checklist : []).some(
      (item) => item.id === itemId && item.source !== 'custom'
    ) || generateChecklistSuggestions(plan).some((item) => item.id === itemId)
  if (!wasSuggested) return { ...plan, checklist }
  const dismissed = new Set(
    Array.isArray(plan.checklistMeta?.dismissed) ? plan.checklistMeta.dismissed : []
  )
  dismissed.add(itemId)
  return {
    ...plan,
    checklist,
    checklistMeta: { ...(plan.checklistMeta || {}), dismissed: [...dismissed] },
  }
}

/**
 * Update a checklist item's label and/or category (editing). Returns a NEW
 * plan; the dismissed list is never touched, so editing a suggested item
 * cannot recreate its original version anywhere. A suggestion that exists
 * only in the derived checklist (fresh plan, empty stored checklist) is
 * materialized with its edits so they persist across refreshes.
 *
 * @param {object} plan
 * @param {string} itemId
 * @param {{label?: string, category?: string}} patch
 * @returns {object} new plan
 */
export function updateChecklistItem(plan, itemId, patch) {
  const checklist = Array.isArray(plan.checklist) ? plan.checklist : []
  if (checklist.some((item) => item.id === itemId)) {
    return {
      ...plan,
      checklist: checklist.map((item) => {
        if (item.id !== itemId) return item
        return {
          ...item,
          ...(typeof patch.label === 'string' && patch.label.trim() !== ''
            ? { label: patch.label }
            : {}),
          ...(patch.category !== undefined
            ? { category: normalizeChecklistCategory(patch.category) }
            : {}),
        }
      }),
    }
  }
  const derived = buildChecklist(plan).items.find((item) => item.id === itemId)
  if (!derived) return { ...plan, checklist }
  return {
    ...plan,
    checklist: [
      ...checklist,
      {
        id: derived.id,
        label:
          typeof patch.label === 'string' && patch.label.trim() !== '' ? patch.label : derived.label,
        done: derived.done === true,
        source: derived.source,
        category:
          patch.category !== undefined
            ? normalizeChecklistCategory(patch.category)
            : derived.category,
      },
    ],
  }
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
      label: 'Ticket — original e-ticket in the official app, or printed copy',
      category: CATEGORY_LABELS.essentials,
      reason: 'You need your ticket to enter. Verify whether the organizer requires the original digital ticket or a dynamic QR code — a screenshot may not be accepted.',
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
