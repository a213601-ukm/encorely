import { HashRouter, Routes, Route, NavLink } from 'react-router-dom'
import {
  Home,
  Route as RouteIcon,
  Wallet,
  ListChecks,
  Share2,
  Music4,
} from 'lucide-react'
import Landing from './pages/Landing.jsx'
import Onboarding from './pages/Onboarding/Onboarding.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Timeline from './pages/Timeline.jsx'
import Budget from './pages/Budget.jsx'
import Checklist from './pages/Checklist.jsx'
import Share from './pages/Share.jsx'

// Nav destinations hidden until implemented (spec: do not advertise unfinished features).
// Dashboard/Timeline/Budget/Checklist/Share are routed but only reachable after their
// milestones land; for M0 only the landing page is linked.
const navItems = [
  { to: '/dashboard', label: 'Home', icon: Home, enabled: false },
  { to: '/timeline', label: 'Timeline', icon: RouteIcon, enabled: false },
  { to: '/budget', label: 'Budget', icon: Wallet, enabled: false },
  { to: '/checklist', label: 'Checklist', icon: ListChecks, enabled: false },
  { to: '/share', label: 'Share', icon: Share2, enabled: false },
]

function Brand() {
  return (
    <NavLink to="/" className="brand sidebar-brand" aria-label="Encorely home">
      <Music4 size={22} aria-hidden="true" className="brand-grad" />
      <span>
        Encore<span className="brand-grad">ly</span>
      </span>
    </NavLink>
  )
}

function AppShell({ children }) {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <nav className="sidebar-nav" aria-label="Main navigation">
          {navItems
            .filter((item) => item.enabled)
            .map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className={({ isActive }) => (isActive ? 'active' : '')}>
                <Icon size={20} aria-hidden="true" />
                {label}
              </NavLink>
            ))}
        </nav>
        <p className="sidebar-status">Foundation · M0</p>
      </aside>

      <div className="main-content">
        <main className="app-main">{children}</main>
        <nav className="bottom-nav" aria-label="Main navigation">
          {navItems
            .filter((item) => item.enabled)
            .map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className={({ isActive }) => (isActive ? 'active' : '')}>
                <Icon size={22} aria-hidden="true" />
                {label}
              </NavLink>
            ))}
        </nav>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <HashRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/timeline" element={<Timeline />} />
          <Route path="/budget" element={<Budget />} />
          <Route path="/checklist" element={<Checklist />} />
          <Route path="/share" element={<Share />} />
        </Routes>
      </AppShell>
    </HashRouter>
  )
}
