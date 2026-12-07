import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Route as RouteIcon,
  Timer,
  Wallet,
  ListChecks,
  Sparkles,
  ArrowRight,
  Theater,
} from 'lucide-react'
import { usePlan } from '../context/PlanContext.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'

const features = [
  {
    icon: RouteIcon,
    title: 'Smart Timeline',
    desc: 'Tell Encorely your concert details and it works backwards from showtime to a recommended departure time.',
    accent: false,
  },
  {
    icon: Timer,
    title: "I'm Running Late",
    desc: 'Stuck in traffic? Report your delay and Encorely re-plans the night — keeping what matters, explaining every change.',
    accent: true,
  },
  {
    icon: Wallet,
    title: 'Budget Planner',
    desc: 'Track ticket, transport, food and merch spending, and see exactly what you still need on concert day.',
    accent: false,
  },
  {
    icon: ListChecks,
    title: 'Preparation Checklist',
    desc: 'Venue-aware and ticket-type-aware packing suggestions, from raincoats to power banks.',
    accent: false,
  },
]

const steps = [
  { n: '1', title: 'Plan', desc: 'Answer a few friendly questions about your concert night.' },
  { n: '2', title: 'Get your timeline', desc: 'A personalized schedule from leaving home to showtime.' },
  { n: '3', title: 'Adjust on the go', desc: 'Running late? Encorely re-plans while you are on your way.' },
]

export default function Landing() {
  const navigate = useNavigate()
  const { hasPlan, plan, loadSamplePlan } = usePlan()
  const [confirmSample, setConfirmSample] = useState(false)

  const trySample = () => {
    // Replacing an existing saved plan with sample data needs confirmation.
    if (hasPlan) {
      setConfirmSample(true)
      return
    }
    if (loadSamplePlan()) navigate('/dashboard')
  }

  return (
    <div className="landing">
      <section className="hero">
        <p className="text-meta">Your concert companion</p>
        <h1 className="hero-display">
          Plan the night.
          <br />
          <span className="brand-grad">Feel the music.</span>
        </h1>
        <p className="text-secondary hero-intro">
          Encorely turns scattered concert details — timings, transport, merch queues, budgets —
          into one personalized plan for Malaysian concertgoers, built for first-timers and
          seasoned front-row chasers alike.
        </p>
        <div className="cta-row">
          <Link to="/onboarding" className="btn btn-primary">
            Start Planning <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <div className="cta-stack">
            <button type="button" className="btn btn-secondary" onClick={trySample}>
              <Theater size={18} aria-hidden="true" /> Try Sample Concert
            </button>
            <p className="text-meta cta-caption">
              <Sparkles size={12} aria-hidden="true" /> Aurora Nights World Tour — fictional sample
              data for demo
            </p>
          </div>
        </div>
      </section>

      <section className="landing-section" aria-labelledby="features-heading">
        <h2 id="features-heading" className="text-h2">
          What Encorely does
        </h2>
        <div className="card-grid landing-features">
          {features.map(({ icon: Icon, title, desc, accent }) => (
            <article key={title} className={`card card-hover landing-feature ${accent ? 'landing-feature-accent' : ''}`}>
              <span className={accent ? 'landing-feature-icon landing-feature-icon-accent' : 'landing-feature-icon'} aria-hidden="true">
                <Icon size={24} />
              </span>
              <h3 className="text-h3">{title}</h3>
              <p className="text-secondary">{desc}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-section" aria-labelledby="how-heading">
        <h2 id="how-heading" className="text-h2">
          How it works
        </h2>
        <ol className="landing-steps">
          {steps.map(({ n, title, desc }) => (
            <li key={n} className="card landing-step">
              <span className="landing-step-number text-numerics" aria-hidden="true">
                {n}
              </span>
              <div>
                <h3 className="text-h3">{title}</h3>
                <p className="text-secondary">{desc}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <footer className="landing-footer">
        <p className="text-secondary landing-footer-disclaimer">
          Encorely provides estimates only and does not guarantee arrival, entry, or admission.
          Always verify official organizer restrictions.
        </p>
        <p className="text-meta">
          Built with React, Vite, react-router-dom, lucide-react &amp; Vitest · Outfit &amp; Inter
          fonts (SIL OFL)
        </p>
        <p className="text-meta landing-footer-note">
          Sample concert data is fictional — created for this demo, not a real event.
        </p>
      </footer>

      <ConfirmDialog
        open={confirmSample}
        title="Replace your saved plan with the sample concert?"
        confirmLabel="Yes, load the sample"
        cancelLabel="Keep my plan"
        onConfirm={() => {
          setConfirmSample(false)
          if (loadSamplePlan()) navigate('/dashboard')
        }}
        onCancel={() => setConfirmSample(false)}
      >
        <p>
          You already have a saved plan for “{plan?.concert?.concertName}”. Loading the fictional
          sample concert (Aurora Nights World Tour) will replace it — your current plan will be
          lost.
        </p>
      </ConfirmDialog>
    </div>
  )
}
