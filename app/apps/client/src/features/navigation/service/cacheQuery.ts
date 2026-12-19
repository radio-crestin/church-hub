import type {
  DefaultError,
  EnsureInfiniteQueryDataOptions,
  EnsureQueryDataOptions,
  QueryKey,
} from '@tanstack/react-query'

import { queryClient } from '~/provider/QueryClientProvider'
import { createLogger } from '~/utils/logger'

const logger = createLogger('app:page-warmup')

function logFailure(queryKey: QueryKey) {
  return (error: unknown) => {
    logger.warn(`Warming ${JSON.stringify(queryKey)} failed`, error)
    return undefined
  }
}

/**
 * A query's data, from the cache when it is there (refreshed behind it when
 * stale), else loaded into it: what a page's hook reads on its first render.
 * Never rejects: a failed load is undefined here and the page's own to show.
 */
export function cacheQuery<
  TQueryFnData,
  TData = TQueryFnData,
  TKey extends QueryKey = QueryKey,
>(
  options: EnsureQueryDataOptions<TQueryFnData, DefaultError, TData, TKey>,
): Promise<TData | undefined> {
  return queryClient
    .ensureQueryData({ ...options, revalidateIfStale: true })
    .catch(logFailure(options.queryKey))
}

/** cacheQuery for an infinite list: its first page. */
export function cacheInfiniteQuery<
  TQueryFnData,
  TData,
  TKey extends QueryKey,
  TPageParam,
>(
  options: EnsureInfiniteQueryDataOptions<
    TQueryFnData,
    DefaultError,
    TData,
    TKey,
    TPageParam
  >,
): Promise<unknown> {
  return queryClient
    .ensureInfiniteQueryData({ ...options, revalidateIfStale: true })
    .catch(logFailure(options.queryKey))
}
