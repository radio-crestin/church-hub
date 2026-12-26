import { openSourceSongs, type SourceSongReader } from './openSourceSongs'
import { parseManifest } from '../bundle/parseManifest'
import { fetchLink } from '../links/fetchLink'
import { readPublishedChecksum } from '../readPublishedChecksum'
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
  /** How many songs it has, when it says so without its songs being read. */
  songCount?: number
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
    const { checksum, songCount, shards } = await readShardsIndex(source.url)
    return {
      checksum,
      songCount,
      parts: shards.map((shard) => ({
        name: shard.name,
        hash: shard.hash,
        open: () => openShard(source.url, shard),
      })),
    }
  }
  const whole = (checksum: string, songCount?: number): SourceParts => ({
    checksum,
    songCount,
    parts: [{ name: '', hash: checksum, open: () => openSourceSongs(source) }],
  })
  if (source.format === 'song-bundle-folder') {
    const { checksum, songs } = parseManifest(
      new TextDecoder().decode(await fetchLink(source.url)),
    )
    return whole(checksum ?? '', songs.length)
  }
  return whole(await readPublishedChecksum(source.url))
}
