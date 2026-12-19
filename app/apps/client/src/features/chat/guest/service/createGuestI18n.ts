import i18n, { type i18n as I18n } from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'

import chatEN from '~/i18n/locales/en/chat.json'
import chatRO from '~/i18n/locales/ro/chat.json'

/**
 * The guest page's texts alone (the chat's), in an i18next of their own: a
 * guest loads nothing of the app's. The language as the app detects it.
 */
export async function createGuestI18n(): Promise<I18n> {
  const instance = i18n.createInstance()
  await instance.use(LanguageDetector).init({
    resources: { en: { chat: chatEN }, ro: { chat: chatRO } },
    fallbackLng: 'en',
    defaultNS: 'chat',
    ns: ['chat'],
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
      lookupLocalStorage: 'church-hub-language',
    },
    interpolation: { escapeValue: false },
  })
  return instance
}
