import { Suspense, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { AnimatePresence, motion, useScroll, useSpring } from 'motion/react'
import {
  Database,
  LayoutDashboard,
  ListTree,
  MessagesSquare,
  RefreshCw,
  Radio,
  Send,
  Server,
  ShoppingCart,
  Settings as SettingsIcon,
  Users,
  WifiOff,
  AlertTriangle,
  ArrowUp,
  Share2,
} from 'lucide-react'
import { useServiceStatus, type ServiceStatus } from '../status/ServiceStatusContext'
import { ErrorBoundary, Skeleton, StatusDot } from './ui'
import { Footer } from './Footer'
import { Header } from './Header'

const links = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { section: 'Producer' },
  { to: '/cluster', label: 'Cluster', icon: Server },
  { to: '/topics', label: 'Topics', icon: ListTree },
  { to: '/publish', label: 'Publish', icon: Send },
  { to: '/messages', label: 'Message Inspector', icon: MessagesSquare },
  { to: '/groups', label: 'Consumer Groups', icon: Users },
  { section: 'Consumer' },
  { to: '/events', label: 'Stored Events', icon: Database },
  { to: '/orders', label: 'Orders', icon: ShoppingCart },
  { to: '/listeners', label: 'Listeners', icon: Radio },
  { section: 'System' },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
] as const

function toneOf(status: ServiceStatus) {
  return status.state === 'up' ? 'ok' : status.state === 'checking' ? 'muted' : status.state === 'degraded' ? 'warn' : 'bad'
}

function Sidebar({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const { producer, consumer } = useServiceStatus()
  return (
    <aside className={`sidebar ${open ? 'open' : ''}`}>
      <div className="brand">
        <div className="brand-logo">
          <Share2 size={19} />
        </div>
        <div>
          Kafka Control Center
          <small>Producer &amp; Consumer manager</small>
        </div>
      </div>
      {links.map((l, i) =>
        'section' in l ? (
          <div key={i} className="nav-section">{l.section}</div>
        ) : (
          <NavLink key={l.to} to={l.to} end={'end' in l ? l.end : false} onClick={onNavigate} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="nav-pill" className="nav-pill" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}
                <l.icon size={18} />
                {l.label}
              </>
            )}
          </NavLink>
        ),
      )}
      <div className="sidebar-foot">
        <div className="row" title={producer.message}>
          <StatusDot tone={toneOf(producer)} /> Producer <span className="spacer" />
          <span className="muted">{producer.state}</span>
        </div>
        <div className="row" title={consumer.message}>
          <StatusDot tone={toneOf(consumer)} /> Consumer <span className="spacer" />
          <span className="muted">{consumer.state}</span>
        </div>
      </div>
    </aside>
  )
}

/** Sticky banner that explains which service is down and why. */
function ConnectionBanner() {
  const { producer, consumer, refresh } = useServiceStatus()
  const problems = [
    { name: 'Producer Service', status: producer },
    { name: 'Consumer Service', status: consumer },
  ].filter((p) => p.status.state === 'unreachable' || p.status.state === 'degraded')

  return (
    <div className="banner" aria-live="polite">
      <AnimatePresence initial={false}>
        {problems.map(({ name, status }) => (
          <motion.div
            key={name}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
          >
            <div className={`banner-inner ${status.state === 'degraded' ? 'warn' : ''}`}>
              {status.state === 'unreachable' ? <WifiOff size={18} /> : <AlertTriangle size={18} />}
              <span className="grow">
                <b>{name} {status.state === 'unreachable' ? 'is not responding.' : 'has problems.'}</b>{' '}
                {status.message} Retrying automatically every 10 seconds.
              </span>
              <button className="btn sm" onClick={refresh}>
                <RefreshCw size={13} /> Retry now
              </button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

function PageFallback() {
  return (
    <div className="stack">
      <Skeleton height={40} width={280} />
      <Skeleton height={120} />
      <Skeleton height={220} />
    </div>
  )
}

export function Layout() {
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const { scrollYProgress } = useScroll()
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 28 })

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  return (
    <>
      <div className="aurora" aria-hidden>
        <span /><span /><span />
      </div>
      <motion.div className="progress" style={{ scaleX: progress }} aria-hidden />
      <div className="app">
        <Sidebar open={menuOpen} onNavigate={() => setMenuOpen(false)} />
        <div className={`sidebar-backdrop ${menuOpen ? 'open' : ''}`} onClick={() => setMenuOpen(false)} aria-hidden />
        <div className="shell">
          <Header scrolled={scrolled} onMenu={() => setMenuOpen(true)} />
          <ConnectionBanner />
          <main className="main">
            <ErrorBoundary resetKey={location.pathname}>
              <Suspense fallback={<PageFallback />}>
                <Outlet key={location.pathname} />
              </Suspense>
            </ErrorBoundary>
          </main>
          <Footer />
        </div>
      </div>
      <AnimatePresence>
        {scrolled && (
          <motion.button
            className="to-top"
            initial={{ opacity: 0, scale: 0.6, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.6, y: 20 }}
            whileHover={{ y: -3 }}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="Back to top"
          >
            <ArrowUp size={18} />
          </motion.button>
        )}
      </AnimatePresence>
    </>
  )
}