import { fetchJsonWithStatus } from '~/utils/fetcher'
import type { SongsShownPage } from '../types'

const PATH = '/api/songs-shown'

/** The answer, or throws: a server from before the history has no such path. */
async function request<T>(url: string, options: RequestInit): Promise<T> {
  const { status, body } = await fetchJsonWithStatus<T>(url, options)
  if (status >= 400) throw new Error(`${url} failed (HTTP ${status})`)
  return body
}

/** A page of the songs shown on the screens; `after` is the page before's `next`. */
export async function getSongsShown(
  search: string,
  after: string | null,
  signal?: AbortSignal,
): Promise<SongsShownPage> {
  const params = new URLSearchParams()
  if (search) params.set('search', search)
  if (after) params.set('after', after)
  const { data } = await request<{ data: SongsShownPage }>(
    `${PATH}?${params}`,
    { signal },
  )
  return data
}

export async function clearSongsShown(): Promise<void> {
  await request(PATH, { method: 'DELETE' })
}
