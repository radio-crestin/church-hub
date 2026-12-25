import { parseManifest } from './bundle/parseManifest'
import { fetchLink } from './links/fetchLink'
import { findSongSource } from './listSongSources'
import { readPublishedChecksum } from './readPublishedChecksum'
import { readShardsIndex } from './shards/readShardsIndex'

const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes).trim()

/**
 * A short value that changes when a source's songs change, fetched without
 * downloading the songs: the `.sha256` published next to an archive, or a
 * shared folder's manifest checksum, or a sharded source's index.
 * '' when the source offers none (it is then checked at most daily).
 */
export async function readSourceChecksum(sourceId: string): Promise<string> {
  const source = findSongSource(sourceId)
  switch (source.format) {
    case 'song-bundle-file':
      return readPublishedChecksum(source.url)
    case 'song-bundle-folder':
      return parseManifest(decode(await fetchLink(source.url))).checksum ?? ''
    case 'song-shards':
      return (await readShardsIndex(source.url)).checksum
  }
}
