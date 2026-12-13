import { fetchFromInternet } from '~/features/public-app/service/fetchFromInternet'

/**
 * Radio Crestin's Bibles (Holy-Bible-XML-Format), the repository the
 * church computer downloads them from, at a fixed release (v1.0.1). Read
 * from raw.githubusercontent.com, whose answers a webview may read
 * (github.com's redirect to it isn't). The phone app ships no Bible text.
 */
const BIBLES =
  'https://raw.githubusercontent.com/radio-crestin/Holy-Bible-XML-Format/refs/tags/v1.0.1/data/'

export type BibleLanguage = 'ro' | 'en'

/**
 * The one Bible read in each of the app's languages, public domain both:
 * Cornilescu 1928 (not the revised, copyrighted RCCV) and the King James
 * Version (the repository has no World English Bible).
 */
export const RADIO_CRESTIN_BIBLES = {
  ro: {
    file: 'Romanian1928Bible.xml',
    name: 'Biblia Cornilescu 1928',
    abbreviation: 'VDC1928',
  },
  en: {
    file: 'EnglishKJBible.xml',
    name: 'King James Version',
    abbreviation: 'KJV',
  },
} as const

/** A Bible's XML, in the language given; a NetworkError offline. */
export async function fetchBibleXml(language: BibleLanguage): Promise<string> {
  const response = await fetchFromInternet(
    `${BIBLES}${RADIO_CRESTIN_BIBLES[language].file}`,
  )
  if (!response.ok) throw new Error(`Bible: ${response.status}`)
  return response.text()
}
