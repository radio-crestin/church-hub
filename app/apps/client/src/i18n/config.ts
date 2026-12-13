import i18n, { type BackendModule, type ResourceKey } from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'

import { SHELL_NAMESPACES } from './shellNamespaces'

/**
 * The app's translations, a file per language and namespace, each loaded
 * when first needed: the app downloads its language only, never the other.
 * The other files there are not the app's namespaces (the start-up texts,
 * the landing page, Bible book names, the backend's own pages and emails:
 * admin, accounts) or unused. The web app's pages
 * (publicApp) are: the phone app opens shared songs and screens with them.
 */
const translationFiles = import.meta.glob<ResourceKey>(
  [
    './locales/{en,ro}/*.json',
    '!**/{accounts,admin,bibleBooks,landing,queue,startup}.json',
  ],
  { import: 'default' },
)

const translationsOnDemand: BackendModule = {
  type: 'backend',
  callbackApi: false,
  init: () => {},
  read: (language: string, namespace: string) => {
    const load = translationFiles[`./locales/${language}/${namespace}.json`]
    if (!load) throw new Error(`No ${language} translations for ${namespace}`)
    return load()
  },
}

/** Resolves once the shell's texts are loaded: the app mounts after it. */
export const i18nReady = i18n
  .use(translationsOnDemand)
  .use(LanguageDetector) // Detect user language
  .use(initReactI18next) // Pass i18n instance to react-i18next
  .init({
    supportedLngs: ['en', 'ro'],
    load: 'languageOnly',
    // Romanian has every key English has (e2e/i18n-keys-exist.api.spec.ts),
    // so it never downloads English beside it.
    fallbackLng: { ro: [], default: ['en'] },
    defaultNS: 'common',
    ns: SHELL_NAMESPACES,

    // Language detection options
    detection: {
      order: ['localStorage', 'navigator'], // Check localStorage first, then browser settings
      caches: ['localStorage'], // Cache user's language choice
      lookupLocalStorage: 'church-hub-language',
    },

    interpolation: {
      escapeValue: false, // React already escapes values
    },

    react: {
      useSuspense: true, // A page waits for the namespaces it uses
    },
  })

export default i18n
