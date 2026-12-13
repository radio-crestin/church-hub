import { NetworkError } from '~/features/public-app/service/fetchFromInternet'
import { captureError } from '~/utils/error-handler'
import { type BibleLanguage, fetchBibleXml } from './radioCrestinBible'
import { parseHolyBibleXml } from '../../../../../server/src/service/bible/import-holy-bible-xml'
import type { ParsedBook } from '../../../../../server/src/service/bible/types'

/**
 * Radio Crestin's Bible in `language`, its books in order, with the church
 * computer's own parser. A failure other than the network's is reported.
 */
export async function readBible(
  language: BibleLanguage,
): Promise<ParsedBook[]> {
  try {
    return parseHolyBibleXml(await fetchBibleXml(language), language).books
  } catch (error) {
    if (!(error instanceof NetworkError)) {
      captureError(error, { source: 'phone-browse', component: 'bible' })
    }
    throw error
  }
}
