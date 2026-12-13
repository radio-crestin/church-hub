import { createLogger } from '~/utils/logger'
import { addDemoBible } from './addDemoBible'
import { addDemoSongs } from './addDemoSongs'

const logger = createLogger('phone-demo')

/**
 * The demo church's songs and Bible, read from the backend: the phone app
 * ships neither. Its songs are what the demo shows, so their failure is
 * the demo's; without its Bible it still opens.
 */
export async function fillPhoneDemoLibrary(
  language: 'ro' | 'en',
): Promise<void> {
  await Promise.all([
    addDemoSongs(),
    addDemoBible(language).catch((error) =>
      logger.warn(`The demo's Bible could not be read: ${error}`),
    ),
  ])
}
