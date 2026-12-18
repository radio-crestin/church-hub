import {
  bundleFilesToSongs,
  type CantariCrestineResponse,
  openSongBundleZip,
  parseCantariCrestineSongs,
  type SongBundleFile,
  type SourceSong,
} from '@church-hub/song-formats'

import { downloadSongFile } from '../downloadSongFile'
import { fetchLink } from '../links/fetchLink'
import { readBundleFolder } from '../links/readBundleFolder'
import type { SongSource } from '../types'

/**
 * A source's songs, downloaded, each read (parsed) only when asked for: a
 * source of thousands is gone through a batch at a time (sourceSongBatches),
 * never all its songs in memory at once (they took over 500 MB).
 */
export interface SourceSongReader {
  /** Every song's id, in the source's order. */
  ids: string[]
  /** These songs, in the order given (an id with no song is left out). */
  read: (ids: readonly string[]) => Promise<SourceSong[]>
}

function fromSongs(songs: SourceSong[]): SourceSongReader {
  const byId = new Map(songs.map((song) => [song.id, song]))
  return {
    ids: songs.map((song) => song.id),
    read: async (ids) =>
      ids.flatMap((id) => {
        const song = byId.get(id)
        return song ? [song] : []
      }),
  }
}

function fromFiles(
  files: SongBundleFile[],
  exactTitle: boolean,
): SourceSongReader {
  const byId = new Map(files.map((file) => [file.id, file]))
  return {
    ids: files.map((file) => file.id),
    read: async (ids) =>
      bundleFilesToSongs(
        ids.flatMap((id) => byId.get(id) ?? []),
        { exactTitle },
      ),
  }
}

/** Downloads a source and opens its songs for reading. */
export async function openSourceSongs(
  source: SongSource,
): Promise<SourceSongReader> {
  switch (source.format) {
    case 'cantaricrestine-api': {
      const body = new TextDecoder().decode(await fetchLink(source.url))
      return fromSongs(
        parseCantariCrestineSongs(JSON.parse(body) as CantariCrestineResponse),
      )
    }
    case 'song-bundle-file': {
      const bundle = await openSongBundleZip(await downloadSongFile(source))
      const pathOf = new Map(bundle.entries.map(({ id, path }) => [id, path]))
      return {
        ids: bundle.entries.map(({ id }) => id),
        read: async (ids) => {
          const files: SongBundleFile[] = []
          for (const id of ids) {
            const path = pathOf.get(id)
            const xml = path ? await bundle.readXml(path) : null
            if (path && xml) files.push({ id, path, xml })
          }
          return bundleFilesToSongs(files, { exactTitle: bundle.ownFormat })
        },
      }
    }
    case 'song-bundle-folder':
      return fromFiles(await readBundleFolder(source.url), true)
  }
}

/** Songs read at a time: as fast as larger batches, and 100 MB less at the peak than 1,000. */
const SONGS_PER_BATCH = 250

/**
 * A source's songs, a batch at a time. Each batch done, the garbage it left
 * is collected in the background: left to itself, the collector let a
 * source's batches pile up to about 100 MB more.
 */
export async function* sourceSongBatches(
  reader: SourceSongReader,
): AsyncGenerator<SourceSong[]> {
  for (let i = 0; i < reader.ids.length; i += SONGS_PER_BATCH) {
    yield await reader.read(reader.ids.slice(i, i + SONGS_PER_BATCH))
    Bun.gc(false)
  }
}
