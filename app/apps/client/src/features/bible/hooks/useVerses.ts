import { queryOptions, useQuery } from '@tanstack/react-query'

import { getVerseById, getVerses } from '../service'

/** A chapter's verses: kept ten minutes, a chapter's text rarely changes. */
export const versesQuery = (bookId: number, chapter: number) =>
  queryOptions({
    queryKey: ['bible', 'verses', bookId, chapter],
    queryFn: () => getVerses(bookId, chapter),
    staleTime: 10 * 60 * 1000,
  })

export function useVerses(
  bookId: number | undefined,
  chapter: number | undefined,
) {
  return useQuery({
    ...versesQuery(bookId!, chapter!),
    enabled: !!bookId && !!chapter,
  })
}

export function useVerse(verseId: number | undefined) {
  return useQuery({
    queryKey: ['bible', 'verse', verseId],
    queryFn: () => getVerseById(verseId!),
    enabled: !!verseId,
    staleTime: 10 * 60 * 1000, // 10 minutes
  })
}
