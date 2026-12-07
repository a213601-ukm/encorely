import { describe, it, expect } from 'vitest'
import {
  STORAGE_KEY,
  PLAN_SCHEMA_VERSION,
  createMemoryStorage,
  serializePlan,
  deserializePlan,
  checkSchemaVersion,
  savePlan,
  loadPlan,
  clearPlan,
  roundTripPlan,
} from '../src/logic/persistence.js'
import {
  snapshotBaseline,
  applyConfirmedRevision,
  recalculateLate,
} from '../src/logic/late.js'
import { createSamplePlan } from '../src/logic/sampleData.js'

const NOW = new Date(Date.UTC(2026, 11, 10, 1, 0))

describe('storage adapter', () => {
  it('createMemoryStorage behaves like localStorage (string values, null miss)', () => {
    const storage = createMemoryStorage()
    expect(storage.getItem(STORAGE_KEY)).toBeNull()
    storage.setItem(STORAGE_KEY, 'x')
    expect(storage.getItem(STORAGE_KEY)).toBe('x')
    storage.removeItem(STORAGE_KEY)
    expect(storage.getItem(STORAGE_KEY)).toBeNull()
  })
})

describe('serialization round-trip', () => {
  it('full-schema round-trip preserves the whole plan exactly', () => {
    const plan = createSamplePlan()
    const { ok, plan: restored } = roundTripPlan(plan)
    expect(ok).toBe(true)
    expect(restored).toEqual(plan)
    expect(restored).not.toBe(plan)
  })

  it('deserializePlan rejects unreadable JSON and non-object roots', () => {
    expect(deserializePlan('{broken json').ok).toBe(false)
    expect(deserializePlan('"just a string"').ok).toBe(false)
    expect(deserializePlan('42').ok).toBe(false)
    expect(deserializePlan('null').ok).toBe(false)
    expect(deserializePlan('[]').ok).toBe(false)
    expect(deserializePlan('').ok).toBe(false)
  })
})

describe('schema version checks', () => {
  it('accepts version 1 plans', () => {
    const { supported, version } = checkSchemaVersion(createSamplePlan())
    expect(supported).toBe(true)
    expect(version).toBe(1)
  })

  it('rejects other versions and malformed roots', () => {
    expect(checkSchemaVersion({ ...createSamplePlan(), version: 2 }).supported).toBe(false)
    expect(checkSchemaVersion({ ...createSamplePlan(), version: '1' }).supported).toBe(false)
    expect(checkSchemaVersion({ version: undefined }).supported).toBe(false)
    expect(checkSchemaVersion(null).supported).toBe(false)
    expect(PLAN_SCHEMA_VERSION).toBe(1)
  })
})

describe('savePlan / loadPlan round-trip', () => {
  it('saves and reloads the full plan under the versioned key', () => {
    const storage = createMemoryStorage()
    const plan = createSamplePlan()
    savePlan(plan, storage)
    expect(storage.keys()).toEqual([STORAGE_KEY])
    const result = loadPlan(storage)
    expect(result.status).toBe('loaded')
    expect(result.plan).toEqual(plan)
  })

  it('saving a custom-keyed plan does not collide with the default key', () => {
    const storage = createMemoryStorage()
    savePlan(createSamplePlan(), storage, 'encorely.plan.v2-beta')
    expect(storage.getItem(STORAGE_KEY)).toBeNull()
    expect(loadPlan(storage, 'encorely.plan.v2-beta').status).toBe('loaded')
  })

  it('refuses to save plans with unsupported schema versions', () => {
    const storage = createMemoryStorage()
    expect(() => savePlan({ ...createSamplePlan(), version: 3 }, storage)).toThrow(/unsupported schema version/i)
    expect(storage.keys()).toEqual([])
  })

  it('loadPlan returns empty (not corrupt) when storage is missing/empty', () => {
    expect(loadPlan(createMemoryStorage()).status).toBe('empty')
    expect(loadPlan(null).status).toBe('empty')
  })
})

describe('corrupted-data fallback', () => {
  it('corrupt JSON is cleared and reported, never thrown', () => {
    const storage = createMemoryStorage()
    storage.setItem(STORAGE_KEY, '{{{not json')
    const result = loadPlan(storage)
    expect(result.status).toBe('corrupt')
    expect(result.plan).toBeNull()
    expect(result.message).toMatch(/could not be read/i)
    expect(storage.getItem(STORAGE_KEY)).toBeNull() // cleared
  })

  it('non-object JSON roots are treated as corrupt', () => {
    const storage = createMemoryStorage()
    storage.setItem(STORAGE_KEY, '"a string"')
    expect(loadPlan(storage).status).toBe('corrupt')
  })
})

describe('unsupported schema version fallback', () => {
  it('a v2 plan is refused, cleared, and reported with its version', () => {
    const storage = createMemoryStorage()
    storage.setItem(STORAGE_KEY, JSON.stringify({ ...createSamplePlan(), version: 2 }))
    const result = loadPlan(storage)
    expect(result.status).toBe('unsupported')
    expect(result.plan).toBeNull()
    expect(result.message).toMatch(/version 2/)
    expect(storage.getItem(STORAGE_KEY)).toBeNull()
  })
})

describe('confirmed delay revision persistence', () => {
  it('a confirmed Running Late revision survives save → reload and re-derives identically', () => {
    const storage = createMemoryStorage()
    let plan = snapshotBaseline(createSamplePlan())
    const preview = recalculateLate(plan, 30, NOW)
    plan = applyConfirmedRevision(plan, preview)

    savePlan(plan, storage)
    const restored = loadPlan(storage).plan

    // The late metadata survived the round-trip.
    expect(restored.late.delayMinutes).toBe(30)
    expect(restored.late.baselineDeparture).toBe('17:00')
    expect(restored.late.revision).toBe(1)
    expect(typeof restored.late.confirmedAt).toBe('string')

    // Recomputing from the restored plan reproduces the same revised
    // departure (17:30) without compounding.
    const recomputed = recalculateLate(restored, 30, NOW)
    expect(recomputed.revisedDeparture).toBe('17:30')
    expect(recomputed.baselineDeparture).toBe('17:00')
  })

  it('stale late metadata (delay without baseline) still re-derives safely', () => {
    const storage = createMemoryStorage()
    const plan = createSamplePlan()
    plan.late.delayMinutes = 20
    plan.late.baselineDeparture = null
    savePlan(plan, storage)
    const restored = loadPlan(storage).plan
    // No snapshot → baseline falls back to the freshly derived departure.
    const recomputed = recalculateLate(restored, 20, NOW)
    expect(recomputed.revisedDeparture).toBe('17:20')
  })
})

describe('sample flag persistence', () => {
  it('meta.isSample survives the full save/load round-trip', () => {
    const storage = createMemoryStorage()
    savePlan(createSamplePlan(), storage)
    const restored = loadPlan(storage).plan
    expect(restored.meta.isSample).toBe(true)
    expect(restored.meta.createdAt).toBe('2026-12-01T10:00:00.000Z')
  })

  it('non-sample plans keep isSample false across the round-trip', () => {
    const storage = createMemoryStorage()
    const plan = createSamplePlan()
    plan.meta.isSample = false
    savePlan(plan, storage)
    expect(loadPlan(storage).plan.meta.isSample).toBe(false)
  })
})

describe('clearPlan (reset)', () => {
  it('removes the stored plan', () => {
    const storage = createMemoryStorage()
    savePlan(createSamplePlan(), storage)
    clearPlan(storage)
    expect(storage.getItem(STORAGE_KEY)).toBeNull()
    expect(loadPlan(storage).status).toBe('empty')
  })

  it('is a no-op on empty or null storage', () => {
    expect(() => clearPlan(createMemoryStorage())).not.toThrow()
    expect(() => clearPlan(null)).not.toThrow()
  })
})
