import { readStoredPublicChurch } from '../churchProfile/publicChurch'
import type { SyncStore } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import type { PublicVideo } from './types'
import { readVideoRecord } from './videoRecord'

/** The one video an address or an embed opens, or 404. */
export async function readPublicVideo(store: SyncStore, id: string): Promise<PublicVideo> {
  const record = await readVideoRecord(store, id)
  if (!record?.video) throw new SyncError(404, 'not_found', 'No such video')
  const church = await readStoredPublicChurch(store, record.churchId)
  return { ...record.video, church: church?.name ?? null }
}
