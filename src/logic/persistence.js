/**
 * persistence.js — Encorely minimal plan-persistence utilities (pure logic,
 * zero React imports; independent of React and of any specific storage API).
 *
 * Storage is behind an injectable adapter with the localStorage shape
 * (getItem/setItem/removeItem) so tests can supply an in-memory map and the
 * browser supplies window.localStorage. PlanContext / React hooks / onboarding
 * UI are deliberately NOT implemented here — they belong to M2.
 *
 * Versioned storage key: encorely.plan.v1
 */

export const STORAGE_KEY = 'encorely.plan.v1'
export const PLAN_SCHEMA_VERSION = 1

/**
 * Create an in-memory storage adapter (for tests and non-browser callers).
 * @returns {{getItem, setItem, removeItem, keys: () => string[]}}
 */
export function createMemoryStorage() {
  const map = new Map()
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => {
      map.set(key, String(value))
    },
    removeItem: (key) => {
      map.delete(key)
    },
    keys: () => [...map.keys()],
  }
}

/**
 * Serialize a plan for storage.
 * @param {object} plan
 * @returns {string} JSON
 * @throws {Error} when the plan is not serializable
 */
export function serializePlan(plan) {
  return JSON.stringify(plan)
}

/**
 * Parse serialized plan data. Pure parse — schema checks happen separately.
 * @param {string} raw
 * @returns {{ok: true, plan: object} | {ok: false, error: string, plan: null}}
 */
export function deserializePlan(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return { ok: false, error: 'No saved plan found.', plan: null }
  }
  try {
    const parsed = JSON.parse(raw)
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Saved plan data is corrupted.', plan: null }
    }
    return { ok: true, plan: parsed }
  } catch {
    return { ok: false, error: 'Saved plan data is corrupted (unreadable JSON).', plan: null }
  }
}

/**
 * Schema-version check: a plan is loadable when its version is exactly the
 * currently supported version.
 * @param {object} plan
 * @returns {{supported: boolean, version: (number|null)}}
 */
export function checkSchemaVersion(plan) {
  const version = plan && typeof plan === 'object' && !Array.isArray(plan) ? plan.version : null
  return {
    supported: version === PLAN_SCHEMA_VERSION,
    version: typeof version === 'number' ? version : null,
  }
}

/**
 * Save a plan through a storage adapter.
 *
 * @param {object} plan - plan with a supported schema version
 * @param {object} storage - adapter exposing setItem(key, value)
 * @param {string} [key=STORAGE_KEY]
 * @throws {Error} when the plan has an unsupported version or storage fails
 */
export function savePlan(plan, storage, key = STORAGE_KEY) {
  if (!storage || typeof storage.setItem !== 'function') {
    throw new Error('A storage adapter with setItem is required.')
  }
  const { supported } = checkSchemaVersion(plan)
  if (!supported) {
    throw new Error(`Cannot save plan with unsupported schema version (expected ${PLAN_SCHEMA_VERSION}).`)
  }
  storage.setItem(key, serializePlan(plan))
}

/**
 * Load a plan through a storage adapter.
 *
 * Corrupt data, missing data, and unsupported versions all fall back safely:
 * the entry is cleared (corrupt/unsupported only) and a descriptive outcome
 * is returned — never a throw, never silently wrong data.
 *
 * @param {object} storage - adapter exposing getItem/removeItem
 * @param {string} [key=STORAGE_KEY]
 * @returns {{status: 'loaded'|'empty'|'corrupt'|'unsupported', plan: (object|null), message: string}}
 */
export function loadPlan(storage, key = STORAGE_KEY) {
  if (!storage || typeof storage.getItem !== 'function') {
    return { status: 'empty', plan: null, message: 'No saved plan found.' }
  }
  const raw = storage.getItem(key)
  if (raw === null || raw === undefined) {
    return { status: 'empty', plan: null, message: 'No saved plan found.' }
  }
  const parsed = deserializePlan(raw)
  if (!parsed.ok) {
    if (typeof storage.removeItem === 'function') storage.removeItem(key)
    return { status: 'corrupt', plan: null, message: 'Saved plan could not be read and has been cleared.' }
  }
  const { supported, version } = checkSchemaVersion(parsed.plan)
  if (!supported) {
    if (typeof storage.removeItem === 'function') storage.removeItem(key)
    return {
      status: 'unsupported',
      plan: null,
      message: `Saved plan uses schema version ${version ?? 'unknown'}, which this app cannot read. It has been cleared.`,
    }
  }
  return { status: 'loaded', plan: parsed.plan, message: 'Plan loaded.' }
}

/**
 * Remove the stored plan (reset).
 * @param {object} storage
 * @param {string} [key=STORAGE_KEY]
 */
export function clearPlan(storage, key = STORAGE_KEY) {
  if (storage && typeof storage.removeItem === 'function') {
    storage.removeItem(key)
  }
}

/**
 * Full round-trip helper: serialize → deserialize, verifying the plan
 * survives intact (used by tests and available to callers that want a
 * deep-copy through the same JSON path as storage).
 * @param {object} plan
 * @returns {{ok: boolean, plan: (object|null), error: (string|null)}}
 */
export function roundTripPlan(plan) {
  const parsed = deserializePlan(serializePlan(plan))
  if (!parsed.ok) return { ok: false, plan: null, error: parsed.error }
  return { ok: true, plan: parsed.plan, error: null }
}
