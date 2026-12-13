import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { DEMO_SONGS } from './src/features/demo/demoSongs'
import { publishedFileName } from './themeBackgroundsBuild'
import { HUB_URL } from '../server/src/service/backend/hubUrl'

const SONG_LIBRARY = fileURLToPath(
  new URL('../server/src/db/fixtures/default-songs.json', import.meta.url),
)

interface Song {
  title: string
}

/** The demo's songs (demoSongs.ts), in their order, as the song library holds them. */
function demoSongs(): Song[] {
  const library: Song[] = JSON.parse(readFileSync(SONG_LIBRARY, 'utf8'))
  return DEMO_SONGS.map((title) => {
    const song = library.find((librarySong) => librarySong.title === title)
    if (!song) throw new Error(`The song library has no demo song "${title}"`)
    return song
  })
}

/**
 * The demo's songs as the public build publishes them on the hub, for the
 * phone app's demo, which ships no lyrics: under `assets/demo-songs/`, named
 * by their content, so any phone app finds them while they stay the same
 * (docs/mobile-apps.md). The library's first songs carry them too.
 */
export function publishedDemoSongs(): { fileName: string; source: Buffer } {
  const source = Buffer.from(JSON.stringify(demoSongs()))
  return {
    fileName: publishedFileName('demo-songs', 'demo-songs.json', source),
    source,
  }
}

/** The public web app's copy on the hub: the phone app's demo server seeds its songs from it. */
export function linkedDemoSongsUrl(): string {
  return `${HUB_URL}/${publishedDemoSongs().fileName}`
}
