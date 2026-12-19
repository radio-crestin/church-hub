import { queryOptions, useQuery } from '@tanstack/react-query'

import { getBooks } from '../service'

/** A translation's books, with their chapter counts. */
export const booksQuery = (translationId: number) =>
  queryOptions({
    queryKey: ['bible', 'books', translationId],
    queryFn: () => getBooks(translationId),
    staleTime: 10 * 60 * 1000,
  })

export function useBooks(translationId: number | undefined) {
  return useQuery({
    ...booksQuery(translationId!),
    enabled: !!translationId,
  })
}
