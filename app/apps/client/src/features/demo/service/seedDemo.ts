import { demoApi } from './demoApi'
import type { DemoOptions } from '../utils/readDemoOptions'

/** The landing page's song first, then the others in its bookmarks. */
export const DEMO_SONGS = [
  'Cât de mare eşti Isus',
  'Lauda pe Domnul o suflete',
  'Doamne sfinte Te marim',
  'Mare e Domnul',
]
const DEMO_KEYS = ['Do major', 'Sol major', 'Re major', 'La minor']

interface Slide {
  content: string
  sortOrder: number
  label: string | null
}

/** Romanian's comma-below letters, where the library has cedillas. */
const commaBelow = (text: string) =>
  text.replaceAll('ş', 'ș').replaceAll('ţ', 'ț').replaceAll('Ţ', 'Ț')

async function findSong(title: string): Promise<number> {
  const hits = await demoApi<{ id: number; title: string }[]>(
    `/api/songs/search?q=${encodeURIComponent(title)}`,
  )
  const song = hits.find((hit) => hit.title === title) ?? hits[0]
  if (!song) throw new Error(`Demo: no song ${title}`)
  return song.id
}

/** A song with its key; its text with comma-below letters. */
async function tidySong(id: number, keyLine: string): Promise<void> {
  const song = await demoApi<{ title: string; slides: Slide[] }>(
    `/api/songs/${id}`,
  )
  await demoApi('/api/songs', {
    id,
    title: commaBelow(song.title),
    keyLine,
    slides: song.slides.map(({ content, sortOrder, label }) => ({
      content: commaBelow(content),
      sortOrder,
      label,
    })),
  })
}

/**
 * Sets the demo's fresh server up as the landing page shows it: past the
 * first-run onboarding, in the visitor's language and theme, its songs
 * keyed and bookmarked, the first slide of "Cât de mare ești Isus" live.
 * Returns that song's id, the page the demo opens on.
 */
export async function seedDemo(options: DemoOptions): Promise<number> {
  const settings = {
    onboarding_pending: 'false',
    language: options.language,
    theme: options.theme,
  }
  const [songIds] = await Promise.all([
    Promise.all(DEMO_SONGS.map(findSong)),
    ...Object.entries(settings).map(([key, value]) =>
      demoApi('/api/settings/app_settings', { key, value }),
    ),
  ])
  await Promise.all(songIds.map((id, i) => tidySong(id, DEMO_KEYS[i])))
  for (const songId of songIds) {
    await demoApi('/api/song-bookmarks', { songId })
  }
  const [songId] = songIds
  await demoApi('/api/presentation/temporary-song', { songId, slideIndex: 0 })
  return songId
}
