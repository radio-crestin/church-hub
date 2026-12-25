import { fetcher } from '~/utils/fetcher'

/**
 * What the app's database still fills in behind its pages (the server's
 * libraryLoading.ts): the church's library on a browser's first sync, the
 * Church Hub song library past its first songs on a guest's or the demo's
 * start, the Bible on its seed.
 */
export interface LibraryLoading {
  church: boolean
  songs: boolean
  bible: boolean
  /** The last try got nowhere (no internet): it is tried again by itself. */
  isStuck: boolean
}

export async function getLibraryLoading(): Promise<LibraryLoading> {
  const res = await fetcher<{ data?: LibraryLoading; error?: string }>(
    '/api/sync/library-loading',
  )
  if (!res.data) throw new Error(res.error || 'Failed to load library state')
  return res.data
}
