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
 * verses: one shown here is added as it is shown (useAddToHistory), one shown
 * from another device comes within this long.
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
      if (!shown || !history?.data || history.fetchStatus !== 'idle') {
        queryClient.invalidateQueries({ queryKey: BIBLE_HISTORY_QUERY_KEY })
        return
      }
      // Years of verses are megabytes: never read again for one shown.
      queryClient.setQueryData<BibleHistoryItem[]>(BIBLE_HISTORY_QUERY_KEY, [
        ...history.data.filter(({ id }) => id !== shown.id),
        shown,
      ])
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
