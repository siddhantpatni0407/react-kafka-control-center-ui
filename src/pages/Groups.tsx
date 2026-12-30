import { useState } from 'react'
import { Users } from 'lucide-react'
import type { GroupSummary } from '../api/types'
import { useApi } from '../api/useApi'
import { useQuery } from '../hooks/useQuery'
import { GroupManage } from '../components/GroupManage'
import {
  Badge,
  BarRow,
  Card,
  EmptyState,
  ErrorState,
  KeyValue,
  Modal,
  Page,
  PageHeader,
  RefreshButton,
  TableSkeleton,
  fmtNumber,
} from '../components/ui'

const stateTone = (s: string) => (s === 'STABLE' ? 'ok' : s === 'EMPTY' || s === 'DEAD' ? 'muted' : 'warn')

export default function Groups() {
  const api = useApi()
  const groups = useQuery((s) => api.listGroups(s), [api], { intervalMs: 10000 })
  const [selected, setSelected] = useState<string>()

  return (
    <Page>
      <PageHeader title="Consumer Groups" subtitle="Group state, members and lag per partition">
        <RefreshButton onClick={groups.reload} busy={groups.fetching} />
      </PageHeader>
      <Card>
        {groups.loading ? (
          <TableSkeleton />
        ) : groups.error && !groups.data ? (
          <ErrorState error={groups.error} onRetry={groups.reload} />
        ) : !groups.data?.length ? (
          <EmptyState icon={<Users size={34} />} title="No consumer groups" hint="Groups appear after a consumer subscribes to a topic." />
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Group ID</th><th>State</th><th>Type</th></tr></thead>
              <tbody>
                {groups.data.map((g: GroupSummary) => (
                  <tr key={g.groupId} className="clickable" onClick={() => setSelected(g.groupId)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setSelected(g.groupId)}>
                    <td className="mono">{g.groupId}</td>
                    <td><Badge tone={stateTone(g.state)}>{g.state}</Badge></td>
                    <td className="muted">{g.type ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Modal open={!!selected} onClose={() => setSelected(undefined)} title={selected ?? ''} side>
        {selected && <GroupPanel id={selected} onDeleted={() => { setSelected(undefined); groups.reload() }} />}
      </Modal>
    </Page>
  )
}

function GroupPanel({ id, onDeleted }: { id: string; onDeleted: () => void }) {
  const api = useApi()
  const details = useQuery((s) => api.getGroup(id, s), [api, id], { intervalMs: 8000 })
  const lag = useQuery((s) => api.getGroupLag(id, s), [api, id], { intervalMs: 8000 })
  const maxLag = Math.max(0, ...(lag.data?.partitions ?? []).map((p) => p.lag))

  return (
    <div className="stack">
      {details.loading ? (
        <TableSkeleton rows={3} />
      ) : details.error && !details.data ? (
        <ErrorState error={details.error} onRetry={details.reload} />
      ) : details.data ? (
        <>
          <KeyValue
            items={[
              ['State', <Badge tone={stateTone(details.data.state)}>{details.data.state}</Badge>],
              ['Assignor', details.data.partitionAssignor ?? '-'],
              ['Coordinator', details.data.coordinator ?? '-'],
              ['Members', details.data.members.length],
            ]}
          />
          {details.data.members.length > 0 && (
            <>
              <h3>Members</h3>
              {details.data.members.map((m) => (
                <div key={m.memberId} className="card" style={{ padding: 12 }}>
                  <div className="mono truncate" title={m.memberId}>{m.clientId} · {m.host}</div>
                  <div className="chips" style={{ marginTop: 8 }}>
                    {m.assignedPartitions.map((p) => <Badge key={p} tone="info">{p}</Badge>)}
                  </div>
                </div>
              ))}
            </>
          )}
        </>
      ) : null}

      <h3>Lag {lag.data && <Badge tone={lag.data.totalLag ? 'warn' : 'ok'}>total {fmtNumber(lag.data.totalLag)}</Badge>}</h3>
      {lag.loading ? (
        <TableSkeleton rows={3} />
      ) : lag.error && !lag.data ? (
        <ErrorState error={lag.error} onRetry={lag.reload} />
      ) : (lag.data?.partitions.length ?? 0) === 0 ? (
        <p className="muted">No committed offsets for this group.</p>
      ) : (
        lag.data?.partitions.map((p) => (
          <div key={`${p.topic}-${p.partition}`}>
            <BarRow label={`${p.topic} / ${p.partition}`} value={p.lag} max={maxLag} tone={p.lag ? 'bad' : 'ok'} />
            <div className="hint" style={{ marginTop: -4 }}>committed {fmtNumber(p.currentOffset)} · end {fmtNumber(p.logEndOffset)}</div>
          </div>
        ))
      )}

      {details.data && (
        <>
          <h3>Manage</h3>
          <GroupManage
            groupId={id}
            state={details.data.state}
            topics={[...new Set((lag.data?.partitions ?? []).map((p) => p.topic))]}
            onChanged={() => {
              details.reload()
              lag.reload()
            }}
            onDeleted={onDeleted}
          />
        </>
      )}
    </div>
  )
}
