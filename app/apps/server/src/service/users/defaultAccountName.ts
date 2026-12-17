import type { DefaultAccount } from '@church-hub/permissions'

import en from '../../../../client/src/i18n/locales/en/users.json'
import ro from '../../../../client/src/i18n/locales/ro/users.json'

const names = { en: en.defaultAccounts, ro: ro.defaultAccounts }

/** A default account's name in the app's language, from the app's i18n. */
export function defaultAccountName(
  account: DefaultAccount,
  language: keyof typeof names,
): string {
  return names[language][account.key]
}
