import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  SlidersHorizontal,
  Info,
  AlertTriangle,
  Sparkles,
  Lock,
  Timer,
  RotateCcw,
} from 'lucide-react'
import { usePlan } from '../context/PlanContext.jsx'
import TimelineItem from '../components/TimelineItem.jsx'
import AdjustAssumptionsPanel from '../components/AdjustAssumptionsPanel.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { Banner } from '../components/FormControls.jsx'
import { setActivityDuration, applyAssumptionPatch } from '../logic/planState.js'

/**
 * Smart Timeline page (spec §2.3, DESIGN_GUIDE §6.4): the generated
 * chronological itinerary with the five-stage entry pipeline, fixed anchors
 * locked, movable activity durations editable inline, and the Adjust
 * assumptions + plain-language assumptions panels. Fixed event times (gate
 * opening, concert start) are never moved — the schedule re-derives. When a
 * confirmed Running Late delay exists, the badge shows the total delay and
 * offers "Restore original schedule" (clears the confirmed delay only).
 */
export default function Timeline() {
  const { plan, timeline, late, clearLateRevision, updatePlan } = usePlan()
  const [showAssumptions, setShowAssumptions] = useState(false)
  const [confirmRestore, setConfirmRestore] = useState(false)

  if (!plan) {
    return (
      <section className="dashboard-empty card">
        <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>
          <Sparkles size={32} />
        </span>
        <h1 className="text-h2">No timeline yet</h1>
        <p className="text-secondary">
          Create a concert plan first — Encorely builds your timeline from your concert details.
        </p>
        <div className="cta-row" style={{ justifyContent: 'center', marginTop: 'var(--space-4)' }}>
          <Link to="/onboarding" className="btn btn-primary">
            Start planning
          </Link>
        </div>
      </section>
    )
  }

  const structural = (timeline?.warnings ?? []).filter(
    (w) => w.type === 'structural' || w.type === 'infeasible',
  )
  const advisory = (timeline?.warnings ?? []).filter(
    (w) => w.type !== 'structural' && w.type !== 'infeasible',
  )

  const onDurationChange = (item, nextDuration) => {
    if (nextDuration < (item.minDuration ?? 1)) return
    updatePlan((currentPlan) => setActivityDuration(currentPlan, item.id, nextDuration))
  }

  return (
    <section className="timeline-page" aria-labelledby="timeline-title">
      <header className="page-head">
        <div>
          <h1 id="timeline-title" className="text-h1">
            Smart timeline
          </h1>
          <p className="text-secondary">
            Your concert day, scheduled backwards from showtime.
            {late ? (
              <span className="badge badge-accent" style={{ marginLeft: 'var(--space-3)' }}>
                <Timer size={12} aria-hidden="true" /> Revised for a {late.delayMinutes}-minute delay
              </span>
            ) : null}
          </p>
          {late ? (
            <p className="text-secondary timeline-restore-line">
              Original departure{' '}
              <span className="text-numerics">{late.baselineDeparture ?? '—'}</span> · revised{' '}
              <span className="text-numerics">{timeline?.departureTime ?? '—'}</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm timeline-restore-btn"
                onClick={() => setConfirmRestore(true)}
              >
                <RotateCcw size={16} aria-hidden="true" /> Restore original schedule
              </button>
            </p>
          ) : null}
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          aria-expanded={showAssumptions}
          onClick={() => setShowAssumptions((v) => !v)}
        >
          <SlidersHorizontal size={18} aria-hidden="true" /> Adjust assumptions
        </button>
      </header>

      {structural.length > 0 ? (
        <Banner tone="danger" icon={AlertTriangle} title="Schedule may not work as entered">
          <ul>
            {structural.map((w) => (
              <li key={w.message}>{w.message}</li>
            ))}
          </ul>
          <p>
            Fixed event times (gate opening, showtime) are never moved automatically — adjust your
            assumptions or activity durations to resolve this.
          </p>
        </Banner>
      ) : null}

      {advisory.length > 0 ? (
        <section aria-label="Scheduling notes">
          {advisory.map((w) => (
            <Banner key={w.message} tone="warning" icon={Info} title="Good to know">
              <p>{w.message}</p>
            </Banner>
          ))}
        </section>
      ) : null}

      {showAssumptions ? (
        <AdjustAssumptionsPanel
          plan={plan}
          onApply={(patch) => updatePlan((currentPlan) => applyAssumptionPatch(currentPlan, patch))}
        />
      ) : null}

      <ol className="timeline-list">
        {(timeline?.items ?? []).map((item) => (
          <TimelineItem key={`${item.kind}-${item.id}`} item={item} onDurationChange={onDurationChange} />
        ))}
      </ol>

      <section className="card assumptions-panel" aria-labelledby="assumptions-title">
        <h2 id="assumptions-title" className="text-h3">
          <Info size={16} aria-hidden="true" /> Scheduling assumptions
        </h2>
        <ul className="assumptions-list">
          {(timeline?.assumptions ?? []).map((line) => (
            <li key={line} className="text-secondary">
              {line}
            </li>
          ))}
        </ul>
        <p className="text-secondary">
          <Lock size={14} aria-hidden="true" /> Gate opening and concert start are fixed
          organizer-provided anchors — Encorely never moves them. Admission is an estimate derived
          from your queue assumption, not an official time.
        </p>
      </section>

      <ConfirmDialog
        open={confirmRestore}
        title="Restore your original schedule?"
        confirmLabel="Yes, restore original schedule"
        cancelLabel="Keep the revised schedule"
        onConfirm={() => {
          setConfirmRestore(false)
          clearLateRevision()
        }}
        onCancel={() => setConfirmRestore(false)}
      >
        <p>
          This removes your confirmed {late?.delayMinutes}-minute delay and rebuilds the plan from
          your original concert details — original activity durations and the original recommended
          departure return. Your budget, checklist, and concert preferences are all kept.
        </p>
      </ConfirmDialog>
    </section>
  )
}
