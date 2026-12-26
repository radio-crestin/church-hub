import { getPublication } from './listPublications'
import { recordPublicationSync } from './upsertPublication'
import { saveInBackground } from '../../../db/writeTurns'
import { createLogger } from '../../../utils/logger'
import { openBucket } from '../../s3-storage'
import { MANIFEST_FILE } from '../bundle/types'
import { runSongFilesTask } from '../files/runSongFilesTask'
import { getS3Storage } from '../storage/getS3Storage'

const logger = createLogger('song-sources')

/** How every published file has always been served. */
const AS_JSON = { type: 'application/json' }

/** Uploads at a time; enough to publish thousands of songs quickly. */
const CONCURRENCY = 8

async function runLimited<T>(
  items: T[],
  task: (item: T) => Promise<unknown>,
): Promise<void> {
  const queue = [...items]
  const workers = Array.from({ length: CONCURRENCY }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
      await task(item)
    }
  })
  await Promise.all(workers)
}

export interface SyncResult {
  uploaded: number
  deleted: number
}

/**
 * Brings a publication's S3 folder in line with its category, whose files a
 * helper builds and compares (planPublication): uploads the songs that
 * changed, writes the manifest (so readers never see a song listed before it
 * exists), then deletes the songs that left. Nothing is sent when nothing
 * changed.
 */
export async function syncPublication(id: number): Promise<SyncResult> {
  const publication = getPublication(id)
  if (!publication) throw new Error(`Publication ${id} not found`)
  const storage = getS3Storage()
  if (!storage) throw new Error('No S3 storage is configured')

  const bucket = openBucket(storage, publication.folder)
  try {
    const plan = await runSongFilesTask({ type: 'publication', id })
    if (!plan) return { uploaded: 0, deleted: 0 }
    const { manifest, changed, removed } = plan
    await runLimited(changed, ([path, xml]) => bucket.write(path, xml, AS_JSON))
    await bucket.write(MANIFEST_FILE, manifest, AS_JSON)
    await runLimited(removed, (path) => bucket.delete(path))
    await saveInBackground(() => recordPublicationSync(id, { manifest }))
    logger.info(
      `Published "${publication.categoryName}": ${changed.length} uploaded, ${removed.length} deleted`,
    )
    return { uploaded: changed.length, deleted: removed.length }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await saveInBackground(() => recordPublicationSync(id, { error: message }))
    throw error
  }
}
