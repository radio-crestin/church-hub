import { readCloudMediaIndex } from './readCloudMediaIndex'
import type { CloudMediaEntry } from './types'
import { getCloudIdentity } from '../sync/cloud/cloudIdentityStore'

/**
 * A gallery file's copy in the church's bucket: its URL and object key (by
 * content hash, under the church's secret path, which is the read
 * capability for the whole church: for this server's own reads, never to
 * hand out); null when the church keeps no copy of it. A miss reads the
 * index again, for a file another device just uploaded.
 */
export async function findCloudMedia(
  id: string,
): Promise<(CloudMediaEntry & { url: string; key: string }) | null> {
  const identity = await getCloudIdentity()
  if (!identity) return null
  const entry =
    (await readCloudMediaIndex(identity.readUrl)).media[id] ??
    (await readCloudMediaIndex(identity.readUrl, { fresh: true })).media[id]
  if (!entry) return null
  const prefix = identity.readUrl.match(/(churches\/[^/]+)\/?$/)?.[1] ?? ''
  return {
    ...entry,
    url: `${identity.readUrl}/media/${entry.hash}`,
    key: `${prefix}/media/${entry.hash}`,
  }
}
