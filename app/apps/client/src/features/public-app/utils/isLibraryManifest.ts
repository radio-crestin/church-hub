import {
  LIBRARY_BUNDLE_FORMAT,
  type LibraryManifest,
} from '@church-hub/song-formats'

/** Whether `value` has a library manifest's shape: its format, songs and shards. */
export function isLibraryManifest(value: unknown): value is LibraryManifest {
  const manifest = value as Partial<LibraryManifest> | null
  return (
    typeof manifest === 'object' &&
    manifest !== null &&
    manifest.format === LIBRARY_BUNDLE_FORMAT &&
    Array.isArray(manifest.songs) &&
    Array.isArray(manifest.shards)
  )
}
