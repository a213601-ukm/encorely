import { parseTime } from '../../logic/time.js'
import { SelectionCard, SegmentedControl, TimeField, Banner, Field } from '../../components/FormControls.jsx'
import { NumberField } from '../../components/FormControls.jsx'
import { Building2, Trees, Moon, Armchair } from 'lucide-react'

function timeError(value, label) {
  if (!value || String(value).trim() === '') return `${label} is required.`
  if (!/^\d{2}:\d{2}$/.test(value)) return 'Use HH:MM, e.g. 18:30.'
  if (parseTime(value) === null) return 'Enter a valid time between 00:00 and 23:59.'
  return null
}

function addDays(dateKey, days) {
  const [y, m, d] = dateKey.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function formatDateNice(dateKey) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey
  const [y, m, d] = dateKey.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-MY', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

/**
 * Step 2 timing interpretation (shared documented rule, schedule.js):
 *   - start clock-time >= gate clock-time → same-evening show.
 *   - start clock-time < gate clock-time and start < 06:00 → overnight show
 *     (concert is on the calendar day AFTER the concert date); the wizard
 *     shows the interpreted date and REQUIRES explicit confirmation.
 *   - any other start < gate → invalid same-evening inversion, rejected.
 */
export function readTimings(concert) {
  const gate = parseTime(concert.gateOpenTime)
  const start = parseTime(concert.startTime)
  if (gate === null || start === null) {
    return { kind: 'incomplete' }
  }
  if (start >= gate) {
    return { kind: 'evening', gateMinutes: gate, startMinutes: start }
  }
  if (start < 360) {
    return {
      kind: 'overnight',
      gateMinutes: gate,
      startMinutes: start,
      startOnDate: addDays(concert.date, 1),
    }
  }
  return { kind: 'inverted', gateMinutes: gate, startMinutes: start }
}

export function validateStep2(draft) {
  const { concert, overnightConfirmed } = draft
  const errors = {
    gateOpenTime: timeError(concert.gateOpenTime, 'Gate opening time'),
    startTime: timeError(concert.startTime, 'Concert start time'),
  }
  const reading = readTimings(concert)
  if (reading.kind === 'inverted') {
    errors.startTime =
      "The show can't start before gates open. For an overnight show, set a start time before 06:00 — otherwise check your times."
  }
  if (reading.kind === 'incomplete' && !errors.gateOpenTime && !errors.startTime) {
    // both parsed fine but something odd — treat as inversion guard
    errors.startTime = 'Enter valid gate opening and start times.'
  }
  const needsConfirmation = reading.kind === 'overnight' && !overnightConfirmed
  const valid = Object.values(errors).every((e) => e === null) && !needsConfirmation
  return { valid, errors, reading, needsConfirmation }
}

export default function Step2Timings({ draft, setDraft, showErrors }) {
  const { valid, errors, reading, needsConfirmation } = validateStep2(draft)
  const errorFor = (key) => (showErrors && !valid ? errors[key] : null)
  const setConcert = (key) => (value) => {
    // Any timing edit invalidates a previous overnight confirmation.
    setDraft({ ...draft, concert: { ...draft.concert, [key]: value }, overnightConfirmed: false })
  }

  const overnightStartLabel =
    reading.kind === 'overnight' ? formatDateNice(reading.startOnDate) : null

  return (
    <div className="wizard-body">
      <p className="text-secondary wizard-intro">
        When do gates open and when does the show start? These times are fixed anchors — Encorely
        never moves them.
      </p>
      <div className="field-grid two">
        <TimeField
          label="Gate opening time"
          value={draft.concert.gateOpenTime}
          onChange={setConcert('gateOpenTime')}
          error={errorFor('gateOpenTime')}
          helper="When doors open, e.g. 18:30."
        />
        <TimeField
          label="Concert start time (showtime)"
          value={draft.concert.startTime}
          onChange={setConcert('startTime')}
          error={errorFor('startTime')}
          helper="When the music starts, e.g. 20:30."
        />
      </div>

      <Field label="Where is the venue?">
        <div className="selection-grid two">
          <SelectionCard
            name="Venue type"
            icon={Building2}
            title="Indoor"
            description="Air-conditioned arena or hall."
            selected={draft.concert.indoor === true}
            onSelect={() => setDraft({ ...draft, concert: { ...draft.concert, indoor: true } })}
          />
          <SelectionCard
            name="Venue type"
            icon={Trees}
            title="Outdoor"
            description="Open-air stadium or field."
            selected={draft.concert.indoor === false}
            onSelect={() => setDraft({ ...draft, concert: { ...draft.concert, indoor: false } })}
          />
        </div>
      </Field>

      <Field label="What kind of ticket do you have?">
        <div className="selection-grid two">
          <SelectionCard
            name="Ticket type"
            icon={Armchair}
            title="Seated"
            description="Assigned seat inside the venue."
            selected={draft.concert.ticketType === 'seated'}
            onSelect={() =>
              setDraft({ ...draft, concert: { ...draft.concert, ticketType: 'seated' } })
            }
          />
          <SelectionCard
            name="Ticket type"
            icon={Trees}
            title="Standing"
            description="Standing zone / pit — you pick your spot."
            selected={draft.concert.ticketType === 'standing'}
            onSelect={() =>
              setDraft({ ...draft, concert: { ...draft.concert, ticketType: 'standing' } })
            }
          />
        </div>
      </Field>

      {showErrors && reading.kind === 'inverted' ? (
        <Banner tone="danger" icon={Armchair} title="These timings don't work.">
          <p>
            Gates open at {draft.concert.gateOpenTime} but the show starts at {draft.concert.startTime}.
            The show can't start before gates open. If it's an overnight show, showtime must be
            before 06:00 — otherwise please check your times.
          </p>
        </Banner>
      ) : null}

      {reading.kind === 'overnight' ? (
        <Banner tone="warning" icon={Moon} title="This looks like an overnight show.">
          <p>
            Gates open at {draft.concert.gateOpenTime} and showtime is {draft.concert.startTime},
            so Encorely reads the concert as starting on{' '}
            <strong>{overnightStartLabel}</strong> (the day after your concert date). If that's
            wrong, edit the times above — Encorely never silently reinterprets overnight timings.
          </p>
          <div className="banner-action">
            <button
              type="button"
              className={`btn ${draft.overnightConfirmed ? 'btn-secondary' : 'btn-primary'}`}
              onClick={() => setDraft({ ...draft, overnightConfirmed: !draft.overnightConfirmed })}
              aria-live="polite"
            >
              {draft.overnightConfirmed
                ? '✓ Confirmed — showtime is on the next day'
                : 'Yes, the show is on the next day'}
            </button>
          </div>
          {showErrors && needsConfirmation ? (
            <p className="field-error-message" role="alert">
              Please confirm the interpreted date before continuing.
            </p>
          ) : null}
        </Banner>
      ) : null}
    </div>
  )
}
