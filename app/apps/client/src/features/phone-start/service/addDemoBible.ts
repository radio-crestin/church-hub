import { demoApi } from '~/features/demo/service/demoApi'
import {
  type BibleLanguage,
  fetchBibleXml,
  RADIO_CRESTIN_BIBLES,
} from '~/features/phone-browse/service/radioCrestinBible'
import { NetworkError } from '~/features/public-app/service/fetchFromInternet'
import { captureError } from '~/utils/error-handler'
import { createLogger } from '~/utils/logger'

const logger = createLogger('phone-demo')

/**
 * The demo's Bible, in its language, into the demo's server: the phone app
 * ships no Bible text. Without it the demo still opens: offline it's
 * logged, a failure reported.
 */
export async function addDemoBible(language: BibleLanguage): Promise<void> {
  const { name, abbreviation } = RADIO_CRESTIN_BIBLES[language]
  try {
    await demoApi('/api/bible/translations', {
      name,
      abbreviation,
      language,
      xmlContent: await fetchBibleXml(language),
    })
  } catch (error) {
    if (!(error instanceof NetworkError)) {
      captureError(error, { source: 'startup', component: 'phone-demo-bible' })
    }
    logger.warn(`The demo's Bible could not be read: ${error}`)
  }
}
