import { useActionState, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Layers, Send, ShoppingCart, Sparkles, Wand2 } from 'lucide-react'
import { toast } from 'sonner'
import type { BulkPublishResponse, OrderResponse, PublishEventRequest, PublishEventResponse, PublishMode } from '../api/types'
import { useApi } from '../api/useApi'
import { useQuery } from '../hooks/useQuery'
import { Badge, BarRow, Card, CopyButton, ErrorState, Field, JsonView, KeyValue, Page, PageHeader, Segmented, Spinner } from '../components/ui'

type Tab = 'single' | 'bulk' | 'order'

interface ActionState<R> {
  result?: R
  error?: unknown
  fieldErrors?: Record<string, string>
}

/** A fresh sample every time. The consumer stores orders with a unique order ID, so a fixed ID would fail on the second publish. */
const makeSamplePayload = () =>
  JSON.stringify(
    { orderId: `ORD-${Date.now()}`, customerId: 'CUST-1001', productId: 'PROD-101', quantity: 2, amount: 2500.0 },
    null,
    2,
  )

/** Returns parsed JSON or an error message. */
function parseJson(text: string): { value?: unknown; error?: string } {
  if (!text.trim()) return { error: 'Payload is required.' }
  try {
    return { value: JSON.parse(text) }
  } catch (e) {
    return { error: `Invalid JSON: ${(e as Error).message}` }
  }
}

function sampleMessages(count: number, topic: string, eventType: string): PublishEventRequest[] {
  return Array.from({ length: count }, (_, i) => ({
    topic: topic || undefined,
    key: `CUST-${1000 + (i % 5)}`,
    eventType,
    payload: {
      orderId: `ORD-${Date.now()}-${i + 1}`,
      customerId: `CUST-${1000 + (i % 5)}`,
      productId: `PROD-${101 + (i % 3)}`,
      quantity: (i % 4) + 1,
      amount: Math.round((50 + Math.random() * 950) * 100) / 100,
    },
  }))
}

export default function Publish() {
  const [tab, setTab] = useState<Tab>('single')
  const api = useApi()
  const topics = useQuery((s) => api.listTopics(s), [api])
  const topicNames = (topics.data ?? []).filter((t) => !t.internal).map((t) => t.name)

  return (
    <Page>
      <PageHeader title="Publish" subtitle="Send messages to Kafka through the producer service" />
      <div className="tabs">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'single', label: 'Single message', icon: <Send size={15} /> },
            { value: 'bulk', label: 'Bulk', icon: <Layers size={15} /> },
            { value: 'order', label: 'Order scenario', icon: <ShoppingCart size={15} /> },
          ]}
        />
      </div>
      <datalist id="topic-options">
        {topicNames.map((n) => <option key={n} value={n} />)}
      </datalist>
      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
          {tab === 'single' && <SinglePublish />}
          {tab === 'bulk' && <BulkPublish />}
          {tab === 'order' && <OrderPublish />}
        </motion.div>
      </AnimatePresence>
    </Page>
  )
}

/* ------------------------------------------------------------------ single */

function SinglePublish() {
  const api = useApi()
  const [mode, setMode] = useState<PublishMode>('SYNC')
  const [payload, setPayload] = useState(makeSamplePayload)
  const [topic, setTopic] = useState('')
  const [key, setKey] = useState('')
  const [eventTypeValue, setEventTypeValue] = useState('ORDER_CREATED')

  const [state, action, pending] = useActionState<ActionState<PublishEventResponse>, FormData>(async () => {
    const eventType = eventTypeValue.trim()
    const parsed = parseJson(payload)
    const fieldErrors: Record<string, string> = {}
    if (!eventType) fieldErrors.eventType = 'Event type is required.'
    if (parsed.error) fieldErrors.payload = parsed.error
    if (Object.keys(fieldErrors).length) return { fieldErrors }
    try {
      const result = await api.publish({
        topic: topic.trim() || undefined,
        key: key.trim() || undefined,
        eventType,
        payload: parsed.value,
        mode,
      })
      toast.success(result.status === 'PUBLISHED' ? `Published to partition ${result.partition}, offset ${result.offset}` : 'Message accepted for sending')
      return { result }
    } catch (error) {
      return { error }
    }
  }, {})

  return (
    <div className="grid cols-2" style={{ alignItems: 'start' }}>
      <Card title="Message" icon={<Send size={16} />}>
        <form action={action} className="stack">
          <div className="form-grid">
            <Field label="Topic" hint="Empty = default topic (demo_events)">
              <input className="input" value={topic} onChange={(e) => setTopic(e.target.value)} list="topic-options" placeholder="demo_events" autoComplete="off" />
            </Field>
            <Field label="Key" hint="Same key → same partition">
              <input className="input" value={key} onChange={(e) => setKey(e.target.value)} placeholder="CUST-1001" />
            </Field>
            <Field label="Event type" error={state.fieldErrors?.eventType}>
              <input className="input" value={eventTypeValue} onChange={(e) => setEventTypeValue(e.target.value)} aria-invalid={!!state.fieldErrors?.eventType} />
            </Field>
            <Field label="Mode" hint={mode === 'SYNC' ? 'Waits for broker acknowledgement' : 'Returns immediately (202)'}>
              <Segmented value={mode} onChange={setMode} options={[{ value: 'SYNC', label: 'SYNC' }, { value: 'ASYNC', label: 'ASYNC' }]} />
            </Field>
          </div>
          <Field label="Payload (JSON)" error={state.fieldErrors?.payload}>
            <textarea className="textarea" value={payload} onChange={(e) => setPayload(e.target.value)} spellCheck={false} aria-invalid={!!state.fieldErrors?.payload} />
          </Field>
          <div className="row">
            <button type="button" className="btn sm" onClick={() => { const p = parseJson(payload); if (p.error) toast.error(p.error); else setPayload(JSON.stringify(p.value, null, 2)) }}>
              <Wand2 size={14} /> Format
            </button>
            <button type="button" className="btn sm" onClick={() => setPayload(makeSamplePayload())}><Sparkles size={14} /> Sample</button>
            <span className="spacer" />
            <button className="btn primary" disabled={pending}>{pending ? <Spinner /> : <Send size={16} />} Publish</button>
          </div>
        </form>
      </Card>
      <ResultPanel state={state} render={(r) => <PublishResult r={r} />} />
    </div>
  )
}

function PublishResult({ r }: { r: PublishEventResponse }) {
  return (
    <div className="stack">
      <div className="row">
        <Badge tone={r.status === 'PUBLISHED' ? 'ok' : 'info'}>{r.status}</Badge>
        <Badge tone="muted">{r.mode}</Badge>
      </div>
      <KeyValue
        items={[
          ['Event ID', <span className="mono">{r.eventId} <CopyButton text={r.eventId} /></span>],
          ['Topic', <span className="mono">{r.topic}</span>],
          ['Key', <span className="mono">{r.key}</span>],
          ['Partition', r.partition ?? 'pending'],
          ['Offset', r.offset ?? 'pending'],
          ['Correlation ID', <span className="mono">{r.correlationId}</span>],
          ['Published at', new Date(r.publishedAt).toLocaleString()],
        ]}
      />
    </div>
  )
}

function ResultPanel<R>({ state, render }: { state: ActionState<R>; render: (r: R) => React.ReactNode }) {
  return (
    <Card title="Result">
      {state.error != null ? (
        <ErrorState error={state.error} />
      ) : state.result ? (
        <motion.div className="result" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
          {render(state.result)}
        </motion.div>
      ) : (
        <p className="muted" style={{ margin: 0 }}>The result of the publish call appears here.</p>
      )}
    </Card>
  )
}

/* -------------------------------------------------------------------- bulk */

function BulkPublish() {
  const api = useApi()
  const [count, setCount] = useState(20)
  const [topic, setTopic] = useState('')
  const [eventType, setEventType] = useState('ORDER_CREATED')
  const [json, setJson] = useState(() => JSON.stringify(sampleMessages(10, '', 'ORDER_CREATED'), null, 2))

  const [state, action, pending] = useActionState<ActionState<BulkPublishResponse>, FormData>(async () => {
    const parsed = parseJson(json)
    if (parsed.error) return { fieldErrors: { json: parsed.error } }
    if (!Array.isArray(parsed.value) || parsed.value.length === 0) return { fieldErrors: { json: 'Provide a non-empty JSON array of messages.' } }
    if (parsed.value.length > 500) return { fieldErrors: { json: 'At most 500 messages per request.' } }
    try {
      const result = await api.publishBulk(parsed.value as PublishEventRequest[])
      if (result.failed) toast.warning(`${result.succeeded} published, ${result.failed} failed`)
      else toast.success(`${result.succeeded} messages published`)
      return { result }
    } catch (error) {
      return { error }
    }
  }, {})

  const generate = () => {
    const n = Math.min(500, Math.max(1, Math.trunc(count) || 1))
    setJson(JSON.stringify(sampleMessages(n, topic.trim(), eventType.trim() || 'ORDER_CREATED'), null, 2))
  }

  return (
    <div className="grid cols-2" style={{ alignItems: 'start' }}>
      <Card title="Messages" icon={<Layers size={16} />}>
        <div className="form-grid" style={{ marginBottom: 14 }}>
          <Field label="Number of messages (1-500)">
            <input className="input" type="number" min={1} max={500} value={count} onChange={(e) => setCount(Number(e.target.value))} />
          </Field>
          <Field label="Topic (optional)">
            <input className="input" list="topic-options" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="demo_events" />
          </Field>
          <Field label="Event type" className="span-2">
            <input className="input" value={eventType} onChange={(e) => setEventType(e.target.value)} />
          </Field>
        </div>
        <form action={action} className="stack">
          <Field label="Messages (JSON array)" error={state.fieldErrors?.json} hint="Five customer keys are cycled so you can see key based partitioning.">
            <textarea className="textarea" style={{ minHeight: 260 }} value={json} onChange={(e) => setJson(e.target.value)} spellCheck={false} aria-invalid={!!state.fieldErrors?.json} />
          </Field>
          <div className="row">
            <button type="button" className="btn sm" onClick={generate}><Sparkles size={14} /> Generate sample</button>
            <span className="spacer" />
            <button className="btn primary" disabled={pending}>{pending ? <Spinner /> : <Layers size={16} />} Publish all</button>
          </div>
        </form>
      </Card>
      <ResultPanel
        state={state}
        render={(r) => {
          const dist = Object.entries(r.partitionDistribution ?? {})
          const max = Math.max(0, ...dist.map(([, v]) => v))
          return (
            <div className="stack">
              <div className="row">
                <Badge tone="info">total {r.total}</Badge>
                <Badge tone="ok">succeeded {r.succeeded}</Badge>
                {r.failed > 0 && <Badge tone="bad">failed {r.failed}</Badge>}
              </div>
              <div>
                <div className="label">Partition distribution</div>
                {dist.map(([p, v]) => <BarRow key={p} label={`Partition ${p}`} value={v} max={max} />)}
              </div>
              {r.errors?.length > 0 && (
                <div>
                  <div className="label">Errors</div>
                  <JsonView text={JSON.stringify(r.errors, null, 2)} maxHeight={180} />
                </div>
              )}
            </div>
          )
        }}
      />
    </div>
  )
}

/* ------------------------------------------------------------------- order */

const ORDER_PRESETS = [
  { label: 'Normal order', productId: 'PROD-101', hint: 'Processed successfully' },
  { label: 'Always fails (→ DLT)', productId: 'FAIL-1', hint: 'Retries, then dead-letter topic' },
  { label: 'Flaky (→ retry succeeds)', productId: 'FLAKY-1', hint: 'Fails first attempts, then succeeds' },
]

function OrderPublish() {
  const api = useApi()
  const [productId, setProductId] = useState('PROD-101')

  const [state, action, pending] = useActionState<ActionState<OrderResponse>, FormData>(async (_p, form) => {
    const customerId = String(form.get('customerId') ?? '').trim()
    const product = String(form.get('productId') ?? '').trim()
    const quantity = Number(form.get('quantity'))
    const amount = Number(form.get('amount'))
    const idRe = /^[A-Za-z0-9._-]+$/
    const fieldErrors: Record<string, string> = {}
    if (!idRe.test(customerId)) fieldErrors.customerId = 'Letters, digits, ".", "_" or "-" only.'
    if (!idRe.test(product)) fieldErrors.productId = 'Letters, digits, ".", "_" or "-" only.'
    if (!Number.isInteger(quantity) || quantity < 1) fieldErrors.quantity = 'At least 1.'
    if (!(amount >= 0.01)) fieldErrors.amount = 'At least 0.01.'
    if (Object.keys(fieldErrors).length) return { fieldErrors }
    try {
      const result = await api.createOrder({ customerId, productId: product, quantity, amount })
      toast.success(`Order ${result.orderId} created`)
      return { result }
    } catch (error) {
      return { error }
    }
  }, {})

  return (
    <div className="grid cols-2" style={{ alignItems: 'start' }}>
      <Card title="New order" icon={<ShoppingCart size={16} />}>
        <div className="label" style={{ marginBottom: 8 }}>Scenario presets</div>
        <div className="chips" style={{ marginBottom: 16 }}>
          {ORDER_PRESETS.map((p) => (
            <button key={p.productId} type="button" className="chip" title={p.hint} onClick={() => setProductId(p.productId)}>{p.label}</button>
          ))}
        </div>
        <form action={action} className="stack">
          <div className="form-grid">
            <Field label="Customer ID" error={state.fieldErrors?.customerId}>
              <input className="input" name="customerId" defaultValue="CUST-1001" aria-invalid={!!state.fieldErrors?.customerId} />
            </Field>
            <Field label="Product ID" error={state.fieldErrors?.productId} hint="FAIL-* and FLAKY-* simulate consumer failures">
              <input className="input" name="productId" value={productId} onChange={(e) => setProductId(e.target.value)} aria-invalid={!!state.fieldErrors?.productId} />
            </Field>
            <Field label="Quantity" error={state.fieldErrors?.quantity}>
              <input className="input" name="quantity" type="number" min={1} defaultValue={2} />
            </Field>
            <Field label="Amount" error={state.fieldErrors?.amount}>
              <input className="input" name="amount" type="number" step="0.01" min={0.01} defaultValue={2500} />
            </Field>
          </div>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn primary" disabled={pending}>{pending ? <Spinner /> : <ShoppingCart size={16} />} Create order</button>
          </div>
        </form>
      </Card>
      <ResultPanel
        state={state}
        render={(r) => (
          <div className="stack">
            <KeyValue items={[['Order ID', <span className="mono">{r.orderId}</span>]]} />
            <PublishResult r={r.publishResult} />
          </div>
        )}
      />
    </div>
  )
}
