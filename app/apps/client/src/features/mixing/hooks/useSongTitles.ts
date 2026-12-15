import { useQueries } from '@tanstack/react-query'

import { getSongById } from '~/features/songs/service'

/** The titles of these songs by id (shared with useSong's cache); missing while loading or for a deleted song. */
export function useSongTitles(ids: number[]): Map<number, string> {
  const songs = useQueries({
    queries: ids.map((id) => ({
      queryKey: ['song', id],
      queryFn: () => getSongById(id),
    })),
  })
  return new Map(
    ids.flatMap((id, i) => {
      const title = songs[i]?.data?.title
      return title ? [[id, title] as const] : []
    }),
  )
}
