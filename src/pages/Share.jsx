import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Share2, Copy, Check, Sparkles, Info } from 'lucide-react'
import { usePlan } from '../context/PlanContext.jsx'
import TicketCard, { SampleBadge } from '../components/TicketCard.jsx'
import { Banner } from '../components/FormControls.jsx'
import { formatRm } from '../logic/budget.js'

/**
 * Share page (spec §2.9, DESIGN_GUIDE §6.8): formatted plain-text itinerary
 * built from the ACTUAL saved plan (derived timeline, budget summary,
 * warnings). Native share sheet when available, clipboard copy with
 * "Copied!" feedback, and a manual select-and-copy textarea as the final
 * fallback. No sensitive data beyond the plan's own concert fields; no
 * cross-device sync claims.
 */
export default function Share() {
  const { plan, timeline, budgetSummary, late } = usePlan()
  const [includeBudget, setIncludeBudget] = useState(true)
  const [copyState, setCopyState] = useState(null) // null | 'copied' | 'error'
  const [manualOpen, setManualOpen] = useState(false)

  const text = useMemo(
    () => (plan ? buildShareText(plan, timeline, budgetSummary, late, includeBudget) : ''),
    [plan, timeline, budgetSummary, late, includeBudget],
  )

  if (!plan) {
    return (
      <section className="dashboard-empty card">
        <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>
          <Sparkles size={32} />
        </span>
        <h1 className="text-h2">Nothing to share yet</h1>
        <p className="text-secondary">Create a concert plan first — then share the itinerary.</p>
        <div className="cta-row" style={{ justifyContent: 'center', marginTop: 'var(--space-4)' }}>
          <Link to="/onboarding" className="btn btn-primary">
            Start planning
          </Link>
        </div>
      </section>
    )
  }

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const copy = async () => {
    setCopyState(null)
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
        setCopyState('copied')
      } else {
        throw new Error('clipboard unavailable')
      }
    } catch {
      setCopyState('error')
      setManualOpen(true)
    }
  }

  const nativeShare = async () => {
    setCopyState(null)
    try {
      await navigator.share({ title: `Encorely — ${plan.concert.concertName}`, text })
    } catch {
      // User dismissed the share sheet (AbortError) or sharing failed —
      // fall back to the copy flow without surfacing an error.
      setCopyState(null)
    }
  }

  return (
    <section className="share-page" aria-labelledby="share-title">
      <header className="page-head">
        <div>
          <h1 id="share-title" className="text-h1">
            Share your plan
          </h1>
          <p className="text-secondary">
            A readable itinerary anyone can open — plain text, works in dark-mode chats.
          </p>
        </div>
      </header>

      <TicketCard
        overline="PREVIEW — EXACTLY WHAT WILL BE SHARED"
        title={`${plan.concert.artist} · ${plan.concert.concertName}`}
        meta={[
          { icon: null, text: `Recommended departure: ${timeline?.departureTime ?? '—'}` },
          { icon: null, text: `${checklistProgressText(plan)}` },
        ]}
      >
        {plan.meta.isSample ? <SampleBadge /> : null}
      </TicketCard>

      <label className="share-budget-toggle">
        <input
          type="checkbox"
          checked={includeBudget}
          onChange={(event) => setIncludeBudget(event.target.checked)}
        />
        <span>Include budget details</span>
      </label>

      <div className="card share-text-card">
        <pre className="share-text">{text}</pre>
      </div>

      <div className="share-actions" role="group" aria-label="Share actions">
        {canNativeShare ? (
          <button type="button" className="btn btn-primary" onClick={nativeShare}>
            <Share2 size={18} aria-hidden="true" /> Share
          </button>
        ) : null}
        <button
          type="button"
          className={`btn ${canNativeShare ? 'btn-secondary' : 'btn-primary'}`}
          onClick={copy}
        >
          {copyState === 'copied' ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
          {copyState === 'copied' ? 'Copied!' : 'Copy itinerary'}
        </button>
      </div>

      <p className="share-feedback" aria-live="polite">
        {copyState === 'copied'
          ? 'Copied to your clipboard — paste it anywhere.'
          : copyState === 'error'
            ? 'Automatic copy failed — use the manual copy box below.'
            : null}
      </p>

      {copyState === 'error' || manualOpen ? (
        <section aria-label="Manual copy" className="card share-manual">
          <p className="field-label">Select all and copy manually</p>
          <textarea
            className="input share-textarea"
            rows={12}
            readOnly
            value={text}
            onFocus={(event) => event.target.select()}
          />
        </section>
      ) : null}

      <Banner tone="info" icon={Info} title="Private by design">
        <p>
          Only your concert plan is shared — no personal data leaves this device. Plans live in this
          browser only; there is no cross-device sync.
        </p>
      </Banner>
    </section>
  )
}

/** Build the plain-text itinerary from the actual derived plan data. */
function buildShareText(plan, timeline, budgetSummary, late, includeBudget) {
  const concert = plan.concert
  const lines = []

  lines.push(`🎵 ${concert.artist} — ${concert.concertName}`)
  lines.push(`📍 ${concert.venue}, ${concert.city}`)
  lines.push(`📅 ${formatDateNice(concert.date)} · Gates ${concert.gateOpenTime} · Showtime ${concert.startTime}`)
  if (plan.meta.isSample) {
    lines.push('⚠️ Sample concert — fictional data for demo')
  }
  lines.push('')

  lines.push('🚗 Departure')
  lines.push(
    late
      ? `Leave by ${timeline?.departureTime ?? '—'} (revised — confirmed delay of ${late.delayMinutes} minutes; original departure was ${late.baselineDeparture ?? '—'})`
      : `Leave by ${timeline?.departureTime ?? '—'} (recommended departure)`,
  )
  lines.push('')

  lines.push('🗓️ Concert-day itinerary')
  for (const item of timeline?.items ?? []) {
    const time = formatItemTime(item.start)
    const duration = item.duration > 0 ? ` (${item.duration} min)` : ''
    const stage = item.kind !== 'activity' ? STAGE_TAG[item.kind] : ''
    const skipped = item.skipped ? ' [skipped — running late]' : ''
    lines.push(`  ${time}  ${stage}${item.label}${duration}${skipped}`)
  }
  lines.push('')

  const relevant = (timeline?.warnings ?? []).filter((w) => w.type !== 'structural')
  if (relevant.length > 0) {
    lines.push('⚠️ Notes')
    for (const w of relevant) lines.push(`  - ${w.message}`)
    lines.push('')
  }

  if (includeBudget && budgetSummary) {
    lines.push('💰 Budget')
    lines.push(`  Total planned: ${formatRm(budgetSummary.totalPlannedSen)}`)
    lines.push(`  Already paid: ${formatRm(budgetSummary.totalPaidSen)}`)
    lines.push(`  Still needed on concert day: ${formatRm(budgetSummary.stillNeededSen)}`)
    lines.push(`  Remaining: ${formatRm(budgetSummary.remainingSen)}`)
    lines.push('')
  }

  lines.push('Encorely provides estimates only — no guarantee of arrival, entry, or admission. Admission times are estimates; verify official organizer restrictions (bag, camera, and ticket/QR policies).')

  return lines.join('\n')
}

const STAGE_TAG = {
  gateOpen: '[Gates open — official] ',
  admission: '[Admission — estimated] ',
  concertStart: '[Showtime — official] ',
}

function formatItemTime(minutes) {
  const clock = ((minutes % 1440) + 1440) % 1440
  const base = `${String(Math.floor(clock / 60)).padStart(2, '0')}:${String(clock % 60).padStart(2, '0')}`
  const offset = Math.floor(minutes / 1440)
  if (offset === 0) return base
  if (offset === 1) return `${base} (next day)`
  if (offset === -1) return `${base} (prev day)`
  return `${base} (+${offset}d)`
}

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

function checklistProgressText(plan) {
  const total = Array.isArray(plan.checklist) ? plan.checklist.length : 0
  const done = Array.isArray(plan.checklist) ? plan.checklist.filter((c) => c.done).length : 0
  return `Checklist: ${done} of ${total} done`
}

