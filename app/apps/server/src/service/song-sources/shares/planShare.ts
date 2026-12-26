import { buildLibrary, type LibraryManifest } from '@church-hub/song-formats'

import { readShareSongs } from './readShareSongs'
import { getShare } from './shareStore'

/** What brings a share's folder in line with the church's songs. */
export interface SharePlan {
  songCount: number
  /** Null when nothing changed. */
  upload: {
    manifest: LibraryManifest
    /** The shards the bucket lacks: their hash and gzipped bytes. */
    shards: Array<[hash: string, bytes: Uint8Array]>
  } | null
}

/**
 * Builds a share's library from its songs and finds the shards the bucket
 * lacks (each is named by its content, so an unchanged one is never sent
 * again). Nothing to upload when no song changed, unless `force`.
 */
export async function planShare(
  id: number,
  force: boolean,
): Promise<SharePlan> {
  const share = getShare(id)
  if (!share) throw new Error('Nothing is shared')
  const { manifest, shards } = await buildLibrary(
    {
      sourceId: share.sourceId,
      name: share.name,
      categoryName: share.name,
      listed: share.listed,
      publisher: share.publisher,
    },
    readShareSongs(share),
  )
  const { songCount } = manifest
  if (
    !force &&
    share.manifestUrl &&
    share.publishedChecksum === manifest.checksum
  ) {
    return { songCount, upload: null }
  }
  const sent = new Set(share.publishedShards)
  const fresh = manifest.shards
    .filter((shard) => !sent.has(shard.path))
    .map((shard): [string, Uint8Array] => [
      shard.hash,
      shards.get(shard.path) as Uint8Array,
    ])
  return { songCount, upload: { manifest, shards: fresh } }
}
