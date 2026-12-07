import { CalendarDays, MapPin, Sparkles } from 'lucide-react'

/**
 * TicketCard — Encorely's signature ticket-shaped card (DESIGN_GUIDE §5.2):
 * notched edges, dashed stub divider, overline + title + meta rows. The stub
 * carries a decorative barcode only — never actionable content.
 */
export default function TicketCard({ overline, title, meta = [], children, footer }) {
  return (
    <article className="ticket-card">
      <div className="ticket-main">
        {overline ? <p className="text-meta">{overline}</p> : null}
        {title ? <h2 className="text-h2 ticket-title">{title}</h2> : null}
        {meta.length > 0 ? (
          <ul className="ticket-meta">
            {meta.map(({ icon: Icon, text }) => (
              <li key={text}>
                {Icon ? <Icon size={16} aria-hidden="true" /> : null}
                <span>{text}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {children}
        {footer}
      </div>
      <div className="ticket-stub" aria-hidden="true">
        <span className="ticket-stub-label">ENCORELY</span>
        <span className="ticket-stub-barcode" />
      </div>
    </article>
  )
}

/** Sample-data badge, shown wherever meta.isSample is true. */
export function SampleBadge() {
  return (
    <p className="badge badge-warning ticket-sample-badge">
      <Sparkles size={12} aria-hidden="true" /> Sample concert — fictional data for demo
    </p>
  )
}

export { CalendarDays, MapPin }
