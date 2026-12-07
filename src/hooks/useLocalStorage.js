import { useCallback, useEffect, useState } from 'react'
import {
  loadPlan,
  savePlan,
  clearPlan,
  STORAGE_KEY,
} from '../logic/persistence.js'

/**
 * useLocalStorage — the single storage bridge for the Encorely plan.
 *
 * Uses the existing persistence.js utilities (never raw localStorage) so all
 * corrupt-data / missing-data / unsupported-version handling and the
 * `encorely.plan.v1` key stay in one tested place. Storage access is wrapped
 * so environments where localStorage is unavailable (privacy mode, SSR) fall
 * back safely to empty state.
 *
 * Returns [plan, save, clear, loadStatus, loadMessage, reload]:
 *   - plan: object|null
 *   - save(plan): persists a validated plan; returns an error message instead
 *     of throwing when storage fails
 *   - clear(): removes the stored plan (reset)
 *   - loadStatus: 'loaded' | 'empty' | 'corrupt' | 'unsupported' | 'unavailable'
 *   - loadMessage: human-readable message for corrupt/unsupported fallbacks
 *   - reload(): re-reads storage (used after reset)
 */
export function useLocalStorage(storage = defaultStorage()) {
  const [state, setState] = useState(() => initialLoad(storage))

  // Keep state and storage in sync when the storage identity changes.
  useEffect(() => {
    setState(initialLoad(storage))
  }, [storage])

  const save = useCallback(
    (plan) => {
      try {
        savePlan(plan, storage)
        setState({ plan, status: 'loaded', message: 'Plan saved.' })
        return null
      } catch (error) {
        return `Your plan could not be saved: ${error.message}`
      }
    },
    [storage],
  )

  const clear = useCallback(() => {
    clearPlan(storage)
    setState({ plan: null, status: 'empty', message: 'No saved plan found.' })
  }, [storage])

  const reload = useCallback(() => {
    setState(initialLoad(storage))
  }, [storage])

  return [state.plan, save, clear, state.status, state.message, reload]
}

function initialLoad(storage) {
  if (!storage) {
    return { plan: null, status: 'unavailable', message: 'Storage is not available in this browser.' }
  }
  try {
    const result = loadPlan(storage)
    return { plan: result.plan, status: result.status, message: result.message }
  } catch {
    return { plan: null, status: 'unavailable', message: 'Storage is not available in this browser.' }
  }
}

function defaultStorage() {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage
  }
  return null
}

export { STORAGE_KEY }
