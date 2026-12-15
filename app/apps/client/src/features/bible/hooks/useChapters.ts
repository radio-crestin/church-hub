import { queryOptions, useQuery } from '@tanstack/react-query'

import { getChapters } from '../service'

/** A book's chapters, for the chapter picker. */
export const chaptersQuery = (bookId: number) =>
  queryOptions({
    queryKey: ['bible', 'chapters', bookId],
    queryFn: () => getChapters(bookId),
    staleTime: 10 * 60 * 1000,
  })

export function useChapters(bookId: number | undefined) {
  return useQuery({ ...chaptersQuery(bookId!), enabled: !!bookId })
}
