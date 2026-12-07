import { fetcher } from '~/utils/fetcher'

/**
 * What the app's database still fills in behind its pages (the server's
 * libraryLoading.ts): the church's library on a browser's first sync, the
 * Bible on its seed.
 */
export interface LibraryLoading {
  church: boolean
  bible: boolean
}

export async function getLibraryLoading(): Promise<LibraryLoading> {
  const res = await fetcher<{ data?: LibraryLoading; error?: string }>(
    '/api/sync/library-loading',
  )
  if (!res.data) throw new Error(res.error || 'Failed to load library state')
  return res.data
}
