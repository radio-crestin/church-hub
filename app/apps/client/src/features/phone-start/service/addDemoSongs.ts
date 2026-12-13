import { demoApi } from '~/features/demo/service/demoApi'
import { readSampleSongs } from './readSampleSongs'
import { librarySongInput } from '../utils/librarySongInput'

/**
 * The sample songs into the demo's server (the phone app ships no lyrics);
 * their titles, or null while none are uploaded. Throws offline.
 */
export async function addDemoSongs(): Promise<string[] | null> {
  const songs = await readSampleSongs()
  if (!songs) return null
  const titles = []
  for (const song of songs) {
    const input = librarySongInput(song.xml)
    await demoApi('/api/songs', input)
    titles.push(input.title)
  }
  return titles
}
