import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import {
  CalendarDays,
  MapPin,
  Clock,
  Timer,
  Home,
  Pencil,
  Trash2,
  AlertTriangle,
  Sparkles,
} from 'lucide-react'
import { usePlan } from '../context/PlanContext.jsx'
import TicketCard, { SampleBadge } from '../components/TicketCard.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import { Banner } from '../components/FormControls.jsx'

function formatDateNice(dateKey) {
  if (typeof dateKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return dateKey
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
 * M2 minimal functional dashboard — the full dashboard (countdown, next
 * activity, widget grid, Running Late) belongs to M3. This page proves the
 * saved plan renders with real, derived values.
 */
export default function Dashboard() {
  const navigate = useNavigate()
  const { plan, timeline, late, storageStatus, storageMessage, startEditing, resetPlan } = usePlan()
  const [confirmReset, setConfirmReset] = useState(false)

  if (!plan) {
    return (
      <section className="dashboard-empty card">
        <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>
          <Sparkles size={32} />
        </span>
        <h1 className="text-h2">No plan yet</h1>
        <p className="text-secondary">
          {storageStatus === 'corrupt' || storageStatus === 'unsupported'
            ? `${storageMessage} You can start again below.`
            : 'Create your first concert plan, or load the fictional sample concert, from the home page.'}
        </p>
        <div className="cta-row" style={{ justifyContent: 'center', marginTop: 'var(--space-4)' }}>
          <Link to="/onboarding" className="btn btn-primary">
            <Pencil size={18} aria-hidden="true" /> Start planning
          </Link>
          <Link to="/" className="btn btn-secondary">
            <Home size={18} aria-hidden="true" /> Return to home
          </Link>
        </div>
      </section>
    )
  }

  const warnings = timeline?.warnings ?? []
  const structural = warnings.filter((w) => w.type === 'structural')
  const advisory = warnings.filter((w) => w.type !== 'structural')

  const onEdit = () => {
    startEditing(plan)
    navigate('/onboarding')
  }

  return (
    <section className="dashboard" aria-labelledby="dashboard-title">
      <h1 id="dashboard-title" className="text-h1 dashboard-title">
        Your plan{' '}
        <span className="dashboard-subtitle">· saved on this device</span>
      </h1>

      <TicketCard
        overline="YOUR CONCERT NIGHT"
        title={`${plan.concert.artist} · ${plan.concert.concertName}`}
        meta={[
          { icon: CalendarDays, text: formatDateNice(plan.concert.date) },
          { icon: MapPin, text: `${plan.concert.venue}, ${plan.concert.city}` },
          { icon: Clock, text: `Gates ${plan.concert.gateOpenTime} · Showtime ${plan.concert.startTime}` },
        ]}
      >
        {plan.meta.isSample ? <SampleBadge /> : null}
        {late ? (
          <p className="badge badge-accent">
            <Timer size={12} aria-hidden="true" /> Revised for a {late.delayMinutes}-minute delay
          </p>
        ) : null}
      </TicketCard>

      <article className="card departure-card">
        <p className="text-meta">
          <Timer size={12} aria-hidden="true" /> Recommended departure
        </p>
        <p className="departure-display text-numerics">
          {timeline?.departureTime ?? '—'}
        </p>
        <p className="text-secondary departure-caption">
          {late
            ? `Revised departure after your confirmed ${late.delayMinutes}-minute delay.`
            : 'Arrive on time for your activities, travel buffer, queue, and settling in.'}
        </p>
      </article>

      {structural.length > 0 ? (
        <Banner tone="danger" icon={AlertTriangle} title="Schedule may not work as entered">
          <ul>
            {structural.map((w) => (
              <li key={w.message}>{w.message}</li>
            ))}
          </ul>
        </Banner>
      ) : null}

      {advisory.length > 0 ? (
        <section aria-label="Scheduling notes">
          {advisory.map((w) => (
            <Banner key={w.message} tone="warning" icon={Clock} title="Good to know">
              <p>{w.message}</p>
            </Banner>
          ))}
        </section>
      ) : null}

      <div className="dashboard-actions">
        <button type="button" className="btn btn-secondary" onClick={onEdit}>
          <Pencil size={18} aria-hidden="true" /> Edit plan
        </button>
        <button type="button" className="btn btn-danger" onClick={() => setConfirmReset(true)}>
          <Trash2 size={18} aria-hidden="true" /> Reset plan
        </button>
        <Link to="/" className="btn btn-ghost">
          <Home size={18} aria-hidden="true" /> Return to home
        </Link>
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Reset your plan?"
        confirmLabel="Yes, reset my plan"
        cancelLabel="Keep my plan"
        confirmTone="danger"
        onConfirm={() => {
          setConfirmReset(false)
          resetPlan()
          navigate('/')
        }}
        onCancel={() => setConfirmReset(false)}
      >
        <p>
          This permanently removes your saved plan ({plan.concert.concertName}) from this device.
          This cannot be undone — you would need to fill the wizard again.
        </p>
      </ConfirmDialog>
    </section>
  )
}
