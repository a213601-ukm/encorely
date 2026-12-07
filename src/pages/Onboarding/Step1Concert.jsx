import { isValidDate } from '../../logic/time.js'
import { isDraftDatePast } from '../../logic/planState.js'
import { TextField, Banner } from '../../components/FormControls.jsx'
import { CalendarDays, Info } from 'lucide-react'

function dateError(value) {
  if (!value || String(value).trim() === '') return 'Concert date is required.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'Enter the date as YYYY-MM-DD.'
  if (!isValidDate(value)) return 'That is not a real calendar date (check the day and month).'
  return null
}

function requiredError(value, label) {
  if (!value || String(value).trim() === '') return `${label} is required.`
  return null
}

export function validateStep1(draft) {
  const { concert } = draft
  const errors = {
    artist: requiredError(concert.artist, 'Artist name'),
    concertName: requiredError(concert.concertName, 'Concert name'),
    date: dateError(concert.date),
    venue: requiredError(concert.venue, 'Venue name'),
    city: requiredError(concert.city, 'City'),
  }
  const valid = Object.values(errors).every((e) => e === null)
  return { valid, errors }
}

export default function Step1Concert({ draft, setDraft, showErrors }) {
  const { valid, errors } = validateStep1(draft)
  const errorFor = (key) => (showErrors && !valid ? errors[key] : null)
  const setConcert = (key) => (value) =>
    setDraft({ ...draft, concert: { ...draft.concert, [key]: value } })

  const past = !errors.date && isDraftDatePast(draft)

  return (
    <div className="wizard-body">
      <p className="text-secondary wizard-intro">
        Start with the basics — who are you going to see, and where?
      </p>
      <div className="field-grid">
        <TextField
          label="Artist name"
          value={draft.concert.artist}
          onChange={setConcert('artist')}
          error={errorFor('artist')}
          autoComplete="off"
        />
        <TextField
          label="Concert name"
          value={draft.concert.concertName}
          onChange={setConcert('concertName')}
          error={errorFor('concertName')}
          helper="The tour or show name, e.g. “Aurora Nights World Tour”."
          autoComplete="off"
        />
        <TextField
          label="Concert date"
          value={draft.concert.date}
          onChange={setConcert('date')}
          error={errorFor('date')}
          helper="YYYY-MM-DD — must be a real calendar date."
          placeholder="2026-12-31"
          inputMode="numeric"
          autoComplete="off"
        />
        <TextField
          label="Venue name"
          value={draft.concert.venue}
          onChange={setConcert('venue')}
          error={errorFor('venue')}
          autoComplete="off"
        />
        <TextField
          label="City"
          value={draft.concert.city}
          onChange={setConcert('city')}
          error={errorFor('city')}
          autoComplete="off"
        />
      </div>
      {past ? (
        <Banner tone="warning" icon={CalendarDays} title="This concert date has passed.">
          <p>
            That's fine — Encorely lets you plan or revisit past concerts. Nothing is blocked; you
            can continue. Your timeline will show a small reference note.
          </p>
        </Banner>
      ) : null}
    </div>
  )
}
