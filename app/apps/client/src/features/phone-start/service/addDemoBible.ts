import { demoApi } from '~/features/demo/service/demoApi'
import {
  type BibleLanguage,
  fetchBibleXml,
  RADIO_CRESTIN_BIBLES,
} from '~/features/phone-browse/service/radioCrestinBible'

/** The demo's Bible, in its language, into the demo's server: the phone app ships no Bible text. */
export async function addDemoBible(language: BibleLanguage): Promise<void> {
  const { name, abbreviation } = RADIO_CRESTIN_BIBLES[language]
  await demoApi('/api/bible/translations', {
    name,
    abbreviation,
    language,
    xmlContent: await fetchBibleXml(language),
  })
}
