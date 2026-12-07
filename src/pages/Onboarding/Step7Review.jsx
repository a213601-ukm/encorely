import {
  CalendarDays,
  MapPin,
  Clock,
  Route as RouteIcon,
  ListChecks,
  Wallet,
  Moon,
  AlertTriangle,
  Sparkles,
  Timer,
} from 'lucide-react'
import { formatRm } from '../../logic/budget.js'
import { Banner } from '../../components/FormControls.jsx'
import TicketCard, { SampleBadge } from '../../components/TicketCard.jsx'
import { createPlanFromDraft } from '../../logic/planState.js'
import { generateTimeline } from '../../logic/schedule.js'

const ARRIVAL_LABELS = {
  firstIn: 'Be first in — admitted right as gates open',
  relaxed: 'Relaxed — settled inside 15 minutes before showtime',
  atStart: 'Just in time — settled as the show begins',
  custom: 'Custom — settled N minutes before showtime',
}

const TRANSPORT_LABELS = {
  drive: 'Driving',
  lrt: 'LRT',
  mrt: 'MRT',
  bus: 'Bus',
  grab: 'E-hailing',
  walk: 'Walking',
  other: 'Other',
}

const EARLY_QUEUE_LABELS = {
  ask: 'Ask later (default)',
  yes: 'Yes — will queue before gates open',
  no: 'No — queue only once gates open',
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
 * Step 7 — read-only review with REAL derived numbers (never hardcoded):
 * the plan is built through createPlanFromDraft and run through
 * generateTimeline + calculateBudget exactly as it will be after saving.
 */
export default function Step7Review({ draft, isEditing, goToStep }) {
  const preview = createPlanFromDraft(draft)
  const timeline = generateTimeline(preview)
  const scheduleWarnings = timeline.warnings.filter(
    (w) => w.type !== 'past' || true, // show all warnings (structural, advisory, targetMissed)
  )
  const isOvernight = timeline.assumptions.some((a) => a.includes('after midnight'))

  const concert = preview.concert
  const prefs = preview.timelinePrefs
  const transport = preview.transport

  const arrivalLabel =
    prefs.arrivalTarget === 'custom'
      ? ARRIVAL_LABELS.custom.replace('N', String(prefs.customSettledMinutesBeforeStart))
      : ARRIVAL_LABELS[prefs.arrivalTarget]

  return (
    <div className="wizard-body">
      <p className="text-secondary wizard-intro">
        One last look before Encorely generates your plan. Tap any section to go back and change it.
      </p>

      <TicketCard
        overline={isEditing ? 'Your edited concert night' : 'Your concert night'}
        title={`${concert.artist} · ${concert.concertName}`}
        meta={[
          { icon: CalendarDays, text: formatDateNice(concert.date) },
          {
            icon: MapPin,
            text: `${concert.venue}, ${concert.city} · ${concert.indoor ? 'Indoor' : 'Outdoor'} · ${concert.ticketType === 'seated' ? 'Seated' : 'Standing'}`,
          },
          { icon: Clock, text: `Gates ${concert.gateOpenTime} · Showtime ${concert.startTime}${isOvernight ? ' (next day)' : ''}` },
        ]}
      >
        <div className="review-departure">
          <p className="text-meta">
            <Timer size={12} aria-hidden="true" /> Recommended departure
          </p>
          <p className="text-h1 text-numerics departure-value">{timeline.departureTime}</p>
        </div>
      </TicketCard>

      {isOvernight ? (
        <Banner tone="warning" icon={Moon} title="Overnight show confirmed">
          <p>
            Showtime is read as {concert.startTime} on the day after your concert date. This matches
            your confirmation in step 2.
          </p>
        </Banner>
      ) : null}

      {scheduleWarnings.length > 0 ? (
        <section aria-label="Scheduling notes" className="review-warnings">
          {scheduleWarnings.map((w) => (
            <Banner
              key={w.message}
              tone={w.type === 'structural' ? 'danger' : 'warning'}
              icon={AlertTriangle}
              title={w.type === 'structural' ? 'Schedule may not work as entered' : 'Good to know'}
            >
              <p>{w.message}</p>
            </Banner>
          ))}
        </section>
      ) : null}

      <ReviewSection icon={Clock} title="Timings and preferences" step={2} goToStep={goToStep}>
        <ul className="review-rows">
          <li>
            <span>Arrival preference</span>
            <span>{arrivalLabel}</span>
          </li>
          <li>
            <span>Early queue</span>
            <span>{EARLY_QUEUE_LABELS[prefs.earlyQueue]}</span>
          </li>
        </ul>
      </ReviewSection>

      <ReviewSection icon={RouteIcon} title="Transport" step={4} goToStep={goToStep}>
        <ul className="review-rows">
          <li>
            <span>Method</span>
            <span>{TRANSPORT_LABELS[transport.method]}</span>
          </li>
          <li>
            <span>Travel time + buffer</span>
            <span className="text-numerics">
              {transport.travelMinutes} min + {transport.bufferMinutes} min buffer
            </span>
          </li>
        </ul>
      </ReviewSection>

      <ReviewSection icon={ListChecks} title={`Activities (${preview.activities.length})`} step={5} goToStep={goToStep}>
        {preview.activities.length === 0 ? (
          <p className="text-secondary">No extra activities planned.</p>
        ) : (
          <ul className="review-activities">
            {preview.activities.map((a) => (
              <li key={a.id}>
                <span className="review-activity-name">
                  {a.name}{' '}
                  <span
                    className={`badge ${a.priority === 'essential' ? 'badge-lavender' : 'badge-muted'}`}
                  >
                    {a.priority === 'essential' ? 'Must-do' : 'Nice-to-have'}
                  </span>
                  {a.preferred ? <span className="badge badge-accent">Preferred</span> : null}
                </span>
                <span className="text-secondary text-numerics">
                  {a.durationMinutes} min · {LOCATION_SHORT[a.location]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </ReviewSection>

      <ReviewSection icon={Wallet} title="Budget" step={6} goToStep={goToStep}>
        <ul className="review-rows">
          <li>
            <span>Total budget</span>
            <span className="text-numerics">{formatRm(Math.round(preview.budget.totalBudget * 100))}</span>
          </li>
          <li>
            <span>Planned expenses</span>
            <span className="text-numerics">
              {preview.budget.items.length} lines ·{' '}
              {formatRm(
                preview.budget.items.reduce((sum, i) => sum + Math.round((Number(i.amount) || 0) * 100), 0),
              )}
            </span>
          </li>
        </ul>
      </ReviewSection>

      {preview.meta.isSample ? <SampleBadge /> : null}
      <p className="text-secondary review-footnote">
        <Sparkles size={14} aria-hidden="true" style={{ verticalAlign: '-2px' }} /> Generate My Plan
        validates every input, then saves your plan — the full dashboard and timeline view arrive in
        the next milestone.
      </p>
    </div>
  )
}

const LOCATION_SHORT = {
  home: 'at home',
  nearVenue: 'near venue',
  insideVenue: 'inside venue',
}

function ReviewSection({ icon: Icon, title, step, goToStep, children }) {
  return (
    <section className="card review-section">
      <header className="review-section-head">
        <h3 className="text-h3">
          <Icon size={18} aria-hidden="true" /> {title}
        </h3>
        <button type="button" className="btn btn-ghost review-edit" onClick={() => goToStep(step)}>
          Edit
        </button>
      </header>
      {children}
    </section>
  )
}
