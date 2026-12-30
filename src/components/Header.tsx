import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Clock, Menu, Monitor, Moon, RefreshCw, Sun } from 'lucide-react'
import { ACCENTS, useTheme, type ThemeMode } from '../theme/ThemeContext'
import { useServiceStatus, type ServiceStatus } from '../status/ServiceStatusContext'
import { Segmented, StatusDot } from './ui'

export const ROUTE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/cluster': 'Cluster',
  '/topics': 'Topics',
  '/publish': 'Publish',
  '/messages': 'Message Inspector',
  '/groups': 'Consumer Groups',
  '/events': 'Stored Events',
  '/orders': 'Orders',
  '/listeners': 'Listeners',
  '/settings': 'Settings',
}

const tone = (s: ServiceStatus) =>
  s.state === 'up' ? 'ok' : s.state === 'checking' ? 'muted' : s.state === 'degraded' ? 'warn' : 'bad'

function Clock12() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return (
    <span className="clock hide-sm" title={now.toLocaleString()}>
      <Clock size={12} style={{ verticalAlign: -1, marginRight: 6 }} />
      {now.toLocaleTimeString()}
    </span>
  )
}

function ThemeMenu() {
  const { mode, resolved, accent, setMode, setAccent } = useTheme()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="popover-wrap" ref={ref}>
      <button className="btn icon" onClick={() => setOpen((o) => !o)} aria-haspopup="dialog" aria-expanded={open} aria-label="Appearance settings" title="Appearance">
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={resolved} initial={{ rotate: -80, opacity: 0, scale: 0.6 }} animate={{ rotate: 0, opacity: 1, scale: 1 }} exit={{ rotate: 80, opacity: 0, scale: 0.6 }} transition={{ duration: 0.18 }} style={{ display: 'grid' }}>
            {resolved === 'dark' ? <Moon size={17} /> : <Sun size={17} />}
          </motion.span>
        </AnimatePresence>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div className="popover" role="dialog" aria-label="Appearance" initial={{ opacity: 0, y: -8, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.96 }} transition={{ type: 'spring', stiffness: 400, damping: 30 }}>
            <div className="stack" style={{ gap: 8 }}>
              <span className="label">Theme</span>
              <Segmented<ThemeMode>
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'light', label: 'Light', icon: <Sun size={14} /> },
                  { value: 'dark', label: 'Dark', icon: <Moon size={14} /> },
                  { value: 'system', label: 'Auto', icon: <Monitor size={14} /> },
                ]}
              />
            </div>
            <div className="stack" style={{ gap: 8 }}>
              <span className="label">Accent color</span>
              <div className="swatches" role="radiogroup" aria-label="Accent color">
                {ACCENTS.map((a) => (
                  <button key={a.id} className="swatch" role="radio" aria-checked={accent === a.id} aria-label={a.label} title={a.label} style={{ background: a.color, color: a.color }} onClick={() => setAccent(a.id)}>
                    {accent === a.id && <Check size={14} color="#fff" />}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function Header({ scrolled, onMenu }: { scrolled: boolean; onMenu: () => void }) {
  const { pathname } = useLocation()
  const { producer, consumer, refresh } = useServiceStatus()
  const title = ROUTE_TITLES[pathname] ?? 'Not found'

  return (
    <header className={`topbar ${scrolled ? 'scrolled' : ''}`}>
      <button className="btn icon hamburger" onClick={onMenu} aria-label="Open navigation">
        <Menu size={18} />
      </button>
      <nav className="crumbs" aria-label="Breadcrumb">
        <span className="hide-sm">Control Center</span>
        <span className="hide-sm">/</span>
        <AnimatePresence mode="wait" initial={false}>
          <motion.b key={title} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}>
            {title}
          </motion.b>
        </AnimatePresence>
      </nav>
      <span className="spacer" />
      <span className="pill hide-sm" title={producer.message ?? 'Producer service'}>
        <StatusDot tone={tone(producer)} /> Producer
      </span>
      <span className="pill hide-sm" title={consumer.message ?? 'Consumer service'}>
        <StatusDot tone={tone(consumer)} /> Consumer
      </span>
      <Clock12 />
      <button className="btn icon" onClick={refresh} aria-label="Re-check services" title="Re-check services">
        <RefreshCw size={16} />
      </button>
      <ThemeMenu />
    </header>
  )
}
