import type { Bucket } from '../sync/createBucket'
import { SyncError } from '../sync/SyncError'
import { readLibraryShard } from '@church-hub/song-formats/library/readLibraryShard'
import type {
  LibraryManifest,
  LibraryManifestShard,
  LibraryShard,
} from '@church-hub/song-formats/library/types'
import { libraryKeys } from './libraryKeys'
import { readManifest } from './readManifest'
import { CURATED_SOURCE_ID } from './types'

export interface CuratedLibrary {
  /** Null before the first song is published. */
  manifest: LibraryManifest | null
  readShard: (entry: LibraryManifestShard) => Promise<LibraryShard>
}

/** The curated Church Hub Library as published, read from the bucket. */
export async function readCuratedLibrary(bucket: Bucket): Promise<CuratedLibrary> {
  const found = await readManifest(bucket, CURATED_SOURCE_ID)
  return {
    manifest: (found?.manifest as LibraryManifest | undefined) ?? null,
    async readShard(entry) {
      const shard = await bucket.get(libraryKeys.shard(CURATED_SOURCE_ID, entry.hash))
      if (!shard) {
        throw new SyncError(500, 'shard_missing', `Library shard ${entry.path} is missing`)
      }
      return readLibraryShard(new Uint8Array(shard.bytes), entry)
    },
  }
}
