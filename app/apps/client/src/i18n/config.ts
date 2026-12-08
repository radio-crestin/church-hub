import i18n, { type BackendModule, type ResourceKey } from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'

/**
 * The app's translations, a file per language and namespace, each loaded
 * when first needed: the app downloads its language only, never the other.
 * The other files there are not the app's namespaces (the web app's pages,
 * the start-up texts, the landing page, Bible book names) or unused.
 */
const translationFiles = import.meta.glob<ResourceKey>(
  [
    './locales/{en,ro}/*.json',
    '!**/{admin,bibleBooks,landing,publicApp,queue,startup}.json',
  ],
  { import: 'default' },
)

/** What the app's shell (sidebar, dialogs, every page's frame) uses. */
const SHELL_NAMESPACES = [
  'bible',
  'common',
  'gallery',
  'livestream',
  'notifications',
  'onboarding',
  'presentation',
  'releaseNotes',
  'schedules',
  'settings',
  'sidebar',
  'songDiscovery',
  'songHistory',
  'songKey',
  'songLibrary',
  'songs',
  'users',
]
// Only their own pages use `music`, `liveTranslation` and `privacy`: their
// `useTranslation` loads them with the page.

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
