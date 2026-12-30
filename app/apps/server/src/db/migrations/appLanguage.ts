import type { Database } from 'bun:sqlite'

/** This computer's language, of the two the app has; English else. */
export function systemLanguage(): 'en' | 'ro' {
  const system = Intl.DateTimeFormat().resolvedOptions().locale
  return system.toLowerCase().startsWith('ro') ? 'ro' : 'en'
}

/**
 * The app's language, as the client resolves it (service/locale): its
 * setting, or this computer's when it follows the system; English else.
 */
export function appLanguage(db: Database): 'en' | 'ro' {
  const setting = db
    .query<{ value: string }, []>(
      "SELECT value FROM app_settings WHERE key = 'language'",
    )
    .get()?.value
  if (setting === 'en' || setting === 'ro') return setting
  return systemLanguage()
}
