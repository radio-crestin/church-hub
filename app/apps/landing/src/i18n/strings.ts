import en from '../../../client/src/i18n/locales/en/landing.json'
import ro from '../../../client/src/i18n/locales/ro/landing.json'
import type { Locale } from '../site'

/** The page's words: the client's i18n files, namespace `landing`. */
export type Strings = typeof ro

export const STRINGS: Record<Locale, Strings> = { ro, en }
