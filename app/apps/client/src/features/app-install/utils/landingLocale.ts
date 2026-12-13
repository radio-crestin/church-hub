import type { Locale } from '../../../../../landing/src/site'

/** The landing page's language for the app's (Romanian or English). */
export function landingLocale(language: string): Locale {
  return language.startsWith('ro') ? 'ro' : 'en'
}
