import { queryOptions, useQuery } from '@tanstack/react-query'

import { getAllCategories } from '../service'
import type { SongCategory } from '../types'

export const categoriesQuery = () =>
  queryOptions<SongCategory[]>({
    queryKey: ['categories'],
    queryFn: getAllCategories,
  })

export function useCategories() {
  return useQuery(categoriesQuery())
}
