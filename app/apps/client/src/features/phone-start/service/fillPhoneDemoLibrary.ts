import type { DemoSong } from '~/features/demo/service/seedDemo'
import type { BibleLanguage } from '~/features/phone-browse/service/radioCrestinBible'
import { NetworkError } from '~/features/public-app/service/fetchFromInternet'
import { captureError } from '~/utils/error-handler'
import { createLogger } from '~/utils/logger'
import { addDemoBible } from './addDemoBible'
import { addDemoSongs } from './addDemoSongs'

const logger = createLogger('phone-demo')

/** Without its Bible the demo still opens: offline it's logged, a failure reported. */
async function addDemoBibleIfAble(language: BibleLanguage): Promise<void> {
  try {
    await addDemoBible(language)
  } catch (error) {
    if (!(error instanceof NetworkError)) {
      captureError(error, { source: 'startup', component: 'phone-demo-bible' })
    }
    logger.warn(`The demo's Bible could not be read: ${error}`)
  }
}

/**
 * The demo church's songs and Bible, read from the internet: the phone
 * app ships neither. Returns the songs added, or null while Church Hub's
 * public library is empty.
 */
export async function fillPhoneDemoLibrary(
  language: BibleLanguage,
): Promise<DemoSong[] | null> {
  const [songs] = await Promise.all([
    addDemoSongs(),
    addDemoBibleIfAble(language),
  ])
  return songs
}
