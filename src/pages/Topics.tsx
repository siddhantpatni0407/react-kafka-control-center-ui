import { startTransition, useActionState, useDeferredValue, useOptimistic, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Eye, ListTree, Plus, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { describeError } from '../api/http'
import type { CreateTopicRequest, TopicSummary } from '../api/types'
import { useApi } from '../api/useApi'
import { useQuery } from '../hooks/useQuery'
import { TopicManage } from '../components/TopicManage'
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  Field,
  KeyValue,
  Modal,
  Page,
  PageHeader,
  RefreshButton,
  Spinner,
  TableSkeleton,
  fmtNumber,
} from '../components/ui'

interface CreateState {
  error?: unknown
  fieldErrors?: Record<string, string>
  created?: string
}

export default function Topics() {
  const api = useApi()
  const topics = useQuery((s) => api.listTopics(s), [api])
  const [search, setSearch] = useState('')
  const deferredSearch = useDeferredValue(search)
  const [showInternal, setShowInternal] = useState(false)
  const [creating, setCreating] = useState(false)
  const [viewing, setViewing] = useState<string>()
  const [deleting, setDeleting] = useState<string>()

  // Optimistic list: a deleted topic disappears immediately and comes back if the call fails.
  const [optimisticTopics, removeOptimistic] = useOptimistic<TopicSummary[], string>(
    topics.data ?? [],
    (current, name) => current.filter((t) => t.name !== name),
  )

  const visible = optimisticTopics
    .filter((t) => showInternal || !t.internal)
    .filter((t) => t.name.toLowerCase().includes(deferredSearch.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name))

  const [createState, createAction, creatingPending] = useActionState<CreateState, FormData>(
    async (_prev, form) => {
      const topicName = String(form.get('topicName') ?? '').trim()
      const partitions = Number(form.get('partitions'))
      const replicationFactor = Number(form.get('replicationFactor'))
      const retentionDays = String(form.get('retentionDays') ?? '').trim()

      const fieldErrors: Record<string, string> = {}
      if (!/^[A-Za-z0-9._-]+$/.test(topicName)) fieldErrors.topicName = 'Use letters, digits, ".", "_" or "-" only.'
      if (!Number.isInteger(partitions) || partitions < 1 || partitions > 1000) fieldErrors.partitions = 'Between 1 and 1000.'
      if (!Number.isInteger(replicationFactor) || replicationFactor < 1 || replicationFactor > 10) fieldErrors.replicationFactor = 'Between 1 and 10.'
      if (retentionDays && !(Number(retentionDays) > 0)) fieldErrors.retentionDays = 'Must be a positive number.'
      if (Object.keys(fieldErrors).length) return { fieldErrors }

      const body: CreateTopicRequest = { topicName, partitions, replicationFactor }
      if (retentionDays) body.configs = { 'retention.ms': String(Math.round(Number(retentionDays) * 86_400_000)) }
      try {
        await api.createTopic(body)
        toast.success(`Topic "${topicName}" created`)
        topics.reload()
        setCreating(false)
        return { created: topicName }
      } catch (error) {
        return { error }
      }
    },
    {},
  )

  const confirmDelete = (name: string) => {
    setDeleting(undefined)
    startTransition(async () => {
      removeOptimistic(name)
      try {
        await api.deleteTopic(name)
        toast.success(`Topic "${name}" deleted`)
      } catch (error) {
        const { title, message } = describeError(error)
        toast.error(title, { description: message })
      } finally {
        topics.reload()
      }
    })
  }

  return (
    <Page>
      <PageHeader title="Topics" subtitle="Create, inspect and delete Kafka topics">
        <RefreshButton onClick={topics.reload} busy={topics.fetching} />
        <button className="btn primary" onClick={() => setCreating(true)}>
          <Plus size={16} /> New topic
        </button>
      </PageHeader>

      <Card>
        <div className="row" style={{ marginBottom: 14 }}>
          <div className="search" style={{ flex: 1, minWidth: 220 }}>
            <Search size={16} />
            <input className="input" placeholder="Search topics…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search topics" />
          </div>
          <label className="toggle">
            <input type="checkbox" checked={showInternal} onChange={(e) => setShowInternal(e.target.checked)} /> Show internal topics
          </label>
        </div>

        {topics.loading ? (
          <TableSkeleton />
        ) : topics.error && !topics.data ? (
          <ErrorState error={topics.error} onRetry={topics.reload} />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={<ListTree size={34} />}
            title={search ? 'No topic matches your search' : 'No topics yet'}
            hint={search ? undefined : 'Create a topic to start publishing messages.'}
          />
        ) : (
          <>
            {topics.error && <div style={{ marginBottom: 12 }}><ErrorState error={topics.error} onRetry={topics.reload} /></div>}
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Name</th><th>Type</th><th style={{ width: 150 }} /></tr>
                </thead>
                <tbody>
                  <AnimatePresence initial={false}>
                    {visible.map((t) => (
                      <motion.tr key={t.name} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, x: -30 }}>
                        <td className="mono">{t.name}</td>
                        <td>{t.internal ? <Badge tone="muted">internal</Badge> : <Badge tone="info">user</Badge>}</td>
                        <td>
                          <div className="row" style={{ justifyContent: 'flex-end' }}>
                            <button className="btn sm" onClick={() => setViewing(t.name)}><Eye size={14} /> Details</button>
                            {!t.internal && (
                              <button className="btn sm danger" onClick={() => setDeleting(t.name)} aria-label={`Delete ${t.name}`}>
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </td>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      <Modal open={creating} onClose={() => setCreating(false)} title="Create topic">
        <form action={createAction} className="stack">
          <Field label="Topic name" error={createState.fieldErrors?.topicName} hint="Letters, digits, dot, underscore and dash.">
            <input className="input" name="topicName" placeholder="orders_events" autoFocus required aria-invalid={!!createState.fieldErrors?.topicName} />
          </Field>
          <div className="form-grid">
            <Field label="Partitions" error={createState.fieldErrors?.partitions}>
              <input className="input" name="partitions" type="number" defaultValue={3} min={1} max={1000} />
            </Field>
            <Field label="Replication factor" error={createState.fieldErrors?.replicationFactor} hint="Cannot exceed the number of brokers.">
              <input className="input" name="replicationFactor" type="number" defaultValue={1} min={1} max={10} />
            </Field>
            <Field label="Retention (days, optional)" error={createState.fieldErrors?.retentionDays} className="span-2">
              <input className="input" name="retentionDays" type="number" step="any" placeholder="7" />
            </Field>
          </div>
          {createState.error != null && <ErrorState error={createState.error} />}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setCreating(false)}>Cancel</button>
            <button className="btn primary" disabled={creatingPending}>
              {creatingPending ? <Spinner /> : <Plus size={16} />} Create topic
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={!!deleting} onClose={() => setDeleting(undefined)} title="Delete topic?">
        <p>
          Topic <b className="mono">{deleting}</b> and all its messages will be permanently removed.
          Deletion must be enabled on the producer service (<code>KAFKA_ADMIN_DELETE_ENABLED=true</code>).
        </p>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn" onClick={() => setDeleting(undefined)}>Cancel</button>
          <button className="btn danger" onClick={() => deleting && confirmDelete(deleting)}><Trash2 size={15} /> Delete</button>
        </div>
      </Modal>

      <Modal open={!!viewing} onClose={() => setViewing(undefined)} title={viewing ?? ''} side>
        {viewing && <TopicDetailsPanel name={viewing} onChanged={topics.reload} />}
      </Modal>
    </Page>
  )
}

function TopicDetailsPanel({ name, onChanged }: { name: string; onChanged: () => void }) {
  const api = useApi()
  const details = useQuery((s) => api.getTopic(name, s), [api, name])
  if (details.loading) return <TableSkeleton rows={6} />
  if (details.error && !details.data) return <ErrorState error={details.error} onRetry={details.reload} />
  const t = details.data
  if (!t) return null
  const total = t.partitions.reduce((sum, p) => sum + (p.messageCount ?? 0), 0)
  return (
    <div className="stack">
      <KeyValue
        items={[
          ['Topic ID', <span className="mono">{t.topicId ?? '-'}</span>],
          ['Partitions', t.partitionCount],
          ['Replication factor', t.replicationFactor],
          ['Messages (approx.)', fmtNumber(total)],
        ]}
      />
      <h3>Partitions</h3>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>#</th><th>Leader</th><th>Replicas</th><th>ISR</th><th>Begin</th><th>End</th><th>Messages</th></tr>
          </thead>
          <tbody>
            {t.partitions.map((p) => (
              <tr key={p.partition}>
                <td>{p.partition}</td>
                <td>{p.leader ?? '-'}</td>
                <td>{p.replicas.join(', ')}</td>
                <td>{p.inSyncReplicas.join(', ')}</td>
                <td>{fmtNumber(p.beginningOffset)}</td>
                <td>{fmtNumber(p.endOffset)}</td>
                <td>{fmtNumber(p.messageCount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Configuration</h3>
      <KeyValue items={Object.entries(t.configs ?? {}).map(([k, v]) => [k, <span className="mono">{v}</span>])} />
      {!t.internal && (
        <>
          <h3>Manage</h3>
          <TopicManage
            topic={t}
            onChanged={() => {
              details.reload()
              onChanged()
            }}
          />
        </>
      )}
    </div>
  )
}
