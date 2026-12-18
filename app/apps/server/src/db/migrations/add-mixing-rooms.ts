import { appLanguage } from './appLanguage'
import type { Database } from 'bun:sqlite'

const MAIN_ROOM_NAME = { en: 'Main room', ro: 'Sala principală' }

/**
 * Adds the rooms (`mixing_rooms`; see db/schema/mixing-rooms.ts) and the
 * first one, "main": the room Church Hub had before it knew several, whose
 * memory and sound notes already carry that id, named in the app's
 * language. Idempotent.
 */
export function addMixingRooms(db: Database): void {
  db.run(`
    CREATE TABLE IF NOT EXISTS mixing_rooms (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      materials TEXT,
      mic_profile_id TEXT,
      dimensions TEXT,
      geometry TEXT,
      speakers TEXT NOT NULL,
      mic_positions TEXT NOT NULL,
      pictures TEXT NOT NULL,
      measurements TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `)
  const now = Date.now()
  db.run(
    `INSERT INTO mixing_rooms
       (id, name, speakers, mic_positions, pictures, measurements, created_at, updated_at)
     SELECT 'main', ?, '[]', '[]', '[]', '[]', ?, ?
     WHERE NOT EXISTS (SELECT 1 FROM mixing_rooms)`,
    [MAIN_ROOM_NAME[appLanguage(db)], now, now],
  )
}
