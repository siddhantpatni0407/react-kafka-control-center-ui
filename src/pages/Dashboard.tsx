import { Link } from 'react-router'
import { motion } from 'motion/react'
import { Activity, Boxes, CheckCircle2, Database, ListTree, Radio, Send, Server, Users, XCircle, Zap } from 'lucide-react'
import { useApi } from '../api/useApi'
import { useSettings } from '../settings/SettingsContext'
import { useQuery } from '../hooks/useQuery'
import { TimelineChart } from '../components/TimelineChart'
import { useServiceStatus, type ServiceStatus } from '../status/ServiceStatusContext'
import {
  Badge,
  BarRow,
  Card,
  ErrorState,
  KeyValue,
  Page,
  PageHeader,
  RefreshButton,
  Skeleton,
  StatCard,
  StatusDot,
  fadeUp,
  fmtAgo,
} from '../components/ui'

function ServiceCard({ name, status, url }: { name: string; status: ServiceStatus; url: string }) {
  const tone = status.state === 'up' ? 'ok' : status.state === 'checking' ? 'muted' : status.state === 'degraded' ? 'warn' : 'bad'
  const label = { up: 'UP', checking: 'CHECKING', degraded: 'DEGRADED', unreachable: 'NOT RESPONDING' }[status.state]
  const components = Object.entries(status.health?.components ?? {}).filter(([n]) => ['kafka', 'db', 'diskSpace'].includes(n))
  return (
    <Card hover>
      <div className="row">
        <StatusDot tone={tone} />
        <h2 style={{ margin: 0 }}>{name}</h2>
        <span className="spacer" />
        <Badge tone={tone}>{label}</Badge>
      </div>
      <div className="hint mono" style={{ margin: '6px 0 12px' }}>{url}</div>
      {status.state === 'checking' && <Skeleton height={20} />}
      {status.message && status.state !== 'up' && <p style={{ margin: 0, color: 'var(--warn)' }}>{status.message}</p>}
      {components.length > 0 && (
        <div className="chips">
          {components.map(([n, c]) => (
            <Badge key={n} tone={c.status === 'UP' ? 'ok' : 'bad'}>{n}: {c.status}</Badge>
          ))}
        </div>
      )}
    </Card>
  )
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export default function Dashboard() {
  const api = useApi()
  const { settings } = useSettings()
  const { producer, consumer } = useServiceStatus()
  const topics = useQuery((s) => api.listTopics(s), [api], { intervalMs: 15000 })
  const groups = useQuery((s) => api.listGroups(s), [api], { intervalMs: 15000 })
  const stats = useQuery((s) => api.consumerStats(s), [api], { intervalMs: 5000 })
  const cluster = useQuery((s) => api.cluster(s), [api], { intervalMs: 15000 })
  const timeline = useQuery((s) => api.eventTimeline(24, s), [api], { intervalMs: 30000 })

  const allUp = producer.state === 'up' && consumer.state === 'up'
  const s = stats.data
  const types = Object.entries(s?.storedByEventType ?? {}).sort((a, b) => b[1] - a[1])
  const maxType = Math.max(0, ...types.map(([, v]) => v))
  const userTopics = topics.data?.filter((t) => !t.internal).length
  const failureRate = s && s.storedTotal ? ((s.storedFailed / s.storedTotal) * 100).toFixed(1) : '0.0'

  const refreshAll = () => {
    topics.reload()
    groups.reload()
    stats.reload()
    cluster.reload()
    timeline.reload()
  }

  return (
    <Page>
      <PageHeader title="Dashboard" subtitle="Live overview of the Kafka producer and consumer services">
        <RefreshButton onClick={refreshAll} busy={topics.fetching || groups.fetching || stats.fetching} />
      </PageHeader>

      <motion.div className="hero" variants={fadeUp} initial="hidden" animate="show">
        <div className="hero-orb"><Activity size={30} /></div>
        <div>
          <h2>{greeting()}, welcome back</h2>
          <p>
            {allUp
              ? 'Producer and consumer are healthy. Everything is flowing.'
              : 'One or more services need attention. Check the status cards below.'}
          </p>
        </div>
      </motion.div>

      <div className="grid cols-2" style={{ marginBottom: 16 }}>
        <ServiceCard name="Producer Service" status={producer} url={settings.producerUrl} />
        <ServiceCard name="Consumer Service" status={consumer} url={settings.consumerUrl} />
      </div>

      <div className="grid cols-4" style={{ marginBottom: 16 }}>
        <StatCard label="Topics" value={userTopics} loading={topics.loading} error={!!topics.error} icon={<ListTree size={20} />} />
        <StatCard label="Consumer groups" value={groups.data?.length} loading={groups.loading} error={!!groups.error} icon={<Users size={20} />} />
        <StatCard label="Stored events" value={s?.storedTotal} loading={stats.loading} error={!!stats.error} icon={<Database size={20} />} />
        <StatCard label="New messages since start" hint="Retries not included" value={s?.runtimeConsumed} loading={stats.loading} error={!!stats.error} icon={<Zap size={20} />} />
      </div>

      {(topics.error || groups.error) && (
        <div className="stack" style={{ marginBottom: 16 }}>
          {topics.error && <ErrorState error={topics.error} onRetry={topics.reload} />}
          {groups.error && topics.error?.message !== groups.error.message && <ErrorState error={groups.error} onRetry={groups.reload} />}
        </div>
      )}

      <div className="grid cols-2">
        <Card title="Processing outcome" icon={<Radio size={16} />}>
          {stats.error && !s ? (
            <ErrorState error={stats.error} onRetry={stats.reload} />
          ) : !s ? (
            <Skeleton height={140} />
          ) : (
            <>
              <BarRow label="Processed" value={s.storedProcessed} max={s.storedTotal} tone="ok" />
              <BarRow label="Failed (DLT)" value={s.storedFailed} max={s.storedTotal} tone="bad" />
              <hr style={{ borderColor: 'var(--border)', margin: '14px 0' }} />
              <KeyValue
                items={[
                  ['Failure rate', `${failureRate}%`],
                  ['Last processed', fmtAgo(s.lastProcessedAt)],
                  ['Duplicates skipped', String(s.runtimeDuplicates)],
                  ['Retry attempts (in place)', String(s.runtimeRetryAttemptsInPlace)],
                  ['Retry attempts (retry topic)', String(s.runtimeRetryAttemptsRetryTopic)],
                  ['Recovered after retry', String(s.runtimeRecoveredAfterRetry)],
                  ['Routed to retry topic', String(s.runtimeRoutedToRetryTopic)],
                  ['Routed to DLT', String(s.runtimeRoutedToDeadLetterTopic)],
                ]}
              />
            </>
          )}
        </Card>

        <Card title="Events by type" icon={<Boxes size={16} />}>
          {!s ? (
            stats.error ? <p className="muted">Statistics are not available.</p> : <Skeleton height={140} />
          ) : types.length === 0 ? (
            <p className="muted">No events stored yet. Publish a message to see data here.</p>
          ) : (
            types.map(([t, v]) => <BarRow key={t} label={t} value={v} max={maxType} />)
          )}
        </Card>
      </div>

      <div className="grid cols-2" style={{ marginTop: 16 }}>
        <Card title="Events per hour (last 24 h)" icon={<Activity size={16} />}>
          {timeline.error && !timeline.data ? (
            <ErrorState error={timeline.error} onRetry={timeline.reload} />
          ) : !timeline.data ? (
            <Skeleton height={170} />
          ) : (
            <TimelineChart data={timeline.data} />
          )}
        </Card>

        <Card title="Kafka cluster" icon={<Server size={16} />} action={<Link className="btn sm" to="/cluster">Details</Link>}>
          {cluster.error && !cluster.data ? (
            <ErrorState error={cluster.error} onRetry={cluster.reload} />
          ) : !cluster.data ? (
            <Skeleton height={120} />
          ) : (
            <>
              <div className="row" style={{ marginBottom: 12 }}>
                {cluster.data.underReplicatedPartitions + cluster.data.offlinePartitions === 0 ? (
                  <Badge tone="ok">healthy</Badge>
                ) : (
                  <Badge tone="bad">needs attention</Badge>
                )}
                <span className="mono muted truncate">{cluster.data.clusterId}</span>
              </div>
              <KeyValue
                items={[
                  ['Brokers', cluster.data.brokerCount],
                  ['Topics / partitions', `${cluster.data.topicCount} / ${cluster.data.partitionCount}`],
                  ['Under-replicated', cluster.data.underReplicatedPartitions],
                  ['Offline partitions', cluster.data.offlinePartitions],
                ]}
              />
            </>
          )}
        </Card>
      </div>

      <Card className="" title="Quick actions" icon={<Send size={16} />}>
        <div className="chips">
          <Link className="btn primary" to="/publish"><Send size={15} /> Publish a message</Link>
          <Link className="btn" to="/topics"><ListTree size={15} /> Manage topics</Link>
          <Link className="btn" to="/events"><CheckCircle2 size={15} /> Browse processed events</Link>
          <Link className="btn" to="/events?status=FAILED"><XCircle size={15} /> Review failed events</Link>
        </div>
      </Card>
    </Page>
  )
}
