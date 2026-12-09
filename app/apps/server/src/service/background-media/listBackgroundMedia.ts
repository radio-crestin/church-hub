import { BACKGROUND_MEDIA_ID_REGEX } from './constants'
import { listLocalBackgroundMedia } from './listLocalBackgroundMedia'
import { toBackgroundMedia } from './toBackgroundMedia'
import type { BackgroundMedia } from './types'
import { localOnlyReason } from '../cloud-media/localOnlyMedia'
import { readPendingMediaDeletes } from '../cloud-media/pendingMediaDeletes'
import { readCloudMediaIndex } from '../cloud-media/readCloudMediaIndex'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'

/**
 * The church's gallery, newest first: this computer's files and those in
 * the church's storage (uploaded from anywhere), each once, with where it
 * is kept (`cloud`, when the church syncs). Files deleted from the gallery
 * elsewhere, or here while offline, are left out.
 */
export async function listBackgroundMedia(): Promise<BackgroundMedia[]> {
  const local = await listLocalBackgroundMedia()
  const identity = await getCloudIdentity()
  if (!identity) return local

  const index = await readCloudMediaIndex(identity.readUrl)
  const pending = new Set(await readPendingMediaDeletes())
  const media: BackgroundMedia[] = local
    .filter(({ id }) => !index.deleted[id])
    .map((item) => ({
      ...item,
      cloud: index.media[item.id]
        ? 'stored'
        : (localOnlyReason(item.id) ?? 'pending'),
    }))
  const held = new Set(local.map(({ id }) => id))
  for (const [id, entry] of Object.entries(index.media)) {
    if (
      held.has(id) ||
      pending.has(id) ||
      !BACKGROUND_MEDIA_ID_REGEX.test(id)
    ) {
      continue
    }
    media.push({
      ...toBackgroundMedia(id, entry.size, (entry.createdAt ?? 0) * 1000),
      cloud: 'stored',
    })
  }
  return media.sort((a, b) => b.createdAt - a.createdAt)
}
