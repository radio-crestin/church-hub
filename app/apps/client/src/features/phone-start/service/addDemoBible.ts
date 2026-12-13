import { demoApi } from '~/features/demo/service/demoApi'

/**
 * Radio Crestin's Bibles, the repository the church computer downloads
 * them from, at a fixed release. Read from raw.githubusercontent.com,
 * whose answers a webview may read (github.com's redirect to it isn't).
 */
const BIBLES =
  'https://raw.githubusercontent.com/radio-crestin/Holy-Bible-XML-Format/refs/tags/v1.0.1/data/'

const DEMO_BIBLES = {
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

/** The demo's Bible, in its language, into the demo's server: the phone app ships no Bible text. */
export async function addDemoBible(language: 'ro' | 'en'): Promise<void> {
  const bible = DEMO_BIBLES[language]
  const response = await fetch(`${BIBLES}${bible.file}`)
  if (!response.ok) throw new Error(`Bible: ${response.status}`)
  await demoApi('/api/bible/translations', {
    name: bible.name,
    abbreviation: bible.abbreviation,
    language,
    xmlContent: await response.text(),
  })
}
