import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import { VIDEO_PAGE_TOKEN_PATTERN } from './constants'
import { readPagePointer } from './pagePointer'

/** A link never made, replaced or turned off: all refused alike. */
export const refuseLink = () => new SyncError(401, 'unauthorized', 'This link does not open a page')

/**
 * Whose secret page `token` was made for, or 401. One small read: whether
 * it is still the page's link, the church's list says, which is read next.
 */
export async function openVideoPage(store: SyncStore, token: string | undefined): Promise<string> {
  if (!token || !VIDEO_PAGE_TOKEN_PATTERN.test(token)) throw refuseLink()
  const churchId = await readPagePointer(store, token)
  if (!churchId) throw refuseLink()
  return churchId
}
