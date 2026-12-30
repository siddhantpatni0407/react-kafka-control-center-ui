import { useActionState, useState } from 'react'
import { BookOpen, CheckCircle2, Eye, EyeOff, Layers, PlugZap, RotateCcw, Save, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { describeError, request } from '../api/http'
import type { HealthResponse, ServiceName } from '../api/types'
import { useSettings, type Settings as SettingsValue } from '../settings/SettingsContext'
import { useServiceStatus } from '../status/ServiceStatusContext'
import { BACKEND } from '../config/backend'
import { useApi } from '../api/useApi'
import { useQuery } from '../hooks/useQuery'
import { Badge, Card, CopyButton, ErrorState, Field, KeyValue, Page, PageHeader, Skeleton, Spinner } from '../components/ui'

type TestResult = { ok: boolean; message: string }

function isHttpUrl(value: string) {
  try {
    const u = new URL(value)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

export default function Settings() {
  const { settings, save, reset } = useSettings()
  const { refresh } = useServiceStatus()
  const [showPassword, setShowPassword] = useState(false)
  const [tests, setTests] = useState<Partial<Record<ServiceName, TestResult | 'busy'>>>({})

  const [state, action] = useActionState<{ errors?: Record<string, string> }, FormData>(async (_p, form) => {
    const next: SettingsValue = {
      producerUrl: String(form.get('producerUrl') ?? ''),
      consumerUrl: String(form.get('consumerUrl') ?? ''),
      username: String(form.get('username') ?? ''),
      password: String(form.get('password') ?? ''),
      remember: form.get('remember') === 'on',
    }
    const errors: Record<string, string> = {}
    if (!isHttpUrl(next.producerUrl.trim())) errors.producerUrl = 'Enter a valid http(s) URL, e.g. http://localhost:8081'
    if (!isHttpUrl(next.consumerUrl.trim())) errors.consumerUrl = 'Enter a valid http(s) URL, e.g. http://localhost:8082'
    if (!next.username.trim()) errors.username = 'Username is required for the producer admin API.'
    if (Object.keys(errors).length) return { errors }
    save(next)
    toast.success('Settings saved')
    refresh()
    return {}
  }, {})

  const test = async (service: ServiceName, form: HTMLFormElement | null) => {
    const data = form ? new FormData(form) : undefined
    const baseUrl = String(data?.get(service === 'producer' ? 'producerUrl' : 'consumerUrl') ?? '').trim()
    if (!isHttpUrl(baseUrl)) {
      setTests((t) => ({ ...t, [service]: { ok: false, message: 'Enter a valid URL first.' } }))
      return
    }
    setTests((t) => ({ ...t, [service]: 'busy' }))
    try {
      const health = await request<HealthResponse>({ service, baseUrl, path: '/actuator/health', timeoutMs: 5000, acceptErrorBody: true })
      let message = `Service reports ${health.status}.`
      if (service === 'producer') {
        // Verify the credentials against a protected endpoint too.
        await request({
          service,
          baseUrl,
          path: '/api/kafka/topics',
          timeoutMs: 8000,
          auth: { username: String(data?.get('username') ?? ''), password: String(data?.get('password') ?? '') },
        })
        message += ' Admin credentials accepted.'
      }
      setTests((t) => ({ ...t, [service]: { ok: health.status === 'UP', message } }))
    } catch (error) {
      setTests((t) => ({ ...t, [service]: { ok: false, message: describeError(error).message } }))
    }
  }

  return (
    <Page>
      <PageHeader title="Settings" subtitle="Where the services run and how to sign in to the producer admin API" />
      <form action={action} id="settings-form" className="stack" style={{ maxWidth: 760 }}>
        <Card title="Services" icon={<PlugZap size={16} />}>
          <div className="stack">
            {(['producer', 'consumer'] as const).map((service) => {
              const name = `${service}Url` as 'producerUrl' | 'consumerUrl'
              const result = tests[service]
              return (
                <Field key={service} label={`${service === 'producer' ? 'Producer' : 'Consumer'} service URL`} error={state.errors?.[name]}>
                  <div className="row" style={{ flexWrap: 'nowrap' }}>
                    <input className="input" name={name} defaultValue={settings[name]} aria-invalid={!!state.errors?.[name]} />
                    <button type="button" className="btn" disabled={result === 'busy'} onClick={(e) => test(service, e.currentTarget.form)}>
                      {result === 'busy' ? <Spinner /> : <PlugZap size={15} />} Test
                    </button>
                  </div>
                  {result && result !== 'busy' && (
                    <span className="row" style={{ color: result.ok ? 'var(--ok)' : 'var(--danger)', gap: 6 }} role="status">
                      {result.ok ? <CheckCircle2 size={15} /> : <XCircle size={15} />} {result.message}
                    </span>
                  )}
                </Field>
              )
            })}
          </div>
        </Card>

        <Card title="Producer admin credentials (HTTP Basic)">
          <div className="form-grid">
            <Field label="Username" error={state.errors?.username}>
              <input className="input" name="username" defaultValue={settings.username} autoComplete="username" aria-invalid={!!state.errors?.username} />
            </Field>
            <Field label="Password">
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input className="input" name="password" type={showPassword ? 'text' : 'password'} defaultValue={settings.password} autoComplete="current-password" />
                <button type="button" className="btn icon" onClick={() => setShowPassword((s) => !s)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </Field>
            <label className="toggle span-2">
              <input type="checkbox" name="remember" defaultChecked={settings.remember} /> Remember the password on this device (otherwise it is kept for this browser session only)
            </label>
          </div>
        </Card>

        <div className="row">
          <button type="button" className="btn" onClick={() => { reset(); toast.info('Settings reset to defaults'); refresh() }}>
            <RotateCcw size={15} /> Reset to defaults
          </button>
          <span className="spacer" />
          <button className="btn primary"><Save size={16} /> Save settings</button>
        </div>
      </form>
      <BackendReference producerUrl={settings.producerUrl} consumerUrl={settings.consumerUrl} />
      <ServiceConfiguration />
    </Page>
  )
}

/** Names the backend project this UI manages and links to its APIs. */
function BackendReference({ producerUrl, consumerUrl }: { producerUrl: string; consumerUrl: string }) {
  const urls = { producer: producerUrl, consumer: consumerUrl }
  return (
    <div style={{ maxWidth: 760, marginTop: 16 }}>
      <Card title="Backend service" icon={<Layers size={16} />}>
        <dl className="kv">
          <dt>Project</dt>
          <dd className="mono">{BACKEND.name} <CopyButton text={BACKEND.name} /></dd>
          <dt>Folder</dt>
          <dd className="mono">{BACKEND.folder}</dd>
          <dt>Start</dt>
          <dd className="mono">{BACKEND.startCommand} <CopyButton text={BACKEND.startCommand} /></dd>
        </dl>
        <div className="stack" style={{ marginTop: 14 }}>
          {BACKEND.modules.map((m) => (
            <div key={m.name} className="card" style={{ padding: 14 }}>
              <div className="row">
                <b className="mono">{m.name}</b>
                <Badge tone="info">{m.service}</Badge>
              </div>
              <div className="hint" style={{ margin: '4px 0 10px' }}>{m.role}</div>
              <div className="chips">
                {[
                  ['Swagger UI', '/swagger-ui.html'],
                  ['OpenAPI JSON', '/v3/api-docs'],
                  ['Health', '/actuator/health'],
                ].map(([label, path]) => (
                  <a key={path} className="btn sm" href={`${urls[m.service]}${path}`} target="_blank" rel="noreferrer noopener">
                    <BookOpen size={13} /> {label}
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}

const ms = (n: number) => (n >= 1000 ? `${n / 1000} s` : `${n} ms`)
const days = (msValue: number) => `${Math.round((msValue / 86_400_000) * 10) / 10} days`

/** Effective configuration of both services, as they run now. Secrets are never part of it. */
function ServiceConfiguration() {
  const api = useApi()
  const producer = useQuery((s) => api.producerConfig(s), [api])
  const consumer = useQuery((s) => api.consumerConfig(s), [api])
  const pc = producer.data
  const cc = consumer.data

  return (
    <div className="grid cols-2" style={{ maxWidth: 1000, marginTop: 16 }}>
      <Card title="Producer configuration" icon={<Layers size={16} />}>
        {producer.loading ? <Skeleton height={140} /> : producer.error && !pc ? <ErrorState error={producer.error} onRetry={producer.reload} /> : pc && (
          <KeyValue
            items={[
              ['Kafka brokers', <span className="mono">{pc.bootstrapServers}</span>],
              ['Topics', <span className="mono">{pc.topics.events}, {pc.topics.retry}, {pc.topics.dlt}</span>],
              ['Create topics at start', pc.topics.bootstrapEnabled ? 'yes' : 'no'],
              ['New topic defaults', `${pc.topicDefaults.partitions} partitions, replication ${pc.topicDefaults.replicationFactor}, keep ${days(pc.topicDefaults.retentionMs)}`],
              ['Publish timeout (SYNC)', ms(pc.publishSyncTimeoutMs)],
              ['Delete / purge enabled', <Badge tone={pc.admin.deleteEnabled ? 'warn' : 'muted'}>{pc.admin.deleteEnabled ? 'enabled' : 'disabled'}</Badge>],
              ['Inspector limit', `${pc.admin.inspectMaxLimit} messages`],
              ['Admin request timeout', ms(pc.admin.requestTimeoutMs)],
            ]}
          />
        )}
      </Card>
      <Card title="Consumer configuration" icon={<Layers size={16} />}>
        {consumer.loading ? <Skeleton height={140} /> : consumer.error && !cc ? <ErrorState error={consumer.error} onRetry={consumer.reload} /> : cc && (
          <KeyValue
            items={[
              ['Mode / concurrency', `${cc.mode}, ${cc.concurrency} thread(s)`],
              ['Topics', <span className="mono">{cc.topics.events}, {cc.topics.retry}, {cc.topics.dlt}</span>],
              ['Consumer groups', <span className="mono">{cc.consumerGroups.main}, {cc.consumerGroups.retry}, {cc.consumerGroups.dlt}</span>],
              ['In-place retries', `${cc.retry.inPlaceMaxRetries} (start ${ms(cc.retry.inPlaceInitialIntervalMs)}, x${cc.retry.inPlaceMultiplier}, max ${ms(cc.retry.inPlaceMaxIntervalMs)})`],
              ['Retry topic', `${cc.retry.retryTopicMaxRetries} retries, delay ${ms(cc.retry.retryTopicDelayMs)}, interval ${ms(cc.retry.retryTopicIntervalMs)}`],
              ['Failure demo', cc.simulation.failProductPrefix || cc.simulation.flakyProductPrefix
                ? <span className="mono">{cc.simulation.failProductPrefix}* always fails, {cc.simulation.flakyProductPrefix}* fails {cc.simulation.flakyFailures}x</span>
                : 'off'],
            ]}
          />
        )}
      </Card>
    </div>
  )
}