import { useMemo, useState } from 'react'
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
  ListChecks,
  Wallet,
  ArrowRight,
  Zap,
  RotateCcw,
} from 'lucide-react'
import { usePlan } from '../context/PlanContext.jsx'
import TicketCard, { SampleBadge } from '../components/TicketCard.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import DelayModal from '../components/DelayModal.jsx'
import { Banner } from '../components/FormControls.jsx'
import { useCountdown } from '../hooks/useCountdown.js'
import { nextPlannedActivity } from '../logic/schedule.js'
import { isConcertDatePast } from '../logic/time.js'
import { formatRm } from '../logic/budget.js'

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
 * Concert dashboard (spec §2.7): ticket hero, live countdown, departure
 * spotlight, next planned activity, checklist + budget widgets, and the
 * prominent pink I'm Running Late CTA. All values are derived from the
 * plan via PlanContext — nothing here recomputes business logic.
 */
export default function Dashboard() {
  const navigate = useNavigate()
  const {
    plan,
    timeline,
    budgetSummary,
    checklist,
    late,
    storageStatus,
    storageMessage,
    startEditing,
    resetPlan,
    applyLateRevision,
    clearLateRevision,
  } = usePlan()
  const [confirmReset, setConfirmReset] = useState(false)
  const [confirmRestore, setConfirmRestore] = useState(false)
  const [delayOpen, setDelayOpen] = useState(false)

  const concertStartMinutes = timeline?.minutes?.start
  const countdown = useCountdown(plan?.concert?.date, concertStartMinutes)
  const past = useMemo(
    () => (plan ? isConcertDatePast(plan.concert.date) : false),
    [plan],
  )
  const nextActivity = useMemo(
    () => (plan && timeline ? nextPlannedActivity(timeline, plan.concert.date) : null),
    [plan, timeline],
  )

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
  const structural = warnings.filter((w) => w.type === 'structural' || w.type === 'infeasible')
  const advisory = warnings.filter((w) => w.type !== 'structural' && w.type !== 'infeasible')

  const onEdit = () => {
    startEditing(plan)
    navigate('/onboarding')
  }

  const onDelayConfirm = (revision) => applyLateRevision(revision)

  // Baseline (pre-delay) departure for the original-vs-revised comparison.
  const baselineDeparture = late?.baselineDeparture ?? null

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

      <div className="dashboard-grid">
        <article className="card departure-card" aria-label="Countdown to showtime">
          <p className="text-meta">
            <Clock size={12} aria-hidden="true" /> Countdown to showtime
          </p>
          {past || countdown.isPast ? (
            <>
              <p className="departure-display text-numerics" style={{ fontSize: '1.75rem' }}>
                {formatClockOrDash(past)}
              </p>
              <p className="text-secondary departure-caption">
                This concert date has passed — the plan is kept for reference.
              </p>
            </>
          ) : (
            <>
              <p className="countdown text-numerics" aria-hidden="true">
                <span>
                  {countdown.days}
                  <small>d</small>
                </span>
                <span>
                  {String(countdown.hours).padStart(2, '0')}
                  <small>h</small>
                </span>
                <span>
                  {String(countdown.minutes).padStart(2, '0')}
                  <small>m</small>
                </span>
                <span className="countdown-seconds">
                  {String(countdown.seconds).padStart(2, '0')}
                  <small>s</small>
                </span>
              </p>
              <p className="text-secondary departure-caption" aria-live="off">
                {countdown.days > 0
                  ? `${countdown.days} day${countdown.days === 1 ? '' : 's'} until ${plan.concert.artist} takes the stage.`
                  : 'until showtime.'}
              </p>
            </>
          )}
        </article>

        <article className="card departure-card" aria-label="Recommended departure">
          <p className="text-meta">
            <Timer size={12} aria-hidden="true" /> Recommended departure
          </p>
          <p className="departure-display text-numerics">{timeline?.departureTime ?? '—'}</p>
          <p className="text-secondary departure-caption">
            {late
              ? `Revised departure after your confirmed ${late.delayMinutes}-minute delay.`
              : 'Arrive on time for your activities, travel buffer, queue, and settling in.'}
          </p>
        </article>

        <article className="card widget-card card-hover" aria-label="Next planned activity">
          <p className="text-meta">
            <Zap size={12} aria-hidden="true" /> Next planned activity
          </p>
          {nextActivity ? (
            <>
              <p className="widget-value">{nextActivity.label}</p>
              <p className="text-secondary text-numerics">
                {formatRange(nextActivity)}
              </p>
              <Link to="/timeline" className="widget-link">
                View full timeline <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </>
          ) : (
            <p className="text-secondary">No activities planned yet.</p>
          )}
        </article>

        <article className="card widget-card card-hover" aria-label="Budget summary">
          <p className="text-meta">
            <Wallet size={12} aria-hidden="true" /> Budget
          </p>
          <p className="widget-value text-numerics">
            {formatRm(budgetSummary?.totalPlannedSen ?? 0)}
          </p>
          <p className="text-secondary text-numerics">
            {budgetSummary?.overBudget
              ? `Over budget by ${formatRm(budgetSummary.overspendingSen)}`
              : `${formatRm(budgetSummary?.remainingSen ?? 0)} remaining · ${formatRm(budgetSummary?.stillNeededSen ?? 0)} still needed`}
          </p>
          <Link to="/budget" className="widget-link">
            Manage budget <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </article>

        <article className="card widget-card card-hover" aria-label="Checklist progress">
          <p className="text-meta">
            <ListChecks size={12} aria-hidden="true" /> Checklist
          </p>
          <div className="progress" aria-hidden="true">
            <div
              className="progress-fill"
              style={{
                width: `${progressPercent(checklist)}%`,
              }}
            />
          </div>
          <p className="text-secondary text-numerics">
            {checklist?.progress?.done ?? 0} of {checklist?.progress?.total ?? 0} done
          </p>
          <Link to="/checklist" className="widget-link">
            Open checklist <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </article>
      </div>

      <button
        type="button"
        className="btn btn-urgent running-late-cta"
        onClick={() => setDelayOpen(true)}
      >
        <Timer size={20} aria-hidden="true" /> I&apos;m Running Late
      </button>
      <p className="text-secondary running-late-caption">
        Stuck in traffic? Enter your delay and Encorely re-plans the night — essentials protected,
        every change explained.
      </p>

      {late ? (
        <section className="card restore-card" aria-label="Confirmed delay">
          <p className="text-meta">
            <Timer size={12} aria-hidden="true" /> Confirmed delay applied
          </p>
          <p className="text-secondary restore-summary">
            Your schedule is running <strong>{late.delayMinutes} minutes late</strong> in total. Your
            recommended departure moved
            {baselineDeparture ? (
              <>
                {' '}
                from the original <span className="text-numerics">{baselineDeparture}</span> to the
                revised{' '}
                <span className="text-numerics">{timeline?.departureTime ?? '—'}</span>
              </>
            ) : (
              <>
                {' '}
                to <span className="text-numerics">{timeline?.departureTime ?? '—'}</span>
              </>
            )}
            . Additional delays you report are added on top of this total.
          </p>
          <button
            type="button"
            className="btn btn-secondary restore-btn"
            onClick={() => setConfirmRestore(true)}
          >
            <RotateCcw size={18} aria-hidden="true" /> Restore original schedule
          </button>
        </section>
      ) : null}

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

      <DelayModal
        open={delayOpen}
        onClose={() => setDelayOpen(false)}
        plan={plan}
        onConfirm={onDelayConfirm}
      />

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
          departure return. Your budget, checklist (including custom items and progress), and
          concert preferences are all kept.
        </p>
      </ConfirmDialog>
    </section>
  )
}

function formatClockOrDash(past) {
  return past ? 'Show ended' : '—'
}

function formatRange(item) {
  if (!item) return ''
  const end = item.start + (item.duration || 0)
  return item.duration > 0
    ? `${formatTimeSafe(item.start)} – ${formatTimeSafe(end)}`
    : formatTimeSafe(item.start)
}

function formatTimeSafe(minutes) {
  if (typeof minutes !== 'number' || !Number.isInteger(minutes)) return '—'
  const clock = ((minutes % 1440) + 1440) % 1440
  const label = `${String(Math.floor(clock / 60)).padStart(2, '0')}:${String(clock % 60).padStart(2, '0')}`
  const offset = Math.floor(minutes / 1440)
  if (offset === 0) return label
  if (offset === 1) return `${label} (next day)`
  if (offset === -1) return `${label} (previous day)`
  return `${label} (+${offset} days)`
}

function progressPercent(checklist) {
  const total = checklist?.progress?.total ?? 0
  if (total === 0) return 0
  return Math.round(((checklist.progress.done ?? 0) / total) * 100)
}
