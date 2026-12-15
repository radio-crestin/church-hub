import type { Database } from 'bun:sqlite'

/**
 * The name each gallery file had when it was uploaded ("Botez 2026.jpg"),
 * by media id: the file itself is stored as `<uuid>.<ext>`. Files from
 * before have none. Idempotent.
 */
export function addGalleryMediaNames(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS gallery_media_names (
      media_id TEXT PRIMARY KEY,
      name TEXT NOT NULL
    )
  `)
}
