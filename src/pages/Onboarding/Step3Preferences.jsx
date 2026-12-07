import { SelectionCard, NumberField, Field, Banner } from '../../components/FormControls.jsx'
import { Zap, Coffee, Clock, SlidersHorizontal, ShieldQuestion } from 'lucide-react'
import { ARRIVAL_TARGETS } from '../../logic/validation.js'

const ARRIVAL_OPTIONS = [
  {
    value: 'firstIn',
    icon: Zap,
    title: 'Be first in',
    description: 'Join the queue to be admitted right as gates open — best spot, longest wait.',
  },
  {
    value: 'relaxed',
    icon: Coffee,
    title: 'Relaxed',
    description: 'Settled inside 15 minutes before showtime — calm and safe. Recommended.',
  },
  {
    value: 'atStart',
    icon: Clock,
    title: 'Just in time',
    description: 'Settled inside right as the show begins — maximum prep time at home.',
  },
  {
    value: 'custom',
    icon: SlidersHorizontal,
    title: 'My own target',
    description: 'Choose exactly how many minutes before showtime you want to be settled.',
  },
]

export function validateStep3(draft) {
  const { timelinePrefs } = draft
  const errors = {}
  if (!ARRIVAL_TARGETS.includes(timelinePrefs.arrivalTarget)) {
    errors.arrivalTarget = 'Choose an arrival preference.'
  }
  if (timelinePrefs.arrivalTarget === 'custom') {
    const v = timelinePrefs.customSettledMinutesBeforeStart
    if (v === '' || v === null || v === undefined) {
      errors.customSettledMinutesBeforeStart = 'Enter how many minutes before showtime you want to be settled.'
    } else if (typeof v !== 'number' || Number.isNaN(v)) {
      errors.customSettledMinutesBeforeStart = 'Minutes must be a number.'
    } else if (v < 0) {
      errors.customSettledMinutesBeforeStart = 'Minutes before showtime cannot be negative.'
    } else if (!Number.isInteger(v)) {
      errors.customSettledMinutesBeforeStart = 'Use whole minutes.'
    }
  }
  return { valid: Object.keys(errors).length === 0, errors }
}

export default function Step3Preferences({ draft, setDraft, showErrors }) {
  const { valid, errors } = validateStep3(draft)
  const errorFor = (key) => (showErrors && !valid ? errors[key] : null)
  const setPrefs = (patch) => setDraft({ ...draft, timelinePrefs: { ...draft.timelinePrefs, ...patch } })

  return (
    <div className="wizard-body">
      <p className="text-secondary wizard-intro">
        When do you want to be settled inside the venue? Your whole timeline works backwards from
        this choice.
      </p>
      <Field label="Arrival preference" error={errorFor('arrivalTarget')}>
        <div className="selection-grid">
          {ARRIVAL_OPTIONS.map(({ value, icon, title, description }) => (
            <SelectionCard
              key={value}
              name="Arrival preference"
              icon={icon}
              title={title}
              description={description}
              selected={draft.timelinePrefs.arrivalTarget === value}
              onSelect={() => setPrefs({ arrivalTarget: value })}
            />
          ))}
        </div>
      </Field>

      {draft.timelinePrefs.arrivalTarget === 'custom' ? (
        <NumberField
          label="Minutes before showtime to be settled"
          value={draft.timelinePrefs.customSettledMinutesBeforeStart}
          onChange={(v) => setPrefs({ customSettledMinutesBeforeStart: v })}
          min={0}
          step={5}
          suffix="min"
          error={errorFor('customSettledMinutesBeforeStart')}
          helper="For example: 30 means settled inside half an hour before the show."
        />
      ) : null}

      <Field label="Would you queue before gates open?">
        <div className="selection-grid">
          <SelectionCard
            name="Early queue"
            icon={ShieldQuestion}
            title="Ask me later"
            description="Default — Encorely plans conservatively without pre-gate queuing."
            selected={draft.timelinePrefs.earlyQueue === 'ask'}
            onSelect={() => setPrefs({ earlyQueue: 'ask' })}
          />
          <SelectionCard
            name="Early queue"
            icon={Zap}
            title="Yes, I'll queue early"
            description="I'm OK queuing before gates open (if the organizer allows it)."
            selected={draft.timelinePrefs.earlyQueue === 'yes'}
            onSelect={() => setPrefs({ earlyQueue: 'yes' })}
          />
          <SelectionCard
            name="Early queue"
            icon={Coffee}
            title="No thanks"
            description="I'll join the queue only once gates are open."
            selected={draft.timelinePrefs.earlyQueue === 'no'}
            onSelect={() => setPrefs({ earlyQueue: 'no' })}
          />
        </div>
      </Field>
      <Banner tone="info" icon={ShieldQuestion}>
        <p>
          Early queuing depends on official organizer permission — some venues don't allow queues
          before gates open. Encorely reminds you to verify their rules before concert day.
        </p>
      </Banner>
    </div>
  )
}
