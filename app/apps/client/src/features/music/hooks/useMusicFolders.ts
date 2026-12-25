import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import { songMusicKeys } from '~/features/song-music/service/songMusicKeys'
import {
  addFolder,
  getFolders,
  removeFolder,
  renameFolder,
  syncFolder,
} from '../service'
import type { MusicFolder, SyncResult } from '../types'

export const musicFoldersQuery = () =>
  queryOptions<MusicFolder[]>({
    queryKey: ['music', 'folders'],
    queryFn: getFolders,
  })

export function useMusicFolders() {
  return useQuery(musicFoldersQuery())
}

export function useAddFolder() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ path, name }: { path: string; name?: string }) =>
      addFolder(path, name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['music', 'folders'] })
    },
  })
}

export function useRemoveFolder() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: number) => removeFolder(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['music', 'folders'] })
      queryClient.invalidateQueries({ queryKey: ['music', 'files'] })
      queryClient.invalidateQueries({ queryKey: songMusicKeys.links })
    },
  })
}

export function useSyncFolder() {
  const queryClient = useQueryClient()

  return useMutation<SyncResult | null, Error, number>({
    mutationFn: (id: number) => syncFolder(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['music', 'folders'] })
      queryClient.invalidateQueries({ queryKey: ['music', 'files'] })
      queryClient.invalidateQueries({ queryKey: songMusicKeys.links })
    },
  })
}

export function useRenameFolder() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, name }: { id: number; name: string }) =>
      renameFolder(id, name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['music', 'folders'] })
    },
  })
}
