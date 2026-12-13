import { saveLanguagePreference } from '~/service/locale'
import { takeGuestLanguage } from './phoneMode'

/**
 * The guest's app goes on in the language its first screen showed, not
 * in the one its library starts with (Romanian, a new computer's).
 */
export async function keepGuestLanguage(): Promise<void> {
  const language = takeGuestLanguage()
  if (language === 'en' || language === 'ro') {
    await saveLanguagePreference(language)
  }
}
