import { getRawDatabase } from '../../db'
import { getSetting } from '../settings'

export interface LocalBible {
  id: number
  name: string
  abbreviation: string
  language: string
  /** Changes whenever its text may have (it was imported again). */
  stamp: string
}

/** The translations the app reads on this PC, in order. */
function selectedIds(): number[] {
  try {
    const { value } =
      getSetting('app_settings', 'selected_bible_translations') ?? {}
    return JSON.parse(value ?? '{}').translationIds ?? []
  } catch {
    return []
  }
}

/** This PC's whole translations, the ones it reads from first. */
export function listLocalBibles(): LocalBible[] {
  const selected = selectedIds()
  const place = (id: number) =>
    selected.includes(id) ? selected.indexOf(id) : selected.length
  return getRawDatabase()
    .query<LocalBible, []>(
      `SELECT id, name, abbreviation, language,
              id || ':' || created_at || ':' || updated_at AS stamp
         FROM bible_translations WHERE created_at > 0 ORDER BY id`,
    )
    .all()
    .sort((a, b) => place(a.id) - place(b.id))
}
