import { demoApi } from '~/features/demo/service/demoApi'
import { readPublicSongs } from '~/features/phone-browse/service/readPublicSongs'
import { librarySongInput } from '../utils/librarySongInput'

/**
 * Church Hub's public library into the demo's server (the phone app ships
 * no lyrics); its songs' titles, or null while none are uploaded. Throws
 * offline.
 */
export async function addDemoSongs(): Promise<string[] | null> {
  const songs = await readPublicSongs()
  if (!songs) return null
  const titles = []
  for (const song of songs) {
    const input = librarySongInput(song.xml)
    await demoApi('/api/songs', input)
    titles.push(input.title)
  }
  return titles
}
