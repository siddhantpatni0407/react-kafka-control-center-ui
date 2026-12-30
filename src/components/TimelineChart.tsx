import { motion } from 'motion/react'
import type { TimelineBucket } from '../api/types'

/** Stacked bar chart of events per hour (processed in green, failed in red). */
export function TimelineChart({ data }: { data: TimelineBucket[] }) {
  const max = Math.max(1, ...data.map((b) => b.processed + b.failed))
  const total = data.reduce((sum, b) => sum + b.processed + b.failed, 0)

  if (total === 0) {
    return <p className="muted" style={{ margin: 0 }}>No events in this period.</p>
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 150 }} role="img" aria-label={`Events per hour, ${total} in total`}>
        {data.map((b, i) => {
          const sum = b.processed + b.failed
          const label = `${new Date(b.start).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}\n${b.processed} processed, ${b.failed} failed`
          return (
            <div key={b.start} title={label} style={{ flex: 1, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', minWidth: 2 }}>
              <motion.div
                initial={{ height: 0 }}
                animate={{ height: `${(b.failed / max) * 100}%` }}
                transition={{ duration: 0.6, delay: i * 0.015 }}
                style={{ background: 'var(--danger)', borderRadius: '4px 4px 0 0', minHeight: b.failed ? 2 : 0 }}
              />
              <motion.div
                initial={{ height: 0 }}
                animate={{ height: `${(b.processed / max) * 100}%` }}
                transition={{ duration: 0.6, delay: i * 0.015 }}
                style={{
                  background: 'linear-gradient(180deg, var(--primary-2), var(--primary))',
                  borderRadius: b.failed ? 0 : '4px 4px 0 0',
                  minHeight: sum && b.processed ? 2 : 0,
                }}
              />
            </div>
          )
        })}
      </div>
      <div className="row hint" style={{ justifyContent: 'space-between', marginTop: 6 }}>
        <span>{new Date(data[0].start).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit' })}</span>
        <span className="row" style={{ gap: 12 }}>
          <span><span className="dot" style={{ background: 'var(--primary)' }} /> processed</span>
          <span><span className="dot" style={{ background: 'var(--danger)' }} /> failed</span>
        </span>
        <span>now</span>
      </div>
    </div>
  )
}
