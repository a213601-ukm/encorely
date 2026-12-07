import { Construction } from 'lucide-react'

// Temporary "under development" screen shared by all not-yet-implemented routes (M0).
// Replaced page by page as milestones land.
export default function UnderConstruction({ title }) {
  return (
    <section
      className="card"
      style={{
        padding: 'var(--space-7) var(--space-5)',
        textAlign: 'center',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 'var(--space-4)',
        marginTop: 'var(--space-7)',
      }}
    >
      <span aria-hidden="true" style={{ color: 'var(--warning)' }}>
        <Construction size={32} />
      </span>
      <h1 className="text-h2">{title}</h1>
      <p className="text-secondary">This page is under development.</p>
      <p className="text-meta">Planned milestone · Encorely M0 foundation build</p>
    </section>
  )
}
