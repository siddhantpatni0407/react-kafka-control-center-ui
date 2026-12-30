import { useMemo } from 'react'
import { useSettings } from '../settings/SettingsContext'
import { request } from './http'
import type {
  BrokerConfigEntry,
  BulkReplayResult,
  ConsumerConfig,
  FailureSummary,
  ProducerConfig,
  ReplayResult,
  ResetPreview,
  BulkPublishResponse,
  ClusterInfo,
  ConsumerStats,
  CreateTopicRequest,
  EventResponse,
  EventSearchParams,
  GroupDetails,
  GroupLag,
  GroupSummary,
  HealthResponse,
  InspectionResult,
  ListenerAction,
  ListenerInfo,
  OrderRequest,
  OrderResponse,
  OrderSummary,
  PagedResponse,
  PartitionDetails,
  PublishEventRequest,
  PublishEventResponse,
  PurgeResult,
  ResetOffsetsRequest,
  ResetOffsetsResult,
  ServiceName,
  StoredOrder,
  TimelineBucket,
  TopicDetails,
  TopicSummary,
} from './types'

type Signal = AbortSignal | undefined
const enc = encodeURIComponent

/** All backend calls, bound to the URLs and credentials from the Settings page. */
export function useApi() {
  const { settings } = useSettings()
  const { producerUrl, consumerUrl, username, password } = settings

  return useMemo(() => {
    const auth = { username, password }
    const producer = <T,>(path: string, o: Partial<Parameters<typeof request>[0]> = {}) =>
      request<T>({ service: 'producer', baseUrl: producerUrl, path, auth, ...o })
    const consumer = <T,>(path: string, o: Partial<Parameters<typeof request>[0]> = {}) =>
      request<T>({ service: 'consumer', baseUrl: consumerUrl, path, ...o })

    return {
      health: (service: ServiceName, signal?: Signal) =>
        request<HealthResponse>({
          service,
          baseUrl: service === 'producer' ? producerUrl : consumerUrl,
          path: '/actuator/health',
          signal,
          timeoutMs: 5000,
          acceptErrorBody: true,
        }),

      // ---- producer: topics
      listTopics: (signal?: Signal) => producer<TopicSummary[]>('/api/kafka/topics', { signal }),
      getTopic: (name: string, signal?: Signal) =>
        producer<TopicDetails>(`/api/kafka/topics/${enc(name)}`, { signal }),
      getPartitions: (name: string, signal?: Signal) =>
        producer<PartitionDetails[]>(`/api/kafka/topics/${enc(name)}/partitions`, { signal }),
      createTopic: (body: CreateTopicRequest) =>
        producer<TopicDetails>('/api/kafka/topics', { method: 'POST', body }),
      deleteTopic: (name: string) =>
        producer<void>(`/api/kafka/topics/${enc(name)}`, { method: 'DELETE' }),

      // ---- producer: messages
      publish: (body: PublishEventRequest) =>
        producer<PublishEventResponse>('/api/kafka/messages', { method: 'POST', body }),
      publishBulk: (messages: PublishEventRequest[]) =>
        producer<BulkPublishResponse>('/api/kafka/messages/bulk', {
          method: 'POST',
          body: { messages },
          timeoutMs: 60000,
        }),
      inspect: (
        topic: string,
        q: { partition?: number; offset?: number; limit?: number },
        signal?: Signal,
      ) =>
        producer<InspectionResult>(`/api/kafka/topics/${enc(topic)}/messages`, {
          query: q,
          signal,
          timeoutMs: 30000,
        }),
      createOrder: (body: OrderRequest) =>
        request<OrderResponse>({
          service: 'producer',
          baseUrl: producerUrl,
          path: '/api/orders',
          method: 'POST',
          body,
        }),

      // ---- producer: consumer groups
      listGroups: (signal?: Signal) =>
        producer<GroupSummary[]>('/api/kafka/consumer-groups', { signal }),
      getGroup: (id: string, signal?: Signal) =>
        producer<GroupDetails>(`/api/kafka/consumer-groups/${enc(id)}`, { signal }),
      getGroupLag: (id: string, signal?: Signal) =>
        producer<GroupLag>(`/api/kafka/consumer-groups/${enc(id)}/lag`, { signal }),

      // ---- consumer: replay, failure summary, export, configuration
      failureSummary: (limit: number, signal?: Signal) =>
        consumer<FailureSummary>('/api/events/failed/summary', { query: { limit }, signal }),
      replayEvent: (eventId: string) =>
        consumer<ReplayResult>(`/api/events/${enc(eventId)}/replay`, { method: 'POST', auth }),
      replayFailed: (q: { eventType?: string; limit: number }) =>
        consumer<BulkReplayResult>('/api/events/failed/replay', { method: 'POST', auth, query: q, timeoutMs: 60000 }),
      exportEvents: (q: EventSearchParams & { format: 'csv' | 'json'; limit: number }) =>
        consumer<Blob>('/api/events/export', { query: { ...q }, responseType: 'blob', timeoutMs: 60000 }),
      exportOrders: (q: { format: 'csv' | 'json'; customerId?: string; limit: number }) =>
        consumer<Blob>('/api/orders/export', { query: { ...q }, responseType: 'blob', timeoutMs: 60000 }),
      consumerConfig: (signal?: Signal) => consumer<ConsumerConfig>('/api/consumer/config', { signal }),

      // ---- producer: configuration, offset preview and skip
      producerConfig: (signal?: Signal) => producer<ProducerConfig>('/api/kafka/config', { signal }),
      previewReset: (groupId: string, body: ResetOffsetsRequest) =>
        producer<ResetPreview>(`/api/kafka/consumer-groups/${enc(groupId)}/offsets/reset/preview`, { method: 'POST', body }),
      skipNext: (groupId: string, body: { topic: string; partition: number }) =>
        producer<ResetOffsetsResult>(`/api/kafka/consumer-groups/${enc(groupId)}/offsets/skip`, { method: 'POST', body }),

      // ---- consumer: stored events
      listEvents: (
        q: { status?: string; page: number; size: number; sort: string },
        signal?: Signal,
      ) =>
        consumer<PagedResponse<EventResponse>>(
          q.status ? `/api/events/status/${enc(q.status)}` : '/api/events',
          { query: { page: q.page, size: q.size, sort: q.sort }, signal },
        ),
      getEvent: (eventId: string, signal?: Signal) =>
        consumer<EventResponse>(`/api/events/${enc(eventId)}`, { signal }),
      consumerStats: (signal?: Signal) =>
        consumer<ConsumerStats>('/api/events/consumer-stats', { signal }),
      searchEvents: (
        q: EventSearchParams & { page: number; size: number; sort: string },
        signal?: Signal,
      ) => consumer<PagedResponse<EventResponse>>('/api/events/search', { query: { ...q }, signal }),
      eventsByCorrelation: (correlationId: string, signal?: Signal) =>
        consumer<EventResponse[]>(`/api/events/correlation/${enc(correlationId)}`, { signal }),
      eventTimeline: (hours: number, signal?: Signal) =>
        consumer<TimelineBucket[]>('/api/events/timeline', { query: { hours }, signal }),
      eventTopics: (signal?: Signal) => consumer<string[]>('/api/events/topics', { signal }),

      // ---- consumer: orders
      listOrders: (q: { customerId?: string; page: number; size: number; sort: string }, signal?: Signal) =>
        consumer<PagedResponse<StoredOrder>>('/api/orders', { query: q, signal }),
      orderSummary: (signal?: Signal) => consumer<OrderSummary>('/api/orders/summary', { signal }),

      // ---- consumer: listener control (POST needs the admin credentials)
      listListeners: (signal?: Signal) => consumer<ListenerInfo[]>('/api/consumer/listeners', { signal }),
      controlListener: (id: string, action: ListenerAction) =>
        consumer<ListenerInfo>(`/api/consumer/listeners/${enc(id)}/${action}`, { method: 'POST', auth }),

      // ---- producer: cluster
      cluster: (signal?: Signal) => producer<ClusterInfo>('/api/kafka/cluster', { signal }),
      brokerConfigs: (id: number, signal?: Signal) =>
        producer<BrokerConfigEntry[]>(`/api/kafka/cluster/brokers/${id}/configs`, { signal }),

      // ---- producer: topic and group management
      updateTopicConfigs: (name: string, configs: Record<string, string>) =>
        producer<TopicDetails>(`/api/kafka/topics/${enc(name)}/configs`, { method: 'PUT', body: { configs } }),
      increasePartitions: (name: string, totalPartitions: number) =>
        producer<TopicDetails>(`/api/kafka/topics/${enc(name)}/partitions`, { method: 'POST', body: { totalPartitions } }),
      purgeTopic: (name: string, q: { partition?: number; beforeOffset?: number }) =>
        producer<PurgeResult>(`/api/kafka/topics/${enc(name)}/messages`, { method: 'DELETE', query: q }),
      resetOffsets: (groupId: string, body: ResetOffsetsRequest) =>
        producer<ResetOffsetsResult>(`/api/kafka/consumer-groups/${enc(groupId)}/offsets/reset`, { method: 'POST', body }),
      deleteGroup: (groupId: string) =>
        producer<void>(`/api/kafka/consumer-groups/${enc(groupId)}`, { method: 'DELETE' }),    }
  }, [producerUrl, consumerUrl, username, password])
}

export type Api = ReturnType<typeof useApi>
