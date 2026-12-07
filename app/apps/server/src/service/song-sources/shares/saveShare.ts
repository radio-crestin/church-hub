import { requireCloudIdentity } from './requireCloudIdentity'
import { getShare, upsertShare } from './shareStore'
import { startShareSync } from './shareSyncJobs'
import type { LibraryShare, LibraryShareInput } from './types'
import { getInstallation } from '../../sync/cloud/getInstallation'

/**
 * A new share's folder: `lib_` and 128 random bits, naming nothing of the
 * church. The service records which church owns it on its first write.
 */
function newShareId(): string {
  const random = crypto.getRandomValues(new Uint8Array(16))
  return `lib_${Buffer.from(random).toString('base64url')}`
}

/**
 * Creates a share (no `id`) or changes what one shares, and starts
 * publishing it (`syncing` on the share it returns).
 * A new share's folder is random (newShareId): the service lets only this
 * church write it. Null when there is no share with this `id`.
 */
export async function saveShare(
  input: LibraryShareInput,
  id?: number,
): Promise<LibraryShare | null> {
  // Sharing needs this church in the cloud: it owns what it publishes.
  await requireCloudIdentity()
  if (id !== undefined && !getShare(id)) return null
  const churchName = getInstallation()?.name ?? 'Church Hub'
  const savedId = upsertShare(
    {
      ...input,
      name: input.name.trim().slice(0, 200) || churchName,
      publisher: input.publisher?.trim().slice(0, 200) || churchName,
    },
    id !== undefined ? { id } : { sourceId: newShareId() },
  )
  // In the background: a large library takes longer than the request may
  // stay open. The outcome is recorded on the share (lastSyncedAt, lastError).
  startShareSync(savedId, { force: true })
  return getShare(savedId)
}
