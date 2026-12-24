import { getRawDatabase } from '../../db'

/**
 * Adds tags to songs by the tags' names, creating those the library has not
 * got yet, at the end of its list. Runs inside the caller's transaction.
 */
export function addTagsByName(
  songs: ReadonlyArray<{ songId: number; tagNames: readonly string[] }>,
): void {
  const db = getRawDatabase()
  const known = db.query(
    'SELECT id FROM song_tags WHERE name = ? COLLATE NOCASE ORDER BY id LIMIT 1',
  )
  const create = db.query(
    `INSERT INTO song_tags (name, sort_order)
     VALUES (?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM song_tags))
     RETURNING id`,
  )
  const assign = db.query(
    'INSERT OR IGNORE INTO song_tag_assignments (song_id, tag_id) VALUES (?, ?)',
  )
  const ids = new Map<string, number>()
  const idOf = (name: string): number => {
    const cached = ids.get(name)
    if (cached !== undefined) return cached
    const { id } = (known.get(name) ?? create.get(name)) as { id: number }
    ids.set(name, id)
    return id
  }
  for (const { songId, tagNames } of songs) {
    for (const name of new Set(tagNames.map((tag) => tag.trim()))) {
      if (name) assign.run(songId, idOf(name))
    }
  }
}
