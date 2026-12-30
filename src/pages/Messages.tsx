import { useActionState, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, MessagesSquare, Search } from 'lucide-react'
import type { InspectedMessage, InspectionResult } from '../api/types'
import { useApi } from '../api/useApi'
import { useQuery } from '../hooks/useQuery'
import { Badge, Card, EmptyState, ErrorState, Field, JsonView, Page, PageHeader, Spinner, fmtDate } from '../components/ui'

interface State {
  result?: InspectionResult
  error?: unknown
  fieldErrors?: Record<string, string>
}

export default function Messages() {
  const api = useApi()
  const topics = useQuery((s) => api.listTopics(s), [api])
  const names = (topics.data ?? []).filter((t) => !t.internal).map((t) => t.name)
  const [topic, setTopic] = useState('demo_events')
  const [partition, setPartition] = useState('')
  const [offset, setOffset] = useState('')
  const [limit, setLimit] = useState('10')

  const [state, action, pending] = useActionState<State, FormData>(async () => {
    const fieldErrors: Record<string, string> = {}
    const n = Number(limit)
    if (!topic.trim()) fieldErrors.topic = 'Choose a topic.'
    if (!Number.isInteger(n) || n < 1 || n > 100) fieldErrors.limit = 'Between 1 and 100.'
    if (partition && !(Number.isInteger(Number(partition)) && Number(partition) >= 0)) fieldErrors.partition = 'Must be 0 or higher.'
    if (offset && !(Number.isInteger(Number(offset)) && Number(offset) >= 0)) fieldErrors.offset = 'Must be 0 or higher.'
    if (offset && !partition) fieldErrors.partition = 'A partition is required when an offset is given.'
    if (Object.keys(fieldErrors).length) return { fieldErrors }
    try {
      const result = await api.inspect(topic.trim(), {
        partition: partition ? Number(partition) : undefined,
        offset: offset ? Number(offset) : undefined,
        limit: n,
      })
      return { result }
    } catch (error) {
      return { error }
    }
  }, {})

  return (
    <Page>
      <PageHeader title="Message Inspector" subtitle="Read messages with a diagnostic consumer. No offsets are committed." />
      <Card>
        <form action={action} className="stack">
          <div className="grid cols-4">
            <Field label="Topic" error={state.fieldErrors?.topic}>
              <input className="input" list="inspect-topics" value={topic} onChange={(e) => setTopic(e.target.value)} />
              <datalist id="inspect-topics">{names.map((n) => <option key={n} value={n} />)}</datalist>
            </Field>
            <Field label="Partition (optional)" error={state.fieldErrors?.partition}>
              <input className="input" type="number" min={0} value={partition} onChange={(e) => setPartition(e.target.value)} />
            </Field>
            <Field label="Start offset (optional)" error={state.fieldErrors?.offset}>
              <input className="input" type="number" min={0} value={offset} onChange={(e) => setOffset(e.target.value)} />
            </Field>
            <Field label="Limit" error={state.fieldErrors?.limit}>
              <input className="input" type="number" min={1} max={100} value={limit} onChange={(e) => setLimit(e.target.value)} />
            </Field>
          </div>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn primary" disabled={pending}>{pending ? <Spinner /> : <Search size={16} />} Read messages</button>
          </div>
        </form>
      </Card>

      <div style={{ marginTop: 16 }}>
        {state.error != null ? (
          <ErrorState error={state.error} />
        ) : state.result ? (
          <Card title={`${state.result.returned} message(s) from ${state.result.topic}`} icon={<MessagesSquare size={16} />}>
            {state.result.note && <p className="hint">{state.result.note}</p>}
            {state.result.messages.length === 0 ? (
              <EmptyState title="No messages found" hint="The topic is empty or the chosen offset is beyond the end." />
            ) : (
              <div className="stack" style={{ gap: 10 }}>
                {state.result.messages.map((m) => <MessageItem key={`${m.partition}-${m.offset}`} m={m} />)}
              </div>
            )}
          </Card>
        ) : null}
      </div>
    </Page>
  )
}

function MessageItem({ m }: { m: InspectedMessage }) {
  const [open, setOpen] = useState(false)
  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
      <button className="btn ghost" style={{ width: '100%', justifyContent: 'flex-start', borderRadius: 0, border: 0 }} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <motion.span animate={{ rotate: open ? 0 : -90 }}><ChevronDown size={16} /></motion.span>
        <Badge tone="info">P{m.partition}</Badge>
        <span className="mono">offset {m.offset}</span>
        <span className="muted mono truncate">key: {m.key ?? '-'}</span>
        <span className="spacer" />
        <span className="muted">{fmtDate(m.timestamp)}</span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
            <div className="stack" style={{ padding: 14 }}>
              <JsonView text={m.value} />
              {m.headers && Object.keys(m.headers).length > 0 && (
                <div className="chips">
                  {Object.entries(m.headers).map(([k, v]) => <Badge key={k} tone="muted">{k}: {v}</Badge>)}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
