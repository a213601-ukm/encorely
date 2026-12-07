import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { useLocalStorage } from '../hooks/useLocalStorage.js'
import {
  createPlanFromDraft,
  updatePlanFromDraft,
  validateDraft,
  schedulingInputsChanged,
} from '../logic/planState.js'
import { createSamplePlan } from '../logic/sampleData.js'
import { generateTimeline } from '../logic/schedule.js'
import { calculateBudget } from '../logic/budget.js'
import { buildChecklist } from '../logic/checklist.js'
import { recalculateLate, applyConfirmedRevision, invalidateBaseline } from '../logic/late.js'

/**
 * PlanContext — the single source of truth for the user's plan (spec §4).
 *
 * Separation of concerns:
 *   - `plan` is the only persisted state (localStorage via useLocalStorage).
 *   - `draft` is a separate, intentionally-unpersisted wizard state. Drafts
 *     are NEVER written to storage — only a fully validated draft can become
 *     a plan, so an incomplete or invalid draft can never overwrite a saved
 *     plan.
 *   - Timeline / budget / checklist views are ALWAYS derived from the plan
 *     via useMemo — never stored.
 *
 * Confirmed delay revisions: the timeline re-derives through
 * recalculateLate(plan, plan.late.delayMinutes), which is the idempotent
 * path (delay is a total, never an increment), so a refresh or a repeated
 * derivation never applies the delay twice.
 */
const PlanContext = createContext(null)

export function PlanProvider({ children }) {
  const [plan, save, clear, storageStatus, storageMessage] = useLocalStorage()

  // ---- Wizard draft state (separate from the saved plan) -------------------
  const [draft, setDraft] = useState(null)
  const [editing, setEditing] = useState(false) // true while editing an existing plan

  const startDraft = useCallback((seed) => setDraft(seed || null), [])

  /** Open the wizard pre-filled from the saved plan (Edit Plan). */
  const startEditing = useCallback((existingPlan) => {
    if (!existingPlan) return
    setDraft(planToDraft(existingPlan))
    setEditing(true)
  }, [])

  const cancelDraft = useCallback(() => {
    setDraft(null)
    setEditing(false)
  }, [])

  /** Replace the whole draft (each wizard step writes the full draft). */
  const updateDraft = useCallback((nextDraft) => setDraft(nextDraft), [])

  /**
   * Generate and persist a plan from the wizard draft.
   *
   * Guards: the draft must fully validate (validatePlan through
   * createPlanFromDraft) before anything is saved — a valid saved plan is
   * never overwritten with incomplete or invalid data. When editing, the
   * existing plan's meta/checklist are preserved, and confirmed delay
   * metadata is kept unless relevant scheduling inputs changed
   * (updatePlanFromDraft handles baseline invalidation).
   *
   * @returns {boolean} true when the plan was saved
   */
  const saveFromDraft = useCallback(() => {
    if (!draft) return false
    const probe = editing && plan ? createPlanFromDraft(draft, { existing: plan }) : createPlanFromDraft(draft)
    const { valid } = validateDraft(draft)
    if (!valid) return false
    const saved = editing && plan ? updatePlanFromDraft(draft, plan) : probe
    if (save(saved) !== null) return false
    setDraft(null)
    setEditing(false)
    return true
  }, [draft, editing, plan, save])

  /** Replace the saved plan with the fictional sample concert. Caller
   * confirms first (the UI asks when a plan already exists). */
  const loadSamplePlan = useCallback(() => {
    const sample = createSamplePlan()
    const checklist = buildChecklist(sample)
    const withChecklist = { ...sample, checklist: checklist.items }
    return save(withChecklist) === null
  }, [save])

  /** Reset with confirmation handled by the calling UI. */
  const resetPlan = useCallback(() => {
    clear()
    setDraft(null)
    setEditing(false)
  }, [clear])

  /**
   * M3/M5: update the SAVED plan directly (timeline duration editing,
   * Adjust Assumptions, budget and checklist pages). The transformer must be
   * pure and return a new plan; it runs against the current plan only.
   * Confirmed delay metadata is preserved unless scheduling inputs changed
   * (invalidateBaseline via schedulingInputsChanged) — budget/checklist edits
   * never clear a confirmed delay.
   *
   * @param {(plan: object) => object} transformer - pure plan → plan
   * @returns {boolean} true when the plan was saved
   */
  const updatePlan = useCallback(
    (transformer) => {
      if (!plan || typeof transformer !== 'function') return false
      const next = transformer(plan)
      if (!next) return false
      const toSave = schedulingInputsChanged(plan, next)
        ? invalidateBaseline(next)
        : withFreshTimestamp(next)
      return save(toSave) === null
    },
    [plan, save],
  )

  /**
   * M4: apply a CONFIRMED Running Late revision (applyConfirmedRevision
   * stores only late metadata, so the revision re-derives idempotently).
   *
   * @param {object} revision - a confirmed recalculateLate result
   * @returns {boolean} true when the plan was saved
   */
  const applyLateRevision = useCallback(
    (revision) => {
      if (!plan || !revision) return false
      const next = applyConfirmedRevision(plan, revision)
      return save(next) === null
    },
    [plan, save],
  )

  /** Clear any confirmed Running Late revision (keep the plan itself). */
  const clearLateRevision = useCallback(() => {
    if (!plan) return false
    const next = invalidateBaseline(plan)
    return save(next) === null
  }, [plan, save])

  // ---- Derived data (recomputed from the plan, never stored) --------------
  const derived = useMemo(() => {
    if (!plan) {
      return { timeline: null, budgetSummary: null, checklist: null, late: null }
    }
    let timeline
    if (plan.late?.delayMinutes != null) {
      const revision = recalculateLate(plan, plan.late.delayMinutes)
      timeline = revision.revisedTimeline
    } else {
      timeline = generateTimeline(plan)
    }
    return {
      timeline,
      budgetSummary: calculateBudget(plan.budget),
      checklist: buildChecklist(plan),
      late: plan.late?.delayMinutes != null ? plan.late : null,
    }
  }, [plan])

  const value = useMemo(
    () => ({
      plan,
      hasPlan: plan !== null,
      storageStatus,
      storageMessage,
      draft,
      isEditing: editing,
      startDraft,
      startEditing,
      updateDraft,
      cancelDraft,
      saveFromDraft,
      loadSamplePlan,
      resetPlan,
      updatePlan,
      applyLateRevision,
      clearLateRevision,
      ...derived,
    }),
    [
      plan,
      storageStatus,
      storageMessage,
      draft,
      editing,
      startDraft,
      startEditing,
      updateDraft,
      cancelDraft,
      saveFromDraft,
      loadSamplePlan,
      resetPlan,
      updatePlan,
      applyLateRevision,
      clearLateRevision,
      derived,
    ],
  )

  return <PlanContext.Provider value={value}>{children}</PlanContext.Provider>
}

/** Bump meta.updatedAt on a saved-plan mutation (new object). */
function withFreshTimestamp(plan) {
  return {
    ...plan,
    meta: { ...plan.meta, updatedAt: new Date().toISOString() },
  }
}

/** Extract a wizard draft from an existing plan (Edit Plan pre-fill). */
function planToDraft(plan) {
  return {
    concert: { ...plan.concert },
    timelinePrefs: { ...plan.timelinePrefs },
    transport: { ...plan.transport },
    activities: plan.activities.map((a) => ({ ...a })),
    budget: {
      totalBudget: plan.budget.totalBudget,
      items: plan.budget.items.map((item) => ({ ...item })),
    },
  }
}

export function usePlan() {
  const context = useContext(PlanContext)
  if (!context) {
    throw new Error('usePlan must be used within a PlanProvider')
  }
  return context
}
