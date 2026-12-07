import { type SyncResult, syncPublication } from './syncPublication'
import { createJobRunner } from '../../../utils/createJobRunner'
import { createLogger } from '../../../utils/logger'

const logger = createLogger('song-sources')

/** The publications being uploaded right now, one upload per publication. */
export const publicationJobs = createJobRunner<number, SyncResult>()

/** Uploads a publication's changes, or joins the upload already running. */
export function runPublicationSync(id: number): Promise<SyncResult> {
  return publicationJobs.run(id, () => syncPublication(id))
}

/**
 * Starts uploading a publication in the background and returns at once; its
 * view says `syncing` until it ends, then lastSyncedAt or lastError.
 */
export function startPublishing(id: number): void {
  runPublicationSync(id).catch((error) =>
    logger.warning(`Syncing publication ${id} failed: ${error}`),
  )
}
