import { parseOpenSongXml } from '@church-hub/song-formats'

import { demoApi } from '~/features/demo/service/demoApi'
import { DEMO_SONGS } from '~/features/demo/service/seedDemo'
import { CURRENT_BACKEND_URL } from '~/features/public-app/service/currentBackendUrl'
import {
  fetchLibrarySongs,
  fetchManifest,
} from '~/features/public-app/service/publicLibrary'

/** Church Hub's own library on the backend (its curated one). */
const CHURCH_HUB_LIBRARY = 'church-hub'

/** A title to compare by: no diacritics (ş or ș alike), no case. */
const comparable = (title: string) =>
  title
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()

async function libraryManifestUrl(): Promise<string> {
  const response = await fetch(
    `${CURRENT_BACKEND_URL}/sync/libraries/${CHURCH_HUB_LIBRARY}`,
  )
  if (!response.ok) throw new Error(`Library: ${response.status}`)
  return ((await response.json()) as { manifestUrl: string }).manifestUrl
}

/**
 * The demo's songs, from Church Hub's library on the backend into the
 * demo's server: the phone app ships no lyrics.
 */
export async function addDemoSongs(): Promise<void> {
  const manifestUrl = await libraryManifestUrl()
  const manifest = await fetchManifest(manifestUrl)
  if (!manifest) throw new Error('Demo: no Church Hub library')
  const wanted = new Set(DEMO_SONGS.map(comparable))
  const ids = manifest.songs
    .filter((song) => wanted.has(comparable(song.title)))
    .map((song) => song.id)
  const songs = await fetchLibrarySongs(manifestUrl, manifest, ids)
  for (const song of songs) {
    const { title, slides } = parseOpenSongXml(song.xml, undefined, {
      exactTitle: true,
    })
    await demoApi('/api/songs', {
      title,
      slides: slides.map((slide, sortOrder) => ({
        content: slide.htmlContent,
        sortOrder,
        label: slide.label ?? null,
      })),
    })
  }
}
