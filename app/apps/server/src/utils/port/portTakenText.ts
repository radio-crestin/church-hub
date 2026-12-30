import type { PortTakenError } from './freeServerPort'
import { Database } from 'bun:sqlite'
import en from '../../../../client/src/i18n/locales/en/startup.json'
import ro from '../../../../client/src/i18n/locales/ro/startup.json'
import { appLanguage, systemLanguage } from '../../db/migrations/appLanguage'
import { getDatabasePath } from '../paths'

/** What the desktop app tells its user of a taken port, in one line: which program has it, and what to do. */
export function portTakenText({ port, programs }: PortTakenError): string {
  const texts = { en, ro }[savedLanguage()]
  const values = {
    port: String(port),
    program: programs.join(', ') || texts.portTakenByUnknown,
  }
  return texts.portTaken.replace(
    /\{\{(port|program)\}\}/g,
    (_, name: keyof typeof values) => values[name],
  )
}

/** The server isn't up, so its database isn't open; a new install has none yet. */
function savedLanguage(): 'en' | 'ro' {
  try {
    const db = new Database(getDatabasePath(), { readonly: true })
    try {
      return appLanguage(db)
    } finally {
      db.close()
    }
  } catch (error) {
    // biome-ignore lint/suspicious/noConsole: startup log
    console.log(`[startup] The app's language can't be read: ${error}`)
    return systemLanguage()
  }
}
