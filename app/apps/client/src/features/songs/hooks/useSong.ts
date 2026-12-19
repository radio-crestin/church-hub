import { queryOptions, useQuery } from '@tanstack/react-query'

import { getSongById } from '../service'
import type { SongWithSlides } from '../types'

/** A song with its slides; null when it is gone. */
export const songQuery = (id: number) =>
  queryOptions<SongWithSlides | null>({
    queryKey: ['song', id],
    queryFn: () => getSongById(id),
  })

export function useSong(id: number | null) {
  return useQuery({ ...songQuery(id!), enabled: id !== null })
}
