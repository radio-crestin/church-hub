import { useQuery } from '@tanstack/react-query'

import { useHasPermission } from '~/ui/PermissionGate'
import { getSongsPaginated } from '../service'

/**
 * The song shown last on the screens. The library keeps when each was shown,
 * so it is known after a restart or a crash too. Its key is one of the song
 * lists', which the socket refreshes as soon as a song is presented.
 */
export function useLastSongShown() {
  const canViewSongs = useHasPermission('songs.view')
  const { data } = useQuery({
    queryKey: ['songs', 'last-shown'],
    queryFn: async ({ signal }) => {
      const filters = { sortBy: 'lastPlayed', presentedOnly: true } as const
      const { songs } = await getSongsPaginated(1, 0, filters, signal)
      return songs[0] ?? null
    },
    enabled: canViewSongs,
    staleTime: 60_000,
  })
  return (canViewSongs && data) || null
}
