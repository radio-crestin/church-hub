import { demoApi } from '~/features/demo/service/demoApi'
import type { DemoSong } from '~/features/demo/service/seedDemo'
import { readPublicSongs } from '~/features/phone-browse/service/readPublicSongs'
import { createLogger } from '~/utils/logger'
import { librarySongInput } from '../utils/librarySongInput'

const logger = createLogger('phone-demo')

/** One library song into the demo's server; null, and logged, when it can't go in. */
async function addDemoSong(
  xml: string,
  title: string,
): Promise<DemoSong | null> {
  try {
    const song = await demoApi<{ id: number; title: string }>(
      '/api/songs',
      librarySongInput(xml),
    )
    return { id: song.id, title: song.title }
  } catch (error) {
    logger.warn(`The demo skipped "${title}": ${error}`)
    return null
  }
}

/**
 * Church Hub's public library into the demo's server (the phone app ships
 * no lyrics), a song that won't go in skipped; the songs added, or null
 * while none are uploaded. Throws a NetworkError offline, and when not one
 * song went in.
 */
export async function addDemoSongs(): Promise<DemoSong[] | null> {
  const library = await readPublicSongs()
  if (!library) return null
  const added = []
  for (const { xml, title } of library) {
    const song = await addDemoSong(xml, title)
    if (song) added.push(song)
  }
  if (added.length === 0) {
    throw new Error('Not one song of the public library could be added')
  }
  return added
}
