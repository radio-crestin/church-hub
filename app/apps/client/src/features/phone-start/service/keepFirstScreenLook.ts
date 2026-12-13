import { saveLanguagePreference } from '~/service/locale'
import { saveThemePreference } from '~/service/theme'
import { takeFirstScreenLook } from './phoneMode'

/**
 * The guest's app goes on in the language and theme its first screen
 * showed, not in those its library starts with (a new computer's:
 * Romanian, dark).
 */
export async function keepFirstScreenLook(): Promise<void> {
  const { language, theme } = takeFirstScreenLook()
  if (language === 'en' || language === 'ro') {
    await saveLanguagePreference(language)
  }
  if (theme === 'light' || theme === 'dark') await saveThemePreference(theme)
}
