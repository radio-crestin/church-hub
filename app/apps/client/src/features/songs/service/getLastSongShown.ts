import { fetcher } from '~/utils/fetcher'

export interface LastSongShown {
  id: number
  title: string
}

/** The song shown last on the screens; null when none ever was. */
export async function getLastSongShown(
  signal?: AbortSignal,
): Promise<LastSongShown | null> {
  const response = await fetcher<{ data?: LastSongShown | null }>(
    '/api/songs/last-shown',
    { signal, cache: 'no-store' },
  )
  return response.data ?? null
}
