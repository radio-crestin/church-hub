import type { SongBundleFile } from '@church-hub/song-formats'

export type { SongBundleFile }

/** Mirrors the server's `SongSourceFormat`. */
export type SongSourceFormat =
  | 'song-bundle-file'
  | 'song-bundle-folder'
  | 'song-shards'

/**
 * Where a source came from: shipped with the app, added from a shared link,
 * or a `.chsongs` file the user just opened (kept in memory only).
 */
export type SongSourceOrigin = 'built-in' | 'link' | 'file'

/** Mirrors the server's `SongSource` (GET /api/song-sources). */
export interface SongSource {
  id: string
  /** Display name, a proper noun shown as-is in every language. */
  name: string
  /** Category new songs from this source land in (created if missing). */
  categoryName: string
  format: SongSourceFormat
  url: string
  /** How many songs it had when this version was made (SourceUpdate counts them since). */
  songCount?: number
  homepage?: string
  license?: string
  /** What anyone may do with its songs, told in every language (`source.terms`). */
  terms?: 'free-no-selling'
  /** A whole site's songs, for the user to pick from by book and theme. */
  catalogue?: boolean
  origin: SongSourceOrigin
}
