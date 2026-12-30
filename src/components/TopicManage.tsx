import { useActionState, useState } from 'react'
import { Eraser, Layers, Save, Settings2 } from 'lucide-react'
import { toast } from 'sonner'
import type { TopicDetails } from '../api/types'
import { useApi } from '../api/useApi'
import { Card, ErrorState, Field, Spinner } from './ui'

/** Common topic settings shown as ready made fields. */
const COMMON_KEYS: { key: string; hint: string }[] = [
  { key: 'retention.ms', hint: 'How long messages are kept (ms). -1 = forever' },
  { key: 'retention.bytes', hint: 'Max size per partition (bytes). -1 = unlimited' },
  { key: 'cleanup.policy', hint: 'delete, compact or "compact,delete"' },
  { key: 'max.message.bytes', hint: 'Largest accepted message (bytes)' },
  { key: 'min.insync.replicas', hint: 'Replicas that must acknowledge a write' },
  { key: 'segment.bytes', hint: 'Log segment size (bytes)' },
  { key: 'compression.type', hint: 'producer, gzip, snappy, lz4, zstd or uncompressed' },
]

interface State {
  error?: unknown
  message?: string
}

/** Edit configs, add partitions or purge messages of one topic. */
export function TopicManage({ topic, onChanged }: { topic: TopicDetails; onChanged: () => void }) {
  return (
    <div className="stack">
      <ConfigEditor key={JSON.stringify(topic.configs)} topic={topic} onChanged={onChanged} />
      <PartitionsForm topic={topic} onChanged={onChanged} />
      <PurgeForm topic={topic} onChanged={onChanged} />
    </div>
  )
}

function ConfigEditor({ topic, onChanged }: { topic: TopicDetails; onChanged: () => void }) {
  const api = useApi()
  const current = topic.configs ?? {}
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(COMMON_KEYS.map(({ key }) => [key, current[key] ?? ''])),
  )
  const [customKey, setCustomKey] = useState('')
  const [customValue, setCustomValue] = useState('')

  const [state, action, pending] = useActionState<State, FormData>(async () => {
    const changes: Record<string, string> = {}
    for (const { key } of COMMON_KEYS) {
      if ((values[key] ?? '') !== (current[key] ?? '')) changes[key] = values[key] ?? ''
    }
    if (customKey.trim()) changes[customKey.trim()] = customValue
    if (Object.keys(changes).length === 0) return { message: 'Nothing changed.' }
    try {
      await api.updateTopicConfigs(topic.name, changes)
      toast.success(`Updated ${Object.keys(changes).length} setting(s) on ${topic.name}`)
      onChanged()
      return {}
    } catch (error) {
      return { error }
    }
  }, {})

  return (
    <Card title="Configuration" icon={<Settings2 size={16} />}>
      <form action={action} className="stack">
        <p className="hint" style={{ margin: 0 }}>Clear a field and save to restore the broker default.</p>
        {COMMON_KEYS.map(({ key, hint }) => (
          <Field key={key} label={key} hint={hint}>
            <input className="input mono" value={values[key] ?? ''} onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))} placeholder="(broker default)" />
          </Field>
        ))}
        <div className="form-grid">
          <Field label="Other setting name"><input className="input mono" value={customKey} onChange={(e) => setCustomKey(e.target.value)} placeholder="flush.messages" /></Field>
          <Field label="Value"><input className="input mono" value={customValue} onChange={(e) => setCustomValue(e.target.value)} /></Field>
        </div>
        {state.message && <span className="hint">{state.message}</span>}
        {state.error != null && <ErrorState error={state.error} />}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn primary" disabled={pending}>{pending ? <Spinner /> : <Save size={15} />} Save configuration</button>
        </div>
      </form>
    </Card>
  )
}

function PartitionsForm({ topic, onChanged }: { topic: TopicDetails; onChanged: () => void }) {
  const api = useApi()
  const [total, setTotal] = useState(String(topic.partitionCount + 1))

  const [state, action, pending] = useActionState<State, FormData>(async () => {
    const n = Number(total)
    if (!Number.isInteger(n) || n <= topic.partitionCount) {
      return { error: new Error(`Enter a whole number greater than the current ${topic.partitionCount} partitions.`) }
    }
    try {
      await api.increasePartitions(topic.name, n)
      toast.success(`${topic.name} now has ${n} partitions`)
      onChanged()
      return {}
    } catch (error) {
      return { error }
    }
  }, {})

  return (
    <Card title="Add partitions" icon={<Layers size={16} />}>
      <form action={action} className="stack">
        <p className="hint" style={{ margin: 0 }}>
          Partitions can only be added, never removed. Messages with the same key may land in a different partition afterwards.
        </p>
        <div className="row" style={{ alignItems: 'flex-end' }}>
          <Field label={`Total partitions (now ${topic.partitionCount})`}>
            <input className="input" type="number" min={topic.partitionCount + 1} max={1000} value={total} onChange={(e) => setTotal(e.target.value)} />
          </Field>
          <button className="btn" disabled={pending}>{pending ? <Spinner /> : <Layers size={15} />} Increase</button>
        </div>
        {state.error != null && <ErrorState error={state.error} />}
      </form>
    </Card>
  )
}

function PurgeForm({ topic, onChanged }: { topic: TopicDetails; onChanged: () => void }) {
  const api = useApi()
  const [partition, setPartition] = useState('')
  const [before, setBefore] = useState('')
  const [confirmed, setConfirmed] = useState(false)

  const [state, action, pending] = useActionState<State, FormData>(async () => {
    if (before && !partition) return { error: new Error('Choose a partition to use "Delete before offset".') }
    try {
      const result = await api.purgeTopic(topic.name, {
        partition: partition ? Number(partition) : undefined,
        beforeOffset: before ? Number(before) : undefined,
      })
      toast.success(`Purged ${result.partitions.length} partition(s) of ${topic.name}`)
      setConfirmed(false)
      onChanged()
      return {}
    } catch (error) {
      return { error }
    }
  }, {})

  return (
    <Card title="Purge messages" icon={<Eraser size={16} />}>
      <form action={action} className="stack">
        <p className="hint" style={{ margin: 0 }}>
          Deletes messages but keeps the topic. Without options every partition is emptied. Requires
          <code> KAFKA_ADMIN_DELETE_ENABLED=true</code> on the producer.
        </p>
        <div className="form-grid">
          <Field label="Partition (optional)">
            <select className="select" value={partition} onChange={(e) => setPartition(e.target.value)}>
              <option value="">All partitions</option>
              {topic.partitions.map((p) => <option key={p.partition} value={p.partition}>Partition {p.partition} ({p.messageCount ?? 0} msgs)</option>)}
            </select>
          </Field>
          <Field label="Delete before offset (optional)">
            <input className="input" type="number" min={0} value={before} onChange={(e) => setBefore(e.target.value)} placeholder="end of partition" disabled={!partition} />
          </Field>
        </div>
        <label className="toggle">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /> I understand this permanently deletes messages
        </label>
        {state.error != null && <ErrorState error={state.error} />}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn danger" disabled={pending || !confirmed}>{pending ? <Spinner /> : <Eraser size={15} />} Purge</button>
        </div>
      </form>
    </Card>
  )
}
