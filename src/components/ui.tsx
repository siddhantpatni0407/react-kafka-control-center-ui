import { Component, useEffect, useId, useRef, useState, type ErrorInfo, type ReactNode } from 'react'
import { AnimatePresence, animate, motion } from 'motion/react'
import {
  AlertTriangle,
  Check,
  Copy,
  Inbox,
  Loader2,
  PlugZap,
  RefreshCw,
  ShieldAlert,
  ServerCrash,
  WifiOff,
  X,
} from 'lucide-react'
import { ApiError, describeError } from '../api/http'

/* ------------------------------------------------------------------ helpers */

export const fmtNumber = (n: number | undefined | null) => (n ?? 0).toLocaleString()

export function fmtDate(value: string | undefined | null) {
  if (!value) return '-'
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString()
}

export function fmtAgo(value: string | undefined | null) {
  if (!value) return '-'
  const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000)
  if (seconds < 5) return 'just now'
  if (seconds < 60) return `${seconds}s ago`
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h ago`
  return `${Math.round(seconds / 86400)}d ago`
}

/** Pretty prints JSON text; returns the original text when it is not JSON. */
export function prettyJson(text: string | undefined | null): string {
  if (!text) return ''
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return text
  }
}

/* ---------------------------------------------------------------- animation */

/**
 * Entry animation. Components that use it set initial="hidden" animate="show" themselves. Relying on a parent to
 * trigger it breaks for content that mounts later (tab content, drawers, dialogs) and leaves it invisible.
 */
export const fadeUp = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { type: 'spring' as const, stiffness: 260, damping: 24 } },
}

export const stagger = { hidden: {}, show: { transition: { staggerChildren: 0.06 } } }

export function Page({ children }: { children: ReactNode }) {
  return (
    <motion.div
      variants={stagger}
      initial="hidden"
      animate="show"
      exit={{ opacity: 0, y: -8, transition: { duration: 0.12 } }}
    >
      {children}
    </motion.div>
  )
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <motion.header className="page-head" variants={fadeUp} initial="hidden" animate="show">
      {/* React 19 hoists <title> into the document head. */}
      <title>{`${title} · Kafka Control Center`}</title>
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="actions">{children}</div>}
    </motion.header>
  )
}

export function Card({
  children,
  className = '',
  hover,
  title,
  icon,
  action,
}: {
  children: ReactNode
  className?: string
  hover?: boolean
  title?: string
  icon?: ReactNode
  action?: ReactNode
}) {
  return (
    <motion.section
      className={`card ${hover ? 'hover' : ''} ${className}`}
      variants={fadeUp}
      initial="hidden"
      animate="show"
      onPointerMove={(e) => {
        // Feeds the cursor spotlight effect (see .card::before in styles.css).
        const r = e.currentTarget.getBoundingClientRect()
        e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`)
        e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`)
      }}
    >
      {title && (
        <div className="row" style={{ marginBottom: 14 }}>
          <h2 style={{ margin: 0 }}>
            {icon}
            {title}
          </h2>
          <span className="spacer" />
          {action}
        </div>
      )}
      {children}
    </motion.section>
  )
}

export function AnimatedNumber({ value }: { value: number }) {
  const [shown, setShown] = useState(value)
  const previous = useRef(value)
  useEffect(() => {
    const controls = animate(previous.current, value, {
      duration: 0.8,
      ease: 'easeOut',
      onUpdate: (v) => setShown(Math.round(v)),
    })
    previous.current = value
    return () => controls.stop()
  }, [value])
  return <>{fmtNumber(shown)}</>
}

export function StatCard({
  label,
  value,
  icon,
  loading,
  error,
  hint,
}: {
  label: string
  value: number | undefined
  icon: ReactNode
  loading?: boolean
  error?: boolean
  hint?: string
}) {
  return (
    <Card hover>
      <div className="stat">
        <div className="stat-icon">{icon}</div>
        <div style={{ minWidth: 0 }}>
          {loading ? (
            <div className="skeleton" style={{ width: 70, height: 28, marginBottom: 4 }} />
          ) : error || value === undefined ? (
            <div className="stat-value muted" title="Not available">–</div>
          ) : (
            <div className="stat-value">
              <AnimatedNumber value={value} />
            </div>
          )}
          <div className="stat-label">{label}</div>
          {hint && <div className="hint">{hint}</div>}
        </div>
      </div>
    </Card>
  )
}

/* ------------------------------------------------------------------- badges */

export function Badge({ tone = 'muted', children }: { tone?: 'ok' | 'warn' | 'bad' | 'info' | 'muted'; children: ReactNode }) {
  return <span className={`badge ${tone}`}>{children}</span>
}

export function StatusDot({ tone }: { tone: 'ok' | 'warn' | 'bad' | 'muted' }) {
  return <span className={`dot ${tone}`} />
}

/* ----------------------------------------------------------------- feedback */

export function Skeleton({ height = 16, width = '100%' }: { height?: number; width?: number | string }) {
  return <div className="skeleton" style={{ height, width }} />
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="stack" style={{ gap: 10 }}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} height={34} />
      ))}
    </div>
  )
}

export function Spinner({ size = 16 }: { size?: number }) {
  return <Loader2 size={size} className="spin" />
}

export function EmptyState({ title, hint, icon }: { title: string; hint?: string; icon?: ReactNode }) {
  return (
    <div className="empty">
      {icon ?? <Inbox size={34} />}
      <div style={{ fontWeight: 600, color: 'var(--text)' }}>{title}</div>
      {hint && <div>{hint}</div>}
    </div>
  )
}

/** Shows an error with a message that matches its cause and a retry button. */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { title, message, details } = describeError(error)
  const api = error instanceof ApiError ? error : undefined
  const warn = api?.kind === 'validation' || api?.kind === 'forbidden' || api?.kind === 'not_found'
  const Icon = api?.isConnectionProblem
    ? WifiOff
    : api?.kind === 'unauthorized' || api?.kind === 'forbidden'
      ? ShieldAlert
      : api?.kind === 'unavailable' || api?.kind === 'server'
        ? ServerCrash
        : AlertTriangle
  return (
    <motion.div
      className={`error-card ${warn ? 'warn' : ''}`}
      role="alert"
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
    >
      <div className="error-icon">
        <Icon size={20} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <h3>{title}</h3>
        <p>{message}</p>
        {details.length > 0 && (
          <ul>
            {details.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        )}
        {api && (api.status || api.correlationId) && (
          <div className="meta">
            {api.status ? `HTTP ${api.status}` : ''}
            {api.correlationId ? ` · correlationId ${api.correlationId}` : ''}
          </div>
        )}
        {api?.kind === 'unreachable' && (
          <div className="hint" style={{ marginTop: 8 }}>
            Tip: start the stack with <code>docker compose up -d</code> or check the URLs on the Settings page.
          </div>
        )}
        {onRetry && (
          <button className="btn sm" style={{ marginTop: 12 }} onClick={onRetry}>
            <RefreshCw size={14} /> Try again
          </button>
        )}
      </div>
    </motion.div>
  )
}

/** Inline form error that does not shout. */
export function FormError({ error }: { error: unknown }) {
  if (!error) return null
  return <ErrorState error={error} />
}

/** Catches render errors so one broken page never blanks the whole app. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, { error?: Error }> {
  state: { error?: Error } = {}
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('UI crashed', error, info.componentStack)
  }
  componentDidUpdate(prev: { resetKey?: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: undefined })
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="card" style={{ maxWidth: 640, margin: '60px auto' }}>
        <div className="error-card">
          <div className="error-icon">
            <PlugZap size={20} />
          </div>
          <div>
            <h3>This page crashed</h3>
            <p>{this.state.error.message}</p>
            <button className="btn sm" style={{ marginTop: 12 }} onClick={() => this.setState({ error: undefined })}>
              <RefreshCw size={14} /> Reload page
            </button>
          </div>
        </div>
      </div>
    )
  }
}

/* ------------------------------------------------------------------ overlays */

function useEscape(onClose: () => void) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [onClose])
}

export function Modal({
  open,
  onClose,
  title,
  children,
  side,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  side?: boolean
}) {
  return (
    <AnimatePresence>{open && <ModalBody onClose={onClose} title={title} side={side}>{children}</ModalBody>}</AnimatePresence>
  )
}

function ModalBody({ onClose, title, children, side }: { onClose: () => void; title: string; children: ReactNode; side?: boolean }) {
  const id = useId()
  useEscape(onClose)
  return (
    <motion.div
      className={`overlay ${side ? 'right' : ''}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        className={side ? 'drawer' : 'modal'}
        initial={side ? { x: 80, opacity: 0 } : { y: 30, scale: 0.96, opacity: 0 }}
        animate={side ? { x: 0, opacity: 1 } : { y: 0, scale: 1, opacity: 1 }}
        exit={side ? { x: 80, opacity: 0 } : { y: 20, scale: 0.97, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 30 }}
      >
        <div className="modal-head">
          <h2 id={id}>{title}</h2>
          <button className="btn icon ghost" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        {children}
      </motion.div>
    </motion.div>
  )
}

/* -------------------------------------------------------------------- inputs */

export function Field({
  label,
  hint,
  error,
  children,
  className = '',
}: {
  label: string
  hint?: string
  error?: string
  children: ReactNode
  className?: string
}) {
  return (
    <div className={`field ${className}`}>
      <span className="label">{label}</span>
      {children}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="hint">{hint}</span> : null}
    </div>
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { value: T; label: string; icon?: ReactNode }[]
  onChange: (value: T) => void
}) {
  const group = useId()
  return (
    <div className="seg" role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {value === o.value && <motion.span layoutId={`seg-${group}`} className="seg-pill" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />}
          <span style={{ position: 'relative', display: 'inline-flex', gap: 6, alignItems: 'center' }}>
            {o.icon}
            {o.label}
          </span>
        </button>
      ))}
    </div>
  )
}

export function CopyButton({ text, label }: { text: string; label?: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      className="btn sm ghost"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setDone(true)
          setTimeout(() => setDone(false), 1500)
        } catch {
          /* clipboard blocked; ignore */
        }
      }}
    >
      {done ? <Check size={14} /> : <Copy size={14} />}
      {label ?? (done ? 'Copied' : 'Copy')}
    </button>
  )
}

export function JsonView({ text, maxHeight }: { text: string | undefined; maxHeight?: number }) {
  const pretty = prettyJson(text)
  if (!pretty) return <span className="muted">empty</span>
  return (
    <div style={{ position: 'relative' }}>
      <pre className="json" style={maxHeight ? { maxHeight } : undefined}>
        {pretty}
      </pre>
      <div style={{ position: 'absolute', top: 6, right: 6 }}>
        <CopyButton text={pretty} />
      </div>
    </div>
  )
}

export function KeyValue({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="kv">
      {items.map(([k, v]) => (
        <div key={k} style={{ display: 'contents' }}>
          <dt>{k}</dt>
          <dd>{v ?? '-'}</dd>
        </div>
      ))}
    </dl>
  )
}

export function BarRow({ label, value, max, tone }: { label: string; value: number; max: number; tone?: 'bad' | 'ok' }) {
  return (
    <div className="bar-row">
      <span className="truncate mono" title={label}>{label}</span>
      <div className="bar-track">
        <motion.div
          className={`bar-fill ${tone ?? ''}`}
          initial={{ width: 0 }}
          animate={{ width: `${max ? Math.max(3, (value / max) * 100) : 0}%` }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
        />
      </div>
      <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmtNumber(value)}</span>
    </div>
  )
}

export function RefreshButton({ onClick, busy, label = 'Refresh' }: { onClick: () => void; busy?: boolean; label?: string }) {
  return (
    <button className="btn" onClick={onClick} disabled={busy}>
      <RefreshCw size={15} className={busy ? 'spin' : ''} /> {label}
    </button>
  )
}
