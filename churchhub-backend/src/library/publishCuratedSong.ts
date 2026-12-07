import type { Bucket } from '../sync/createBucket'
import { SyncError } from '../sync/SyncError'
import type { LibrarySongInput } from '@church-hub/song-formats/library/types'
import { upsertLibrarySong } from '@church-hub/song-formats/library/upsertLibrarySong'
import { publishManifest } from './publishManifest'
import { putShard } from './putShard'
import { readCuratedLibrary } from './readCuratedLibrary'
import { CURATED_LIBRARY_INFO, CURATED_SOURCE_ID, type LibraryManifest } from './types'

/** Another curator publishing at the same moment: build again from theirs. */
const MAX_ATTEMPTS = 4

const isLibraryChanged = (error: unknown) =>
  error instanceof SyncError && error.code === 'library_changed'

/**
 * Publishes a song in the curated library, new or (`replace`) as the new
 * version of the song with its id: only its shard is rebuilt and stored,
 * then the manifest, based on the one read. When someone else published
 * first (409 library_changed), it is built again from theirs.
 */
export async function publishCuratedSong(
  bucket: Bucket,
  song: LibrarySongInput,
  replace: boolean
): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    const { manifest, readShard } = await readCuratedLibrary(bucket)
    if (replace && !manifest?.songs.some((entry) => entry.id === song.id)) {
      throw new SyncError(404, 'library_song_not_found', 'No such library song')
    }
    const next = await upsertLibrarySong(manifest, CURATED_LIBRARY_INFO, song, readShard)
    for (const [path, bytes] of next.shards) {
      const entry = next.manifest.shards.find((shard) => shard.path === path)
      if (entry) await putShard(bucket, CURATED_SOURCE_ID, entry.hash, bytes)
    }
    try {
      await publishManifest(
        bucket,
        next.manifest as LibraryManifest,
        manifest?.checksum ?? null
      )
      return
    } catch (error) {
      if (!isLibraryChanged(error) || attempt >= MAX_ATTEMPTS) throw error
    }
  }
}
