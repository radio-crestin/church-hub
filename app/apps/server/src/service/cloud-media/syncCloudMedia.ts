import { applyCloudMediaDeletions } from './applyCloudMediaDeletions'
import { CloudMediaRefused } from './CloudMediaRefused'
import { downloadCloudMedia } from './downloadCloudMedia'
import { readCloudMediaIndex } from './readCloudMediaIndex'
import { sendPendingMediaDeletes } from './sendPendingMediaDeletes'
import { uploadLocalMedia } from './uploadLocalMedia'
import { createLogger } from '../../utils/logger'
import { toErrorMessage } from '../../utils/toErrorMessage'
import {
  isServiceUnreachable,
  markReachable,
  markUnreachable,
} from '../backend'
import { BACKGROUND_MEDIA_ID_REGEX } from '../background-media/constants'
import { isBuiltInMedia } from '../background-media/isBuiltInMedia'
import { listLocalBackgroundMedia } from '../background-media/listLocalBackgroundMedia'
import type { BackgroundMedia } from '../background-media/types'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'

const logger = createLogger('cloud-media')

let running: Promise<void> | null = null
let again = false

/** Images first, then videos, smallest first: what shows soonest goes first. */
const byPriority = (
  a: { kind: string; size: number },
  b: { kind: string; size: number },
) => Number(a.kind === 'video') - Number(b.kind === 'video') || a.size - b.size

/**
 * Keeps this PC's gallery and the church's storage the same (design:
 * every uploaded file is kept in the church's bucket, and the PC keeps a
 * copy of each to present offline): sends deletes made offline, deletes
 * copies of files deleted elsewhere, uploads its files the church doesn't
 * have yet (the existing ones too, once: the migration; never the
 * built-in ones, which every app ships), and copies down
 * the files other devices uploaded. Runs after each cloud sync and after a
 * gallery change; one run at a time (a call meanwhile runs once more).
 * Each file is its own step, so an interrupted run resumes where it was.
 */
export function syncCloudMedia(): Promise<void> {
  if (running) {
    again = true
    return running
  }
  running = run().finally(() => {
    running = null
    if (again) {
      again = false
      void syncCloudMedia()
    }
  })
  return running
}

async function run(): Promise<void> {
  const identity = await getCloudIdentity()
  if (!identity) return
  try {
    await sendPendingMediaDeletes(identity)
    let index = await readCloudMediaIndex(identity.readUrl, { fresh: true })
    await applyCloudMediaDeletions(index)

    const local = await listLocalBackgroundMedia()
    const toUpload = local
      .filter(
        (media) =>
          !index.media[media.id] &&
          !index.deleted[media.id] &&
          !isBuiltInMedia(media.id),
      )
      .sort(byPriority)
    let uploaded = 0
    for (const media of toUpload) {
      if (await uploadLocalMedia(identity, media)) uploaded++
    }

    index = await readCloudMediaIndex(identity.readUrl, { fresh: true })
    const held = new Set(local.map((media: BackgroundMedia) => media.id))
    const toDownload = Object.entries(index.media)
      .filter(([id]) => !held.has(id) && BACKGROUND_MEDIA_ID_REGEX.test(id))
      .map(([id, entry]) => ({
        id,
        entry,
        kind: entry.type.startsWith('video/') ? 'video' : 'image',
        size: entry.size,
      }))
      .sort(byPriority)
    for (const { id, entry } of toDownload) {
      await downloadCloudMedia(
        id,
        entry,
        `${identity.readUrl}/media/${entry.hash}`,
      )
    }
    if (uploaded + toDownload.length > 0) {
      logger.info(`Media synced: ${uploaded} up, ${toDownload.length} down`)
    }
    markReachable('sync:media')
  } catch (error) {
    // Tried again after the next cycle: an outage is logged once.
    if (
      error instanceof CloudMediaRefused &&
      error.code === 'storage_unavailable'
    ) {
      logger.info(
        'The sync service keeps no uploads yet: the gallery stays on this PC',
      )
    } else if (isServiceUnreachable(error)) markUnreachable('sync:media', error)
    else logger.error(`Media sync failed: ${toErrorMessage(error)}`)
  }
}
