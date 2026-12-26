import type { WrittenNotesLanguage } from '../types'

/** The language of the written notes for the app's language (`i18n.language`). */
export function writtenLanguage(language: string): WrittenNotesLanguage {
  return language.startsWith('ro') ? 'ro' : 'en'
}
