import {
  bundleFilesToSongs,
  type LibraryManifestShard,
  readLibraryShard,
} from '@church-hub/song-formats'

import { DownloadError } from '../links/DownloadError'
import { fetchLink } from '../links/fetchLink'
import { sourceFileUrl } from '../links/sourceFileUrl'
import type { SourceSongReader } from '../updates/openSourceSongs'

/** A shard's songs are a few MB; far more is a broken or hostile file. */
const MAX_BYTES = 100 * 1024 * 1024

/** A connection kept open from the last file may be gone by this one: tried once more. */
async function downloadShard(url: string): Promise<Uint8Array> {
  try {
    return await fetchLink(url)
  } catch (error) {
    if (error instanceof DownloadError) throw error
    return fetchLink(url)
  }
}

/**
 * Downloads one of a sharded source's files and opens its songs for reading.
 * Refused unless its hash is the index's: a broken download, or one caught
 * while a new version is being published.
 */
export async function openShard(
  indexUrl: string,
  shard: LibraryManifestShard,
): Promise<SourceSongReader> {
  const bytes = await downloadShard(sourceFileUrl(indexUrl, shard.path))
  const { songs } = await readLibraryShard(bytes, shard, {
    maxBytes: MAX_BYTES,
  })
  const byId = new Map(songs.map((song) => [song.id, song]))
  return {
    ids: songs.map((song) => song.id),
    read: async (ids) =>
      bundleFilesToSongs(
        ids.flatMap((id) => {
          const song = byId.get(id)
          return song ? [{ id, path: `${id}.opensong`, xml: song.xml }] : []
        }),
        { exactTitle: true },
      ),
  }
}
