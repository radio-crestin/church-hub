import { fetcher } from '~/utils/fetcher'
import type { SongsShownPage } from '../types'

const PATH = '/api/songs-shown'

/** A page of the songs shown on the screens; `after` is the page before's `next`. */
export async function getSongsShown(
  search: string,
  after: string | null,
  signal?: AbortSignal,
): Promise<SongsShownPage> {
  const params = new URLSearchParams()
  if (search) params.set('search', search)
  if (after) params.set('after', after)
  const { data } = await fetcher<{ data: SongsShownPage }>(
    `${PATH}?${params}`,
    { signal },
  )
  return data
}

export async function clearSongsShown(): Promise<void> {
  await fetcher(PATH, { method: 'DELETE' })
}
