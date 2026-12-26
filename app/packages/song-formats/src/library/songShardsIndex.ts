import type { LibraryManifestShard } from './types'

export const SONG_SHARDS_FORMAT = 'church-hub-song-shards'
export const SONG_SHARDS_VERSION = 1

/**
 * How many files a whole site's songs are split into (about 500 songs each
 * for 31,000). Fixed: with another count every song would move to another
 * file, and every church would download all of them again.
 */
export const SONG_SHARD_COUNT = 64

export interface SongShard extends LibraryManifestShard {
  /** The same whatever songs it holds; its `path` is by its content. */
  name: string
}

/**
 * A whole site's songs in files of about 500 (shared-library shards), and
 * this small index of them. Each song is always in the shard of the same
 * name, so a song that changes changes one file, and an app downloads only
 * the files whose hash is not the one it read last. No song is listed here
 * (a shared library's manifest lists every one, 8 MB for this many): each
 * check reads it.
 */
export interface SongShardsIndex {
  format: typeof SONG_SHARDS_FORMAT
  version: number
  name: string
  categoryName: string
  /** Changes exactly when the name, the category or any shard does. */
  checksum: string
  songCount: number
  /** Where each shard is (from the index's address), its hash and size. */
  shards: SongShard[]
}
