import type { ServiceName } from './types'

export type ErrorKind =
  | 'unreachable'
  | 'timeout'
  | 'unauthorized'
  | 'forbidden'
  | 'not_found'
  | 'validation'
  | 'conflict'
  | 'unavailable'
  | 'server'
  | 'client'
  | 'aborted'

export const SERVICE_LABEL: Record<ServiceName, string> = {
  producer: 'Producer Service',
  consumer: 'Consumer Service',
}

/** Error with a message that is safe and useful to show to the user. */
export class ApiError extends Error {
  readonly kind: ErrorKind
  readonly service: ServiceName
  readonly status?: number
  readonly title: string
  readonly details: string[]
  readonly correlationId?: string
  readonly url: string

  constructor(init: {
    kind: ErrorKind
    service: ServiceName
    url: string
    title: string
    message: string
    status?: number
    details?: string[]
    correlationId?: string
  }) {
    super(init.message)
    this.name = 'ApiError'
    this.kind = init.kind
    this.service = init.service
    this.url = init.url
    this.title = init.title
    this.status = init.status
    this.details = init.details ?? []
    this.correlationId = init.correlationId
  }

  /** True when the service itself cannot be reached (as opposed to rejecting a request). */
  get isConnectionProblem() {
    return this.kind === 'unreachable' || this.kind === 'timeout'
  }
}

export function toApiError(error: unknown): ApiError | Error {
  return error instanceof Error ? error : new Error(String(error))
}

export function describeError(error: unknown): { title: string; message: string; details: string[] } {
  if (error instanceof ApiError) {
    return { title: error.title, message: error.message, details: error.details }
  }
  if (error instanceof Error) {
    return { title: 'Something went wrong', message: error.message, details: [] }
  }
  return { title: 'Something went wrong', message: String(error), details: [] }
}

export interface RequestOptions {
  service: ServiceName
  baseUrl: string
  path: string
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  query?: Record<string, string | number | undefined | null>
  body?: unknown
  /** HTTP Basic credentials (producer admin API). */
  auth?: { username: string; password: string }
  signal?: AbortSignal
  timeoutMs?: number
  /** Return the parsed body even for error statuses (used by actuator health). */
  acceptErrorBody?: boolean
  /** "blob" returns the raw response for file downloads. Errors are still turned into ApiError. */
  responseType?: 'json' | 'blob'
}

const DEFAULT_TIMEOUT = Number(import.meta.env.VITE_REQUEST_TIMEOUT_MS ?? 15000)

function basicHeader({ username, password }: { username: string; password: string }) {
  const bytes = new TextEncoder().encode(`${username}:${password}`)
  let binary = ''
  bytes.forEach((b) => (binary += String.fromCharCode(b)))
  return `Basic ${btoa(binary)}`
}

function buildUrl(baseUrl: string, path: string, query?: RequestOptions['query']) {
  const url = new URL(path, baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`)
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
    }
  }
  return url
}

interface ProblemBody {
  title?: string
  detail?: string
  message?: string
  errors?: unknown
  correlationId?: string
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return undefined
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

function fromResponse(
  response: Response,
  body: unknown,
  service: ServiceName,
  url: string,
): ApiError {
  const label = SERVICE_LABEL[service]
  const problem: ProblemBody = typeof body === 'object' && body !== null ? (body as ProblemBody) : {}
  const serverMessage = problem.detail ?? problem.message ?? (typeof body === 'string' && body.length < 300 ? body : undefined)
  const details = Array.isArray(problem.errors) ? problem.errors.map(String) : []
  const correlationId = problem.correlationId ?? response.headers.get('X-Correlation-Id') ?? undefined
  const base = { service, url, status: response.status, details, correlationId }

  switch (response.status) {
    case 400:
    case 422:
      return new ApiError({
        ...base,
        kind: 'validation',
        title: problem.title ?? 'Invalid request',
        message: serverMessage ?? 'The request was rejected because some values are invalid.',
      })
    case 401:
      return new ApiError({
        ...base,
        kind: 'unauthorized',
        title: 'Authentication failed',
        message: 'The admin username or password was rejected. Check them on the Settings page.',
      })
    case 403:
      return new ApiError({
        ...base,
        kind: 'forbidden',
        title: problem.title ?? 'Operation not allowed',
        message: serverMessage ?? 'You are not allowed to perform this operation.',
      })
    case 404:
      return new ApiError({
        ...base,
        kind: 'not_found',
        title: problem.title ?? 'Not found',
        message: serverMessage ?? 'The requested resource does not exist.',
      })
    case 409:
      return new ApiError({
        ...base,
        kind: 'conflict',
        title: problem.title ?? 'Conflict',
        message: serverMessage ?? 'The resource already exists or is in a conflicting state.',
      })
    case 502:
    case 503:
    case 504:
      return new ApiError({
        ...base,
        kind: 'unavailable',
        title: problem.title ?? `${label} cannot reach Kafka`,
        message:
          serverMessage ??
          `${label} is running, but a dependency (Kafka broker or database) is not available right now.`,
      })
    default:
      if (response.status >= 500) {
        return new ApiError({
          ...base,
          kind: 'server',
          title: problem.title ?? 'Server error',
          message: serverMessage ?? `${label} failed to handle the request (HTTP ${response.status}).`,
        })
      }
      return new ApiError({
        ...base,
        kind: 'client',
        title: problem.title ?? 'Request failed',
        message: serverMessage ?? `Unexpected response (HTTP ${response.status}).`,
      })
  }
}

export async function request<T>(options: RequestOptions): Promise<T> {
  const { service, baseUrl, path, method = 'GET', body, auth, signal, acceptErrorBody } = options
  const label = SERVICE_LABEL[service]
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT

  let url: URL
  try {
    url = buildUrl(baseUrl, path, options.query)
  } catch {
    throw new ApiError({
      kind: 'client',
      service,
      url: baseUrl,
      title: 'Invalid service URL',
      message: `"${baseUrl}" is not a valid URL. Fix it on the Settings page.`,
    })
  }

  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (auth) headers.Authorization = basicHeader(auth)

  const timeoutSignal = AbortSignal.timeout(timeoutMs)
  const combined = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal

  let response: Response
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: combined,
    })
  } catch (error) {
    if (signal?.aborted) {
      throw new ApiError({
        kind: 'aborted',
        service,
        url: url.origin,
        title: 'Request cancelled',
        message: 'The request was cancelled.',
      })
    }
    if (timeoutSignal.aborted) {
      throw new ApiError({
        kind: 'timeout',
        service,
        url: url.origin,
        title: `${label} is taking too long`,
        message: `${label} did not answer within ${Math.round(timeoutMs / 1000)} seconds. It may be overloaded or Kafka may be slow.`,
      })
    }
    void error
    throw new ApiError({
      kind: 'unreachable',
      service,
      url: url.origin,
      title: `${label} is not responding`,
      message: `Cannot connect to ${label} at ${url.origin}. Make sure the service is running, the URL on the Settings page is correct and its CORS configuration allows ${window.location.origin}.`,
    })
  }

  if (options.responseType === 'blob' && response.ok) {
    return (await response.blob()) as T
  }
  const parsed = await readBody(response)
  if (!response.ok && !(acceptErrorBody && typeof parsed === 'object')) {
    throw fromResponse(response, parsed, service, url.origin)
  }
  return parsed as T
}
