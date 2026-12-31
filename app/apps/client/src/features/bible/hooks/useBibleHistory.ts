import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import { addToHistory, clearHistory, getHistory } from '../service'
import type { AddToHistoryInput, BibleHistoryItem } from '../types'

export const BIBLE_HISTORY_QUERY_KEY = ['bible-history']

/**
 * The page asks for it again with every chapter opened, and it holds years of
 * verses: it is read again only when it is older than this, or when the server
 * counts another number of verses than the page has (useAddToHistory).
 */
const HISTORY_FRESH_MS = 60_000

export const bibleHistoryQuery = () =>
  queryOptions<BibleHistoryItem[]>({
    queryKey: BIBLE_HISTORY_QUERY_KEY,
    queryFn: getHistory,
    staleTime: HISTORY_FRESH_MS,
  })

export function useBibleHistory() {
  return useQuery(bibleHistoryQuery())
}

export function useAddToHistory() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: AddToHistoryInput) => addToHistory(input),
    onSuccess: (shown) => {
      const history = queryClient.getQueryState<BibleHistoryItem[]>(
        BIBLE_HISTORY_QUERY_KEY,
      )
      const items = shown && [
        ...(history?.data ?? []).filter(({ id }) => id !== shown.item.id),
        shown.item,
      ]
      // Another number of verses: another device showed some, or cleared it.
      if (history?.fetchStatus !== 'idle' || items?.length !== shown?.total) {
        queryClient.invalidateQueries({ queryKey: BIBLE_HISTORY_QUERY_KEY })
        return
      }
      // Years of verses are megabytes: not read again for one shown here. It
      // stays as old as it was read, so the rest still comes in time.
      queryClient.setQueryData<BibleHistoryItem[]>(
        BIBLE_HISTORY_QUERY_KEY,
        items ?? undefined,
        { updatedAt: history.dataUpdatedAt },
      )
    },
  })
}

export function useClearHistory() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: clearHistory,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: BIBLE_HISTORY_QUERY_KEY })
    },
  })
}
