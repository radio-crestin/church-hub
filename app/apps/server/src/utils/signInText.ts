import en from '../../../client/src/i18n/locales/en/accounts.json'
import ro from '../../../client/src/i18n/locales/ro/accounts.json'

const messages = { en: en.signInPage, ro: ro.signInPage }

/** Sign-in pages render before the app loads. Escape the result at the HTML boundary. */
export function t(
  language: keyof typeof messages,
  key: keyof typeof en.signInPage,
  values: Record<string, string> = {},
): string {
  return messages[language][key].replace(
    /{{(\w+)}}/g,
    (match, name: string) => values[name] ?? match,
  )
}
