import { Fragment } from 'react'
import {
  Shirt,
  BatteryCharging,
  UtensilsCrossed,
  ShoppingBag,
  Moon,
  Users,
  Camera,
  Heart,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  Star,
} from 'lucide-react'
import { NumberField, TextField, SegmentedControl, SelectionCard, Field } from '../../components/FormControls.jsx'
import { buildActivity, newActivityId } from '../../logic/planState.js'
import { ACTIVITY_CATEGORIES, ACTIVITY_LOCATIONS } from '../../logic/validation.js'

const SUGGESTED = [
  {
    icon: Shirt,
    category: 'prep',
    name: 'Outfit preparation',
    location: 'home',
    duration: 30,
    reason: 'Get concert-ready at home.',
  },
  {
    icon: BatteryCharging,
    category: 'charging',
    name: 'Charge phone and powerbank',
    location: 'home',
    duration: 20,
    reason: 'Batteries full before you leave.',
  },
  {
    icon: UtensilsCrossed,
    name: 'Pre-concert meal',
    category: 'meal',
    location: 'nearVenue',
    duration: 45,
    reason: 'Eat near the venue with friends.',
  },
  {
    icon: ShoppingBag,
    category: 'merch',
    name: 'Merchandise shopping',
    location: 'nearVenue',
    duration: 30,
    reason: 'Beat the merch queue before entry.',
  },
  {
    icon: Moon,
    category: 'prayer',
    name: 'Prayer',
    location: 'nearVenue',
    duration: 15,
    reason: 'Stop for prayer before entry.',
  },
  {
    icon: Users,
    category: 'meetup',
    name: 'Meet friends',
    location: 'nearVenue',
    duration: 20,
    reason: 'Find your group near the venue.',
  },
  {
    icon: Camera,
    category: 'custom',
    name: 'Photo session',
    location: 'nearVenue',
    duration: 15,
    reason: 'OOTD shots outside the venue.',
  },
  {
    icon: Heart,
    category: 'custom',
    name: 'Fan project',
    location: 'nearVenue',
    duration: 20,
    reason: 'Banners, cuphat, fan support.',
  },
]

const LOCATION_LABELS = {
  home: 'At home (before leaving)',
  nearVenue: 'Near the venue (before entry)',
  insideVenue: 'Inside the venue (after settling in)',
}

export function validateStep5(draft) {
  const errors = {}
  const problems = []
  draft.activities.forEach((activity, index) => {
    const label = activity.name?.trim() ? `“${activity.name.trim()}”` : `Activity ${index + 1}`
    if (!activity.name || activity.name.trim() === '') {
      problems.push(`${label}: name is required.`)
    }
    if (!ACTIVITY_LOCATIONS.includes(activity.location)) {
      problems.push(`${label}: choose where it happens.`)
    }
    if (
      typeof activity.durationMinutes !== 'number' ||
      Number.isNaN(activity.durationMinutes) ||
      !Number.isInteger(activity.durationMinutes) ||
      activity.durationMinutes <= 0
    ) {
      problems.push(`${label}: duration must be whole minutes greater than zero.`)
    }
    if (
      activity.minDurationMinutes !== null &&
      activity.minDurationMinutes > activity.durationMinutes
    ) {
      problems.push(`${label}: minimum duration cannot exceed its duration.`)
    }
  })
  if (problems.length > 0) errors.activities = problems
  return { valid: Object.keys(errors).length === 0, errors }
}

export default function Step5Activities({ draft, setDraft, showErrors }) {
  const { valid, errors } = validateStep5(draft)
  const setActivities = (next) => setDraft({ ...draft, activities: next })

  const addSuggested = (preset) => {
    setActivities([
      ...draft.activities,
      buildActivity({
        id: newActivityId(),
        name: preset.name,
        category: preset.category,
        location: preset.location,
        durationMinutes: preset.duration,
        priority: 'optional',
        canShorten: true,
        canSkip: true,
        preferred: false,
      }),
    ])
  }

  const addCustom = () => {
    setActivities([
      ...draft.activities,
      buildActivity({
        id: newActivityId(),
        name: '',
        category: 'custom',
        location: 'nearVenue',
        durationMinutes: 30,
        priority: 'optional',
        canShorten: true,
        canSkip: true,
        preferred: false,
      }),
    ])
  }

  const update = (id, patch) =>
    setActivities(draft.activities.map((a) => (a.id === id ? rebuild(a, patch) : a)))

  const remove = (id) => setActivities(draft.activities.filter((a) => a.id !== id))

  const addedNames = new Set(draft.activities.map((a) => a.name.trim().toLowerCase()))
  const suggestions = SUGGESTED.filter((s) => !addedNames.has(s.name.toLowerCase()))

  return (
    <div className="wizard-body">
      <p className="text-secondary wizard-intro">
        Add everything you want to do on concert day. Mark must-dos as essential — Encorely will
        protect them when re-planning. You can skip this step entirely.
      </p>

      {showErrors && !valid ? (
        <div className="field-error-message" role="alert" style={{ marginBottom: 'var(--space-4)' }}>
          {errors.activities.map((problem) => (
            <p key={problem}>{problem}</p>
          ))}
        </div>
      ) : null}

      <section aria-label="Your activities" className="activity-list">
        {draft.activities.length === 0 ? (
          <p className="text-secondary wizard-empty">No activities yet — add one below.</p>
        ) : (
          draft.activities.map((activity) => (
            <ActivityEditor key={activity.id} activity={activity} update={update} remove={remove} />
          ))
        )}
      </section>

      {suggestions.length > 0 ? (
        <section aria-label="Suggested activities">
          <p className="field-label" style={{ margin: 'var(--space-5) 0 var(--space-3)' }}>
            Add a suggested activity
          </p>
          <div className="suggestion-chips">
            {suggestions.map((preset) => (
              <button
                key={preset.name}
                type="button"
                className="chip-btn"
                onClick={() => addSuggested(preset)}
              >
                <preset.icon size={16} aria-hidden="true" />
                {preset.name}
                <Plus size={14} aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <button type="button" className="btn btn-secondary add-custom-btn" onClick={addCustom}>
        <Plus size={18} aria-hidden="true" /> Add a custom activity
      </button>
    </div>
  )
}

/**
 * Apply a patch to an activity while enforcing the schema invariants:
 * essential activities get no shorten/skip flags; min duration stays ≤ duration.
 */
function rebuild(activity, patch) {
  const next = { ...activity, ...patch }
  if (next.priority === 'essential') {
    next.canShorten = false
    next.canSkip = false
    next.preferred = false
    next.minDurationMinutes = null
  } else if (typeof next.minDurationMinutes === 'number' && next.minDurationMinutes > next.durationMinutes) {
    next.minDurationMinutes = next.durationMinutes
  }
  return next
}

function ActivityEditor({ activity, update, remove }) {
  const label = activity.name?.trim() ? activity.name.trim() : 'New activity'
  return (
    <article className="card activity-card">
      <div className="activity-head">
        <h3 className="text-h3">{label}</h3>
        <div className="activity-head-actions">
          <button
            type="button"
            className="btn btn-danger btn-icon"
            aria-label={`Remove ${label}`}
            onClick={() => remove(activity.id)}
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="activity-grid">
        <TextField
          label="Activity name"
          value={activity.name}
          onChange={(v) => update(activity.id, { name: v })}
          autoComplete="off"
        />
        <NumberField
          label="Duration"
          value={activity.durationMinutes}
          onChange={(v) => update(activity.id, { durationMinutes: v })}
          min={5}
          step={5}
          suffix="min"
        />
        <Field label="Where does it happen?">
          <select
            className="input"
            value={activity.location}
            onChange={(event) => update(activity.id, { location: event.target.value })}
          >
            {ACTIVITY_LOCATIONS.map((loc) => (
              <option key={loc} value={loc}>
                {LOCATION_LABELS[loc]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Must-do or nice-to-have?">
          <SegmentedControl
            name="Activity priority"
            label={`${label} priority`}
            value={activity.priority}
            onChange={(v) => update(activity.id, { priority: v })}
            options={[
              { value: 'essential', label: 'Must-do' },
              { value: 'optional', label: 'Nice-to-have' },
            ]}
          />
        </Field>
      </div>
      {activity.priority === 'optional' ? (
        <Fragment>
          <div className="activity-flags">
            <button
              type="button"
              className={`chip-btn ${activity.canShorten ? 'chip-on' : ''}`}
              aria-pressed={activity.canShorten}
              onClick={() => update(activity.id, { canShorten: !activity.canShorten })}
            >
              {activity.canShorten ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronUp size={14} aria-hidden="true" />}
              Can shorten
            </button>
            <button
              type="button"
              className={`chip-btn ${activity.canSkip ? 'chip-on' : ''}`}
              aria-pressed={activity.canSkip}
              onClick={() => update(activity.id, { canSkip: !activity.canSkip })}
            >
              Can skip
            </button>
            <button
              type="button"
              className={`chip-btn ${activity.preferred ? 'chip-star' : ''}`}
              aria-pressed={activity.preferred}
              onClick={() => update(activity.id, { preferred: !activity.preferred })}
            >
              <Star size={14} aria-hidden="true" /> Preferred
            </button>
          </div>
          {activity.canShorten ? (
            <NumberField
              label="Minimum duration if shortened"
              value={activity.minDurationMinutes ?? 0}
              onChange={(v) => update(activity.id, { minDurationMinutes: v })}
              min={0}
              max={activity.durationMinutes}
              step={5}
              suffix="min"
              helper="Never shortened below this, even when running late."
            />
          ) : null}
        </Fragment>
      ) : (
        <p className="field-helper">
          Must-do activities are never shortened, skipped, or starred — Encorely protects them.
        </p>
      )}
    </article>
  )
}
