import {
  type LibraryManifestShard,
  type LibraryShardSong,
  type LibrarySongInput,
  packShard,
  sha256Hex,
  shardIndex,
  toShardSong,
} from '@church-hub/song-formats'

import {
  SONG_SHARD_COUNT,
  SONG_SHARDS_FORMAT,
  SONG_SHARDS_VERSION,
  type SongShardsIndex,
} from './types'

/** A source's songs as shards (by file name) and the index of them. */
export interface SongShards {
  index: SongShardsIndex
  files: Map<string, Uint8Array>
}

/** Splits a source's songs into its shards, each song by the hash of its id. */
export async function buildSongShards(
  source: { id: string; name: string; categoryName: string },
  songs: LibrarySongInput[],
): Promise<SongShards> {
  const buckets: LibraryShardSong[][] = Array.from(
    { length: SONG_SHARD_COUNT },
    () => [],
  )
  for (const song of songs) {
    const place = shardIndex(await sha256Hex(song.id), SONG_SHARD_COUNT)
    buckets[place]?.push(await toShardSong(song))
  }

  const files = new Map<string, Uint8Array>()
  const shards: LibraryManifestShard[] = []
  for (const [place, bucket] of buckets.entries()) {
    if (bucket.length === 0) continue
    const { entry, bytes } = await packShard(bucket)
    const path = `${source.id}-${String(place).padStart(2, '0')}.json.gz`
    files.set(path, bytes)
    shards.push({ ...entry, path })
  }
  const { name, categoryName } = source
  return {
    index: {
      format: SONG_SHARDS_FORMAT,
      version: SONG_SHARDS_VERSION,
      name,
      categoryName,
      checksum: await sha256Hex(
        JSON.stringify([name, categoryName, shards.map((s) => s.hash)]),
      ),
      songCount: songs.length,
      shards,
    },
    files,
  }
}
