import { BackgroundMediaError } from './BackgroundMediaError'
import { deleteLocalBackgroundMedia } from './deleteLocalBackgroundMedia'
import { isBuiltInMedia } from './isBuiltInMedia'
import { createLogger } from '../../utils/logger'
import { isServiceUnreachable } from '../backend'
import { deleteCloudMedia } from '../cloud-media/deleteCloudMedia'
import { rememberDeletedHere } from '../cloud-media/deletionsMadeHere'
import { addPendingMediaDelete } from '../cloud-media/pendingMediaDeletes'
import { readCloudMediaIndex } from '../cloud-media/readCloudMediaIndex'
import { syncCloudMedia } from '../cloud-media/syncCloudMedia'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'

const logger = createLogger('background-media')

/**
 * Deletes a gallery file: this computer's copy and the church's (every
 * device then deletes its own; for a built-in file, which every app
 * ships, the church's storage remembers it is deleted). On the PC with the service out of reach,
 * the church's copy is deleted on the next media sync. Throws
 * BackgroundMediaError 400 for a malformed id and 404 when neither has
 * it. Screen configs that still reference its URL are not touched.
 */
export async function deleteBackgroundMedia(id: string): Promise<void> {
  const deletedHere = await deleteLocalBackgroundMedia(id)
  const identity = await getCloudIdentity()
  const index = identity
    ? await readCloudMediaIndex(identity.readUrl, { fresh: true })
    : null
  // A built-in file is the church's until its deletion is remembered.
  const inCloud =
    index !== null &&
    (index.media[id] !== undefined ||
      (isBuiltInMedia(id) && !index.deleted[id]))
  if (!deletedHere && !inCloud) {
    throw new BackgroundMediaError(404, 'Background media not found')
  }
  if (identity && inCloud) {
    try {
      await deleteCloudMedia(identity, id)
      rememberDeletedHere(id)
      await readCloudMediaIndex(identity.readUrl, { fresh: true })
    } catch (error) {
      if (!deletedHere || !isServiceUnreachable(error)) throw error
      logger.warning(`Deleting ${id} from the church's storage later: offline`)
      await addPendingMediaDelete(id)
    }
  }
  if (deletedHere) void syncCloudMedia()
}
