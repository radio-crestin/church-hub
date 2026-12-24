/**
 * How a source's catalog is laid out at its `url`:
 * - `song-bundle-file`: a `.chsongs` song bundle file (see bundle/types.ts).
 * - `song-bundle-folder`: a song bundle folder, by its manifest.json URL.
 */
export type SongSourceFormat = 'song-bundle-file' | 'song-bundle-folder'

/** One song source, as written in a config file under `built-in/`. */
export interface SongSourceConfig {
  /** Stable id: the config's file name and the client's cache key. */
  id: string
  /** Display name (a proper noun, shown as-is in every language). */
  name: string
  /** Category the source's songs land in, created on import if missing. */
  categoryName: string
  format: SongSourceFormat
  /** Where the catalog is downloaded from (through the server). */
  url: string
  homepage?: string
  license?: string
  /** What anyone may do with its songs, for the app to tell in its language. */
  terms?: 'free-no-selling'
  /**
   * A whole site's songs, for the user to pick from by book and theme: its
   * new songs are never added on their own, and a song the library has only
   * the title of is offered next to the library's, never hidden.
   */
  catalogue?: boolean
  /** Sources it took the place of: their songs follow it, by the same ids. */
  replaces?: string[]
}

/**
 * Where a source came from: shipped with the app, or added by the user from
 * someone's shared link.
 */
export type SongSourceOrigin = 'built-in' | 'link'

export interface SongSource extends SongSourceConfig {
  origin: SongSourceOrigin
}
