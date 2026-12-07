import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Timer,
  Plus,
  Minus,
  ArrowRight,
  Clock,
  AlertTriangle,
  Info,
  Check,
  ChevronDown,
} from 'lucide-react'
import { recalculateLate } from '../logic/late.js'

const QUICK_ADDS = [15, 30, 60]

/**
 * DelayModal — the "I'm Running Late" flow (PROJECT_SPEC §2.4, §8;
 * DESIGN_GUIDE §6.5). Stages: entry → diff preview → (infeasible) →
 * confirm/reject. Nothing is saved until Confirm; Reject and Escape keep
 * the plan untouched.
 *
 * Delay semantics (matches late.js): the minutes field always states the
 * TOTAL delay vs the original departure. When a revision is already
 * confirmed, the modal instead asks for an ADDITIONAL delay and adds it to
 * the confirmed total — so a repeated identical entry never compounds.
 */
export default function DelayModal({ open, onClose, plan, onConfirm }) {
  const [minutesText, setMinutesText] = useState('')
  const [error, setError] = useState(null)
  const previewRef = useRef(null)
  const headingRef = useRef(null)
  const previouslyFocused = useRef(null)

  // Preview is computed from the CURRENT plan only — the saved plan is
  // never modified until the user confirms (spec §8.1 rule 9).
  const confirmedDelay = plan?.late?.delayMinutes ?? null

  const totalDelay = useMemo(() => {
    const raw = Number(minutesText)
    if (minutesText.trim() === '' || !Number.isInteger(raw) || raw < 0) return null
    return confirmedDelay != null ? confirmedDelay + raw : raw
  }, [minutesText, confirmedDelay])

  const preview = useMemo(() => {
    if (open && totalDelay !== null && plan) {
      try {
        return recalculateLate(plan, totalDelay)
      } catch {
        return null
      }
    }
    return null
  }, [open, totalDelay, plan])

  const reset = () => {
    setMinutesText('')
    setError(null)
  }

  useEffect(() => {
    if (!open) return undefined
    reset()
    previouslyFocused.current = document.activeElement
    const node = headingRef.current
    if (node) node.focus()
    return () => {
      if (previouslyFocused.current && previouslyFocused.current.focus) {
        previouslyFocused.current.focus()
      }
    }
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  if (!open) return null

  const adjust = (delta) => {
    const base = Number(minutesText) || 0
    const next = Math.max(0, base + delta)
    setMinutesText(next === 0 ? '' : String(next))
    setError(null)
  }

  const onPreview = () => {
    const raw = minutesText.trim()
    if (raw === '') {
      setError('Enter how many minutes late you expect to be (0 is allowed).')
      return
    }
    const value = Number(raw)
    if (!Number.isInteger(value) || value < 0) {
      setError('Delay must be whole minutes and cannot be negative.')
      return
    }
    setError(null)
    const node = previewRef.current
    if (node) node.focus()
  }

  const confirm = () => {
    if (!preview || totalDelay === null) return
    if (onConfirm(preview, totalDelay)) {
      onClose()
    }
  }

  const infeasible = preview !== null && !preview.feasible
  const entered = preview !== null
  const additional = confirmedDelay != null
  const currentDeparture = preview?.originalTimeline?.departureTime

  return createPortal(
    <div
      className="modal-scrim delay-scrim"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        ref={previewRef}
        className="modal-card delay-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delay-title"
        tabIndex={-1}
      >
        <header className="delay-header">
          <span className="delay-header-icon" aria-hidden="true">
            <Timer size={20} />
          </span>
          <div>
            <h2 id="delay-title" ref={headingRef} className="text-h2" tabIndex={-1}>
              I&apos;m Running Late
            </h2>
            <p className="text-secondary">
              {additional
                ? `A ${confirmedDelay}-minute delay is already applied. Enter your ADDITIONAL delay below.`
                : `Current recommended departure: ${currentDeparture ?? '—'}`}
            </p>
          </div>
        </header>

        <p className="text-secondary delay-disclaimer">
          <Info size={14} aria-hidden="true" /> This is a planning simulation using your own
          estimates — it does not track your location or live traffic. Never rush or travel
          unsafely; essential activities and entry steps are always protected.
        </p>

        {!entered ? (
          <div className="delay-entry">
            <label htmlFor="delay-minutes" className="field-label">
              {additional ? 'Additional delay (minutes)' : 'Total delay (minutes)'}
            </label>
            <div className="delay-input-row">
              <button
                type="button"
                className="stepper-btn"
                aria-label="Decrease delay"
                onClick={() => adjust(-5)}
              >
                <Minus size={18} aria-hidden="true" />
              </button>
              <input
                id="delay-minutes"
                className="input delay-input text-numerics"
                type="text"
                inputMode="numeric"
                value={minutesText}
                onChange={(event) => {
                  const raw = event.target.value.replace(/[^\d]/g, '').slice(0, 4)
                  setMinutesText(raw)
                  setError(null)
                }}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'delay-error' : 'delay-input-helper'}
              />
              <button
                type="button"
                className="stepper-btn"
                aria-label="Increase delay"
                onClick={() => adjust(5)}
              >
                <Plus size={18} aria-hidden="true" />
              </button>
            </div>
            {error ? (
              <p className="field-error-message" id="delay-error" role="alert">
                <AlertTriangle size={14} aria-hidden="true" /> {error}
              </p>
            ) : (
              <p className="field-helper" id="delay-input-helper">
                {additional
                  ? 'Added on top of your confirmed delay. Entering the same total delay again never double-applies.'
                  : 'Your new departure time = original departure + this delay. You can enter 0 to review a zero-delay plan.'}
              </p>
            )}
            <div className="delay-quick" role="group" aria-label="Quick delay amounts">
              {QUICK_ADDS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  className="chip-btn"
                  onClick={() => adjust(mins)}
                >
                  +{mins} min
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-primary delay-preview-btn"
              onClick={onPreview}
            >
              Preview revised plan <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="delay-preview" aria-live="polite">
            <div className="delay-summary">
              <p className="text-meta">Revised departure</p>
              <p className="delay-departure text-numerics">{preview.revisedDeparture}</p>
              <p className="text-secondary">
                {preview.delayMinutes === 0
                  ? 'Zero delay — the original plan, unchanged.'
                  : `Total delay: ${preview.delayMinutes} minutes${
                      additional ? ` (${confirmedDelay} confirmed + ${preview.delayMinutes - confirmedDelay} new)` : ''
                    }`}
              </p>
            </div>

            {infeasible ? (
              <div className="banner banner-danger" role="alert">
                <span className="banner-icon" aria-hidden="true">
                  <AlertTriangle size={18} />
                </span>
                <div>
                  <p className="banner-title">You may miss entry</p>
                  {preview.warnings
                    .filter((w) => w.type === 'infeasible')
                    .map((w) => (
                      <p key={w.message}>{w.message}</p>
                    ))}
                </div>
              </div>
            ) : preview.arrivalTargetMet ? (
              <div className="banner banner-success">
                <span className="banner-icon" aria-hidden="true">
                  <Check size={18} />
                </span>
                <div>
                  <p className="banner-title">On track</p>
                  <p>
                    {preview.recoveredMinutes > 0
                      ? `${preview.recoveredMinutes} minutes recovered — you would still be settled inside by ${preview.revisedTimeline.settledTime}, meeting your original target.`
                      : `No adjustments needed — settled inside by ${preview.revisedTimeline.settledTime}.`}
                  </p>
                </div>
              </div>
            ) : (
              <div className="banner banner-warning">
                <span className="banner-icon" aria-hidden="true">
                  <Clock size={18} />
                </span>
                <div>
                  <p className="banner-title">Target missed, but before showtime</p>
                  <p>
                    You would be settled inside at {preview.revisedTimeline.settledTime} — after
                    your original target, though still before the concert starts.
                  </p>
                </div>
              </div>
            )}

            <section aria-label="Activity changes" className="delay-changes">
              <p className="field-label">What changes</p>
              <ul className="delay-diff-list">
                {preview.adjustments.map((row) => (
                  <li key={row.itemId} className={`delay-diff-row ${row.action}`}>
                    <div className="delay-diff-head">
                      <span className="delay-diff-name">{row.name}</span>
                      <span
                        className={`badge ${
                          row.action === 'skipped'
                            ? 'badge-danger'
                            : row.action === 'shortened'
                              ? 'badge-warning'
                              : 'badge-muted'
                        }`}
                      >
                        {row.action === 'skipped'
                          ? 'Skipped'
                          : row.action === 'shortened'
                            ? 'Shortened'
                            : 'Unchanged'}
                      </span>
                    </div>
                    <p className="delay-diff-times text-numerics">
                      {row.action === 'skipped'
                        ? `was ${row.from} · ${row.fromDuration} min`
                        : `${row.from} → ${row.to}${row.fromDuration !== row.toDuration ? ` · ${row.fromDuration} → ${row.toDuration} min` : ''}`}
                    </p>
                    <p className="delay-diff-reason">{row.reason}</p>
                  </li>
                ))}
              </ul>
              <details className="delay-details">
                <summary>
                  <ChevronDown size={14} aria-hidden="true" /> Show the five entry stages
                </summary>
                <ul className="delay-stages text-numerics">
                  <li>Join queue: {preview.revisedTimeline.queueJoinTime}</li>
                  <li>Admission: {preview.revisedTimeline.admissionTime}</li>
                  <li>Settled inside: {preview.revisedTimeline.settledTime}</li>
                  <li>Concert start: {preview.revisedTimeline.concertStartTime} (fixed)</li>
                </ul>
              </details>
            </section>

            <div className="delay-actions">
              <button type="button" className="btn btn-secondary" onClick={() => { reset(); }}>
                Back
              </button>
              <button
                type="button"
                className={`btn ${infeasible ? 'btn-danger' : 'btn-primary'}`}
                onClick={confirm}
              >
                <Check size={18} aria-hidden="true" />
                {infeasible ? 'Confirm best-possible plan' : 'Confirm revised plan'}
              </button>
            </div>
            {infeasible ? (
              <p className="field-helper">
                Confirming saves this best-possible plan; “Back” lets you try a different delay.
                Your saved plan is unchanged until you confirm.
              </p>
            ) : (
              <p className="field-helper">
                Nothing changes until you confirm. Back returns to the delay input.
              </p>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
