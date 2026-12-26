import { BACKGROUND_MEDIA_ID_REGEX } from './constants'
import { isBuiltInMedia } from './isBuiltInMedia'
import { listLocalBackgroundMedia } from './listLocalBackgroundMedia'
import { toBackgroundMedia } from './toBackgroundMedia'
import type { BackgroundMedia } from './types'
import { localOnlyReason } from '../cloud-media/localOnlyMedia'
import { readPendingMediaDeletes } from '../cloud-media/pendingMediaDeletes'
import { readCloudMediaIndexSoon } from '../cloud-media/readCloudMediaIndexSoon'
import type { CloudMediaState } from '../cloud-media/types'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'

function cloudState(id: string, stored: object): CloudMediaState {
  if (isBuiltInMedia(id)) return 'built_in'
  if (id in stored) return 'stored'
  return localOnlyReason(id) ?? 'pending'
}

/**
 * The church's gallery, newest first: this computer's files and those in
 * the church's storage (uploaded from anywhere), each once, with where it
 * is kept (`cloud`, when the church syncs; the built-in ones ship with
 * every app), and the name it was uploaded with, from here or from the
 * church's storage. Files deleted from the gallery
 * elsewhere, or here while offline, are left out.
 */
export async function listBackgroundMedia(): Promise<BackgroundMedia[]> {
  const local = await listLocalBackgroundMedia()
  const identity = await getCloudIdentity()
  if (!identity) return local

  const index = await readCloudMediaIndexSoon(identity.readUrl)
  const pending = new Set(await readPendingMediaDeletes())
  const media: BackgroundMedia[] = local
    .filter(({ id }) => !index.deleted[id])
    .map((item) => {
      const name = item.name ?? index.media[item.id]?.name
      return {
        ...item,
        ...(name && { name }),
        cloud: cloudState(item.id, index.media),
      }
    })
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
      ...(entry.name && { name: entry.name }),
      cloud: 'stored',
    })
  }
  return media.sort((a, b) => b.createdAt - a.createdAt)
}
