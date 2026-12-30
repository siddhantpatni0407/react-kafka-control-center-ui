import { useState } from 'react'
import { motion } from 'motion/react'
import { Pause, Play, Power, PowerOff, Radio } from 'lucide-react'
import { toast } from 'sonner'
import { describeError } from '../api/http'
import type { ListenerAction, ListenerInfo } from '../api/types'
import { useApi } from '../api/useApi'
import { useQuery } from '../hooks/useQuery'
import { Badge, Card, EmptyState, ErrorState, Modal, Page, PageHeader, RefreshButton, Spinner, TableSkeleton, fadeUp } from '../components/ui'

const stateOf = (l: ListenerInfo) =>
  !l.running ? { label: 'STOPPED', tone: 'bad' as const } : l.paused ? { label: 'PAUSED', tone: 'warn' as const } : { label: 'RUNNING', tone: 'ok' as const }

const VERBS: Record<ListenerAction, string> = { pause: 'paused', resume: 'resumed', stop: 'stopped', start: 'started' }

export default function Listeners() {
  const api = useApi()
  const listeners = useQuery((s) => api.listListeners(s), [api], { intervalMs: 5000 })
  const [busy, setBusy] = useState<string>()
  const [confirmStop, setConfirmStop] = useState<ListenerInfo>()

  const run = async (listener: ListenerInfo, action: ListenerAction) => {
    setBusy(`${listener.id}:${action}`)
    try {
      await api.controlListener(listener.id, action)
      toast.success(`Listener ${listener.id} ${VERBS[action]}`)
    } catch (error) {
      const { title, message } = describeError(error)
      toast.error(title, { description: message })
    } finally {
      setBusy(undefined)
      listeners.reload()
    }
  }

  const Action = ({ l, action, icon, label, danger }: { l: ListenerInfo; action: ListenerAction; icon: React.ReactNode; label: string; danger?: boolean }) => (
    <button
      className={`btn sm ${danger ? 'danger' : ''}`}
      disabled={!!busy}
      onClick={() => (action === 'stop' ? setConfirmStop(l) : run(l, action))}
    >
      {busy === `${l.id}:${action}` ? <Spinner size={14} /> : icon} {label}
    </button>
  )

  return (
    <Page>
      <PageHeader title="Listeners" subtitle="Pause, resume, stop or start the consumer's Kafka listeners">
        <RefreshButton onClick={listeners.reload} busy={listeners.fetching} />
      </PageHeader>

      <Card className="" title="How it works" icon={<Radio size={16} />}>
        <p style={{ margin: 0 }} className="muted">
          <b>Pause</b> stops fetching but keeps the consumer in its group. <b>Stop</b> leaves the group, which makes the
          group EMPTY. That is required before you can reset its offsets on the Consumer Groups page. Control actions use the
          admin credentials from Settings.
        </p>
      </Card>

      <div style={{ marginTop: 16 }}>
        {listeners.loading ? (
          <TableSkeleton rows={3} />
        ) : listeners.error && !listeners.data ? (
          <ErrorState error={listeners.error} onRetry={listeners.reload} />
        ) : !listeners.data?.length ? (
          <Card><EmptyState title="No listeners registered" /></Card>
        ) : (
          <div className="grid cols-2">
            {listeners.data.map((l) => {
              const s = stateOf(l)
              return (
                <motion.section key={l.id} className="card hover" variants={fadeUp} initial="hidden" animate="show" layout>
                  <div className="row">
                    <h2 style={{ margin: 0, fontSize: 15 }} className="mono">{l.id}</h2>
                    <span className="spacer" />
                    <Badge tone={s.tone}>{s.label}</Badge>
                  </div>
                  <dl className="kv" style={{ margin: '14px 0' }}>
                    <dt>Group</dt><dd className="mono">{l.groupId}</dd>
                    <dt>Topics</dt><dd className="mono">{l.topics.join(', ') || '-'}</dd>
                    <dt>Partitions</dt>
                    <dd>
                      {l.assignedPartitions.length === 0 ? <span className="muted">none assigned</span> : (
                        <span className="chips">{l.assignedPartitions.map((p) => <Badge key={p} tone="info">{p}</Badge>)}</span>
                      )}
                    </dd>
                  </dl>
                  <div className="row">
                    {l.running && !l.paused && <Action l={l} action="pause" icon={<Pause size={14} />} label="Pause" />}
                    {l.running && l.paused && <Action l={l} action="resume" icon={<Play size={14} />} label="Resume" />}
                    {l.running && <Action l={l} action="stop" icon={<PowerOff size={14} />} label="Stop" danger />}
                    {!l.running && <Action l={l} action="start" icon={<Power size={14} />} label="Start" />}
                  </div>
                </motion.section>
              )
            })}
          </div>
        )}
      </div>

      <Modal open={!!confirmStop} onClose={() => setConfirmStop(undefined)} title="Stop listener?">
        <p>
          <b className="mono">{confirmStop?.id}</b> stops consuming and leaves group <b className="mono">{confirmStop?.groupId}</b>.
          Messages keep accumulating in Kafka until you start it again.
        </p>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn" onClick={() => setConfirmStop(undefined)}>Cancel</button>
          <button
            className="btn danger"
            onClick={() => {
              const l = confirmStop
              setConfirmStop(undefined)
              if (l) void run(l, 'stop')
            }}
          >
            <PowerOff size={15} /> Stop listener
          </button>
        </div>
      </Modal>
    </Page>
  )
}
