import { useActionState, useState } from 'react'
import { useSearchParams } from 'react-router'
import { motion } from 'motion/react'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Database, Download, Filter, GitBranch, ListChecks, RotateCw, Search, X } from 'lucide-react'
import { toast } from 'sonner'
import { describeError } from '../api/http'
import type { EventResponse, EventSearchParams } from '../api/types'
import { useApi } from '../api/useApi'
import { useQuery } from '../hooks/useQuery'
import { saveBlob, stampedName } from '../utils/download'
import {
  Badge,
  Card,
  CopyButton,
  Field,
  EmptyState,
  ErrorState,
  JsonView,
  KeyValue,
  Modal,
  Page,
  PageHeader,
  RefreshButton,
  Segmented,
  Spinner,
  TableSkeleton,
  fmtAgo,
  fmtDate,
  fmtNumber,
} from '../components/ui'

type StatusFilter = '' | 'PROCESSED' | 'FAILED'

const COLUMNS: { field: string; label: string }[] = [
  { field: 'receivedAt', label: 'Received' },
  { field: 'eventType', label: 'Type' },
  { field: 'kafkaPartition', label: 'Partition' },
  { field: 'kafkaOffset', label: 'Offset' },
]

interface Filters {
  eventType: string
  topic: string
  partition: string
  from: string
  to: string
  correlationId: string
  text: string
}

const EMPTY_FILTERS: Filters = { eventType: '', topic: '', partition: '', from: '', to: '', correlationId: '', text: '' }

/** Converts the form values to API parameters. Local date-times become UTC instants. */
function toParams(f: Filters): EventSearchParams {
  const iso = (v: string) => (v ? new Date(v).toISOString() : undefined)
  return {
    eventType: f.eventType.trim() || undefined,
    topic: f.topic.trim() || undefined,
    partition: f.partition !== '' ? Number(f.partition) : undefined,
    from: iso(f.from),
    to: iso(f.to),
    correlationId: f.correlationId.trim() || undefined,
    text: f.text.trim() || undefined,
  }
}

export default function Events() {
  const api = useApi()
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') ?? '') as StatusFilter
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(20)
  const [sortField, setSortField] = useState('receivedAt')
  const [dir, setDir] = useState<'asc' | 'desc'>('desc')
  const [live, setLive] = useState(false)
  const [selected, setSelected] = useState<EventResponse>()
  const [exporting, setExporting] = useState<'csv' | 'json'>()
  const [replaying, setReplaying] = useState(false)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [bulkType, setBulkType] = useState('')
  const [bulkLimit, setBulkLimit] = useState('50')

  const exportFile = async (format: 'csv' | 'json') => {
    setExporting(format)
    try {
      const blob = await api.exportEvents({ ...toParams(filters), status: status || undefined, format, limit: 10000 })
      saveBlob(blob, stampedName('events', format))
      toast.success(`Events exported as ${format.toUpperCase()}`, { description: 'Uses the current tab and filters. At most 10,000 rows.' })
    } catch (error) {
      const { title, message } = describeError(error)
      toast.error(title, { description: message })
    } finally {
      setExporting(undefined)
    }
  }

  const replayOne = async (event: EventResponse) => {
    setReplaying(true)
    try {
      const r = await api.replayEvent(event.eventId)
      toast.success('Event sent for processing again', { description: `Partition ${r.partition}, offset ${r.offset}. The result appears in a few seconds.` })
      setSelected(undefined)
      setTimeout(events.reload, 3000)
    } catch (error) {
      const { title, message } = describeError(error)
      toast.error(title, { description: message })
    } finally {
      setReplaying(false)
    }
  }

  const replayMany = async () => {
    const limit = Number(bulkLimit)
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      toast.error('Invalid limit', { description: 'Enter a whole number between 1 and 100.' })
      return
    }
    setReplaying(true)
    try {
      const r = await api.replayFailed({ eventType: bulkType.trim() || undefined, limit })
      if (r.failed) toast.warning(`${r.replayed} replayed, ${r.failed} could not be replayed`, { description: r.errors.slice(0, 2).join(' | ') })
      else toast.success(`${r.replayed} failed event(s) sent for processing again`)
      setBulkOpen(false)
      setTimeout(events.reload, 3000)
    } catch (error) {
      const { title, message } = describeError(error)
      toast.error(title, { description: message })
    } finally {
      setReplaying(false)
    }
  }

  const openById = async (eventId: string) => {
    try {
      setSelected(await api.getEvent(eventId))
    } catch (error) {
      toast.error('Event not found', { description: describeError(error).message })
    }
  }
  const sort = `${sortField},${dir}`
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS)
  const [draft, setDraft] = useState<Filters>(EMPTY_FILTERS)
  const [showFilters, setShowFilters] = useState(false)
  const activeFilters = Object.values(filters).filter((v) => v !== '').length

  // Values used to suggest filter inputs (event types and topics that exist).
  const facets = useQuery(async (s) => ({ topics: await api.eventTopics(s), stats: await api.consumerStats(s) }), [api])

  const events = useQuery(
    (s) => api.searchEvents({ ...toParams(filters), status: status || undefined, page, size, sort }, s),
    [api, status, page, size, sort, filters],
    { intervalMs: live ? 4000 : undefined },
  )

  const [lookup, lookupAction, lookupPending] = useActionState<{ error?: unknown }, FormData>(async (_p, form) => {
    const id = String(form.get('eventId') ?? '').trim()
    if (!id) return {}
    try {
      setSelected(await api.getEvent(id))
      return {}
    } catch (error) {
      toast.error('Event not found', { description: error instanceof Error ? error.message : undefined })
      return { error }
    }
  }, {})

  const setStatus = (value: StatusFilter) => {
    setPage(0)
    setParams(value ? { status: value } : {})
  }

  const toggleSort = (field: string) => {
    if (field === sortField) setDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    else {
      setSortField(field)
      setDir('desc')
    }
    setPage(0)
  }

  const data = events.data

  return (
    <Page>
      <PageHeader title="Stored Events" subtitle="Events consumed from Kafka and stored by the consumer service">
        <label className="toggle">
          <input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} /> Live (4s)
        </label>
        <button className="btn" onClick={() => exportFile('csv')} disabled={!!exporting} title="Download the current tab and filters">
          {exporting === 'csv' ? <Spinner size={15} /> : <Download size={15} />} CSV
        </button>
        <button className="btn" onClick={() => exportFile('json')} disabled={!!exporting} title="Download the current tab and filters">
          {exporting === 'json' ? <Spinner size={15} /> : <Download size={15} />} JSON
        </button>
        <RefreshButton onClick={events.reload} busy={events.fetching} />
      </PageHeader>

      {status === 'FAILED' && (
        <div style={{ marginBottom: 16 }}>
          <FailureSummaryCard onOpen={openById} onReplayAll={() => setBulkOpen(true)} version={events.updatedAt} />
        </div>
      )}

      <Card>
        <div className="row" style={{ marginBottom: 16 }}>
          <Segmented<StatusFilter>
            value={status}
            onChange={setStatus}
            options={[
              { value: '', label: 'All' },
              { value: 'PROCESSED', label: 'Processed' },
              { value: 'FAILED', label: 'Failed' },
            ]}
          />
          <span className="spacer" />
          <form action={lookupAction} className="row">
            <div className="search">
              <Search size={16} />
              <input className="input" name="eventId" placeholder="Find by event ID…" aria-label="Event ID" style={{ width: 280 }} aria-invalid={!!lookup.error} />
            </div>
            <button className="btn" disabled={lookupPending}>{lookupPending ? <Spinner /> : 'Open'}</button>
          </form>
        </div>

        <div className="row" style={{ marginBottom: 14 }}>
          <button className="btn sm" onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
            <Filter size={14} /> Filters {activeFilters > 0 && <Badge tone="info">{activeFilters}</Badge>}
          </button>
          {activeFilters > 0 && (
            <button className="btn sm ghost" onClick={() => { setFilters(EMPTY_FILTERS); setDraft(EMPTY_FILTERS); setPage(0) }}>
              <X size={14} /> Clear filters
            </button>
          )}
        </div>
        {showFilters && (
          <form
            className="stack"
            style={{ marginBottom: 16, padding: 16, border: '1px solid var(--border)', borderRadius: 14 }}
            onSubmit={(e) => { e.preventDefault(); setFilters(draft); setPage(0) }}
          >
            <div className="grid cols-3">
              <Field label="Event type">
                <input className="input" list="f-types" value={draft.eventType} onChange={(e) => setDraft({ ...draft, eventType: e.target.value })} placeholder="ORDER_CREATED" />
                <datalist id="f-types">{Object.keys(facets.data?.stats.storedByEventType ?? {}).map((t) => <option key={t} value={t} />)}</datalist>
              </Field>
              <Field label="Topic">
                <input className="input" list="f-topics" value={draft.topic} onChange={(e) => setDraft({ ...draft, topic: e.target.value })} />
                <datalist id="f-topics">{(facets.data?.topics ?? []).map((t) => <option key={t} value={t} />)}</datalist>
              </Field>
              <Field label="Partition">
                <input className="input" type="number" min={0} value={draft.partition} onChange={(e) => setDraft({ ...draft, partition: e.target.value })} />
              </Field>
              <Field label="Received from">
                <input className="input" type="datetime-local" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
              </Field>
              <Field label="Received until">
                <input className="input" type="datetime-local" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
              </Field>
              <Field label="Correlation ID">
                <input className="input mono" value={draft.correlationId} onChange={(e) => setDraft({ ...draft, correlationId: e.target.value })} />
              </Field>
              <Field label="Text in event ID or payload" className="span-2">
                <input className="input" value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} placeholder="CUST-1001" />
              </Field>
            </div>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={() => setDraft(EMPTY_FILTERS)}>Reset</button>
              <button className="btn primary"><Search size={15} /> Apply filters</button>
            </div>
          </form>
        )}

        {events.loading ? (          <TableSkeleton rows={8} />
        ) : events.error && !data ? (
          <ErrorState error={events.error} onRetry={events.reload} />
        ) : !data || data.content.length === 0 ? (
          <EmptyState icon={<Database size={34} />} title="No events found" hint={status ? `There are no ${status.toLowerCase()} events.` : 'Publish a message and it will show up here.'} />
        ) : (
          <>
            {events.error && <div style={{ marginBottom: 12 }}><ErrorState error={events.error} onRetry={events.reload} /></div>}
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Event ID</th>
                    {COLUMNS.map((c) => (
                      <th key={c.field} className="sortable" onClick={() => toggleSort(c.field)} aria-sort={c.field === sortField ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                        <span className="row" style={{ gap: 4 }}>
                          {c.label}
                          {c.field === sortField && (dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                        </span>
                      </th>
                    ))}
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.content.map((e, i) => (
                    <motion.tr
                      key={e.id}
                      className="clickable"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i, 10) * 0.02 }}
                      onClick={() => setSelected(e)}
                      tabIndex={0}
                      onKeyDown={(ev) => ev.key === 'Enter' && setSelected(e)}
                    >
                      <td className="mono truncate" title={e.eventId}>{e.eventId}</td>
                      <td>{e.eventType}</td>
                      <td title={fmtDate(e.receivedAt)}>{fmtAgo(e.receivedAt)}</td>
                      <td>{e.kafkaPartition}</td>
                      <td>{fmtNumber(e.kafkaOffset)}</td>
                      <td><Badge tone={e.processingStatus === 'PROCESSED' ? 'ok' : 'bad'}>{e.processingStatus}</Badge></td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pager">
              <span className="muted">
                {fmtNumber(data.totalElements)} events · page {data.page + 1} of {Math.max(1, data.totalPages)}
              </span>
              <div className="row">
                <select className="select" style={{ width: 110 }} value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(0) }} aria-label="Page size">
                  {[10, 20, 50, 100].map((n) => <option key={n} value={n}>{n} / page</option>)}
                </select>
                <button className="btn icon" disabled={page === 0} onClick={() => setPage((p) => p - 1)} aria-label="Previous page"><ChevronLeft size={16} /></button>
                <button className="btn icon" disabled={page + 1 >= data.totalPages} onClick={() => setPage((p) => p + 1)} aria-label="Next page"><ChevronRight size={16} /></button>
              </div>
            </div>
          </>
        )}
      </Card>

      <Modal open={bulkOpen} onClose={() => setBulkOpen(false)} title="Replay failed events">
        <div className="stack">
          <p style={{ margin: 0 }}>
            Sends the <b>oldest</b> failed events back to the main topic so they are processed again. Events that fail again
            stay FAILED with the new error. Use this after you fixed the cause.
          </p>
          <div className="form-grid">
            <Field label="Event type (optional)" hint="Empty = all types"><input className="input" value={bulkType} onChange={(e) => setBulkType(e.target.value)} placeholder="ORDER_CREATED" /></Field>
            <Field label="How many (1-100)"><input className="input" type="number" min={1} max={100} value={bulkLimit} onChange={(e) => setBulkLimit(e.target.value)} /></Field>
          </div>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn" onClick={() => setBulkOpen(false)}>Cancel</button>
            <button className="btn primary" disabled={replaying} onClick={replayMany}>{replaying ? <Spinner size={15} /> : <RotateCw size={15} />} Replay</button>
          </div>
        </div>
      </Modal>

      <Modal open={!!selected} onClose={() => setSelected(undefined)} title="Event details" side>
        {selected && (
          <div className="stack">
            <KeyValue
              items={[
                ['Event ID', <span className="mono">{selected.eventId} <CopyButton text={selected.eventId} /></span>],
                ['Status', <Badge tone={selected.processingStatus === 'PROCESSED' ? 'ok' : 'bad'}>{selected.processingStatus}</Badge>],
                ['Type', selected.eventType],
                ['Source', selected.sourceService ?? '-'],
                ['Topic', <span className="mono">{selected.kafkaTopic}</span>],
                ['Partition / offset', `${selected.kafkaPartition} / ${selected.kafkaOffset}`],
                ['Correlation ID', <span className="mono">{selected.correlationId ?? '-'}</span>],
                ['Received', fmtDate(selected.receivedAt)],
                ['Processed', fmtDate(selected.processedAt)],
              ]}
            />
            {selected.errorMessage && (
              <div className="error-card"><div><h3>Processing error</h3><p>{selected.errorMessage}</p></div></div>
            )}
            {selected.processingStatus === 'FAILED' && (
              <div className="card" style={{ padding: 14 }}>
                <div className="row">
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <b>Replay this event</b>
                    <div className="hint">Sends it to the main topic again. If the cause is fixed it becomes PROCESSED, otherwise it stays FAILED with the new error.</div>
                  </div>
                  <button className="btn primary" disabled={replaying} onClick={() => replayOne(selected)}>
                    {replaying ? <Spinner size={15} /> : <RotateCw size={15} />} Replay
                  </button>
                </div>
              </div>
            )}
            <h3>Payload</h3>
            <JsonView text={selected.eventPayload} />
            {selected.correlationId && (
              <>
                <h3><GitBranch size={15} style={{ verticalAlign: -2 }} /> Request flow</h3>
                <FlowPanel correlationId={selected.correlationId} currentId={selected.eventId} onOpen={setSelected} />
              </>
            )}          </div>
        )}
      </Modal>
    </Page>
  )
}

/** Every event that shares a correlation id, so one request can be followed end to end. */
function FlowPanel({ correlationId, currentId, onOpen }: { correlationId: string; currentId: string; onOpen: (e: EventResponse) => void }) {
  const api = useApi()
  const flow = useQuery((s) => api.eventsByCorrelation(correlationId, s), [api, correlationId])
  if (flow.loading) return <TableSkeleton rows={2} />
  if (flow.error && !flow.data) return <ErrorState error={flow.error} onRetry={flow.reload} />
  const items = flow.data ?? []
  if (items.length <= 1) return <p className="muted" style={{ margin: 0 }}>This is the only event with this correlation ID.</p>
  return (
    <div className="stack" style={{ gap: 8 }}>
      {items.map((e) => (
        <button key={e.id} className="btn" style={{ justifyContent: 'flex-start' }} disabled={e.eventId === currentId} onClick={() => onOpen(e)}>
          <Badge tone={e.processingStatus === 'PROCESSED' ? 'ok' : 'bad'}>{e.processingStatus}</Badge>
          <span>{e.eventType}</span>
          <span className="mono muted truncate">{e.eventId}</span>
        </button>
      ))}
    </div>
  )
}
/** Failed events grouped by cause, most frequent first. */
function FailureSummaryCard({ onOpen, onReplayAll, version }: { onOpen: (eventId: string) => void; onReplayAll: () => void; version?: number }) {
  const api = useApi()
  const summary = useQuery((s) => api.failureSummary(10, s), [api, version])
  const data = summary.data
  return (
    <Card
      title="Why events fail"
      icon={<ListChecks size={16} />}
      action={data && data.totalFailed > 0 ? <button className="btn sm primary" onClick={onReplayAll}><RotateCw size={14} /> Replay failed events</button> : undefined}
    >
      {summary.loading ? (
        <TableSkeleton rows={2} />
      ) : summary.error && !data ? (
        <ErrorState error={summary.error} onRetry={summary.reload} />
      ) : !data || data.items.length === 0 ? (
        <p className="muted" style={{ margin: 0 }}>No failed events. Nothing to fix.</p>
      ) : (
        <div className="stack" style={{ gap: 10 }}>
          <p className="hint" style={{ margin: 0 }}>
            {fmtNumber(data.totalFailed)} failed event(s) in {data.groups} group(s). Ids and numbers in the message are replaced by placeholders so similar errors count together.
          </p>
          {data.items.map((g) => (
            <div key={g.reason} className="row" style={{ alignItems: 'flex-start', borderTop: '1px solid var(--border)', paddingTop: 10 }}>
              <Badge tone="bad">{fmtNumber(g.count)}×</Badge>
              <div style={{ flex: 1, minWidth: 220 }}>
                <div className="mono" style={{ wordBreak: 'break-word', fontSize: 12.5 }}>{g.reason}</div>
                <div className="hint">{g.eventTypes.join(', ')} · last {fmtAgo(g.lastSeen)}</div>
              </div>
              <button className="btn sm" onClick={() => onOpen(g.sampleEventId)}>Open example</button>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}