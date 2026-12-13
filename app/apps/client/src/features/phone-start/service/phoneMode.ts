import { isDemoPage } from '~/features/demo/demoPaths'

/**
 * The server the phone app runs itself when it has no church computer:
 * - `guest`: used without an account, its data kept on the phone
 * - `demo`: the demo church, kept nowhere (`/demo`, features/demo)
 */
export type PhoneMode = 'guest' | 'demo'

const GUEST_CHOSEN_KEY = 'church-hub-phone-guest'
const GUEST_LANGUAGE_KEY = 'church-hub-phone-guest-language'

/** The mode picked on the phone's first screen (or the demo's page); null: none. */
export function chosenPhoneMode(): PhoneMode | null {
  if (isDemoPage()) return 'demo'
  return localStorage.getItem(GUEST_CHOSEN_KEY) === '1' ? 'guest' : null
}

/** Used without an account from now on, going on in the first screen's language. */
export function chooseGuest(language: string): void {
  localStorage.setItem(GUEST_CHOSEN_KEY, '1')
  localStorage.setItem(GUEST_LANGUAGE_KEY, language)
}

/** The first screen's language, once: the guest's next start takes it on. */
export function takeGuestLanguage(): string | null {
  const language = localStorage.getItem(GUEST_LANGUAGE_KEY)
  localStorage.removeItem(GUEST_LANGUAGE_KEY)
  return language
}

export function forgetGuestChoice(): void {
  localStorage.removeItem(GUEST_CHOSEN_KEY)
}
