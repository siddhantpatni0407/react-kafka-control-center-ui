export type ServiceName = 'producer' | 'consumer'

export type PublishMode = 'SYNC' | 'ASYNC'

export interface PublishEventRequest {
  topic?: string
  key?: string
  eventType: string
  payload: unknown
  mode?: PublishMode
}

export interface PublishEventResponse {
  eventId: string
  correlationId?: string
  eventType: string
  topic: string
  key: string
  partition?: number
  offset?: number
  publishedAt: string
  mode: PublishMode
  status: string
}

export interface BulkPublishResponse {
  total: number
  succeeded: number
  failed: number
  partitionDistribution: Record<string, number>
  results: PublishEventResponse[]
  errors: string[]
}

export interface OrderRequest {
  customerId: string
  productId: string
  quantity: number
  amount: number
}

export interface OrderResponse {
  orderId: string
  publishResult: PublishEventResponse
}

export interface CreateTopicRequest {
  topicName: string
  partitions: number
  replicationFactor: number
  configs?: Record<string, string>
}

export interface TopicSummary {
  name: string
  internal: boolean
}

export interface PartitionDetails {
  partition: number
  leader?: number
  replicas: number[]
  inSyncReplicas: number[]
  beginningOffset?: number
  endOffset?: number
  messageCount?: number
}

export interface TopicDetails {
  name: string
  internal: boolean
  topicId?: string
  partitionCount: number
  replicationFactor: number
  configs: Record<string, string>
  partitions: PartitionDetails[]
}

export interface GroupSummary {
  groupId: string
  state: string
  type?: string
}

export interface MemberDetails {
  memberId: string
  clientId: string
  host: string
  assignedPartitions: string[]
}

export interface GroupDetails {
  groupId: string
  state: string
  partitionAssignor?: string
  coordinator?: string
  members: MemberDetails[]
}

export interface PartitionLag {
  topic: string
  partition: number
  currentOffset: number
  logEndOffset: number
  lag: number
}

export interface GroupLag {
  groupId: string
  totalLag: number
  partitions: PartitionLag[]
}

export interface InspectedMessage {
  topic: string
  partition: number
  offset: number
  timestamp: string
  key?: string
  value?: string
  headers?: Record<string, string>
}

export interface InspectionResult {
  topic: string
  requestedLimit: number
  returned: number
  note?: string
  messages: InspectedMessage[]
}

export type EventStatus = 'PROCESSED' | 'FAILED'

export interface EventResponse {
  id: number
  eventId: string
  eventType: string
  eventPayload?: string
  correlationId?: string
  sourceService?: string
  kafkaTopic: string
  kafkaPartition: number
  kafkaOffset: number
  processingStatus: EventStatus
  receivedAt: string
  processedAt?: string
  errorMessage?: string
  createdAt?: string
  updatedAt?: string
}

export interface PagedResponse<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
  sort: string
}

export interface ConsumerStats {
  storedTotal: number
  storedProcessed: number
  storedFailed: number
  storedByEventType: Record<string, number>
  lastProcessedAt?: string
  runtimeConsumed: number
  runtimeProcessed: number
  runtimeDuplicates: number
  runtimeProcessingFailures: number
  runtimeRoutedToRetryTopic: number
  runtimeRoutedToDeadLetterTopic: number
  runtimeDeadLetterRecorded: number
  /** Same record handled again on the main topic. */
  runtimeRetryAttemptsInPlace: number
  /** Deliveries from the retry topic. */
  runtimeRetryAttemptsRetryTopic: number
  /** Messages processed successfully after at least one retry. */
  runtimeRecoveredAfterRetry: number
}

export interface HealthComponent {
  status: string
  details?: Record<string, unknown>
}

export interface HealthResponse {
  status: string
  components?: Record<string, HealthComponent>
}

/* ---------------------------------------------------------------- cluster */

export interface BrokerInfo {
  id: number
  host: string
  port: number
  rack?: string
  controller: boolean
}

export interface ClusterInfo {
  clusterId: string
  controllerId?: number
  brokerCount: number
  brokers: BrokerInfo[]
  topicCount: number
  partitionCount: number
  underReplicatedPartitions: number
  offlinePartitions: number
}

export interface BrokerConfigEntry {
  name: string
  value?: string
  source: string
  readOnly: boolean
  sensitive: boolean
}

/* ------------------------------------------------------------- management */

export interface PurgeResult {
  topic: string
  partitions: { partition: number; newStartOffset: number }[]
}

export type ResetStrategy = 'EARLIEST' | 'LATEST' | 'OFFSET' | 'TIMESTAMP'

export interface ResetOffsetsRequest {
  topic: string
  partition?: number
  strategy: ResetStrategy
  value?: number
}

export interface ResetOffsetsResult {
  groupId: string
  topic: string
  strategy: ResetStrategy
  partitions: { partition: number; previousOffset?: number; newOffset: number }[]
}

/* --------------------------------------------------------------- consumer */

export interface EventSearchParams {
  eventType?: string
  status?: string
  correlationId?: string
  topic?: string
  partition?: number
  from?: string
  to?: string
  text?: string
}

export interface TimelineBucket {
  start: string
  processed: number
  failed: number
}

export interface StoredOrder {
  id: number
  orderId: string
  eventId: string
  customerId: string
  productId: string
  quantity: number
  amount: number
  createdAt: string
}

export interface OrderSummary {
  totalOrders: number
  uniqueCustomers: number
  totalAmount: number
  averageAmount: number
}

export interface ListenerInfo {
  id: string
  groupId: string
  topics: string[]
  running: boolean
  paused: boolean
  assignedPartitions: string[]
}

export type ListenerAction = 'pause' | 'resume' | 'stop' | 'start'

/* ------------------------------------------------- replay, summary, config */

export interface ReplayResult {
  eventId: string
  topic: string
  partition: number
  offset: number
  key: string
}

export interface BulkReplayResult {
  requested: number
  replayed: number
  failed: number
  results: ReplayResult[]
  errors: string[]
}

export interface FailureGroup {
  reason: string
  count: number
  lastSeen?: string
  sampleEventId: string
  eventTypes: string[]
}

export interface FailureSummary {
  totalFailed: number
  groups: number
  items: FailureGroup[]
}

export interface ResetPreview {
  groupId: string
  groupState: string
  canApply: boolean
  blockedReason?: string
  topic: string
  strategy: ResetStrategy
  partitions: { partition: number; previousOffset?: number; newOffset: number }[]
}

export interface ProducerConfig {
  application: string
  bootstrapServers: string
  topics: { events: string; retry: string; dlt: string; bootstrapEnabled: boolean }
  topicDefaults: { partitions: number; replicationFactor: number; retentionMs: number }
  publishSyncTimeoutMs: number
  admin: { deleteEnabled: boolean; inspectMaxLimit: number; inspectPollTimeoutMs: number; requestTimeoutMs: number }
}

export interface ConsumerConfig {
  application: string
  bootstrapServers: string
  mode: string
  concurrency: number
  topics: { events: string; retry: string; dlt: string }
  consumerGroups: { main: string; retry: string; dlt: string }
  retry: {
    inPlaceMaxRetries: number
    inPlaceInitialIntervalMs: number
    inPlaceMultiplier: number
    inPlaceMaxIntervalMs: number
    retryTopicDelayMs: number
    retryTopicMaxRetries: number
    retryTopicIntervalMs: number
  }
  simulation: { failProductPrefix: string; flakyProductPrefix: string; flakyFailures: number }
}