import { libraryRequest } from './libraryRequest'
import { requireCloudIdentity } from './requireCloudIdentity'
import { getShare, recordShareSync } from './shareStore'
import { saveInBackground } from '../../../db/writeTurns'
import { createLogger } from '../../../utils/logger'
import { runSongFilesTask } from '../files/runSongFilesTask'

const logger = createLogger('song-sources:share')

/** Uploads at a time. */
const CONCURRENCY = 4

export interface PublishResult {
  uploaded: number
  songCount: number
}

/**
 * Publishes one of the church's shares: a helper builds the library from its
 * songs (planShare), then the shards the bucket lacks are uploaded, and the
 * manifest last, from the one last published. The service is the only
 * writer; when the manifest changed there meanwhile (another PC of the
 * church), it is replaced from the current one. Nothing is sent when no song
 * changed, unless `force` (the user changed what is shared: its name,
 * listing or songs).
 */
export async function publishShare(
  id: number,
  { force = false } = {},
): Promise<PublishResult> {
  const share = getShare(id)
  if (!share) throw new Error('Nothing is shared')
  const identity = await requireCloudIdentity()
  try {
    const { songCount, upload } = await runSongFilesTask({
      type: 'share',
      id,
      force,
    })
    if (!upload) return { uploaded: 0, songCount }

    const { manifest, shards } = upload
    const queue = [...shards]
    await Promise.all(
      Array.from({ length: CONCURRENCY }, async () => {
        for (let shard = queue.shift(); shard; shard = queue.shift()) {
          const [hash, bytes] = shard
          await libraryRequest(
            identity,
            'PUT',
            `${share.sourceId}/shards/${hash}`,
            bytes,
          )
        }
      }),
    )

    const put = (baseChecksum: string | null) =>
      libraryRequest<{ checksum: string | null }>(
        identity,
        'PUT',
        `${share.sourceId}/manifest`,
        { baseChecksum, manifest },
        [409],
      )
    let answer = await put(share.manifestUrl ? share.publishedChecksum : null)
    if (answer.status === 409) answer = await put(answer.body.checksum ?? null)
    if (answer.status === 409) throw new Error('The library changed meanwhile')

    const { body } = await libraryRequest<{ manifestUrl: string }>(
      identity,
      'GET',
      share.sourceId,
    )
    await saveInBackground(() =>
      recordShareSync(share.id, {
        manifestUrl: body.manifestUrl,
        checksum: manifest.checksum,
        shards: manifest.shards.map((shard) => shard.path),
        songCount,
      }),
    )
    logger.info(
      `Shared "${share.name}": ${songCount} songs, ${shards.length} shards uploaded`,
    )
    return { uploaded: shards.length, songCount }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await saveInBackground(() => recordShareSync(share.id, { error: message }))
    throw error
  }
}
