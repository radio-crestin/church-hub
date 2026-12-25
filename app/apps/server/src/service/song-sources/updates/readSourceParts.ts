import { openSourceSongs, type SourceSongReader } from './openSourceSongs'
import { readSourceChecksum } from '../readSourceChecksum'
import { openShard } from '../shards/openShard'
import { readShardsIndex } from '../shards/readShardsIndex'
import type { SongSource } from '../types'

/** A part of a source: downloaded and compared on its own, only when it changed. */
export interface SourcePart {
  /** Stable within its source: the shard's file name, '' for a source in one piece. */
  name: string
  /** Changes when the part's songs do; '' when the source offers none. */
  hash: string
  open: () => Promise<SourceSongReader>
}

export interface SourceParts {
  checksum: string
  parts: SourcePart[]
}

/**
 * What a source holds now, without downloading its songs: a whole site's in
 * files of about 500 songs, any other source in one piece.
 */
export async function readSourceParts(
  source: SongSource,
): Promise<SourceParts> {
  if (source.format === 'song-shards') {
    const { checksum, shards } = await readShardsIndex(source.url)
    return {
      checksum,
      parts: shards.map((shard) => ({
        name: shard.path,
        hash: shard.hash,
        open: () => openShard(source.url, shard),
      })),
    }
  }
  const checksum = await readSourceChecksum(source.id)
  return {
    checksum,
    parts: [{ name: '', hash: checksum, open: () => openSourceSongs(source) }],
  }
}
