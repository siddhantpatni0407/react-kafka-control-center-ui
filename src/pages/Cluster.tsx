import { useDeferredValue, useState } from 'react'
import { motion } from 'motion/react'
import { AlertOctagon, Crown, Eye, HardDrive, Layers, ListTree, Search, Server, ShieldCheck } from 'lucide-react'
import type { BrokerInfo } from '../api/types'
import { useApi } from '../api/useApi'
import { useQuery } from '../hooks/useQuery'
import {
  Badge,
  Card,
  CopyButton,
  EmptyState,
  ErrorState,
  KeyValue,
  Modal,
  Page,
  PageHeader,
  RefreshButton,
  Skeleton,
  StatCard,
  TableSkeleton,
  fadeUp,
} from '../components/ui'

export default function Cluster() {
  const api = useApi()
  const cluster = useQuery((s) => api.cluster(s), [api], { intervalMs: 15000 })
  const [broker, setBroker] = useState<BrokerInfo>()
  const c = cluster.data
  const healthy = c ? c.underReplicatedPartitions === 0 && c.offlinePartitions === 0 : undefined

  return (
    <Page>
      <PageHeader title="Cluster" subtitle="Brokers, controller and partition health of the Kafka cluster">
        <RefreshButton onClick={cluster.reload} busy={cluster.fetching} />
      </PageHeader>

      {cluster.error && !c ? (
        <ErrorState error={cluster.error} onRetry={cluster.reload} />
      ) : (
        <>
          <motion.div className="hero" variants={fadeUp} initial="hidden" animate="show">
            <div className="hero-orb"><ShieldCheck size={30} /></div>
            <div style={{ minWidth: 0 }}>
              {!c ? (
                <Skeleton height={44} width={320} />
              ) : (
                <>
                  <h2>{healthy ? 'Cluster is healthy' : 'Cluster needs attention'}</h2>
                  <p>
                    Cluster ID <span className="mono">{c.clusterId}</span> <CopyButton text={c.clusterId} />
                    {!healthy && ` · ${c.underReplicatedPartitions} under-replicated, ${c.offlinePartitions} offline partition(s)`}
                  </p>
                </>
              )}
            </div>
          </motion.div>

          <div className="grid cols-4" style={{ marginBottom: 16 }}>
            <StatCard label="Brokers" value={c?.brokerCount} loading={cluster.loading} icon={<Server size={20} />} />
            <StatCard label="Topics" value={c?.topicCount} loading={cluster.loading} icon={<ListTree size={20} />} />
            <StatCard label="Partitions" value={c?.partitionCount} loading={cluster.loading} icon={<Layers size={20} />} />
            <StatCard
              label="Under-replicated / offline"
              value={c ? c.underReplicatedPartitions + c.offlinePartitions : undefined}
              loading={cluster.loading}
              icon={<AlertOctagon size={20} />}
              hint={c && !healthy ? 'Check broker logs' : undefined}
            />
          </div>

          <Card title="Brokers" icon={<HardDrive size={16} />}>
            {cluster.loading ? (
              <TableSkeleton rows={3} />
            ) : !c || c.brokers.length === 0 ? (
              <EmptyState title="No brokers reported" />
            ) : (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>ID</th><th>Address</th><th>Rack</th><th>Role</th><th /></tr></thead>
                  <tbody>
                    {c.brokers.map((b) => (
                      <tr key={b.id}>
                        <td>{b.id}</td>
                        <td className="mono">{b.host}:{b.port}</td>
                        <td className="muted">{b.rack ?? '-'}</td>
                        <td>{b.controller ? <Badge tone="info"><Crown size={12} /> controller</Badge> : <Badge tone="muted">broker</Badge>}</td>
                        <td style={{ textAlign: 'right' }}>
                          <button className="btn sm" onClick={() => setBroker(b)}><Eye size={14} /> Configuration</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      <Modal open={!!broker} onClose={() => setBroker(undefined)} title={broker ? `Broker ${broker.id}` : ''} side>
        {broker && <BrokerConfigPanel broker={broker} />}
      </Modal>
    </Page>
  )
}

function BrokerConfigPanel({ broker }: { broker: BrokerInfo }) {
  const api = useApi()
  const configs = useQuery((s) => api.brokerConfigs(broker.id, s), [api, broker.id])
  const [search, setSearch] = useState('')
  const deferred = useDeferredValue(search).toLowerCase()
  const [onlyOverrides, setOnlyOverrides] = useState(true)

  if (configs.loading) return <TableSkeleton rows={8} />
  if (configs.error && !configs.data) return <ErrorState error={configs.error} onRetry={configs.reload} />

  const rows = (configs.data ?? [])
    .filter((e) => !onlyOverrides || !e.source.startsWith('DEFAULT'))
    .filter((e) => e.name.toLowerCase().includes(deferred) || (e.value ?? '').toLowerCase().includes(deferred))

  return (
    <div className="stack">
      <KeyValue items={[['Address', <span className="mono">{broker.host}:{broker.port}</span>], ['Role', broker.controller ? 'controller' : 'broker']]} />
      <div className="row">
        <div className="search" style={{ flex: 1 }}>
          <Search size={16} />
          <input className="input" placeholder="Filter settings…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Filter settings" />
        </div>
        <label className="toggle">
          <input type="checkbox" checked={onlyOverrides} onChange={(e) => setOnlyOverrides(e.target.checked)} /> Hide defaults
        </label>
      </div>
      {rows.length === 0 ? (
        <EmptyState title="No settings match" />
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Setting</th><th>Value</th><th>Source</th></tr></thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.name}>
                  <td className="mono" style={{ wordBreak: 'break-all' }}>{e.name}</td>
                  <td className="mono" style={{ wordBreak: 'break-all' }}>
                    {e.sensitive ? <Badge tone="warn">hidden</Badge> : (e.value ?? <span className="muted">null</span>)}
                  </td>
                  <td><Badge tone={e.source.startsWith('DEFAULT') ? 'muted' : 'info'}>{e.source.replace(/_CONFIG$/, '').toLowerCase()}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
