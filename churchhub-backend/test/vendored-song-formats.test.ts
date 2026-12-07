import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  SONG_FORMATS_SOURCE,
  SONG_FORMATS_VENDOR,
  VENDORED_FILES,
} from '../scripts/vendoredSongFormats'

/**
 * The backend's copy of song-formats (the curated library's builder) is
 * the app's, unchanged: run `bun scripts/syncSongFormats.ts` when this fails.
 */
test('the vendored song-formats files match app/packages/song-formats', () => {
  for (const file of VENDORED_FILES) {
    const vendored = readFileSync(join(SONG_FORMATS_VENDOR, file), 'utf8')
    const source = readFileSync(join(SONG_FORMATS_SOURCE, file), 'utf8')
    expect(`${file}: ${vendored === source ? 'same' : 'drifted'}`).toBe(`${file}: same`)
  }
})
