import { useActionState, useState } from 'react'
import { Link } from 'react-router'
import { Eye, RotateCcw, SkipForward, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { ResetOffsetsResult, ResetPreview, ResetStrategy } from '../api/types'
import { useApi } from '../api/useApi'
import { Badge, Card, ErrorState, Field, Spinner } from './ui'

interface ResetState {
  error?: unknown
  result?: ResetOffsetsResult
}

const STRATEGIES: { value: ResetStrategy; label: string; hint: string }[] = [
  { value: 'EARLIEST', label: 'Earliest', hint: 'Replay everything that is still retained' },
  { value: 'LATEST', label: 'Latest', hint: 'Skip the backlog and wait for new messages' },
  { value: 'OFFSET', label: 'Specific offset', hint: 'Move to an exact offset' },
  { value: 'TIMESTAMP', label: 'Date and time', hint: 'First message at or after a point in time' },
]

/** Reset offsets and delete a consumer group. */
export function GroupManage({
  groupId,
  state,
  topics,
  onChanged,
  onDeleted,
}: {
  groupId: string
  state: string
  topics: string[]
  onChanged: () => void
  onDeleted: () => void
}) {
  const api = useApi()
  const inactive = state === 'EMPTY' || state === 'DEAD'
  const [topic, setTopic] = useState(topics[0] ?? '')
  const [partition, setPartition] = useState('')
  const [strategy, setStrategy] = useState<ResetStrategy>('EARLIEST')
  const [offset, setOffset] = useState('')
  const [when, setWhen] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [deleteConfirmed, setDeleteConfirmed] = useState(false)

  const [preview, setPreview] = useState<ResetPreview>()
  const [previewError, setPreviewError] = useState<unknown>()
  const [previewing, setPreviewing] = useState(false)
  const [skipPartition, setSkipPartition] = useState('0')
  const [skipTopic, setSkipTopic] = useState('')
  const [skipConfirmed, setSkipConfirmed] = useState(false)

  /** Builds the reset request from the form, or an error message. */
  const buildRequest = (): { body?: { topic: string; partition?: number; strategy: ResetStrategy; value?: number }; error?: string } => {
    if (!topic.trim()) return { error: 'Enter a topic.' }
    let value: number | undefined
    if (strategy === 'OFFSET') {
      value = Number(offset)
      if (offset === '' || !Number.isInteger(value) || value < 0) return { error: 'Enter a valid offset (0 or higher).' }
    }
    if (strategy === 'TIMESTAMP') {
      value = new Date(when).getTime()
      if (!when || Number.isNaN(value)) return { error: 'Choose a date and time.' }
    }
    return { body: { topic: topic.trim(), partition: partition ? Number(partition) : undefined, strategy, value } }
  }

  const runPreview = async () => {
    const { body, error } = buildRequest()
    if (!body) {
      setPreview(undefined)
      setPreviewError(new Error(error))
      return
    }
    setPreviewing(true)
    setPreviewError(undefined)
    try {
      setPreview(await api.previewReset(groupId, body))
    } catch (e) {
      setPreview(undefined)
      setPreviewError(e)
    } finally {
      setPreviewing(false)
    }
  }

  const [skipped, skipAction, skipping] = useActionState<{ error?: unknown; result?: ResetOffsetsResult }, FormData>(async () => {
    const p = Number(skipPartition)
    const t = (skipTopic || topic).trim()
    if (!t) return { error: new Error('Enter a topic.') }
    if (!Number.isInteger(p) || p < 0) return { error: new Error('Enter a partition (0 or higher).') }
    try {
      const result = await api.skipNext(groupId, { topic: t, partition: p })
      toast.success(`Skipped the next message of ${t}-${p}`)
      setSkipConfirmed(false)
      onChanged()
      return { result }
    } catch (error) {
      return { error }
    }
  }, {})

  const [reset, resetAction, resetting] = useActionState<ResetState, FormData>(async () => {
    if (!topic.trim()) return { error: new Error('Enter a topic.') }
    let value: number | undefined
    if (strategy === 'OFFSET') {
      value = Number(offset)
      if (offset === '' || !Number.isInteger(value) || value < 0) return { error: new Error('Enter a valid offset (0 or higher).') }
    }
    if (strategy === 'TIMESTAMP') {
      value = new Date(when).getTime()
      if (!when || Number.isNaN(value)) return { error: new Error('Choose a date and time.') }
    }
    try {
      const result = await api.resetOffsets(groupId, {
        topic: topic.trim(),
        partition: partition ? Number(partition) : undefined,
        strategy,
        value,
      })
      toast.success(`Offsets of ${groupId} reset (${result.partitions.length} partition(s))`)
      setConfirmed(false)
      onChanged()
      return { result }
    } catch (error) {
      return { error }
    }
  }, {})

  const [removal, removeAction, removing] = useActionState<{ error?: unknown }, FormData>(async () => {
    try {
      await api.deleteGroup(groupId)
      toast.success(`Consumer group ${groupId} deleted`)
      onDeleted()
      return {}
    } catch (error) {
      return { error }
    }
  }, {})

  return (
    <div className="stack">
      <Card title="Reset offsets" icon={<RotateCcw size={16} />}>
        {!inactive && (
          <div className="error-card warn" style={{ marginBottom: 14 }}>
            <div>
              <h3>Group is {state}</h3>
              <p>
                Kafka only accepts offset changes while a group has no active members. Stop the consumer on the{' '}
                <Link to="/listeners" style={{ textDecoration: 'underline' }}>Listeners page</Link> first.
              </p>
            </div>
          </div>
        )}
        <form action={resetAction} className="stack">
          <div className="form-grid">
            <Field label="Topic">
              <input className="input mono" list={`topics-${groupId}`} value={topic} onChange={(e) => setTopic(e.target.value)} />
              <datalist id={`topics-${groupId}`}>{topics.map((t) => <option key={t} value={t} />)}</datalist>
            </Field>
            <Field label="Partition (optional)">
              <input className="input" type="number" min={0} value={partition} onChange={(e) => setPartition(e.target.value)} placeholder="all partitions" />
            </Field>
            <Field label="Reset to" className="span-2" hint={STRATEGIES.find((s) => s.value === strategy)?.hint}>
              <select className="select" value={strategy} onChange={(e) => setStrategy(e.target.value as ResetStrategy)}>
                {STRATEGIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </Field>
            {strategy === 'OFFSET' && (
              <Field label="Offset" className="span-2">
                <input className="input" type="number" min={0} value={offset} onChange={(e) => setOffset(e.target.value)} />
              </Field>
            )}
            {strategy === 'TIMESTAMP' && (
              <Field label="Date and time (local)" className="span-2">
                <input className="input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
              </Field>
            )}
          </div>
          <label className="toggle">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /> I understand messages may be processed again or skipped
          </label>
          {reset.error != null && <ErrorState error={reset.error} />}
          {reset.result && (
            <div className="result">
              <div className="label" style={{ marginBottom: 6 }}>New offsets</div>
              {reset.result.partitions.map((p) => (
                <div key={p.partition} className="row">
                  <Badge tone="info">P{p.partition}</Badge>
                  <span className="mono">{p.previousOffset ?? '-'} → {p.newOffset}</span>
                </div>
              ))}
            </div>
          )}
          {previewError != null && <ErrorState error={previewError} />}
          {preview && (
            <div className="result">
              <div className="row" style={{ marginBottom: 6 }}>
                <b>Preview (nothing was changed)</b>
                <Badge tone={preview.canApply ? 'ok' : 'warn'}>{preview.canApply ? 'can be applied now' : `group is ${preview.groupState}`}</Badge>
              </div>
              {preview.blockedReason && <div className="hint" style={{ marginBottom: 6 }}>{preview.blockedReason}</div>}
              {preview.partitions.map((p) => (
                <div key={p.partition} className="row">
                  <Badge tone="info">P{p.partition}</Badge>
                  <span className="mono">{p.previousOffset ?? '-'} → {p.newOffset}</span>
                  {p.previousOffset !== undefined && p.newOffset !== p.previousOffset && (
                    <span className="hint">{p.newOffset > p.previousOffset ? `skips ${p.newOffset - p.previousOffset} message(s)` : `replays ${p.previousOffset - p.newOffset} message(s)`}</span>
                  )}
                </div>
              ))}
            </div>
          )}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" disabled={previewing} onClick={runPreview}>
              {previewing ? <Spinner /> : <Eye size={15} />} Preview
            </button>
            <button className="btn primary" disabled={resetting || !confirmed || !inactive}>
              {resetting ? <Spinner /> : <RotateCcw size={15} />} Reset offsets
            </button>
          </div>
        </form>
      </Card>

      <Card title="Skip a message" icon={<SkipForward size={16} />}>
        <form action={skipAction} className="stack">
          <p className="hint" style={{ margin: 0 }}>
            Moves the group past the <b>next</b> message of one partition, for example a message that keeps failing and blocks
            the consumer. The skipped message is not processed. The group must have no active members.
          </p>
          <div className="form-grid">
            <Field label="Topic">
              <input className="input mono" list={`topics-${groupId}`} value={skipTopic || topic} onChange={(e) => setSkipTopic(e.target.value)} />
            </Field>
            <Field label="Partition">
              <input className="input" type="number" min={0} value={skipPartition} onChange={(e) => setSkipPartition(e.target.value)} />
            </Field>
          </div>
          <label className="toggle">
            <input type="checkbox" checked={skipConfirmed} onChange={(e) => setSkipConfirmed(e.target.checked)} /> I understand the skipped message will not be processed
          </label>
          {skipped.error != null && <ErrorState error={skipped.error} />}
          {skipped.result && (
            <div className="result">
              {skipped.result.partitions.map((p) => (
                <div key={p.partition} className="row"><Badge tone="info">P{p.partition}</Badge><span className="mono">{p.previousOffset ?? '-'} → {p.newOffset}</span></div>
              ))}
            </div>
          )}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn" disabled={skipping || !skipConfirmed || !inactive}>{skipping ? <Spinner /> : <SkipForward size={15} />} Skip next message</button>
          </div>
        </form>
      </Card>

      <Card title="Delete group" icon={<Trash2 size={16} />}>        <form action={removeAction} className="stack">
          <p className="hint" style={{ margin: 0 }}>
            Removes the group and its committed offsets. Only possible when the group is empty. Requires
            <code> KAFKA_ADMIN_DELETE_ENABLED=true</code> on the producer.
          </p>
          <label className="toggle">
            <input type="checkbox" checked={deleteConfirmed} onChange={(e) => setDeleteConfirmed(e.target.checked)} /> Delete <b className="mono">{groupId}</b>
          </label>
          {removal.error != null && <ErrorState error={removal.error} />}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn danger" disabled={removing || !deleteConfirmed}>{removing ? <Spinner /> : <Trash2 size={15} />} Delete group</button>
          </div>
        </form>
      </Card>
    </div>
  )
}
