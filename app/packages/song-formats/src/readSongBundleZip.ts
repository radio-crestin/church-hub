import { isOpenSongXml } from './isOpenSongXml'
import { mightBeOpenSongFile } from './mightBeOpenSongFile'
import type { SongBundleFile } from './sourceSongTypes'

const SONG_BUNDLE_FORMAT = 'church-hub-song-bundle'
const SUPPORTED_VERSION = 2

/** The parts of a bundle's manifest.json read here (server: bundle/types.ts). */
interface SongBundleManifest {
  format: string
  version: number
  name: string
  categoryName: string
  songs: Array<{ id: string; path: string }>
}

/** A song archive as read: its source name, category and song files. */
export interface SongBundleZip {
  name: string
  categoryName: string
  files: SongBundleFile[]
  /** True for Church Hub's own files (their titles are kept exactly). */
  ownFormat: boolean
}

/** A song archive opened: its songs listed, each read only when asked for. */
export interface OpenedSongBundleZip {
  name: string
  categoryName: string
  /** Its song files' ids and paths, in the archive's order. */
  entries: Array<{ id: string; path: string }>
  /** One song file's OpenSong XML; null when it holds none. */
  readXml: (path: string) => Promise<string | null>
  /** True for Church Hub's own files (their titles are kept exactly). */
  ownFormat: boolean
}

/**
 * Opens a song archive (a `.chsongs` file, or any ZIP of OpenSong files)
 * without reading its songs: a source of thousands is read a batch at a
 * time, never all its XML at once.
 */
export async function openSongBundleZip(
  data: ArrayBuffer | Uint8Array,
): Promise<OpenedSongBundleZip> {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(data)
  const manifestText = await zip.file('manifest.json')?.async('string')
  if (!manifestText) {
    return {
      name: '',
      categoryName: '',
      entries: Object.values(zip.files)
        .filter((entry) => !entry.dir && mightBeOpenSongFile(entry.name))
        .map((entry) => ({ id: entry.name, path: entry.name })),
      readXml: async (path) => {
        const xml = await zip.file(path)?.async('string')
        return xml && isOpenSongXml(xml) ? xml : null
      },
      ownFormat: false,
    }
  }
  const manifest = JSON.parse(manifestText) as SongBundleManifest
  if (manifest.format !== SONG_BUNDLE_FORMAT) {
    throw new Error('Not a Church Hub song file')
  }
  if (manifest.version > SUPPORTED_VERSION) {
    throw new Error('This song file needs a newer Church Hub')
  }
  return {
    name: manifest.name,
    categoryName: manifest.categoryName,
    entries: manifest.songs.map(({ id, path }) => ({ id, path })),
    readXml: async (path) => (await zip.file(path)?.async('string')) ?? null,
    ownFormat: true,
  }
}

/**
 * Reads a song archive: a `.chsongs` file (its manifest, then every OpenSong
 * file it lists) or, without a manifest, any ZIP of OpenSong files.
 */
export async function readSongBundleZip(
  data: ArrayBuffer | Uint8Array,
): Promise<SongBundleZip> {
  const { entries, readXml, ...bundle } = await openSongBundleZip(data)
  const files: SongBundleFile[] = []
  for (const { id, path } of entries) {
    const xml = await readXml(path)
    if (xml) files.push({ id, path, xml })
  }
  return { ...bundle, files }
}
