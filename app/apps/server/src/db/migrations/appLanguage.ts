import type { Database } from 'bun:sqlite'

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
  const system = Intl.DateTimeFormat().resolvedOptions().locale
  return system.toLowerCase().startsWith('ro') ? 'ro' : 'en'
}
