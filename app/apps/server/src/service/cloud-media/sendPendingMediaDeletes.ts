import { deleteCloudMedia } from './deleteCloudMedia'
import {
  readPendingMediaDeletes,
  removePendingMediaDelete,
} from './pendingMediaDeletes'
import type { CloudIdentity } from '../sync/cloud/cloudIdentityStore'

/** Sends the deletes made on this PC while the service was out of reach. */
export async function sendPendingMediaDeletes(
  identity: CloudIdentity,
): Promise<void> {
  for (const id of await readPendingMediaDeletes()) {
    await deleteCloudMedia(identity, id)
    await removePendingMediaDelete(id)
  }
}
