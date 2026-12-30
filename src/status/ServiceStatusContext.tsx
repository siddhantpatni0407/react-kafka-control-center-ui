import { createContext, use, useMemo, type ReactNode } from 'react'
import { ApiError } from '../api/http'
import type { HealthResponse, ServiceName } from '../api/types'
import { useApi } from '../api/useApi'
import { useQuery } from '../hooks/useQuery'

export type ServiceState = 'checking' | 'up' | 'degraded' | 'unreachable'

export interface ServiceStatus {
  state: ServiceState
  health?: HealthResponse
  error?: Error
  /** User facing explanation when not up. */
  message?: string
}

interface Value {
  producer: ServiceStatus
  consumer: ServiceStatus
  refresh: () => void
}

const Context = createContext<Value | null>(null)

function toStatus(data: HealthResponse | undefined, error: Error | undefined, label: string): ServiceStatus {
  if (error) {
    const unreachable = error instanceof ApiError && error.isConnectionProblem
    return {
      state: unreachable ? 'unreachable' : 'degraded',
      error,
      message: error.message || `${label} is not healthy.`,
    }
  }
  if (!data) return { state: 'checking' }
  if (data.status === 'UP') return { state: 'up', health: data }
  const failing = Object.entries(data.components ?? {})
    .filter(([, c]) => c.status !== 'UP' && c.status !== 'UNKNOWN')
    .map(([name]) => name)
  return {
    state: 'degraded',
    health: data,
    message: `${label} is running but reports ${data.status}${failing.length ? ` (${failing.join(', ')})` : ''}.`,
  }
}

export function ServiceStatusProvider({ children }: { children: ReactNode }) {
  const api = useApi()
  const producerQuery = useQuery((s) => api.health('producer', s), [api], { intervalMs: 10000 })
  const consumerQuery = useQuery((s) => api.health('consumer', s), [api], { intervalMs: 10000 })

  const value = useMemo<Value>(
    () => ({
      producer: toStatus(producerQuery.data, producerQuery.error, 'Producer Service'),
      consumer: toStatus(consumerQuery.data, consumerQuery.error, 'Consumer Service'),
      refresh: () => {
        producerQuery.reload()
        consumerQuery.reload()
      },
    }),
    [producerQuery, consumerQuery],
  )
  return <Context value={value}>{children}</Context>
}

export function useServiceStatus() {
  const value = use(Context)
  if (!value) throw new Error('useServiceStatus must be used inside ServiceStatusProvider')
  return value
}

export function useStatusOf(service: ServiceName) {
  return useServiceStatus()[service]
}
