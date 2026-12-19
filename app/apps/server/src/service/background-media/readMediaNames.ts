import { getRawDatabase } from '../../db'

/** The names this computer's gallery files were uploaded with, by id. */
export function readMediaNames(): Map<string, string> {
  const rows = getRawDatabase()
    .query<{ media_id: string; name: string }, []>(
      'SELECT media_id, name FROM gallery_media_names',
    )
    .all()
  return new Map(rows.map((row) => [row.media_id, row.name]))
}
