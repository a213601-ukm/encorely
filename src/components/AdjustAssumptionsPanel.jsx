import { useState } from 'react'
import { RotateCcw, Check, SlidersHorizontal, Timer } from 'lucide-react'
import { NumberField, Field, SegmentedControl, Banner } from './FormControls.jsx'

const DEFAULTS = {
  entryQueueMinutes: 30,
  settleMinutes: 15,
  travelBuffer: 15,
  earlyQueue: 'ask',
}

/**
 * AdjustAssumptionsPanel (spec §2.3, TASKS M3.5): edits the advanced
 * scheduling inputs kept out of the wizard — entry queue duration, settling
 * buffer, travel minutes + buffer, and the early-queue resolution.
 * Edits are LOCAL until the user clicks Apply (confirm-then-recompute);
 * applying re-derives the whole timeline through updatePlan, and a change
 * here invalidates a confirmed Running Late baseline (scheduling input
 * changed), which the panel states explicitly.
 */
export default function AdjustAssumptionsPanel({ plan, onApply }) {
  const prefs = plan.timelinePrefs
  const transport = plan.transport

  const [entryQueueMinutes, setEntryQueueMinutes] = useState(prefs.entryQueueMinutes ?? 30)
  const [settleMinutes, setSettleMinutes] = useState(prefs.settleMinutes ?? 15)
  const [travelMinutes, setTravelMinutes] = useState(transport.travelMinutes)
  const [bufferMinutes, setBufferMinutes] = useState(transport.bufferMinutes ?? 0)
  const earlyQueueValue = prefs.earlyQueue === 'ask' ? 'ask' : prefs.earlyQueue
  const [earlyQueue, setEarlyQueue] = useState(earlyQueueValue)
  const [error, setError] = useState(null)

  const dirty =
    entryQueueMinutes !== (prefs.entryQueueMinutes ?? 30) ||
    settleMinutes !== (prefs.settleMinutes ?? 15) ||
    travelMinutes !== transport.travelMinutes ||
    bufferMinutes !== (transport.bufferMinutes ?? 0) ||
    earlyQueue !== earlyQueueValue

  const hasConfirmedDelay = plan.late?.delayMinutes != null

  const apply = () => {
    if (travelMinutes === '' || travelMinutes < 1) {
      setError('Travel duration must be at least 1 minute.')
      return
    }
    if (entryQueueMinutes === '' || entryQueueMinutes < 0) {
      setError('Entry queue duration cannot be negative.')
      return
    }
    if (settleMinutes === '' || settleMinutes < 0) {
      setError('Settling buffer cannot be negative.')
      return
    }
    if (bufferMinutes === '' || bufferMinutes < 0) {
      setError('Travel buffer cannot be negative.')
      return
    }
    setError(null)
    onApply({ entryQueueMinutes, settleMinutes, travelMinutes, bufferMinutes, earlyQueue })
  }

  const reset = () => {
    setEntryQueueMinutes(DEFAULTS.entryQueueMinutes)
    setSettleMinutes(DEFAULTS.settleMinutes)
    setTravelMinutes(transport.travelMinutes)
    setBufferMinutes(DEFAULTS.travelBuffer)
    setEarlyQueue('ask')
    setError(null)
  }

  return (
    <section className="card adjust-panel" aria-labelledby="adjust-title">
      <h2 id="adjust-title" className="text-h3">
        <SlidersHorizontal size={16} aria-hidden="true" /> Adjust assumptions
      </h2>
      <p className="text-secondary">
        These fine-tune how Encorely schedules your day. Changes apply only after you confirm —
        the timeline then recalculates, and fixed event times never move.
      </p>

      <div className="field-grid two">
        <NumberField
          label="Entry queue duration"
          value={entryQueueMinutes}
          onChange={setEntryQueueMinutes}
          min={0}
          step={5}
          suffix="min"
          helper="Time from joining the queue to admission."
        />
        <NumberField
          label="Settling buffer"
          value={settleMinutes}
          onChange={setSettleMinutes}
          min={0}
          step={5}
          suffix="min"
          helper="Admission → settled at your spot."
        />
        <NumberField
          label="Travel duration"
          value={travelMinutes}
          onChange={setTravelMinutes}
          min={1}
          step={5}
          suffix="min"
          helper="Your own estimate — no live traffic."
        />
        <NumberField
          label="Travel buffer"
          value={bufferMinutes}
          onChange={setBufferMinutes}
          min={0}
          step={5}
          suffix="min"
          helper="Safety margin on top of travel time."
        />
        <Field label="Queue before gates open?">
          <SegmentedControl
            name="Early queue"
            label="Queue before gates open"
            value={earlyQueue}
            onChange={setEarlyQueue}
            options={[
              { value: 'ask', label: 'Ask' },
              { value: 'yes', label: 'Yes' },
              { value: 'no', label: 'No' },
            ]}
          />
        </Field>
      </div>

      {error ? (
        <p className="field-error-message" role="alert">
          {error}
        </p>
      ) : null}

      {hasConfirmedDelay && dirty ? (
        <Banner tone="warning" icon={Timer} title="Running Late revision will be cleared">
          <p>
            These inputs define your schedule, so applying changes clears your confirmed
            {` ${plan.late.delayMinutes}-minute `} delay revision — you can re-enter a delay
            afterwards from the dashboard.
          </p>
        </Banner>
      ) : null}

      <div className="adjust-actions">
        <button type="button" className="btn btn-ghost" onClick={reset}>
          <RotateCcw size={16} aria-hidden="true" /> Reset to defaults
        </button>
        <button type="button" className="btn btn-primary" onClick={apply} disabled={!dirty}>
          <Check size={18} aria-hidden="true" /> Apply and recalculate
        </button>
      </div>
    </section>
  )
}
