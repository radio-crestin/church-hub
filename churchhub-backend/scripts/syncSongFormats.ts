/**
 * Copies the song-formats files the backend uses into
 * src/vendor/song-formats/ (see vendoredSongFormats.ts). Run after changing
 * one of them in app/packages/song-formats:
 *
 *   bun scripts/syncSongFormats.ts
 */
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import {
  SONG_FORMATS_SOURCE,
  SONG_FORMATS_VENDOR,
  VENDORED_FILES,
} from './vendoredSongFormats'

for (const file of VENDORED_FILES) {
  const target = join(SONG_FORMATS_VENDOR, file)
  mkdirSync(dirname(target), { recursive: true })
  copyFileSync(join(SONG_FORMATS_SOURCE, file), target)
}
console.log(`Copied ${VENDORED_FILES.length} song-formats files`)
