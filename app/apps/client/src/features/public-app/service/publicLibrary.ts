import {
  type LibraryManifest,
  type LibraryShardSong,
  type ParsedOpenSongVerse,
  parseOpenSongXml,
  readLibraryShard,
} from '@church-hub/song-formats'

import { startupText } from '~/features/startup/startupText'
import { fetchFromInternet } from './fetchFromInternet'
import { isLibraryManifest } from '../utils/isLibraryManifest'
import { shardUrl } from '../utils/shardUrl'

/** The most a shard may unzip to: far over any real one, short of what hurts a phone. */
const MAX_SHARD_BYTES = 32 * 1024 * 1024

/**
 * A shared library's list of songs (its manifest), or null when gone.
 * Throws a NetworkError offline, and an error for what isn't a manifest.
 */
export async function fetchManifest(
  manifestUrl: string,
): Promise<LibraryManifest | null> {
  const response = await fetchFromInternet(manifestUrl, { cache: 'no-cache' })
  if (response.status === 404 || response.status === 403) return null
  if (!response.ok)
    throw new Error(
      startupText('libraryLoadFailed', { status: String(response.status) }),
    )
  const manifest: unknown = await response.json()
  if (!isLibraryManifest(manifest)) {
    throw new Error(startupText('libraryInvalid'))
  }
  return manifest
}

/** The songs with these ids, each shard the manifest names for them read once. */
export async function fetchLibrarySongs(
  manifestUrl: string,
  manifest: LibraryManifest,
  songIds: string[],
): Promise<LibraryShardSong[]> {
  const wanted = new Set(songIds)
  const paths = new Set(
    manifest.songs.filter((song) => wanted.has(song.id)).map((s) => s.path),
  )
  const shards = manifest.shards.filter((shard) => paths.has(shard.path))
  const read = await Promise.all(
    shards.map(async (shard) => {
      const response = await fetchFromInternet(
        shardUrl(shard.path, manifestUrl),
      )
      if (!response.ok)
        throw new Error(
          startupText('songsDownloadFailed', {
            status: String(response.status),
          }),
        )
      const { songs } = await readLibraryShard(
        new Uint8Array(await response.arrayBuffer()),
        shard,
        { maxBytes: MAX_SHARD_BYTES },
      )
      return songs.filter((song) => wanted.has(song.id))
    }),
  )
  return read.flat()
}

/** A song's verses, from the shard the manifest names for it. */
export async function fetchSongVerses(
  manifestUrl: string,
  manifest: LibraryManifest,
  songId: string,
): Promise<{ title: string; verses: ParsedOpenSongVerse[] } | null> {
  const [song] = await fetchLibrarySongs(manifestUrl, manifest, [songId])
  if (!song) return null
  return { title: song.title, verses: parseOpenSongXml(song.xml).verses }
}
