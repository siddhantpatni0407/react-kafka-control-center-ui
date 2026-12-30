import { useCallback, useEffect, useEffectEvent, useState } from 'react'
import { ApiError } from '../api/http'

interface Options {
  /** Poll every N ms (silent refresh, keeps old data on screen). */
  intervalMs?: number
  enabled?: boolean
}

export interface QueryState<T> {
  data: T | undefined
  error: Error | undefined
  /** True only for the first load (no data yet). */
  loading: boolean
  /** True during any request, including silent refreshes. */
  fetching: boolean
  reload: () => void
  updatedAt: number | undefined
}

/**
 * Small data fetching hook with cancellation, polling and error state.
 * `fetcher` may change on every render; the effect only restarts when `deps` change.
 */
export function useQuery<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  deps: readonly unknown[],
  { intervalMs, enabled = true }: Options = {},
): QueryState<T> {
  const [data, setData] = useState<T>()
  const [error, setError] = useState<Error>()
  const [fetching, setFetching] = useState(enabled)
  const [updatedAt, setUpdatedAt] = useState<number>()
  const [token, setToken] = useState(0)

  const run = useEffectEvent(async (signal: AbortSignal) => {
    setFetching(true)
    try {
      const result = await fetcher(signal)
      if (signal.aborted) return
      setData(result)
      setError(undefined)
      setUpdatedAt(Date.now())
    } catch (e) {
      if (signal.aborted || (e instanceof ApiError && e.kind === 'aborted')) return
      setError(e instanceof Error ? e : new Error(String(e)))
    } finally {
      if (!signal.aborted) setFetching(false)
    }
  })

  useEffect(() => {
    if (!enabled) {
      setFetching(false)
      return
    }
    const controller = new AbortController()
    void run(controller.signal)
    const timer = intervalMs
      ? setInterval(() => {
          if (document.visibilityState === 'visible') void run(controller.signal)
        }, intervalMs)
      : undefined
    return () => {
      controller.abort()
      if (timer) clearInterval(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, token, enabled, intervalMs])

  const reload = useCallback(() => setToken((t) => t + 1), [])
  return { data, error, loading: fetching && data === undefined, fetching, reload, updatedAt }
}
