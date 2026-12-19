import { queryOptions, useQuery } from '@tanstack/react-query'

import { getFiles } from '../service'
import type { MusicFile } from '../types'

interface MusicFilesFilter {
  folderId?: number
  recent?: boolean
  search?: string
}

export const musicFilesQuery = ({
  folderId,
  recent,
  search,
}: MusicFilesFilter) =>
  queryOptions<MusicFile[]>({
    queryKey: ['music', 'files', { folderId, recent, search }],
    queryFn: () => getFiles({ folderId, recent, search }),
  })

interface UseFilesParams extends MusicFilesFilter {
  enabled?: boolean
}

export function useMusicFiles(params: UseFilesParams = {}) {
  const { enabled = true, ...filter } = params
  return useQuery({ ...musicFilesQuery(filter), enabled })
}
