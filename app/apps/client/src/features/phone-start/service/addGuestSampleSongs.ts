import { upsertSong } from '~/features/songs/service/songs'
import { createLogger } from '~/utils/logger'
import { markSampleSongsAdded } from './phoneMode'
import { readSampleSongs } from './readSampleSongs'
import { librarySongInput } from '../utils/librarySongInput'

const logger = createLogger('phone-guest')

/**
 * The sample songs into a guest's library, once. False: offline, or none
 * uploaded yet; the songs list then offers them again (SampleSongsOffer).
 */
export async function addGuestSampleSongs(): Promise<boolean> {
  try {
    const songs = await readSampleSongs()
    if (!songs) return false
    for (const song of songs) {
      const result = await upsertSong(librarySongInput(song.xml))
      if (!result.success) throw new Error(result.error)
    }
    markSampleSongsAdded()
    return true
  } catch (error) {
    logger.warn(`The sample songs could not be added: ${error}`)
    return false
  }
}
