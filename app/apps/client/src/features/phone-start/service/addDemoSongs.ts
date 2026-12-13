import {
  librarySongInput,
  readChurchHubLibrary,
} from '~/features/church-hub-library'
import { demoApi } from '~/features/demo/service/demoApi'
import { DEMO_SONGS } from '~/features/demo/service/seedDemo'
import { fetchLibrarySongs } from '~/features/public-app/service/publicLibrary'
import { foldForSearch } from '~/features/song-discovery/utils/foldForSearch'

/**
 * The demo's songs, from Church Hub's library on the backend into the
 * demo's server: the phone app ships no lyrics.
 */
export async function addDemoSongs(): Promise<void> {
  const { manifestUrl, manifest } = await readChurchHubLibrary()
  const wanted = new Set(DEMO_SONGS.map(foldForSearch))
  const ids = manifest.songs
    .filter((song) => wanted.has(foldForSearch(song.title)))
    .map((song) => song.id)
  const songs = await fetchLibrarySongs(manifestUrl, manifest, ids)
  for (const song of songs) {
    await demoApi('/api/songs', librarySongInput(song.xml))
  }
}
