import type { BibleLanguage } from '~/features/phone-browse/service/radioCrestinBible'
import { createLogger } from '~/utils/logger'
import { addDemoBible } from './addDemoBible'
import { addDemoSongs } from './addDemoSongs'

const logger = createLogger('phone-demo')

/**
 * The demo church's songs and Bible, read from the internet: the phone
 * app ships neither. Returns its songs' titles, or null while Church
 * Hub's public library is empty; without its Bible it still opens.
 */
export async function fillPhoneDemoLibrary(
  language: BibleLanguage,
): Promise<string[] | null> {
  const [titles] = await Promise.all([
    addDemoSongs(),
    addDemoBible(language).catch((error) =>
      logger.warn(`The demo's Bible could not be read: ${error}`),
    ),
  ])
  return titles
}
