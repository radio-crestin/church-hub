import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import { VIDEO_PAGE_TOKEN_PATTERN } from './constants'
import { readOwner } from './ownerPointer'
import type { ChurchVideos } from './types'
import { readChurchVideos } from './updateChurchVideos'
import { videoKeys } from './videoKeys'

/** Whose secret page `token` opens; a link never made, replaced or turned off is refused alike (401). */
export async function openVideoPage(
  store: SyncStore,
  token: string | undefined
): Promise<{ churchId: string; record: ChurchVideos }> {
  const refused = new SyncError(401, 'unauthorized', 'This link does not open a page')
  if (!token || !VIDEO_PAGE_TOKEN_PATTERN.test(token)) throw refused
  const churchId = await readOwner(store, await videoKeys.byPage(token))
  if (!churchId) throw refused
  const record = await readChurchVideos(store, churchId)
  if (record.page?.token !== token) throw refused
  return { churchId, record }
}
