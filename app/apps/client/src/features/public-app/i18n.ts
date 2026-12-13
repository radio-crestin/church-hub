import i18n, { type i18n as I18n, type InitOptions } from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'

import publicAppEN from '~/i18n/locales/en/publicApp.json'
import publicAppRO from '~/i18n/locales/ro/publicApp.json'

/** Only its namespace, so its download stays small; the desktop app's language detection. */
const PUBLIC_I18N_OPTIONS: InitOptions = {
  resources: {
    en: { publicApp: publicAppEN },
    ro: { publicApp: publicAppRO },
  },
  fallbackLng: 'en',
  defaultNS: 'publicApp',
  ns: ['publicApp'],
  detection: {
    order: ['localStorage', 'navigator'],
    caches: ['localStorage'],
    lookupLocalStorage: 'church-hub-language',
  },
  interpolation: { escapeValue: false },
}

/** The public app's own i18next, for its pages. */
export function initPublicI18n() {
  return i18n
    .use(LanguageDetector)
    .use(initReactI18next)
    .init(PUBLIC_I18N_OPTIONS)
}

/**
 * The public app's texts in an i18next of their own, for a part drawn beside
 * any page (the app banner, through an I18nextProvider), whichever i18next
 * that page runs: the app's own replaces the public one.
 */
export async function createPublicI18n(): Promise<I18n> {
  const instance = i18n.createInstance()
  await instance.use(LanguageDetector).init(PUBLIC_I18N_OPTIONS)
  return instance
}
