import { packShard } from '@church-hub/song-formats/library/packShard'
import { sha256Hex } from '@church-hub/song-formats/library/sha256Hex'
import { shardIndex } from '@church-hub/song-formats/library/shardIndex'
import {
  SONG_SHARD_COUNT,
  SONG_SHARDS_FORMAT,
  SONG_SHARDS_VERSION,
  type SongShard,
  type SongShardsIndex,
} from '@church-hub/song-formats/library/songShardsIndex'
import { toShardSong } from '@church-hub/song-formats/library/toShardSong'
import type { LibraryShardSong, LibrarySongInput } from '@church-hub/song-formats/library/types'

/**
 * Splits a source's songs into its shards, each song by the hash of its id.
 * `store` keeps a shard's file and says where it is, from the index's
 * address: the index names only files that are there.
 */
export async function buildSongShards(
  source: { id: string; name: string; categoryName: string },
  songs: LibrarySongInput[],
  store: (name: string, bytes: Uint8Array) => Promise<string>
): Promise<SongShardsIndex> {
  const buckets: LibraryShardSong[][] = Array.from({ length: SONG_SHARD_COUNT }, () => [])
  for (const song of songs) {
    const place = shardIndex(await sha256Hex(song.id), SONG_SHARD_COUNT)
    buckets[place]?.push(await toShardSong(song))
  }

  const shards: SongShard[] = []
  for (const [place, bucket] of buckets.entries()) {
    if (bucket.length === 0) continue
    const { entry, bytes } = await packShard(bucket)
    const name = `${source.id}-${String(place).padStart(2, '0')}.json.gz`
    shards.push({ ...entry, name, path: await store(name, bytes) })
  }
  const { name, categoryName } = source
  return {
    format: SONG_SHARDS_FORMAT,
    version: SONG_SHARDS_VERSION,
    name,
    categoryName,
    checksum: await sha256Hex(JSON.stringify([name, categoryName, shards.map((s) => s.hash)])),
    songCount: songs.length,
    shards,
  }
}
