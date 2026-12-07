import { Lock, Minus, Plus, Star } from 'lucide-react'

const STAGE_ICONS = {
  travel: 'travel',
  arrival: 'arrival',
  queue: 'queue',
  admission: 'admission',
  settled: 'settled',
  start: 'start',
}

const KIND_LABELS = {
  travel: 'Travel',
  arrival: 'Stage 1 · Arrival',
  gateOpen: 'Official event time',
  queue: 'Stage 2 · Entry queue',
  admission: 'Stage 3 · Admission (estimated)',
  settle: 'Stage 4 · Settling in',
  concertStart: 'Stage 5 · Concert',
}

/**
 * TimelineItem — one chronological entry on the Smart Timeline page
 * (DESIGN_GUIDE §6.4). Fixed anchors (gate opening, showtime — the
 * organizer-provided times) render with a lock badge and are never editable;
 * estimated stages such as admission are labelled as estimates. Movable
 * ACTIVITY items expose an inline duration stepper (validated against the
 * activity's minimum duration). Essential vs optional is always labelled —
 * never colour alone.
 */
export default function TimelineItem({ item, onDurationChange }) {
  const isActivity = item.kind === 'activity'
  const fixed = item.fixed === true
  const essential = isActivity ? item.priority === 'essential' : item.essential === true
  const canEditDuration =
    isActivity && !fixed && typeof onDurationChange === 'function'

  return (
    <li className={`timeline-item ${fixed ? 'timeline-item-fixed' : ''} ${item.skipped ? 'timeline-item-skipped' : ''}`}>
      <span className="timeline-dot" aria-hidden="true" data-stage={item.stage ?? ''} />
      <article className="card timeline-card">
        <div className="timeline-card-head">
          <p className="text-meta">
            {item.kind !== 'activity' ? KIND_LABELS[item.kind] ?? 'Schedule' : null}
            {isActivity ? locationLabel(item.location) : null}
          </p>
          <div className="timeline-badges">
            {fixed ? (
              <span className="badge badge-muted">
                <Lock size={12} aria-hidden="true" /> Fixed — organizer time
              </span>
            ) : null}
            {isActivity && essential ? (
              <span className="badge badge-lavender">Essential</span>
            ) : null}
            {isActivity && !essential ? (
              <span className="badge badge-muted">Optional</span>
            ) : null}
            {isActivity && item.preferred ? (
              <span className="badge badge-accent">
                <Star size={12} aria-hidden="true" /> Preferred
              </span>
            ) : null}
            {item.skipped ? <span className="badge badge-danger">Skipped</span> : null}
          </div>
        </div>
        <h3 className="text-h3 timeline-card-title">{item.label}</h3>
        <div className="timeline-when">
          <span className="timeline-time text-numerics">{formatTimeRange(item)}</span>
          {item.duration > 0 ? (
            <span className="text-secondary">· {item.duration} min</span>
          ) : null}
          {isActivity && item.minDuration != null && !fixed ? (
            <span className="text-secondary">· min {item.minDuration} min</span>
          ) : null}
        </div>
        {canEditDuration && !item.skipped ? (
          <div className="timeline-duration-edit">
            <button
              type="button"
              className="stepper-btn"
              aria-label={`Shorten ${item.label}`}
              onClick={() => onDurationChange(item, Math.max(1, item.duration - 5))}
              disabled={item.duration <= (item.minDuration ?? 1) || item.duration <= 5}
            >
              <Minus size={16} aria-hidden="true" />
            </button>
            <span className="text-secondary">Edit duration</span>
            <button
              type="button"
              className="stepper-btn"
              aria-label={`Extend ${item.label}`}
              onClick={() => onDurationChange(item, item.duration + 5)}
            >
              <Plus size={16} aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </article>
    </li>
  )
}

function locationLabel(location) {
  switch (location) {
    case 'home':
      return 'At home'
    case 'nearVenue':
      return 'Near venue'
    case 'insideVenue':
      return 'Inside venue'
    default:
      return null
  }
}

function formatTimeRange(item) {
  const start = formatClockLabel(item.start)
  if (!item.duration) return start
  return `${start} – ${formatClockLabel(item.start + item.duration)}`
}

function formatClockLabel(minutes) {
  if (typeof minutes !== 'number' || !Number.isInteger(minutes)) return '—'
  const clock = ((minutes % 1440) + 1440) % 1440
  const label = `${String(Math.floor(clock / 60)).padStart(2, '0')}:${String(clock % 60).padStart(2, '0')}`
  const offset = Math.floor(minutes / 1440)
  if (offset === 0) return label
  if (offset === 1) return `${label} (next day)`
  if (offset === -1) return `${label} (previous day)`
  return `${label} (+${offset} days)`
}

export { STAGE_ICONS }
