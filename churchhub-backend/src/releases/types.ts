/** The one key the hub keeps its record of the releases under (never served). */
export const RELEASE_STATE_KEY = 'releases/state.json'
/** Every copied file's key: `releases/files/<sha256>/<name>`. */
export const RELEASE_FILES_PREFIX = 'releases/files/'

/** A file of ours in the bucket: `releases/files/<sha256>/<storedAs>`. */
export interface StoredFile {
  /** Hex, of the whole file: checked before it was stored. */
  sha256: string
  size: number
  /** The name it is stored under: the same bytes under two names are kept once. */
  storedAs: string
}

/** What the in-app updater asks for (Tauri's latest.json), each platform's file by its name. */
export interface UpdaterManifest {
  /** The published latest.json's own SHA-256: read again only when it changes. */
  sha256: string
  version: string
  notes: string
  pubDate: string
  platforms: Record<string, { signature: string; file: string }>
}

export interface StoredRelease {
  /** `v0.1.119` */
  tag: string
  prerelease: boolean
  publishedAt: string
  /** The release's description (Markdown), as it is on GitHub now. */
  notes: string
  /** Its files by the name they were published under; none for an older version. */
  files: Record<string, StoredFile>
  updater: UpdaterManifest | null
}

/**
 * The hub's record of what it copied, one object written with a
 * compare-and-swap after the files it names: what every address under
 * /cdn/releases/ answers comes from it, so a version, or a day's songs,
 * appears at once and whole.
 */
export interface ReleaseState {
  format: 1
  /** The version offered to everyone; only a release whose files are all here. */
  latest: string | null
  /** Newest first. */
  releases: StoredRelease[]
  /** The song sources' files, by name. */
  songs: Record<string, StoredFile>
  /** When the Cântări Creștine files were last built (Unix ms). */
  songSiteBuiltAt: number
  /** Files nothing names any more (`<sha256>/<name>`), and since when (Unix ms). */
  unused: Record<string, number>
}

export const EMPTY_RELEASE_STATE: ReleaseState = {
  format: 1,
  latest: null,
  releases: [],
  songs: {},
  songSiteBuiltAt: 0,
  unused: {},
}
